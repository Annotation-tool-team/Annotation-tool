import type {
  Annotation,
  AnnotationClass,
  DatasetImage,
  ProjectAttribute,
  ProjectSummary,
  TrainingRun,
} from "./types";

export const mockProjects: ProjectSummary[] = [
  { id: "valorant-inventory", name: "Valorant Envanteri", createdAt: "2026-07-21T09:15:00Z", totalImages: 8, annotatedImages: 4, unannotatedImages: 4 },
  { id: "cs2-loadout", name: "CS2 Loadout", createdAt: "2026-07-28T14:30:00Z", totalImages: 5, annotatedImages: 2, unannotatedImages: 3 },
  { id: "apex-badges", name: "Apex Rozetleri", createdAt: "2026-08-01T11:00:00Z", totalImages: 0, annotatedImages: 0, unannotatedImages: 0 },
];

export const mockClasses: AnnotationClass[] = [
  { id: "cls-title", projectId: "valorant-inventory", name: "Title", method: "ocr", color: "#c8ff33" },
  { id: "cls-ownership", projectId: "valorant-inventory", name: "Ownership", method: "recognition", color: "#5ce1e6" },
  { id: "cls-level", projectId: "valorant-inventory", name: "Level", method: "ocr", color: "#ff9b67" },
  { id: "cls-variant", projectId: "valorant-inventory", name: "Variant", method: "recognition", color: "#a996ff" },
];

export const mockAttributes: ProjectAttribute[] = [
  { id: "attr-availability", projectId: "valorant-inventory", name: "Availability", values: ["available", "owned"] },
  { id: "attr-quality", projectId: "valorant-inventory", name: "Quality", values: ["standard", "premium", "exclusive"] },
];

export const mockImages: DatasetImage[] = Array.from({ length: 8 }, (_, index) => ({
  id: `img-${index + 1}`,
  projectId: "valorant-inventory",
  url: "",
  width: 1600,
  height: 900,
  status: index < 4 ? "annotated" : "unannotated",
}));

export const mockAnnotations: Annotation[] = [
  { id: "ann-1", imageId: "img-1", classId: "cls-title", bbox: { x: 80, y: 45, width: 384, height: 72 }, attributes: [] },
  { id: "ann-2", imageId: "img-1", classId: "cls-ownership", bbox: { x: 80, y: 198, width: 336, height: 288 }, attributes: [{ attributeId: "attr-availability", value: "owned" }] },
  { id: "ann-3", imageId: "img-1", classId: "cls-variant", bbox: { x: 448, y: 198, width: 336, height: 288 }, attributes: [{ attributeId: "attr-quality", value: "premium" }] },
];

export const mockTrainings: TrainingRun[] = [
  { id: "tr-092", projectId: "valorant-inventory", status: "completed", createdAt: "2026-07-31T16:45:00Z" },
];
