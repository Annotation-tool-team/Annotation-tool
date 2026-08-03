"""Point d'entrée FastAPI : la logique est répartie dans le paquet `api`."""

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from api.config import UPLOAD_DIR
from api.database import init_db
from api.routers import all_routers

app = FastAPI(
    title="Inventory Annotation Tool API",
    version="0.2.0",
    openapi_url="/api/v1/openapi.json",
    docs_url="/api/v1/docs",
)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)
app.mount("/uploads", StaticFiles(directory=UPLOAD_DIR), name="uploads")


@app.on_event("startup")
def startup() -> None:
    init_db()


for router in all_routers:
    app.include_router(router, prefix="/api/v1")
