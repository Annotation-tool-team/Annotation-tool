import type { Annotation, AnnotationClass, DatasetImage, Project, ProjectAttribute, TrainingRun } from "./types";

export const mockProjects: Project[] = [
  { id: "valorant-inventory", name: "Valorant Envanteri", description: "Silah kaplamaları, sahiplik durumu ve varyant verileri.", createdAt: "2026-07-21T09:15:00Z", totalImages: 248, annotatedImages: 176, inProgressImages: 12, lastActivity: "8 dk önce" },
  { id: "cs2-loadout", name: "CS2 Loadout", description: "Loadout ekranları ve envanter nesne bölgeleri.", createdAt: "2026-07-28T14:30:00Z", totalImages: 96, annotatedImages: 31, inProgressImages: 8, lastActivity: "2 saat önce" },
  { id: "apex-badges", name: "Apex Rozetleri", description: "Oyuncu kartlarındaki rozet ve seviye alanları.", createdAt: "2026-08-01T11:00:00Z", totalImages: 64, annotatedImages: 0, inProgressImages: 0, lastActivity: "2 gün önce" },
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
  id: `img-${index + 1}`, projectId: "valorant-inventory", url: `/mock/inventory-${index + 1}.jpg`, width: 1600, height: 900,
  status: index === 0 ? "in_progress" : index < 4 ? "annotated" : "unannotated", filename: `inventory_capture_${String(index + 1).padStart(3, "0")}.jpg`,
}));

export const mockAnnotations: Annotation[] = [
  { id: "ann-1", imageId: "img-1", classId: "cls-title", bbox: { x: 5, y: 5, width: 24, height: 8 }, attributes: [] },
  { id: "ann-2", imageId: "img-1", classId: "cls-ownership", bbox: { x: 5, y: 22, width: 21, height: 32 }, attributes: [{ attributeId: "attr-availability", value: "owned" }] },
  { id: "ann-3", imageId: "img-1", classId: "cls-variant", bbox: { x: 28, y: 22, width: 21, height: 32 }, attributes: [{ attributeId: "attr-quality", value: "premium" }] },
];

export const mockTrainings: TrainingRun[] = [{ id: "tr-092", projectId: "valorant-inventory", status: "completed", createdAt: "2026-07-31T16:45:00Z" }];
