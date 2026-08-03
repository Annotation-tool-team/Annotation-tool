import json

from fastapi import APIRouter, HTTPException, status

from ..database import db
from ..helpers import now, one, uid
from ..schemas import Attribute, AttributeCreate, Class, ClassCreate, Project, ProjectCreate

router = APIRouter(tags=["projects"])


@router.get("/projects", response_model=list[Project])
def list_projects():
    with db() as con:
        return [Project(id=r["id"], name=r["name"], created_at=r["created_at"]) for r in con.execute("SELECT * FROM projects ORDER BY created_at DESC")]


@router.post("/projects", response_model=Project, status_code=status.HTTP_201_CREATED)
def create_project(payload: ProjectCreate):
    project = Project(id=uid(), name=payload.name, created_at=now())
    with db() as con:
        con.execute("INSERT INTO projects VALUES (?, ?, ?)", (project.id, project.name, project.created_at))
    return project


@router.get("/projects/{project_id}", response_model=Project)
def get_project(project_id: str):
    with db() as con:
        r = one(con, "SELECT * FROM projects WHERE id = ?", (project_id,), "Project")
        return Project(id=r["id"], name=r["name"], created_at=r["created_at"])


@router.get("/projects/{project_id}/classes", response_model=list[Class], tags=["classes"])
def list_classes(project_id: str):
    with db() as con:
        one(con, "SELECT * FROM projects WHERE id = ?", (project_id,), "Project")
        return [Class(id=r["id"], project_id=r["project_id"], name=r["name"], method=r["method"]) for r in con.execute("SELECT * FROM classes WHERE project_id = ?", (project_id,))]


@router.post("/projects/{project_id}/classes", response_model=Class, status_code=201, tags=["classes"])
def create_class(project_id: str, payload: ClassCreate):
    result = Class(id=uid(), project_id=project_id, **payload.model_dump())
    with db() as con:
        one(con, "SELECT * FROM projects WHERE id = ?", (project_id,), "Project")
        con.execute("INSERT INTO classes VALUES (?, ?, ?, ?)", (result.id, result.project_id, result.name, result.method))
    return result


@router.patch("/classes/{class_id}", response_model=Class, tags=["classes"])
def update_class(class_id: str, payload: ClassCreate):
    with db() as con:
        old = one(con, "SELECT * FROM classes WHERE id = ?", (class_id,), "Class")
        con.execute("UPDATE classes SET name = ?, method = ? WHERE id = ?", (payload.name, payload.method, class_id))
        return Class(id=class_id, project_id=old["project_id"], **payload.model_dump())


@router.delete("/classes/{class_id}", status_code=204, tags=["classes"])
def delete_class(class_id: str):
    with db() as con:
        one(con, "SELECT * FROM classes WHERE id = ?", (class_id,), "Class")
        if con.execute("SELECT 1 FROM annotations WHERE class_id = ?", (class_id,)).fetchone():
            raise HTTPException(409, "class is used by annotations")
        con.execute("DELETE FROM classes WHERE id = ?", (class_id,))


@router.get("/projects/{project_id}/attributes", response_model=list[Attribute], tags=["attributes"])
def list_attributes(project_id: str):
    with db() as con:
        one(con, "SELECT * FROM projects WHERE id = ?", (project_id,), "Project")
        return [Attribute(id=r["id"], project_id=r["project_id"], name=r["name"], values=json.loads(r["values_json"])) for r in con.execute("SELECT * FROM attributes WHERE project_id = ?", (project_id,))]


@router.post("/projects/{project_id}/attributes", response_model=Attribute, status_code=201, tags=["attributes"])
def create_attribute(project_id: str, payload: AttributeCreate):
    result = Attribute(id=uid(), project_id=project_id, **payload.model_dump())
    with db() as con:
        one(con, "SELECT * FROM projects WHERE id = ?", (project_id,), "Project")
        con.execute("INSERT INTO attributes VALUES (?, ?, ?, ?)", (result.id, project_id, result.name, json.dumps(result.values)))
    return result


@router.patch("/attributes/{attribute_id}", response_model=Attribute, tags=["attributes"])
def update_attribute(attribute_id: str, payload: AttributeCreate):
    with db() as con:
        old = one(con, "SELECT * FROM attributes WHERE id = ?", (attribute_id,), "Attribute")
        con.execute("UPDATE attributes SET name = ?, values_json = ? WHERE id = ?", (payload.name, json.dumps(payload.values), attribute_id))
        return Attribute(id=attribute_id, project_id=old["project_id"], **payload.model_dump())


@router.delete("/attributes/{attribute_id}", status_code=204, tags=["attributes"])
def delete_attribute(attribute_id: str):
    with db() as con:
        one(con, "SELECT * FROM attributes WHERE id = ?", (attribute_id,), "Attribute")
        if any(any(x["attributeId"] == attribute_id for x in json.loads(r["attributes_json"])) for r in con.execute("SELECT attributes_json FROM annotations")):
            raise HTTPException(409, "attribute is used by annotations")
        con.execute("DELETE FROM attributes WHERE id = ?", (attribute_id,))
