export type ImageStatus = "unannotated" | "in_progress" | "annotated";
export type TrainingStatus = "queued" | "running" | "completed" | "failed";
export type ExtractionMethod = "ocr" | "recognition";

export interface Project { id: string; name: string; description: string; createdAt: string; totalImages: number; annotatedImages: number; inProgressImages: number; lastActivity: string; }
export interface AnnotationClass { id: string; projectId: string; name: string; method: ExtractionMethod; color: string; }
export interface ProjectAttribute { id: string; projectId: string; name: string; values: string[]; }
export interface BBox { x: number; y: number; width: number; height: number; }
export interface AttributeValue { attributeId: string; value: string; }
export interface Annotation { id: string; imageId: string; classId: string; bbox: BBox; attributes: AttributeValue[]; createdBy?: string; createdAt?: string; }
export interface DatasetImage { id: string; projectId: string; url: string; width: number; height: number; status: ImageStatus; filename: string; }
export interface TrainingRun { id: string; projectId: string; status: TrainingStatus; createdAt: string; }
