"""Build versioned YOLO detection and classification datasets from annotations."""

from __future__ import annotations

import json
import math
import re
import shutil
from pathlib import Path

from PIL import Image as PillowImage

from ..config import EXPORT_DIR, UPLOAD_DIR
from ..database import db
from ..helpers import now, one

VALID_IMAGE_SUFFIXES = {".jpg", ".jpeg", ".png", ".bmp", ".webp"}


def _slug(value: str) -> str:
    slug = re.sub(r"[^a-z0-9]+", "-", value.lower()).strip("-")
    return slug or "value"


def _split_image_ids(image_ids: list[str]) -> set[str]:
    """Use source-image groups so crops never leak between train and validation."""
    if len(image_ids) < 2:
        return set()
    validation_count = max(1, round(len(image_ids) * 0.2))
    return set(sorted(image_ids)[-validation_count:])


def _prepare_directory(path: Path) -> None:
    if path.exists():
        shutil.rmtree(path)
    path.mkdir(parents=True, exist_ok=True)


def build_project_export(export_id: str, project_id: str) -> Path:
    """Create an immutable-on-success export directory and return its path."""
    output_dir = EXPORT_DIR / export_id
    temporary_dir = EXPORT_DIR / f".{export_id}.tmp"
    _prepare_directory(temporary_dir)

    try:
        with db() as con:
            classes = con.execute(
                "SELECT * FROM classes WHERE project_id = ? ORDER BY name, id", (project_id,)
            ).fetchall()
            attributes = con.execute(
                "SELECT * FROM attributes WHERE project_id = ? ORDER BY name, id", (project_id,)
            ).fetchall()
            images = con.execute(
                "SELECT * FROM images WHERE project_id = ? ORDER BY id", (project_id,)
            ).fetchall()

            if not classes:
                raise ValueError("A project needs at least one class before it can be exported")
            if not images:
                raise ValueError("A project needs at least one image before it can be exported")

            class_index = {row["id"]: index for index, row in enumerate(classes)}
            attribute_by_id = {row["id"]: row for row in attributes}
            validation_ids = _split_image_ids([row["id"] for row in images])

            detection_dir = temporary_dir / "detection"
            for split in ("train", "validation"):
                (detection_dir / split / "images").mkdir(parents=True, exist_ok=True)
                (detection_dir / split / "labels").mkdir(parents=True, exist_ok=True)

            classification_dir = temporary_dir / "classification"
            classifiers: dict[str, dict] = {}
            for attribute_index, attribute in enumerate(attributes):
                attribute_dir = classification_dir / f"{attribute_index}_{_slug(attribute['name'])}"
                values = json.loads(attribute["values_json"])
                value_dirs = {value: f"{index}_{_slug(value)}" for index, value in enumerate(values)}
                for split in ("train", "validation"):
                    for value_dir in value_dirs.values():
                        (attribute_dir / split / value_dir).mkdir(parents=True, exist_ok=True)
                (attribute_dir / "classes.json").write_text(
                    json.dumps({"attributeId": attribute["id"], "attribute": attribute["name"], "classes": values}, indent=2),
                    encoding="utf-8",
                )
                classifiers[attribute["id"]] = {
                    "row": attribute,
                    "directory": attribute_dir,
                    "value_dirs": value_dirs,
                    "counts": {"train": 0, "validation": 0},
                    "class_counts": {"train": {value: 0 for value in values}, "validation": {value: 0 for value in values}},
                }

            flat_annotations = []
            detection_counts = {"train": 0, "validation": 0}
            annotation_count = 0
            for image in images:
                source = UPLOAD_DIR / image["filename"]
                if not source.is_file() or source.suffix.lower() not in VALID_IMAGE_SUFFIXES:
                    raise FileNotFoundError(f"Uploaded source image is missing: {source}")
                split = "validation" if image["id"] in validation_ids else "train"
                target_image = detection_dir / split / "images" / f"{image['id']}{source.suffix.lower()}"
                shutil.copy2(source, target_image)
                label_lines = []
                image_annotations = []
                rows = con.execute(
                    "SELECT a.*, c.name class_name, c.method class_method FROM annotations a "
                    "JOIN classes c ON a.class_id = c.id WHERE a.image_id = ? ORDER BY a.created_at, a.id",
                    (image["id"],),
                ).fetchall()
                with PillowImage.open(source) as source_image:
                    for annotation in rows:
                        box = json.loads(annotation["bbox_json"])
                        x, y, width, height = box["x"], box["y"], box["width"], box["height"]
                        x_center = (x + width / 2) / image["width"]
                        y_center = (y + height / 2) / image["height"]
                        normalized_width = width / image["width"]
                        normalized_height = height / image["height"]
                        label_lines.append(
                            f"{class_index[annotation['class_id']]} {x_center:.6f} {y_center:.6f} {normalized_width:.6f} {normalized_height:.6f}"
                        )
                        raw_attributes = json.loads(annotation["attributes_json"])
                        exported_attributes = []
                        left, top = max(0, math.floor(x)), max(0, math.floor(y))
                        right, bottom = min(image["width"], math.ceil(x + width)), min(image["height"], math.ceil(y + height))
                        for item in raw_attributes:
                            attribute = attribute_by_id.get(item["attributeId"])
                            if not attribute:
                                continue
                            exported_attributes.append({"name": attribute["name"], "value": item["value"]})
                            classifier = classifiers.get(attribute["id"])
                            if classifier and item["value"] in classifier["value_dirs"] and right > left and bottom > top:
                                crop_path = classifier["directory"] / split / classifier["value_dirs"][item["value"]] / f"{image['id']}_{annotation['id']}.jpg"
                                source_image.crop((left, top, right, bottom)).convert("RGB").save(crop_path, "JPEG", quality=95)
                                classifier["counts"][split] += 1
                                classifier["class_counts"][split][item["value"]] += 1
                        image_annotations.append({
                            "class": annotation["class_name"],
                            "method": annotation["class_method"],
                            "bbox": [x, y, width, height],
                            "attributes": exported_attributes,
                        })
                        annotation_count += 1
                        detection_counts[split] += 1
                (detection_dir / split / "labels" / f"{image['id']}.txt").write_text("\n".join(label_lines), encoding="utf-8")
                flat_annotations.append({"image": f"/uploads/{image['filename']}", "width": image["width"], "height": image["height"], "annotations": image_annotations})

            if annotation_count == 0:
                raise ValueError("A project needs at least one annotation before it can be exported")

            (detection_dir / "data.yaml").write_text(
                "\n".join([
                    "path: /workspace/dataset",
                    "train: train/images",
                    "val: validation/images",
                    f"nc: {len(classes)}",
                    "names:",
                    *[f"  - {row['name']}" for row in classes],
                    "",
                ]),
                encoding="utf-8",
            )
            manifest = {
                "exportId": export_id,
                "projectId": project_id,
                "createdAt": now(),
                "detection": {
                    "path": "detection",
                    "classes": [{"id": row["id"], "index": index, "name": row["name"], "method": row["method"]} for index, row in enumerate(classes)],
                    "annotations": detection_counts,
                },
                "classification": [
                    {
                        "attributeId": item["row"]["id"], "attribute": item["row"]["name"], "path": str(item["directory"].relative_to(temporary_dir)).replace("\\", "/"),
                        "classes": json.loads(item["row"]["values_json"]), "crops": item["counts"], "classCounts": item["class_counts"],
                    }
                    for item in classifiers.values()
                ],
            }
            (temporary_dir / "annotations.json").write_text(json.dumps(flat_annotations, indent=2), encoding="utf-8")
            (temporary_dir / "manifest.json").write_text(json.dumps(manifest, indent=2), encoding="utf-8")

        if output_dir.exists():
            shutil.rmtree(output_dir)
        temporary_dir.replace(output_dir)
        return output_dir
    except Exception:
        if temporary_dir.exists():
            shutil.rmtree(temporary_dir)
        raise


def classification_dataset_path(export_id: str, attribute_id: str) -> Path:
    """Resolve an attribute dataset from an export manifest without trusting user paths."""
    export_dir = (EXPORT_DIR / export_id).resolve()
    manifest_path = export_dir / "manifest.json"
    if not manifest_path.is_file():
        raise FileNotFoundError(f"Export manifest not found: {manifest_path}")
    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    entry = next((item for item in manifest.get("classification", []) if item["attributeId"] == attribute_id), None)
    if not entry:
        raise ValueError(f"Attribute {attribute_id} has no classification dataset in export {export_id}")
    path = (export_dir / entry["path"]).resolve()
    if export_dir not in path.parents or not (path / "train").is_dir() or not (path / "validation").is_dir():
        raise ValueError(f"Classification dataset is invalid for attribute {attribute_id}")
    return path
