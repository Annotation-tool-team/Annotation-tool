from huggingface_hub import HfApi
import os
import load_dotenv

load_dotenv.load_dotenv()

api = HfApi(token=os.environ.get("HF_TOKEN"))

repo_url = api.create_repo(
    repo_id="runpod-test1",
    repo_type="dataset",   # "model", "dataset" ou "space"
    private=True,
    exist_ok=True
)

api.upload_file(
    path_or_fileobj="C:\\Users\\MAROUF\\Desktop\\EYA\\ValoLayout\\ValoLayout.zip",
    path_in_repo="train.zip",
    repo_id="Ma-rouf/runpod-test1",
    repo_type="dataset"
)

print(repo_url)
