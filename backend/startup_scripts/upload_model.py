import argparse
from huggingface_hub import HfApi


def parse_args():
    parser = argparse.ArgumentParser(
        description="Upload a trained model to Hugging Face Hub")
    parser.add_argument("--repo-id", required=True)
    parser.add_argument("--token", required=True)
    parser.add_argument("--source", required=True)
    parser.add_argument("--path-in-repo", default="best.pt")
    return parser.parse_args()


def main():
    args = parse_args()
    api = HfApi(token=args.token)
    api.create_repo(repo_id=args.repo_id, exist_ok=True)
    api.upload_file(
        path_or_fileobj=args.source,
        path_in_repo=args.path_in_repo,
        repo_id=args.repo_id,
    )


if __name__ == "__main__":
    main()
