# Inventory Annotation Tool

An end-to-end annotation workspace for game inventory screenshots. The repository contains a FastAPI backend, a responsive annotation frontend, JSON export, and a Celery/RunPod training pipeline.

## Repository structure

- `backend/` — FastAPI, SQLite, uploads, exports, Celery worker, and RunPod/Hugging Face integration
- `frontend/` — Vinext/React application and Cloudflare Sites deployment configuration
- `annotation-tool-api-v2.yaml` — canonical API contract

## Local development

Start the API:

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements-dev.txt
.\.venv\Scripts\python.exe -m uvicorn app:app --reload --port 8000
```

Start the frontend in another terminal:

```powershell
cd frontend
Copy-Item .env.example .env.local
pnpm install
pnpm dev
```

The frontend runs at `http://localhost:3000`. API documentation is available at `http://localhost:8000/api/v1/docs`.

## Validation

```powershell
cd backend
.\.venv\Scripts\python.exe -m pytest

cd ..\frontend
pnpm exec tsc --noEmit
pnpm lint
pnpm test
```

Backend contract tests cover projects, classes, attributes, image upload and filtering, annotation CRUD, export, training queue behavior, conflict responses, and the worker lifecycle.

## Training

Copy `backend/.env.example` to `backend/.env`, provide the RunPod and Hugging Face credentials, start Redis, and run the Celery worker described in `backend/README.md`. Training datasets are intentionally excluded from Git; set `TRAINING_DATASET_DIR` to a local YOLO dataset containing `data.yaml`.

`main` is the integrated release branch. New work should be developed in feature branches and merged only after the backend and frontend checks pass.
