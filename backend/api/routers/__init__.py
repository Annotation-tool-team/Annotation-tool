from .annotations import router as annotations_router
from .images import router as images_router
from .jobs import router as jobs_router
from .projects import router as projects_router

all_routers = (projects_router, images_router, annotations_router, jobs_router)
