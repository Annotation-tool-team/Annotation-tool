import argparse
from huggingface_hub import hf_hub_download


def parse_args():
    parser = argparse.ArgumentParser(
        description="Download a dataset from Hugging Face Hub")
    parser.add_argument("--repo-id", required=True)
    parser.add_argument("--filename", default="train.zip")
    parser.add_argument("--token", required=True)
    parser.add_argument("--local-dir", default="/workspace/dataset")
    return parser.parse_args()


def main():
    args = parse_args()
    downloaded_file = hf_hub_download(
        repo_id=args.repo_id,
        repo_type="dataset",
        filename=args.filename,
        local_dir=args.local_dir,
        token=args.token,
    )
    print(f"Downloaded dataset archive to {downloaded_file}")


if __name__ == "__main__":
    main()
