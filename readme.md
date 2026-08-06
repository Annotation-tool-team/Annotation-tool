# Inventory Annotation Tool

<p align="center">
  <img src="frontend/public/og.png" alt="Inventory Annotation Tool" width="880" />
</p>

An end-to-end platform for creating structured object-detection datasets from game inventory screenshots. The product combines a browser-based annotation workspace, a versioned FastAPI contract, JSON export, and an asynchronous model-training pipeline.

## Product overview

Inventory Annotation Tool helps teams move from raw screenshots to training-ready annotations through a single workflow:

1. Create a project and define reusable classes and attributes.
2. Upload inventory screenshots in supported image formats.
3. Draw pixel-accurate bounding boxes and enrich them with metadata.
4. Export the annotated dataset as structured JSON.
5. Queue YOLO training jobs through Celery, Redis, RunPod, and Hugging Face.

## Core capabilities

| Area | Capabilities |
| --- | --- |
| Project management | Project creation, summaries, progress tracking, and status filtering |
| Annotation | Image upload, bounding-box drawing, class assignment, reusable attributes, and annotation CRUD |
| Data integrity | Image-bound validation, project ownership checks, conflict responses, and duplicate-training protection |
| Export | Background JSON export with image dimensions, class metadata, bounding boxes, and attributes |
| Training | Durable Celery jobs, Redis-backed queueing, RunPod orchestration, and private Hugging Face artifacts |
| Operations | Environment-based configuration, automated contract tests, and private frontend deployment |

## Architecture

| Component | Technology | Responsibility |
| --- | --- | --- |
| Frontend | React, TypeScript, Vinext | Annotation workspace and project administration |
| API | FastAPI, Pydantic | Contract validation and application endpoints |
| Persistence | SQLite | Projects, definitions, images, annotations, and job state |
| Queue | Celery, Redis | Reliable asynchronous training execution |
| Training | RunPod, Ultralytics YOLO | GPU-based model training |
| Artifacts | Hugging Face Hub | Private dataset and model storage |
| Hosting | Cloudflare Workers / Sites | Private frontend delivery |

## Repository structure

```text
.
├── annotation-tool-api-v2.yaml   # Canonical OpenAPI contract
├── backend/                      # FastAPI application and training worker
└── frontend/                     # React annotation application
```

Component-specific documentation:

- [Backend guide](backend/README.md)
- [Frontend guide](frontend/README.md)
- [API contract](annotation-tool-api-v2.yaml)

## Local setup

### Prerequisites

- Python 3.11 or newer
- Node.js 22.13 or newer
- pnpm
- Redis for asynchronous training
- RunPod and Hugging Face credentials for real training jobs

### 1. Start the backend

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements-dev.txt
Copy-Item .env.example .env
.\.venv\Scripts\python.exe -m uvicorn app:app --reload --port 8000
```

### 2. Start the frontend

```powershell
cd frontend
Copy-Item .env.example .env.local
pnpm install
pnpm dev
```

| Service | URL |
| --- | --- |
| Frontend | `http://localhost:3000` |
| API | `http://localhost:8000/api/v1` |
| Interactive API documentation | `http://localhost:8000/api/v1/docs` |

## Quality assurance

Run the backend contract and worker tests:

```powershell
cd backend
.\.venv\Scripts\python.exe -m pytest
```

Run the frontend type, lint, rendering, and contract checks:

```powershell
cd frontend
pnpm exec tsc --noEmit
pnpm lint
pnpm test
```

The automated suite covers project and definition management, image upload and filtering, annotation CRUD, export generation, training queue behavior, conflict responses, and the worker lifecycle.

## Configuration and data policy

- Copy the committed `.env.example` files; never commit real credentials.
- Runtime data, uploads, exports, local databases, datasets, and build artifacts are excluded from Git.
- Training datasets must follow the YOLO layout and include a `data.yaml` file.
- `main` is the integrated release branch. New work is developed in feature branches and merged only after review and validation.

## Project status

The integrated application, API contract, export workflow, training orchestration, and automated checks are available on `main`. Production training additionally requires the infrastructure credentials described in the [backend guide](backend/README.md).
