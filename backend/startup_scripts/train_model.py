import argparse
from pathlib import Path
from ultralytics import YOLO
from ultralytics.engine.model import Model


def parse_args():
    parser = argparse.ArgumentParser(description="Train a YOLO model")
    parser.add_argument("--weights", default="yolo26n.pt")
    parser.add_argument("--data", default="/workspace/dataset/data.yaml")
    parser.add_argument("--epochs", type=int, default=300)
    parser.add_argument("--imgsz", type=int, default=640)
    parser.add_argument("--patience", type=int, default=10)
    parser.add_argument("--project", default="/workspace/runs")
    parser.add_argument("--name", default="runpod-test2")
    return parser.parse_args()


def main():
    args = parse_args()
    weights_path = Path(args.weights)

    if weights_path.exists():
        print(f"Using existing weights file: {weights_path}")
    else:
        print(f"Weights file not found locally: {weights_path}")
        print("Downloading YOLO weights from Ultralytics...")
        try:
            from ultralytics.utils.downloads import safe_download
            safe_download(
                f"https://github.com/ultralytics/assets/releases/download/v8.3.0/{args.weights}")
        except Exception as exc:
            raise SystemExit(
                f"Unable to download model weights: {args.weights}. {exc}") from exc

        if not weights_path.exists():
            raise SystemExit(
                f"Weights file still missing after download attempt: {args.weights}")

    try:
        model = YOLO(str(weights_path))
    except FileNotFoundError as exc:
        raise SystemExit(
            f"Unable to load model weights: {args.weights}. {exc}") from exc

    model.train(
        data=args.data,
        epochs=args.epochs,
        imgsz=args.imgsz,
        patience=args.patience,
        project=args.project,
        name=args.name,
    )


if __name__ == "__main__":
    main()
