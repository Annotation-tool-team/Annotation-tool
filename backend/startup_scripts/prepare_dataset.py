import argparse
import os
import random
import shutil
import sys
import zipfile
from pathlib import Path


def sanitize_label_file(label_path: Path, max_class_id: int):
    if not label_path.exists():
        return False

    lines = label_path.read_text(encoding="utf-8").strip().splitlines()
    cleaned_lines = []
    changed = False

    for line in lines:
        if not line.strip():
            continue
        parts = line.strip().split()
        if len(parts) < 5:
            continue
        try:
            class_id = int(float(parts[0]))
        except ValueError:
            continue

        if class_id < 0:
            class_id = 0
            changed = True
        elif class_id > max_class_id:
            class_id = max_class_id
            changed = True

        parts[0] = str(class_id)
        cleaned_lines.append(" ".join(parts))

    if cleaned_lines:
        label_path.write_text("\n".join(cleaned_lines) + "\n", encoding="utf-8")
    else:
        label_path.write_text("", encoding="utf-8")

    return changed


def parse_args():
    parser = argparse.ArgumentParser(
        description="Unzip the dataset archive and prepare train/val split")
    parser.add_argument("--archive", default="/workspace/dataset/train.zip")
    parser.add_argument(
        "--extract-dir", default="/workspace/dataset/extracted")
    parser.add_argument("--train-val-split", type=float, default=0.9)
    parser.add_argument("--output-dir", default="/workspace/dataset")
    return parser.parse_args()


def ensure_dataset_structure(extract_dir: Path):
    if not extract_dir.exists():
        raise FileNotFoundError(f"Dataset directory not found: {extract_dir}")

    images_dir = extract_dir / "images"
    labels_dir = extract_dir / "labels"
    if not images_dir.exists() or not labels_dir.exists():
        raise FileNotFoundError(
            "Expected images/ and labels/ folders inside the archive")


def split_dataset(images_dir: Path, labels_dir: Path, output_dir: Path, train_val_split: float):
    if not 0.01 <= train_val_split <= 0.99:
        raise ValueError("train_val_split must be between 0.01 and 0.99")

    image_files = sorted(
        [p for p in images_dir.rglob(
            "*") if p.is_file() and p.suffix.lower() in {".jpg", ".jpeg", ".png", ".bmp", ".webp"}]
    )
    if not image_files:
        raise FileNotFoundError("No supported image files found")

    random.shuffle(image_files)
    train_num = int(len(image_files) * train_val_split)
    val_num = len(image_files) - train_num

    train_dir = output_dir / "train"
    val_dir = output_dir / "val"
    train_img_dir = train_dir / "images"
    train_label_dir = train_dir / "labels"
    val_img_dir = val_dir / "images"
    val_label_dir = val_dir / "labels"

    for folder in [train_img_dir, train_label_dir, val_img_dir, val_label_dir]:
        folder.mkdir(parents=True, exist_ok=True)

    for idx, image_path in enumerate(image_files):
        rel_path = image_path.relative_to(images_dir)
        base_name = image_path.stem
        label_path = labels_dir / rel_path.with_suffix(".txt")

        if idx < train_num:
            target_image_dir = train_img_dir
            target_label_dir = train_label_dir
        else:
            target_image_dir = val_img_dir
            target_label_dir = val_label_dir

        target_image_path = target_image_dir / rel_path.name
        target_image_dir.mkdir(parents=True, exist_ok=True)
        shutil.copy2(image_path, target_image_path)

        if label_path.exists():
            target_label_path = target_label_dir / f"{base_name}.txt"
            target_label_dir.mkdir(parents=True, exist_ok=True)
            shutil.copy2(label_path, target_label_path)
            sanitize_label_file(target_label_path, max_class_id=0)

    return train_dir, val_dir


def main():
    args = parse_args()
    archive_path = Path(args.archive)
    extract_dir = Path(args.extract_dir)
    output_dir = Path(args.output_dir)

    if not archive_path.exists():
        raise FileNotFoundError(f"Archive not found: {archive_path}")

    output_dir.mkdir(parents=True, exist_ok=True)
    if extract_dir.exists():
        shutil.rmtree(extract_dir)
    extract_dir.mkdir(parents=True, exist_ok=True)

    with zipfile.ZipFile(archive_path, "r") as zf:
        zf.extractall(extract_dir)

    ensure_dataset_structure(extract_dir)
    split_dataset(
        extract_dir / "images",
        extract_dir / "labels",
        output_dir,
        args.train_val_split,
    )
    print(f"Prepared dataset in {output_dir}")


if __name__ == "__main__":
    main()
