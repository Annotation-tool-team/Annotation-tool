# YOLO dataset template

Copy this folder to `backend/dataset/` (or set `TRAINING_DATASET_DIR`) before launching a training job.

Expected layout:

```text
dataset/
├── data.yaml
├── train/
│   ├── images/
│   └── labels/
└── validation/
    ├── images/
    └── labels/
```

Each label file uses the YOLO format: `class_id x_center y_center width height`, with normalized coordinates.
