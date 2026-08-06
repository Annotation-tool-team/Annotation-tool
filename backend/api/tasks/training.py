"""Celery tasks for RunPod detection and attribute-classification training."""

from __future__ import annotations

from celery.utils.log import get_task_logger

from ..celery_app import celery_app
from ..config import EXPORT_DIR
from ..database import db
from ..helpers import one
from ..services.dataset_export import classification_dataset_path
from ..services.runpod_training import RunPodSettings, RunPodTraining

logger = get_task_logger(__name__)


def get_training(training_id: str, kind: str):
    with db() as con:
        return one(con, "SELECT * FROM jobs WHERE id = ? AND kind = ?", (training_id, kind), "Training run")


def set_training_status(training_id: str, kind: str, status: str, error_message: str | None = None) -> None:
    with db() as con:
        one(con, "SELECT * FROM jobs WHERE id = ? AND kind = ?", (training_id, kind), "Training run")
        con.execute("UPDATE jobs SET status = ?, error_message = ? WHERE id = ?", (status, error_message, training_id))


def save_pod_id(training_id: str, kind: str, pod_id: str) -> None:
    with db() as con:
        one(con, "SELECT * FROM jobs WHERE id = ? AND kind = ?", (training_id, kind), "Training run")
        con.execute("UPDATE jobs SET pod_id = ? WHERE id = ?", (pod_id, training_id))


def _run(training_id: str, kind: str) -> dict[str, str]:
    set_training_status(training_id, kind, "running")
    provider = None
    pod_id = None
    try:
        training = get_training(training_id, kind)
        export_id = training["export_id"]
        if not export_id:
            raise RuntimeError("Training does not reference an export")
        attribute_id = training["attribute_id"]
        dataset_dir = classification_dataset_path(export_id, attribute_id) if attribute_id else EXPORT_DIR / export_id / "detection"
        provider = RunPodTraining(training_id, training["project_id"], dataset_dir, RunPodSettings.from_environment(), attribute_id=attribute_id)
        pod_id = training["pod_id"]
        if not pod_id:
            provider.upload_dataset()
            pod_id = provider.create_pod()
            save_pod_id(training_id, kind, pod_id)
        provider.wait_for_model_upload(pod_id)
        provider.verify_model_upload()
        provider.terminate_pod(pod_id)
        set_training_status(training_id, kind, "completed")
        return {"training_id": training_id, "model_repo": provider.model_repo, "pod_id": pod_id}
    except Exception as error:
        if provider and pod_id:
            try:
                provider.terminate_pod(pod_id)
            except Exception:
                logger.exception("Could not terminate RunPod pod %s for training %s", pod_id, training_id)
        set_training_status(training_id, kind, "failed", str(error)[:1000])
        logger.exception("Training %s failed", training_id)
        raise


@celery_app.task(name="training.run")
def run_training(training_id: str) -> dict[str, str]:
    return _run(training_id, "training")


@celery_app.task(name="training.run_classification")
def run_classification_training(training_id: str) -> dict[str, str]:
    return _run(training_id, "classification_training")
