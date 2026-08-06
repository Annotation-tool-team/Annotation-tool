import type { Metadata } from "next";
import { AnnotationWorkspace } from "../../../components/AnnotationWorkspace";

export const metadata: Metadata = { title: "Etiketleme alanı" };
export default async function AnnotatePage({ params }: { params: Promise<{ projectId: string }> }) {
  const { projectId } = await params;
  return <AnnotationWorkspace projectId={projectId} />;
}
