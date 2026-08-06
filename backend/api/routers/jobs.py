import json

from fastapi import APIRouter, BackgroundTasks, HTTPException

from ..config import EXPORT_DIR
from ..database import db
from ..helpers import now, one, uid
from ..schemas import Job, TrainingRun
from ..tasks.training import run_training

router = APIRouter()


def complete_export(job_id: str) -> None:
    with db() as con:
        con.execute("UPDATE jobs SET status = 'running' WHERE id = ?", (job_id,))
        job = one(con, "SELECT * FROM jobs WHERE id = ?", (job_id,), "Job")
        exported = []
        for image in con.execute("SELECT * FROM images WHERE project_id = ?", (job["project_id"],)):
            annotations = []
            for ann in con.execute("SELECT a.*, c.name class_name, c.method class_method FROM annotations a JOIN classes c ON a.class_id = c.id WHERE a.image_id = ?", (image["id"],)):
                attrs = []
                for value in json.loads(ann["attributes_json"]):
                    attr = one(con, "SELECT * FROM attributes WHERE id = ?", (value["attributeId"],), "Attribute")
                    attrs.append({"name": attr["name"], "value": value["value"]})
                box = json.loads(ann["bbox_json"])
                annotations.append({"class": ann["class_name"], "method": ann["class_method"], "bbox": [box["x"], box["y"], box["width"], box["height"]], "attributes": attrs})
            exported.append({"image": f"/uploads/{image['filename']}", "width": image["width"], "height": image["height"], "annotations": annotations})
        (EXPORT_DIR / f"{job_id}.json").write_text(json.dumps(exported, indent=2), encoding="utf-8")
        con.execute("UPDATE jobs SET status = 'completed' WHERE id = ?", (job_id,))


@router.post("/projects/{project_id}/export", response_model=Job, status_code=202, tags=["export"])
def export_project(project_id: str, background_tasks: BackgroundTasks):
    job = Job(id=uid(), status="queued")
    with db() as con:
        one(con, "SELECT * FROM projects WHERE id = ?", (project_id,), "Project")
        con.execute(
            "INSERT INTO jobs (id, project_id, kind, status, created_at) VALUES (?, ?, ?, ?, ?)",
            (job.id, project_id, "export", job.status, now()),
        )
    background_tasks.add_task(complete_export, job.id)
    return job


@router.post("/projects/{project_id}/trainings", response_model=TrainingRun, status_code=202, tags=["training"])
def start_training(project_id: str):
    with db() as con:
        one(con, "SELECT * FROM projects WHERE id = ?", (project_id,), "Project")
        active = con.execute(
            "SELECT id FROM jobs WHERE project_id = ? AND kind = 'training' AND status IN ('queued', 'running')",
            (project_id,),
        ).fetchone()
        if active:
            raise HTTPException(409, f"A training is already active for this project: {active['id']}")
        result = TrainingRun(id=uid(), project_id=project_id, status="queued", created_at=now())
        con.execute(
            "INSERT INTO jobs (id, project_id, kind, status, created_at) VALUES (?, ?, ?, ?, ?)",
            (result.id, project_id, "training", result.status, result.created_at),
        )
    try:
        run_training.apply_async(args=[result.id], task_id=result.id)
    except Exception as exc:
        with db() as con:
            con.execute("UPDATE jobs SET status = 'failed' WHERE id = ?", (result.id,))
        raise HTTPException(503, "Training queue is unavailable") from exc
    return result


@router.get("/projects/{project_id}/trainings", response_model=list[TrainingRun], tags=["training"])
def list_trainings(project_id: str):
    with db() as con:
        one(con, "SELECT * FROM projects WHERE id = ?", (project_id,), "Project")
        return [TrainingRun(id=r["id"], project_id=r["project_id"], status=r["status"], created_at=r["created_at"]) for r in con.execute("SELECT * FROM jobs WHERE project_id = ? AND kind = 'training' ORDER BY created_at DESC", (project_id,))]


@router.get("/trainings/{training_id}", response_model=TrainingRun, tags=["training"])
def get_training(training_id: str):
    with db() as con:
        r = one(con, "SELECT * FROM jobs WHERE id = ? AND kind = 'training'", (training_id,), "Training run")
        return TrainingRun(id=r["id"], project_id=r["project_id"], status=r["status"], created_at=r["created_at"])
