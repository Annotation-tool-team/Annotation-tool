import shutil
from pathlib import Path

from fastapi import APIRouter, File, HTTPException, Query, UploadFile
from PIL import Image as PillowImage

from ..config import UPLOAD_DIR
from ..database import db
from ..helpers import annotation_out, image_out, one, uid
from ..schemas import Image, ImagePage, ImageStatus, ImageWithAnnotations

router = APIRouter(tags=["images"])


@router.get("/projects/{project_id}/images", response_model=ImagePage)
def list_images(project_id: str, status: ImageStatus | None = None, page: int = Query(1, ge=1), page_size: int = Query(50, alias="pageSize", ge=1, le=200)):
    with db() as con:
        one(con, "SELECT * FROM projects WHERE id = ?", (project_id,), "Project")
        items = [image_out(con, r) for r in con.execute("SELECT * FROM images WHERE project_id = ? ORDER BY rowid DESC", (project_id,))]
        if status:
            items = [item for item in items if item.status == status]
        return ImagePage(total=len(items), items=items[(page - 1) * page_size:page * page_size])


@router.post("/projects/{project_id}/images", response_model=list[Image], status_code=201)
def upload_images(project_id: str, files: list[UploadFile] = File(...)):
    created = []
    with db() as con:
        one(con, "SELECT * FROM projects WHERE id = ?", (project_id,), "Project")
        for file in files:
            image_id = uid()
            suffix = Path(file.filename or "").suffix.lower()
            if suffix not in {".png", ".jpg", ".jpeg", ".webp", ".bmp"}:
                raise HTTPException(422, f"Unsupported image type: {file.filename}")
            filename, destination = f"{image_id}{suffix}", UPLOAD_DIR / f"{image_id}{suffix}"
            with destination.open("wb") as output:
                shutil.copyfileobj(file.file, output)
            try:
                with PillowImage.open(destination) as source:
                    width, height = source.size
            except Exception:
                destination.unlink(missing_ok=True)
                raise HTTPException(422, f"Invalid image file: {file.filename}")
            con.execute("INSERT INTO images VALUES (?, ?, ?, ?, ?)", (image_id, project_id, filename, width, height))
            created.append(Image(id=image_id, project_id=project_id, url=f"/uploads/{filename}", width=width, height=height, status="unannotated"))
    return created


@router.get("/images/{image_id}", response_model=ImageWithAnnotations)
def get_image(image_id: str):
    with db() as con:
        row = one(con, "SELECT * FROM images WHERE id = ?", (image_id,), "Image")
        annotations = [annotation_out(a) for a in con.execute("SELECT * FROM annotations WHERE image_id = ? ORDER BY created_at", (image_id,))]
        return ImageWithAnnotations(**image_out(con, row).model_dump(), annotations=annotations)


@router.delete("/images/{image_id}", status_code=204)
def delete_image(image_id: str):
    with db() as con:
        row = one(con, "SELECT * FROM images WHERE id = ?", (image_id,), "Image")
        con.execute("DELETE FROM images WHERE id = ?", (image_id,))
        (UPLOAD_DIR / row["filename"]).unlink(missing_ok=True)
