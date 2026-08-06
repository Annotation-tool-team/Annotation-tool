import json

from fastapi import APIRouter, BackgroundTasks, HTTPException

from ..config import EXPORT_DIR
from ..database import db
from ..helpers import now, one, uid
from ..schemas import Job, TrainingRun
from ..services.dataset_export import build_project_export, classification_dataset_path
from ..tasks.training import run_classification_training, run_training

router = APIRouter()


def training_output(row) -> TrainingRun:
    return TrainingRun(
        id=row["id"], project_id=row["project_id"], export_id=row["export_id"], attribute_id=row["attribute_id"],
        training_type="classification" if row["kind"] == "classification_training" else "detection",
        status=row["status"], created_at=row["created_at"], error=row["error_message"],
    )


def complete_export(job_id: str) -> None:
    with db() as con:
        con.execute("UPDATE jobs SET status = ?, error_message = NULL WHERE id = ?", ("running", job_id))
        job = one(con, "SELECT * FROM jobs WHERE id = ?", (job_id,), "Job")
    with db() as con:
        try:
            build_project_export(job_id, job["project_id"])
            con.execute("UPDATE jobs SET status = ? WHERE id = ?", ("completed", job_id))
        except Exception as error:
            con.execute("UPDATE jobs SET status = ?, error_message = ? WHERE id = ?", ("failed", str(error)[:1000], job_id))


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
    classification_results: list[TrainingRun] = []
    with db() as con:
        one(con, "SELECT * FROM projects WHERE id = ?", (project_id,), "Project")
        active = con.execute(
            "SELECT id FROM jobs WHERE project_id = ? AND kind = 'training' AND status IN ('queued', 'running')",
            (project_id,),
        ).fetchone()
        if active:
            raise HTTPException(409, f"A training is already active for this project: {active['id']}")
        export = con.execute(
            "SELECT id FROM jobs WHERE project_id = ? AND kind = 'export' AND status = 'completed' ORDER BY created_at DESC LIMIT 1",
            (project_id,),
        ).fetchone()
        if not export:
            raise HTTPException(409, "Create a completed export before starting a training")
        if not (EXPORT_DIR / export["id"] / "detection" / "data.yaml").is_file():
            raise HTTPException(409, "The latest export dataset is missing; create a new export")
        result = TrainingRun(id=uid(), project_id=project_id, export_id=export["id"], training_type="detection", status="queued", created_at=now())
        con.execute(
            "INSERT INTO jobs (id, project_id, kind, status, created_at, export_id) VALUES (?, ?, ?, ?, ?, ?)",
            (result.id, project_id, "training", result.status, result.created_at, result.export_id),
        )

        # Attribute classifiers are independent from the detection model.  Queue
        # only datasets with examples for every value in both splits, so a sparse
        # attribute never prevents the main detection training from starting.
        manifest_path = EXPORT_DIR / export["id"] / "manifest.json"
        if manifest_path.is_file():
            entries = json.loads(manifest_path.read_text(encoding="utf-8")).get("classification", [])
            for entry in entries:
                class_counts = entry.get("classCounts", {})
                is_ready = all(
                    count > 0
                    for split in ("train", "validation")
                    for count in class_counts.get(split, {}).values()
                )
                if not is_ready:
                    continue
                active_classification = con.execute(
                    "SELECT id FROM jobs WHERE project_id = ? AND kind = 'classification_training' "
                    "AND attribute_id = ? AND status IN ('queued', 'running')",
                    (project_id, entry["attributeId"]),
                ).fetchone()
                if active_classification:
                    continue
                classification_dataset_path(export["id"], entry["attributeId"])
                classification = TrainingRun(
                    id=uid(), project_id=project_id, export_id=export["id"],
                    attribute_id=entry["attributeId"], training_type="classification",
                    status="queued", created_at=now(),
                )
                con.execute(
                    "INSERT INTO jobs (id, project_id, kind, status, created_at, export_id, attribute_id) "
                    "VALUES (?, ?, ?, ?, ?, ?, ?)",
                    (classification.id, project_id, "classification_training", classification.status,
                     classification.created_at, classification.export_id, classification.attribute_id),
                )
                classification_results.append(classification)
    run_training.apply_async(args=[result.id], task_id=result.id)
    for classification in classification_results:
        run_classification_training.apply_async(args=[classification.id], task_id=classification.id)
    return result


@router.post("/projects/{project_id}/classification-trainings", response_model=list[TrainingRun], status_code=202, tags=["training"])
def start_classification_trainings(project_id: str):
    with db() as con:
        one(con, "SELECT * FROM projects WHERE id = ?", (project_id,), "Project")
        export = con.execute(
            "SELECT id FROM jobs WHERE project_id = ? AND kind = 'export' AND status = 'completed' ORDER BY created_at DESC LIMIT 1",
            (project_id,),
        ).fetchone()
        if not export:
            raise HTTPException(409, "Create a completed export before starting classification trainings")
        manifest_path = EXPORT_DIR / export["id"] / "manifest.json"
        if not manifest_path.is_file():
            raise HTTPException(409, "The latest export manifest is missing; create a new export")
        entries = json.loads(manifest_path.read_text(encoding="utf-8")).get("classification", [])
        if not entries:
            raise HTTPException(422, "The export has no attribute classification datasets")
        invalid = [entry["attribute"] for entry in entries if any(not count for split in ("train", "validation") for count in entry.get("classCounts", {}).get(split, {}).values())]
        if invalid:
            raise HTTPException(422, f"Every attribute value needs train and validation crops before classification training: {', '.join(invalid)}")
        active = con.execute(
            "SELECT id FROM jobs WHERE project_id = ? AND kind = 'classification_training' AND status IN ('queued', 'running')",
            (project_id,),
        ).fetchone()
        if active:
            raise HTTPException(409, f"A classification training is already active for this project: {active['id']}")
        results = []
        for entry in entries:
            classification_dataset_path(export["id"], entry["attributeId"])
            result = TrainingRun(id=uid(), project_id=project_id, export_id=export["id"], attribute_id=entry["attributeId"], training_type="classification", status="queued", created_at=now())
            con.execute(
                "INSERT INTO jobs (id, project_id, kind, status, created_at, export_id, attribute_id) VALUES (?, ?, ?, ?, ?, ?, ?)",
                (result.id, project_id, "classification_training", result.status, result.created_at, result.export_id, result.attribute_id),
            )
            results.append(result)
    for result in results:
        run_classification_training.apply_async(args=[result.id], task_id=result.id)
    return results


@router.get("/projects/{project_id}/trainings", response_model=list[TrainingRun], tags=["training"])
def list_trainings(project_id: str):
    with db() as con:
        one(con, "SELECT * FROM projects WHERE id = ?", (project_id,), "Project")
        return [training_output(r) for r in con.execute("SELECT * FROM jobs WHERE project_id = ? AND kind IN ('training', 'classification_training') ORDER BY created_at DESC", (project_id,))]


@router.get("/trainings/{training_id}", response_model=TrainingRun, tags=["training"])
def get_training(training_id: str):
    with db() as con:
        r = one(con, "SELECT * FROM jobs WHERE id = ? AND kind IN ('training', 'classification_training')", (training_id,), "Training run")
        return training_output(r)
