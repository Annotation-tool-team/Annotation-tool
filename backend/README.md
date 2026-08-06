# FastAPI Backend

Installation:

```powershell
..\.venv\Scripts\python.exe -m pip install -r requirements.txt
..\.venv\Scripts\uvicorn app:app --reload --port 8000
```

The API is available at `http://localhost:8000/api/v1`, and the interactive documentation is available at `http://localhost:8000/api/v1/docs`.

SQLite data, uploaded images, and exports are stored in `backend/data/` (ignored by Git).

## Training worker

Training requests are queued through Celery and Redis, then executed on RunPod. Start Redis and the worker from the `backend` directory:

```powershell
docker run --rm -p 6379:6379 redis:7-alpine
..\.venv\Scripts\celery.exe -A api.celery_app.celery_app worker --loglevel=INFO
```

On Windows, add `--pool=solo` to the Celery command.

Set `REDIS_URL` (default: `redis://localhost:6379/0`), `RUNPOD_API_KEY`, and `HF_TOKEN`. A training uses the latest completed project export: `detection/` is uploaded to a private Hugging Face dataset repository, then used by the RunPod detection job. Each export also produces one local YOLO-CLS dataset per annotated attribute under `backend/data/exports/<export_id>/classification/`.

Use `POST /projects/{projectId}/classification-trainings` to launch one YOLO-CLS job per exported attribute. Every declared attribute value must have at least one crop in both the train and validation splits; otherwise the request returns `422` instead of starting an unreliable classification training.
