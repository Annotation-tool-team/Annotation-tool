import { Dashboard } from "./components/Dashboard";
import { mockProjects } from "./lib/mock-data";

export default function Home() {
  return <Dashboard initialProjects={mockProjects} />;
}
