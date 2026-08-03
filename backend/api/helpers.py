import json
import sqlite3
import uuid
from datetime import datetime, timezone

from fastapi import HTTPException

from .schemas import Annotation, AnnotationCreate, Image


def now() -> str:
    return datetime.now(timezone.utc).isoformat()


def uid() -> str:
    return str(uuid.uuid4())


def one(con: sqlite3.Connection, query: str, args: tuple, entity: str) -> sqlite3.Row:
    row = con.execute(query, args).fetchone()
    if not row:
        raise HTTPException(404, f"{entity} not found")
    return row


def image_out(con: sqlite3.Connection, row: sqlite3.Row) -> Image:
    count = con.execute("SELECT COUNT(*) FROM annotations WHERE image_id = ?", (row["id"],)).fetchone()[0]
    return Image(id=row["id"], project_id=row["project_id"], url=f"/uploads/{row['filename']}", width=row["width"], height=row["height"], status="annotated" if count else "unannotated")


def annotation_out(row: sqlite3.Row) -> Annotation:
    return Annotation(id=row["id"], image_id=row["image_id"], class_id=row["class_id"], bbox=json.loads(row["bbox_json"]), attributes=json.loads(row["attributes_json"]), created_by=row["created_by"], created_at=row["created_at"])


def validate_annotation(con: sqlite3.Connection, image: sqlite3.Row, payload: AnnotationCreate) -> None:
    klass = one(con, "SELECT * FROM classes WHERE id = ?", (payload.class_id,), "Class")
    if klass["project_id"] != image["project_id"]:
        raise HTTPException(422, "classId must belong to the image project")
    if payload.bbox.x + payload.bbox.width > image["width"] or payload.bbox.y + payload.bbox.height > image["height"]:
        raise HTTPException(422, "bbox must stay inside image bounds")
    used = set()
    for item in payload.attributes:
        if item.attribute_id in used:
            raise HTTPException(422, "an attribute can only be used once")
        used.add(item.attribute_id)
        attribute = one(con, "SELECT * FROM attributes WHERE id = ?", (item.attribute_id,), "Attribute")
        if attribute["project_id"] != image["project_id"]:
            raise HTTPException(422, "attributeId must belong to the image project")
        if item.value not in json.loads(attribute["values_json"]):
            raise HTTPException(422, "attribute value is not allowed")
