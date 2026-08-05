import os
import sys
import time
import load_dotenv
import requests
from huggingface_hub import HfApi

load_dotenv.load_dotenv()

# ---------------------------------------------------------------------------
# Configuration
# ---------------------------------------------------------------------------

RUNPOD_API_KEY = os.environ.get("RUNPOD_API_KEY")
HF_TOKEN = os.environ.get("HF_TOKEN")

GPU_TYPE = os.environ.get("GPU_TYPE", "NVIDIA GeForce RTX 4090")
DOCKER_IMAGE = "runpod/pytorch:2.8.0-py3.11-cuda12.8.1-cudnn-devel-ubuntu22.04"
CONTAINER_DISK_GB = 40
POD_NAME = "trainner"
CLOUD_TYPE = "SECURE"  # or "COMMUNITY"

if not RUNPOD_API_KEY:
    sys.exit("Erreur : RUNPOD_API_KEY n'est pas définie.")
if not HF_TOKEN:
    sys.exit("Erreur : HF_TOKEN n'est pas définie.")

BASE_URL = "https://rest.runpod.io/v1"
HEADERS = {
    "Authorization": f"Bearer {RUNPOD_API_KEY}",
    "Content-Type": "application/json",
}

api = HfApi(token=os.environ.get("HF_TOKEN"))

repo_id = "runpod-test5"
repo_url = api.create_repo(
    repo_id=f"Ma-rouf/{repo_id}",
    repo_type="dataset",   # "model", "dataset" ou "space"
    private=True,
    exist_ok=True
)

api.upload_folder(
    folder_path="./dataset",
    path_in_repo="",
    repo_id=f"Ma-rouf/{repo_id}",
    repo_type="dataset"
)

HF_DATASET_REPO = f"Ma-rouf/{repo_id}"
HF_REPO_ID = f"Ma-rouf/{repo_id}"
MODEL_NAME = f"{repo_id}"
DATASET_FILENAME = "train.zip"

training_params = {
    "weights": "yolov8n.pt",
    "data": "/workspace/dataset/data.yaml",
    "epochs": 300,
    "imgsz": 640,
    "patience": 30,
    "project": "/workspace/runs",
    "name": MODEL_NAME,
}

# ---------------------------------------------------------------------------
# Script exécuté DANS le pod au démarrage.
# Installe les dépendances, entraîne, upload, puis s'auto-arrête via l'API.
# ---------------------------------------------------------------------------

STARTUP_SCRIPT = f"""#!/bin/bash
set -euxo pipefail

pip install --upgrade ultralytics huggingface_hub

# --- Récupération du dataset depuis HuggingFace ---
python3 - <<'PYEOF'
from huggingface_hub import snapshot_download

snapshot_download(
    repo_id="{HF_DATASET_REPO}",
    repo_type="dataset",
    local_dir="/workspace/dataset",
    token="{HF_TOKEN}",
)
PYEOF

cd /workspace

python3 - <<'PYEOF'
from ultralytics import YOLO

model = YOLO("yolov8n.pt")
model.train(
    data="{training_params['data']}",
    epochs={training_params['epochs']},
    imgsz={training_params['imgsz']},
    project="{training_params['project']}",
    name="{training_params['name']}",
)
PYEOF

python3 - <<'PYEOF'
from huggingface_hub import HfApi

api = HfApi(token="{HF_TOKEN}")
api.create_repo(repo_id="{HF_REPO_ID}", exist_ok=True)
api.upload_file(
    path_or_fileobj="/workspace/runs/dragonsight/weights/best.pt",
    path_in_repo="best.pt",
    repo_id="{HF_REPO_ID}",
)
PYEOF

# Auto-arrêt du pod via l'API REST directe (curl, pas besoin de la lib Python ici)
curl --request POST \\
     --url "https://rest.runpod.io/v1/pods/${{RUNPOD_POD_ID}}/stop" \\
     --header 'Authorization: Bearer {RUNPOD_API_KEY}'
"""

# ---------------------------------------------------------------------------
# Appels API
# ---------------------------------------------------------------------------


def create_pod():
    payload = {
        "name": POD_NAME,
        "imageName": DOCKER_IMAGE,
        "gpuTypeIds": [GPU_TYPE],
        "gpuCount": 1,
        "cloudType": CLOUD_TYPE,
        "containerDiskInGb": CONTAINER_DISK_GB,
        "volumeInGb": 0,
        "dockerEntrypoint": ["bash", "-c", STARTUP_SCRIPT],
        "env": {"HF_TOKEN": HF_TOKEN},
        "ports": ["8888/http", "22/tcp"],
    }
    resp = requests.post(f"{BASE_URL}/pods", headers=HEADERS, json=payload)
    if resp.status_code != 201:
        sys.exit(f"Échec de création du pod ({resp.status_code}): {resp.text}")
    pod = resp.json()
    print(f"Pod créé : {pod['id']}")
    return pod


def get_pod(pod_id):
    resp = requests.get(f"{BASE_URL}/pods/{pod_id}", headers=HEADERS)
    resp.raise_for_status()
    return resp.json()


def terminate_pod(pod_id):
    resp = requests.delete(f"{BASE_URL}/pods/{pod_id}", headers=HEADERS)
    if resp.status_code not in (200, 204):
        print(
            f"Attention : échec de suppression du pod ({resp.status_code}): {resp.text}")
    else:
        print("Pod supprimé (terminate) -> plus de facturation de stockage.")


def wait_for_completion(pod_id, poll_seconds=30, timeout_hours=12):
    """Poll le statut du pod jusqu'à ce qu'il soit stoppé (= train terminé)."""
    deadline = time.time() + timeout_hours * 3600
    while time.time() < deadline:
        pod = get_pod(pod_id)
        status = pod.get("desiredStatus")
        print(f"[{time.strftime('%H:%M:%S')}] statut du pod : {status}")

        if status in ("EXITED", "TERMINATED"):
            print("Le pod s'est arrêté -> l'entraînement est terminé.")
            return True

        time.sleep(poll_seconds)

    print("Timeout atteint sans que le pod ne s'arrête. Vérifie manuellement.")
    return False


if __name__ == "__main__":
    pod = create_pod()
    finished = wait_for_completion(pod["id"])

    if finished:
        print(f"Modèle disponible sur : https://huggingface.co/{HF_REPO_ID}")
        terminate_pod(pod["id"])
    else:
        print(
            f"Vérifie manuellement le pod {pod['id']} sur le dashboard RunPod.")
