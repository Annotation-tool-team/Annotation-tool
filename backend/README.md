# FastAPI Backend

Installation:

```powershell
..\.venv\Scripts\python.exe -m pip install -r requirements.txt
..\.venv\Scripts\uvicorn app:app --reload --port 8000
```

The API is available at `http://localhost:8000/api/v1`, and the interactive documentation is available at `http://localhost:8000/api/v1/docs`.

Run the API contract test suite with:

```powershell
python -m pip install -r requirements-dev.txt
python -m pytest
```

SQLite data, uploaded images, and exports are stored in `backend/data/` (ignored by Git).

## Training worker

Training requests are queued through Celery and Redis, then executed on RunPod. Start Redis and the worker from the `backend` directory:

Copy `.env.example` to `.env` and fill in the service credentials first.

```powershell
docker run --rm -p 6379:6379 redis:7-alpine
..\.venv\Scripts\celery.exe -A api.celery_app.celery_app worker --loglevel=INFO
```

On Windows, add `--pool=solo` to the Celery command.

Set `REDIS_URL` (default: `redis://localhost:6379/0`), `RUNPOD_API_KEY`, and `HF_TOKEN`. `CELERY_BROKER_URL` and `CELERY_RESULT_BACKEND` can override the Redis URL independently for testing or managed queue services. The worker uploads the YOLO dataset found at `TRAINING_DATASET_DIR` (default: `backend/dataset`), creates private Hugging Face dataset/model repositories, then creates and monitors a RunPod training pod.
