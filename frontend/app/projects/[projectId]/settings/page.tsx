import type { Metadata } from "next";
import { ProjectSettings } from "../../../components/ProjectSettings";
import { mockAttributes, mockClasses, mockProjects } from "../../../lib/mock-data";

export const metadata: Metadata = { title: "Proje ayarları" };
export default async function SettingsPage({ params }: { params: Promise<{ projectId: string }> }) {
  const { projectId } = await params;
  const project = mockProjects.find((item) => item.id === projectId) ?? mockProjects[0];
  return <ProjectSettings project={project} initialClasses={mockClasses} initialAttributes={mockAttributes} />;
}
