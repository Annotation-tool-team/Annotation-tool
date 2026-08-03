import type { Metadata } from "next";
import { AnnotationWorkspace } from "../../../components/AnnotationWorkspace";
import { mockAnnotations, mockAttributes, mockClasses, mockImages, mockProjects } from "../../../lib/mock-data";

export const metadata: Metadata = { title: "Etiketleme alanı" };
export default async function AnnotatePage({ params }: { params: Promise<{ projectId: string }> }) {
  const { projectId } = await params;
  const project = mockProjects.find((item) => item.id === projectId) ?? mockProjects[0];
  return <AnnotationWorkspace project={project} initialImages={mockImages.map((image) => ({ ...image, projectId: project.id }))} initialAnnotations={mockAnnotations} classes={mockClasses.map((item) => ({ ...item, projectId: project.id }))} attributes={mockAttributes.map((item) => ({ ...item, projectId: project.id }))} />;
}
