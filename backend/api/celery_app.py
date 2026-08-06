"""Celery application configuration shared by the API and workers."""

import os

from celery import Celery
from dotenv import load_dotenv

from .config import ROOT

load_dotenv(ROOT / ".env")
REDIS_URL = os.getenv("REDIS_URL", "redis://localhost:6379/0")
BROKER_URL = os.getenv("CELERY_BROKER_URL", REDIS_URL)
RESULT_BACKEND = os.getenv("CELERY_RESULT_BACKEND", REDIS_URL)

celery_app = Celery("annotation_tool", broker=BROKER_URL, backend=RESULT_BACKEND)
celery_app.conf.update(
    task_track_started=True,
    # A worker crash redelivers the task. The persisted pod_id then makes the
    # task resume monitoring the existing pod instead of creating another one.
    task_acks_late=True,
    task_reject_on_worker_lost=True,
    worker_prefetch_multiplier=1,
    task_serializer="json",
    result_serializer="json",
    accept_content=["json"],
    timezone="UTC",
    imports=("api.tasks.training",),
)
