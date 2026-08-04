import argparse
from pathlib import Path
import yaml


def parse_args():
    parser = argparse.ArgumentParser(
        description="Generate a YOLO-compatible data.yaml file")
    parser.add_argument("--train", required=True)
    parser.add_argument("--val", required=True)
    parser.add_argument("--output", required=True)
    parser.add_argument("--classes", nargs="*", default=["object"])
    parser.add_argument("--class-count", type=int, default=None)
    return parser.parse_args()


def main():
    args = parse_args()
    output_path = Path(args.output)
    classes = args.classes
    if args.class_count is not None:
        if len(classes) == 1 and classes[0] == "object":
            classes = [f"class_{i}" for i in range(args.class_count)]
        elif len(classes) < args.class_count:
            classes = classes + \
                [f"class_{i}" for i in range(len(classes), args.class_count)]

    data = {
        "path": str(output_path.parent),
        "train": args.train,
        "val": args.val,
        "nc": len(classes),
        "names": classes,
    }
    output_path.write_text(yaml.safe_dump(
        data, sort_keys=False), encoding="utf-8")
    print(f"Created config file at {output_path}")


if __name__ == "__main__":
    main()
