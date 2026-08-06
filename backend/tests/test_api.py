from io import BytesIO
from unittest.mock import patch

import pytest
from fastapi.testclient import TestClient
from PIL import Image as PillowImage

from api import database
from api.routers import images as images_router
from api.routers import jobs as jobs_router
from api.tasks import training as training_tasks
from app import app


@pytest.fixture
def api_client(tmp_path, monkeypatch):
    upload_dir = tmp_path / "uploads"
    export_dir = tmp_path / "exports"
    upload_dir.mkdir()
    export_dir.mkdir()

    monkeypatch.setattr(database, "DB_PATH", tmp_path / "annotation_tool.db")
    monkeypatch.setattr(images_router, "UPLOAD_DIR", upload_dir)
    monkeypatch.setattr(jobs_router, "EXPORT_DIR", export_dir)

    with TestClient(app) as client:
        yield client, export_dir


def png_bytes(width=320, height=180):
    output = BytesIO()
    PillowImage.new("RGB", (width, height), "#182032").save(output, "PNG")
    return output.getvalue()


def test_complete_api_contract(api_client):
    client, export_dir = api_client
    api = "/api/v1"

    project_response = client.post(f"{api}/projects", json={"name": "Contract test"})
    assert project_response.status_code == 201
    project = project_response.json()
    assert project["name"] == "Contract test"
    assert "createdAt" in project
    project_id = project["id"]
    assert client.get(f"{api}/projects/{project_id}").status_code == 200
    assert any(item["id"] == project_id for item in client.get(f"{api}/projects").json())

    class_response = client.post(
        f"{api}/projects/{project_id}/classes",
        json={"name": "Serial number", "method": "ocr"},
    )
    assert class_response.status_code == 201
    annotation_class = class_response.json()
    class_id = annotation_class["id"]
    assert annotation_class["projectId"] == project_id
    assert client.patch(
        f"{api}/classes/{class_id}",
        json={"name": "Serial", "method": "ocr"},
    ).json()["name"] == "Serial"
    assert len(client.get(f"{api}/projects/{project_id}/classes").json()) == 1

    attribute_response = client.post(
        f"{api}/projects/{project_id}/attributes",
        json={"name": "Condition", "values": ["New", "Used"]},
    )
    assert attribute_response.status_code == 201
    attribute = attribute_response.json()
    attribute_id = attribute["id"]
    assert attribute["projectId"] == project_id
    assert client.patch(
        f"{api}/attributes/{attribute_id}",
        json={"name": "Condition", "values": ["New", "Used", "Damaged"]},
    ).json()["values"][-1] == "Damaged"
    assert len(client.get(f"{api}/projects/{project_id}/attributes").json()) == 1

    image_response = client.post(
        f"{api}/projects/{project_id}/images",
        files=[("files", ("inventory.png", png_bytes(), "image/png"))],
    )
    assert image_response.status_code == 201
    image = image_response.json()[0]
    image_id = image["id"]
    assert (image["width"], image["height"], image["status"]) == (320, 180, "unannotated")
    assert client.post(
        f"{api}/projects/{project_id}/images",
        files=[("files", ("inventory.txt", png_bytes(), "text/plain"))],
    ).status_code == 422

    annotation_payload = {
        "classId": class_id,
        "bbox": {"x": 10, "y": 12, "width": 100, "height": 80},
        "attributes": [{"attributeId": attribute_id, "value": "New"}],
    }
    annotation_response = client.post(
        f"{api}/images/{image_id}/annotations",
        json=annotation_payload,
    )
    assert annotation_response.status_code == 201
    annotation = annotation_response.json()
    annotation_id = annotation["id"]
    assert annotation["classId"] == class_id
    assert annotation["attributes"][0]["attributeId"] == attribute_id

    image_detail = client.get(f"{api}/images/{image_id}")
    assert image_detail.status_code == 200
    assert image_detail.json()["annotations"][0]["id"] == annotation_id
    assert client.get(f"{api}/images/{image_id}/annotations").json()[0]["id"] == annotation_id
    annotated_page = client.get(
        f"{api}/projects/{project_id}/images",
        params={"page": 1, "pageSize": 50, "status": "annotated"},
    ).json()
    assert annotated_page["total"] == 1

    annotation_payload["bbox"]["x"] = 20
    updated_annotation = client.patch(
        f"{api}/annotations/{annotation_id}",
        json=annotation_payload,
    )
    assert updated_annotation.status_code == 200
    assert updated_annotation.json()["bbox"]["x"] == 20
    assert client.delete(f"{api}/classes/{class_id}").status_code == 409
    assert client.delete(f"{api}/attributes/{attribute_id}").status_code == 409

    export_response = client.post(f"{api}/projects/{project_id}/export")
    assert export_response.status_code == 202
    export_job = export_response.json()
    exported = export_dir / f"{export_job['id']}.json"
    assert exported.is_file()
    assert '"class": "Serial"' in exported.read_text(encoding="utf-8")

    with patch.object(jobs_router.run_training, "apply_async") as enqueue:
        training_response = client.post(f"{api}/projects/{project_id}/trainings")
    assert training_response.status_code == 202
    training = training_response.json()
    enqueue.assert_called_once_with(args=[training["id"]], task_id=training["id"])
    assert client.get(f"{api}/trainings/{training['id']}").json()["projectId"] == project_id
    assert client.get(f"{api}/projects/{project_id}/trainings").json()[0]["id"] == training["id"]
    with patch.object(jobs_router.run_training, "apply_async"):
        assert client.post(f"{api}/projects/{project_id}/trainings").status_code == 409

    with database.db() as connection:
        connection.execute("UPDATE jobs SET status = 'completed' WHERE id = ?", (training["id"],))
    with patch.object(jobs_router.run_training, "apply_async", side_effect=RuntimeError("offline")):
        unavailable = client.post(f"{api}/projects/{project_id}/trainings")
    assert unavailable.status_code == 503
    assert unavailable.json()["detail"] == "Training queue is unavailable"

    assert client.delete(f"{api}/annotations/{annotation_id}").status_code == 204
    assert client.get(f"{api}/images/{image_id}").json()["status"] == "unannotated"
    assert client.delete(f"{api}/classes/{class_id}").status_code == 204
    assert client.delete(f"{api}/attributes/{attribute_id}").status_code == 204
    assert client.delete(f"{api}/images/{image_id}").status_code == 204
    assert client.get(f"{api}/images/{image_id}").status_code == 404


def test_training_worker_lifecycle(api_client):
    client, _ = api_client
    project = client.post("/api/v1/projects", json={"name": "Worker test"}).json()
    training_id = "training-worker-test"
    with database.db() as connection:
        connection.execute(
            "INSERT INTO jobs (id, project_id, kind, status, created_at) VALUES (?, ?, ?, ?, ?)",
            (training_id, project["id"], "training", "queued", "2026-08-06T00:00:00Z"),
        )

    class FakeProvider:
        model_repo = "team/test-model"

        def __init__(self):
            self.uploaded = False
            self.waited_for = None
            self.terminated = None

        def upload_dataset(self):
            self.uploaded = True

        def create_pod(self):
            return "pod-test-1"

        def wait_for_completion(self, pod_id):
            self.waited_for = pod_id

        def terminate_pod(self, pod_id):
            self.terminated = pod_id

    provider = FakeProvider()
    with (
        patch.object(training_tasks.RunPodSettings, "from_environment", return_value=object()),
        patch.object(training_tasks, "RunPodTraining", return_value=provider),
    ):
        result = training_tasks.run_training.run(training_id)

    assert result == {
        "training_id": training_id,
        "model_repo": "team/test-model",
        "pod_id": "pod-test-1",
    }
    assert provider.uploaded is True
    assert provider.waited_for == "pod-test-1"
    assert provider.terminated == "pod-test-1"
    with database.db() as connection:
        training = connection.execute("SELECT status, pod_id FROM jobs WHERE id = ?", (training_id,)).fetchone()
    assert training["status"] == "completed"
    assert training["pod_id"] == "pod-test-1"
