import { appConfig } from "./config";
import type { Annotation, AnnotationClass, BBox, DatasetImage, Project, ProjectAttribute, TrainingRun } from "./types";

export class ApiError extends Error {
  constructor(public readonly status: number, message: string) { super(message); this.name = "ApiError"; }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${appConfig.apiBaseUrl}${path}`, {
    ...init,
    headers: init?.body instanceof FormData ? init.headers : { "Content-Type": "application/json", ...init?.headers },
  });
  if (!response.ok) throw new ApiError(response.status, `API isteği başarısız oldu (${response.status})`);
  if (response.status === 204) return undefined as T;
  return response.json() as Promise<T>;
}

export const api = {
  projects: {
    list: () => request<Project[]>("/projects"),
    get: (projectId: string) => request<Project>(`/projects/${projectId}`),
    create: (name: string) => request<Project>("/projects", { method: "POST", body: JSON.stringify({ name }) }),
  },
  classes: {
    list: (projectId: string) => request<AnnotationClass[]>(`/projects/${projectId}/classes`),
    create: (projectId: string, payload: Pick<AnnotationClass, "name" | "method">) => request<AnnotationClass>(`/projects/${projectId}/classes`, { method: "POST", body: JSON.stringify(payload) }),
  },
  attributes: { list: (projectId: string) => request<ProjectAttribute[]>(`/projects/${projectId}/attributes`) },
  images: {
    list: (projectId: string, status?: DatasetImage["status"]) => request<{ total: number; items: DatasetImage[] }>(`/projects/${projectId}/images${status ? `?status=${status}` : ""}`),
    upload: (projectId: string, files: File[]) => { const body = new FormData(); files.forEach((file) => body.append("files", file)); return request<DatasetImage[]>(`/projects/${projectId}/images`, { method: "POST", body }); },
  },
  annotations: {
    create: (imageId: string, payload: { classId: string; bbox: BBox; attributes?: Annotation["attributes"] }) => request<Annotation>(`/images/${imageId}/annotations`, { method: "POST", body: JSON.stringify(payload) }),
    update: (annotationId: string, payload: { classId: string; bbox: BBox; attributes?: Annotation["attributes"] }) => request<Annotation>(`/annotations/${annotationId}`, { method: "PATCH", body: JSON.stringify(payload) }),
    remove: (annotationId: string) => request<void>(`/annotations/${annotationId}`, { method: "DELETE" }),
  },
  export: (projectId: string) => request<{ id: string; status: string }>(`/projects/${projectId}/export`, { method: "POST" }),
  trainings: {
    list: (projectId: string) => request<TrainingRun[]>(`/projects/${projectId}/trainings`),
    start: (projectId: string) => request<TrainingRun>(`/projects/${projectId}/trainings`, { method: "POST" }),
  },
};
