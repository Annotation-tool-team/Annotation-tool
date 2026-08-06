"""Celery application configuration shared by the API and workers."""

import os

from celery import Celery
from dotenv import load_dotenv

from .config import ROOT

load_dotenv(ROOT / ".env")
REDIS_URL = os.getenv("REDIS_URL", "redis://localhost:6379/0")

celery_app = Celery("annotation_tool", broker=REDIS_URL, backend=REDIS_URL)
celery_app.conf.update(
    task_track_started=True,
    task_serializer="json",
    result_serializer="json",
    accept_content=["json"],
    timezone="UTC",
    imports=("api.tasks.training",),
)
