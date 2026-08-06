# Inventory Annotation API

The backend provides the validated application contract, local persistence, file handling, export generation, and asynchronous training orchestration for Inventory Annotation Tool.

## Responsibilities

- Manage projects, annotation classes, and reusable attributes.
- Accept and validate PNG, JPG, JPEG, WEBP, and BMP uploads.
- Store pixel-based bounding boxes and annotation metadata.
- Prevent cross-project references and destructive definition conflicts.
- Generate structured JSON exports in the background.
- Queue and monitor Celery training jobs.
- Upload datasets to Hugging Face and orchestrate RunPod GPU training.

## Technology

| Layer | Technology |
| --- | --- |
| HTTP API | FastAPI, Pydantic |
| Database | SQLite |
| Image inspection | Pillow |
| Task queue | Celery, Redis |
| Training provider | RunPod |
| Artifact storage | Hugging Face Hub |
| Test suite | Pytest, HTTPX |

## Setup

From the `backend` directory:

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements-dev.txt
Copy-Item .env.example .env
```

Start the API:

```powershell
.\.venv\Scripts\python.exe -m uvicorn app:app --reload --port 8000
```

| Resource | URL |
| --- | --- |
| API base | `http://localhost:8000/api/v1` |
| Swagger UI | `http://localhost:8000/api/v1/docs` |
| OpenAPI document | `http://localhost:8000/api/v1/openapi.json` |

## Environment variables

| Variable | Required | Default | Purpose |
| --- | --- | --- | --- |
| `REDIS_URL` | For training | `redis://localhost:6379/0` | Shared Celery broker and result backend |
| `CELERY_BROKER_URL` | No | `REDIS_URL` | Optional independent broker override |
| `CELERY_RESULT_BACKEND` | No | `REDIS_URL` | Optional independent result-backend override |
| `RUNPOD_API_KEY` | For training | — | Creates and manages RunPod pods |
| `HF_TOKEN` | For training | — | Creates private dataset and model repositories |
| `HF_REPO_OWNER` | No | Authenticated user | Overrides the Hugging Face repository owner |
| `TRAINING_DATASET_DIR` | For training | `backend/dataset` | Local YOLO dataset containing `data.yaml` |

Real values belong in `.env`, which is excluded from Git.

## API surface

| Resource | Operations |
| --- | --- |
| Projects | List, create, and retrieve |
| Classes | List, create, update, and delete |
| Attributes | List, create, update, and delete |
| Images | Upload, paginate, filter, retrieve, and delete |
| Annotations | List, create, update, and delete |
| Export | Queue a project JSON export |
| Training | Queue, list, and retrieve training runs |

The canonical contract is maintained in [`../annotation-tool-api-v2.yaml`](../annotation-tool-api-v2.yaml).

## Persistence

SQLite records, uploaded images, and generated exports are stored under `backend/data/`. The database schema is initialized automatically at application startup and includes a lightweight migration for training pod tracking.

These runtime files are intentionally ignored by Git:

- `data/`
- `dataset/`
- `.env`
- Python caches and Celery schedule files

## Training worker

Start Redis, then launch the worker from `backend`:

```powershell
docker run --rm -p 6379:6379 redis:7-alpine
.\.venv\Scripts\celery.exe -A api.celery_app.celery_app worker --loglevel=INFO
```

On Windows, add `--pool=solo` to the Celery command.

The worker uploads the configured YOLO dataset to a private Hugging Face dataset repository, starts a RunPod training pod, monitors completion, uploads `best.pt` to a private model repository, and terminates the pod. Pod identifiers are persisted so a redelivered task resumes monitoring instead of creating a duplicate GPU workload.

If the queue is unavailable, the API returns `503` and records the job as failed. A second active training request for the same project returns `409`.

## Validation

```powershell
.\.venv\Scripts\python.exe -m pytest
```

The suite verifies the complete API contract and the training worker lifecycle without contacting paid external services.

## Package structure

```text
backend/
├── api/
│   ├── routers/       # HTTP endpoints
│   ├── services/      # RunPod and Hugging Face orchestration
│   ├── tasks/         # Celery tasks
│   ├── database.py    # SQLite initialization and connection scope
│   └── schemas.py     # Pydantic request and response models
├── tests/             # Contract and worker tests
├── app.py             # FastAPI application entry point
└── requirements*.txt  # Runtime and development dependencies
```
