export type ImageStatus = "unannotated" | "in_progress" | "annotated";
export type TrainingStatus = "queued" | "running" | "completed" | "failed";
export type ExtractionMethod = "ocr" | "recognition";

export interface Project {
  id: string;
  name: string;
  createdAt: string;
}

export interface ProjectSummary extends Project {
  totalImages: number;
  annotatedImages: number;
  unannotatedImages: number;
  latestTraining?: TrainingRun;
}

export interface AnnotationClass {
  id: string;
  projectId: string;
  name: string;
  method: ExtractionMethod;
  color?: string;
}

export interface ProjectAttribute {
  id: string;
  projectId: string;
  name: string;
  values: string[];
}

export interface BBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface AttributeValue {
  attributeId: string;
  value: string;
}

export interface Annotation {
  id: string;
  imageId: string;
  classId: string;
  bbox: BBox;
  attributes: AttributeValue[];
  createdBy?: string;
  createdAt?: string;
}

export interface DatasetImage {
  id: string;
  projectId: string;
  url: string;
  width: number;
  height: number;
  status: ImageStatus;
  annotations?: Annotation[];
}

export interface ImagePage {
  total: number;
  items: DatasetImage[];
}

export interface Job {
  id: string;
  status: TrainingStatus;
}

export interface TrainingRun extends Job {
  projectId: string;
  createdAt: string;
}
