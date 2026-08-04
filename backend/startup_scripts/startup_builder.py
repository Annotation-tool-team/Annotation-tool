from pathlib import Path
from textwrap import dedent


def build_startup_script(config: dict) -> str:
    """Build the bash startup script for the RunPod container."""
    startup_scripts_dir = Path(__file__).resolve().parent

    helper_files = {
        "download_dataset.py": startup_scripts_dir / "download_dataset.py",
        "prepare_dataset.py": startup_scripts_dir / "prepare_dataset.py",
        "generate_yaml.py": startup_scripts_dir / "generate_yaml.py",
        "train_model.py": startup_scripts_dir / "train_model.py",
        "upload_model.py": startup_scripts_dir / "upload_model.py",
    }

    helper_sections = []
    for filename, path in helper_files.items():
        content = path.read_text(encoding="utf-8").rstrip()
        helper_sections.append(
            f"cat > /workspace/scripts/{filename} <<'PY'\n{content}\nPY"
        )

    helper_block = "\n\n".join(helper_sections)

    return dedent(
        f"""\
        #!/bin/bash
        set -euxo pipefail

        pip install --upgrade ultralytics huggingface_hub

        mkdir -p /workspace/scripts
        cd /workspace

        {helper_block}

        python3 /workspace/scripts/download_dataset.py \
          --repo-id "{config['hf_dataset_repo']}" \
          --filename "{config['dataset_filename']}" \
          --token "$HF_TOKEN" \
          --local-dir /workspace/dataset

        python3 /workspace/scripts/prepare_dataset.py \
          --archive /workspace/dataset/{config['dataset_filename']} \
          --extract-dir /workspace/dataset/extracted \
          --train-val-split 0.9 \
          --output-dir /workspace/dataset

        python3 /workspace/scripts/generate_yaml.py \
          --train /workspace/dataset/train \
          --val /workspace/dataset/val \
          --output /workspace/dataset/data.yaml \
          --class-count 4 \
          --classes class_0 class_1 class_2 class_3

        python3 /workspace/scripts/train_model.py \
          --weights yolo26n.pt \
          --data /workspace/dataset/data.yaml \
          --epochs 300 \
          --imgsz 640 \
          --patience 10 \
          --project /workspace/runs \
          --name "{config['model_name']}"

        python3 /workspace/scripts/upload_model.py \
          --repo-id "{config['hf_repo_id']}" \
          --token "$HF_TOKEN" \
          --source /workspace/runs/{config['model_name']}/weights/best.pt \
          --path-in-repo best.pt

        curl --request POST \\
             --url "https://rest.runpod.io/v1/pods/$RUNPOD_POD_ID/stop" \\
             --header 'Authorization: Bearer {config['runpod_api_key']}'
        """
    ).strip() + "\n"
