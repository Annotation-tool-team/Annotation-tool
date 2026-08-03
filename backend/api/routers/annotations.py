import json

from fastapi import APIRouter

from ..database import db
from ..helpers import annotation_out, now, one, uid, validate_annotation
from ..schemas import Annotation, AnnotationCreate

router = APIRouter(tags=["annotations"])


@router.get("/images/{image_id}/annotations", response_model=list[Annotation])
def list_annotations(image_id: str):
    with db() as con:
        one(con, "SELECT * FROM images WHERE id = ?", (image_id,), "Image")
        return [annotation_out(r) for r in con.execute("SELECT * FROM annotations WHERE image_id = ? ORDER BY created_at", (image_id,))]


@router.post("/images/{image_id}/annotations", response_model=Annotation, status_code=201)
def create_annotation(image_id: str, payload: AnnotationCreate):
    annotation = Annotation(id=uid(), image_id=image_id, created_by="local-user", created_at=now(), **payload.model_dump())
    with db() as con:
        image = one(con, "SELECT * FROM images WHERE id = ?", (image_id,), "Image")
        validate_annotation(con, image, payload)
        con.execute("INSERT INTO annotations VALUES (?, ?, ?, ?, ?, ?, ?)", (annotation.id, image_id, annotation.class_id, json.dumps(annotation.bbox.model_dump()), json.dumps([a.model_dump(by_alias=True) for a in annotation.attributes]), annotation.created_by, annotation.created_at))
    return annotation


@router.patch("/annotations/{annotation_id}", response_model=Annotation)
def update_annotation(annotation_id: str, payload: AnnotationCreate):
    with db() as con:
        old = one(con, "SELECT * FROM annotations WHERE id = ?", (annotation_id,), "Annotation")
        image = one(con, "SELECT * FROM images WHERE id = ?", (old["image_id"],), "Image")
        validate_annotation(con, image, payload)
        con.execute("UPDATE annotations SET class_id = ?, bbox_json = ?, attributes_json = ? WHERE id = ?", (payload.class_id, json.dumps(payload.bbox.model_dump()), json.dumps([a.model_dump(by_alias=True) for a in payload.attributes]), annotation_id))
        return Annotation(id=annotation_id, image_id=old["image_id"], created_by=old["created_by"], created_at=old["created_at"], **payload.model_dump())


@router.delete("/annotations/{annotation_id}", status_code=204)
def delete_annotation(annotation_id: str):
    with db() as con:
        one(con, "SELECT * FROM annotations WHERE id = ?", (annotation_id,), "Annotation")
        con.execute("DELETE FROM annotations WHERE id = ?", (annotation_id,))
