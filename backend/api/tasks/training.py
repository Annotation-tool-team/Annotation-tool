"""Celery task that runs a complete RunPod training lifecycle."""

from __future__ import annotations

from celery.utils.log import get_task_logger

from ..celery_app import celery_app
from ..database import db
from ..helpers import one
from ..services.runpod_training import RunPodSettings, RunPodTraining

logger = get_task_logger(__name__)


def set_training_status(training_id: str, status: str) -> None:
    with db() as con:
        one(con, "SELECT * FROM jobs WHERE id = ? AND kind = 'training'", (training_id,), "Training run")
        con.execute("UPDATE jobs SET status = ? WHERE id = ?", (status, training_id))


@celery_app.task(bind=True, name="training.run", autoretry_for=(Exception,), retry_backoff=True, retry_kwargs={"max_retries": 1})
def run_training(self, training_id: str) -> dict[str, str]:
    set_training_status(training_id, "running")
    try:
        model_repo = RunPodTraining(training_id, RunPodSettings.from_environment()).run()
        set_training_status(training_id, "completed")
        return {"training_id": training_id, "model_repo": model_repo}
    except Exception:
        set_training_status(training_id, "failed")
        logger.exception("Training %s failed", training_id)
        raise
