import type { Metadata } from "next";
import { ProjectSettings } from "../../../components/ProjectSettings";

export const metadata: Metadata = { title: "Proje ayarları" };
export default async function SettingsPage({ params }: { params: Promise<{ projectId: string }> }) {
  const { projectId } = await params;
  return <ProjectSettings projectId={projectId} />;
}
