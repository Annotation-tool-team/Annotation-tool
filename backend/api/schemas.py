from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator


class APIModel(BaseModel):
    model_config = ConfigDict(populate_by_name=True, populate_by_alias=True)


class ProjectCreate(APIModel):
    name: str = Field(min_length=1, max_length=255)


class Project(ProjectCreate):
    id: str
    created_at: str = Field(serialization_alias="createdAt")


Method = Literal["ocr", "recognition"]
ImageStatus = Literal["unannotated", "in_progress", "annotated"]
JobStatus = Literal["queued", "running", "completed", "failed"]


class ClassCreate(APIModel):
    name: str = Field(min_length=1, max_length=255)
    method: Method


class Class(ClassCreate):
    id: str
    project_id: str = Field(serialization_alias="projectId")


class AttributeCreate(APIModel):
    name: str = Field(min_length=1, max_length=255)
    values: list[str] = Field(min_length=1)

    @field_validator("values")
    @classmethod
    def validate_values(cls, values: list[str]) -> list[str]:
        if any(not value.strip() for value in values) or len(set(values)) != len(values):
            raise ValueError("values must be non-empty and unique")
        return values


class Attribute(AttributeCreate):
    id: str
    project_id: str = Field(alias="projectId", serialization_alias="projectId")


class BBox(APIModel):
    x: float = Field(ge=0)
    y: float = Field(ge=0)
    width: float = Field(gt=0)
    height: float = Field(gt=0)


class AttributeValue(APIModel):
    attribute_id: str = Field(
        alias="attributeId", serialization_alias="attributeId")
    value: str


class AnnotationCreate(APIModel):
    class_id: str = Field(alias="classId", serialization_alias="classId")
    bbox: BBox
    attributes: list[AttributeValue] = Field(default_factory=list)


class Annotation(AnnotationCreate):
    id: str
    image_id: str = Field(alias="imageId", serialization_alias="imageId")
    created_by: str = Field(alias="createdBy", serialization_alias="createdBy")
    created_at: str = Field(alias="createdAt", serialization_alias="createdAt")


class Image(APIModel):
    id: str
    project_id: str = Field(alias="projectId", serialization_alias="projectId")
    url: str
    width: int
    height: int
    status: ImageStatus


class ImagePage(APIModel):
    total: int
    items: list[Image]


class ImageWithAnnotations(Image):
    annotations: list[Annotation]


class Job(APIModel):
    id: str
    status: JobStatus


class TrainingRun(Job):
    project_id: str = Field(alias="projectId", serialization_alias="projectId")
    created_at: str = Field(alias="createdAt", serialization_alias="createdAt")
    export_id: str | None = Field(default=None, alias="exportId", serialization_alias="exportId")
    attribute_id: str | None = Field(default=None, alias="attributeId", serialization_alias="attributeId")
    training_type: Literal["detection", "classification"] = Field(alias="trainingType", serialization_alias="trainingType")
    error: str | None = None
