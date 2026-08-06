"""RunPod orchestration used by the Celery training worker."""

from __future__ import annotations

import os
import time
import hashlib
from dataclasses import dataclass
from pathlib import Path

import requests
from huggingface_hub import HfApi

class TrainingProviderError(RuntimeError):
    """Raised when a RunPod or Hugging Face operation cannot complete."""


@dataclass(frozen=True)
class RunPodSettings:
    runpod_api_key: str
    hf_token: str
    gpu_type: str = "NVIDIA GeForce RTX 4090"
    docker_image: str = "runpod/pytorch:2.8.0-py3.11-cuda12.8.1-cudnn-devel-ubuntu22.04"
    cloud_type: str = "SECURE"
    container_disk_gb: int = 40
    timeout_seconds: int = 3 * 60 * 60
    poll_seconds: int = 30
    weights: str = "yolov8n.pt"
    classification_weights: str = "yolov8n-cls.pt"
    epochs: int = 30
    image_size: int = 640
    patience: int = 30

    @classmethod
    def from_environment(cls) -> "RunPodSettings":
        required = {
            "RUNPOD_API_KEY": os.getenv("RUNPOD_API_KEY"),
            "HF_TOKEN": os.getenv("HF_TOKEN"),
        }
        missing = [name for name, value in required.items() if not value]
        if missing:
            raise TrainingProviderError(
                f"Missing required environment variables: {', '.join(missing)}")
        return cls(
            runpod_api_key=required["RUNPOD_API_KEY"],
            hf_token=required["HF_TOKEN"],
            gpu_type=os.getenv("GPU_TYPE", cls.gpu_type),
            docker_image=os.getenv("RUNPOD_DOCKER_IMAGE", cls.docker_image),
            cloud_type=os.getenv("RUNPOD_CLOUD_TYPE", cls.cloud_type),
            container_disk_gb=int(
                os.getenv("RUNPOD_CONTAINER_DISK_GB", str(cls.container_disk_gb))),
            timeout_seconds=int(
                os.getenv("RUNPOD_TRAINING_TIMEOUT_SECONDS", str(cls.timeout_seconds))),
            poll_seconds=int(
                os.getenv("RUNPOD_POLL_SECONDS", str(cls.poll_seconds))),
            weights=os.getenv("YOLO_WEIGHTS", cls.weights),
            classification_weights=os.getenv("YOLO_CLASSIFICATION_WEIGHTS", cls.classification_weights),
            epochs=int(os.getenv("YOLO_EPOCHS", str(cls.epochs))),
            image_size=int(os.getenv("YOLO_IMAGE_SIZE", str(cls.image_size))),
            patience=int(os.getenv("YOLO_PATIENCE", str(cls.patience))),
        )


class RunPodTraining:
    def __init__(self, training_id: str, project_id: str, dataset_dir: Path, settings: RunPodSettings, attribute_id: str | None = None):
        self.training_id = training_id
        self.project_id = project_id
        self.dataset_dir = dataset_dir.resolve()
        self.attribute_id = attribute_id
        self.settings = settings
        self.headers = {"Authorization": f"Bearer {settings.runpod_api_key}",
                        "Content-Type": "application/json"}
        self.api = HfApi(token=settings.hf_token)
        owner = os.getenv("HF_REPO_OWNER") or self.api.whoami(
            token=settings.hf_token)["name"]
        safe_training_id = self._short_repo_id(training_id)
        safe_project_id = self._short_repo_id(project_id)
        if attribute_id:
            safe_attribute_id = self._short_repo_id(attribute_id)
            self.dataset_repo = f"{owner}/annotation-cls-ds-{safe_project_id}-{safe_attribute_id}"
            self.model_repo = f"{owner}/annotation-cls-model-{safe_attribute_id}-{safe_training_id}"
        else:
            self.dataset_repo = f"{owner}/annotation-dataset-{safe_project_id}"
            self.model_repo = f"{owner}/annotation-model-{safe_training_id}"

    @staticmethod
    def _short_repo_id(value: str) -> str:
        """Return a stable, Hugging Face-safe identifier that fits repo limits."""
        return hashlib.sha256(value.encode("utf-8")).hexdigest()[:12]

    def _dataset_dir(self) -> Path:
        if self.attribute_id:
            if not (self.dataset_dir / "train").is_dir() or not (self.dataset_dir / "validation").is_dir():
                raise TrainingProviderError(
                    f"YOLO classification export dataset not found at {self.dataset_dir}; "
                    "expected train and validation directories")
            return self.dataset_dir
        if not (self.dataset_dir / "data.yaml").is_file():
            raise TrainingProviderError(
                f"YOLO export dataset not found at {self.dataset_dir}; expected data.yaml")
        return self.dataset_dir

    def upload_dataset(self) -> None:
        dataset_dir = self._dataset_dir()
        self.api.create_repo(
            self.dataset_repo, repo_type="dataset", private=True, exist_ok=True)
        self.api.update_repo_settings(
            self.dataset_repo, repo_type="dataset", private=True)
        self.api.upload_folder(folder_path=str(
            dataset_dir), path_in_repo="", repo_id=self.dataset_repo, repo_type="dataset", delete_patterns="*")

    def _startup_script(self) -> str:
        s = self.settings
        weights = s.classification_weights if self.attribute_id else s.weights
        dataset_argument = "/workspace/dataset" if self.attribute_id else "/workspace/dataset/data.yaml"
        return f"""#!/bin/bash
set -euo pipefail
pip install --upgrade ultralytics huggingface_hub
python3 - <<'PY'
import os
import json
import traceback
from pathlib import Path
from huggingface_hub import HfApi

api = HfApi(token=os.environ[\"HF_TOKEN\"])
api.create_repo(repo_id=\"{self.model_repo}\", private=True, exist_ok=True)
api.update_repo_settings(repo_id=\"{self.model_repo}\", private=True)
try:
    from huggingface_hub import snapshot_download
    from ultralytics import YOLO

    snapshot_download(
        repo_id=\"{self.dataset_repo}\",
        repo_type=\"dataset\",
        local_dir=\"/workspace/dataset\",
        token=os.environ[\"HF_TOKEN\"],
    )
    if not {bool(self.attribute_id)!r}:
        # Normalize exports created before the absolute dataset path fix.  This
        # also prevents a leading slash in train/val from escaping the dataset.
        config_path = Path(\"/workspace/dataset/data.yaml\")
        config_lines = config_path.read_text(encoding=\"utf-8\").splitlines()
        normalized = []
        seen_path = False
        for line in config_lines:
            key, separator, value = line.partition(\":\")
            if separator and key.strip() == \"path\":
                normalized.append(\"path: /workspace/dataset\")
                seen_path = True
            elif separator and key.strip() in {{\"train\", \"val\", \"validation\"}}:
                normalized.append(key + \": \" + value.strip().lstrip(\"/\"))
            else:
                normalized.append(line)
        if not seen_path:
            normalized.insert(0, \"path: /workspace/dataset\")
        config_path.write_text(\"\\n\".join(normalized) + \"\\n\", encoding=\"utf-8\")
    model = YOLO(\"{weights}\")
    model.train(
        data=\"{dataset_argument}\",
        epochs={s.epochs},
        imgsz={s.image_size},
        patience={s.patience},
        project=\"/workspace/runs\",
        name=\"{self.training_id}\",
    )
    api.upload_file(
        path_or_fileobj=\"/workspace/runs/{self.training_id}/weights/best.pt\",
        path_in_repo=\"best.pt\",
        repo_id=\"{self.model_repo}\",
    )
except Exception as error:
    failure_path = Path(\"/tmp/training_failure.json\")
    failure_path.write_text(
        json.dumps(dict(error=str(error), traceback=traceback.format_exc())),
        encoding=\"utf-8\",
    )
    api.upload_file(
        path_or_fileobj=str(failure_path),
        path_in_repo=\"failure.json\",
        repo_id=\"{self.model_repo}\",
    )
    raise
PY
echo "Model uploaded; waiting for the worker to terminate this pod."
sleep infinity
"""

    def create_pod(self) -> str:
        payload = {
            "name": f"annotation-training-{self.training_id}",
            "imageName": self.settings.docker_image,
            "gpuTypeIds": [self.settings.gpu_type],
            "gpuCount": 1,
            "cloudType": self.settings.cloud_type,
            "containerDiskInGb": self.settings.container_disk_gb,
            "volumeInGb": 0,
            "dockerEntrypoint": ["bash", "-c", self._startup_script()],
            "env": {"HF_TOKEN": self.settings.hf_token, "RUNPOD_API_KEY": self.settings.runpod_api_key},
        }
        response = requests.post(
            "https://rest.runpod.io/v1/pods", headers=self.headers, json=payload, timeout=60)
        if response.status_code != 201:
            raise TrainingProviderError(
                f"RunPod pod creation failed ({response.status_code}): {response.text}")
        return response.json()["id"]

    def wait_for_model_upload(self, pod_id: str) -> None:
        deadline = time.monotonic() + self.settings.timeout_seconds
        while time.monotonic() < deadline:
            if self.api.file_exists(self.model_repo, "best.pt", repo_type="model"):
                return
            if self.api.file_exists(self.model_repo, "failure.json", repo_type="model"):
                raise TrainingProviderError(
                    f"RunPod training failed; see {self.model_repo}/failure.json on Hugging Face")
            response = requests.get(
                f"https://rest.runpod.io/v1/pods/{pod_id}", headers=self.headers, timeout=30)
            response.raise_for_status()
            pod_status = response.json().get("desiredStatus")
            if pod_status in {"EXITED", "TERMINATED"}:
                raise TrainingProviderError("RunPod stopped before best.pt was uploaded to Hugging Face")
            time.sleep(self.settings.poll_seconds)
        raise TrainingProviderError(
            f"RunPod training timed out after {self.settings.timeout_seconds} seconds without best.pt")

    def terminate_pod(self, pod_id: str) -> None:
        response = requests.delete(
            f"https://rest.runpod.io/v1/pods/{pod_id}", headers=self.headers, timeout=30)
        if response.status_code not in {200, 204, 404}:
            raise TrainingProviderError(
                f"RunPod pod termination failed ({response.status_code}): {response.text}")

    def verify_model_upload(self) -> None:
        if not self.api.file_exists(self.model_repo, "best.pt", repo_type="model"):
            raise TrainingProviderError(
                f"RunPod completed but best.pt is missing from {self.model_repo}")

    def run(self) -> str:
        self.upload_dataset()
        pod_id = self.create_pod()
        try:
            self.wait_for_model_upload(pod_id)
            self.verify_model_upload()
        finally:
            self.terminate_pod(pod_id)
        return self.model_repo
