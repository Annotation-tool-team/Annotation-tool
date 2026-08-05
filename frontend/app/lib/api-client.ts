import { appConfig } from "./config";
import type {
  Annotation,
  AnnotationClass,
  BBox,
  DatasetImage,
  ExtractionMethod,
  ImagePage,
  Job,
  Project,
  ProjectAttribute,
  TrainingRun,
} from "./types";

type AnnotationPayload = {
  classId: string;
  bbox: BBox;
  attributes?: Annotation["attributes"];
};

function serializeAnnotationPayload(payload: AnnotationPayload) {
  return {
    class_id: payload.classId,
    bbox: payload.bbox,
    attributes: (payload.attributes ?? []).map((attribute) => ({
      attribute_id: attribute.attributeId,
      value: attribute.value,
    })),
  };
}

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), appConfig.requestTimeoutMs);

  try {
    const response = await fetch(`${appConfig.apiBaseUrl}${path}`, {
      ...init,
      signal: controller.signal,
      headers:
        init?.body instanceof FormData
          ? init.headers
          : { Accept: "application/json", "Content-Type": "application/json", ...init?.headers },
    });

    if (!response.ok) {
      const body = await response.json().catch(() => null) as { detail?: string | Array<{ msg?: string }> } | null;
      const detail = Array.isArray(body?.detail)
        ? body.detail.map((item) => item.msg).filter(Boolean).join(", ")
        : body?.detail;
      throw new ApiError(response.status, detail || `API isteği başarısız oldu (${response.status})`);
    }

    if (response.status === 204) return undefined as T;
    return response.json() as Promise<T>;
  } catch (error) {
    if (error instanceof ApiError) throw error;
    if (error instanceof DOMException && error.name === "AbortError") {
      throw new ApiError(408, "Backend yanıt vermedi. Bağlantı zaman aşımına uğradı.");
    }
    throw new ApiError(0, "Backend bağlantısı kurulamadı.");
  } finally {
    window.clearTimeout(timeout);
  }
}

export function resolveImageUrl(path: string): string {
  if (/^https?:\/\//i.test(path)) return path;
  const apiUrl = new URL(appConfig.apiBaseUrl);
  return new URL(path, apiUrl.origin).toString();
}

export const api = {
  projects: {
    list: () => request<Project[]>("/projects"),
    get: (projectId: string) => request<Project>(`/projects/${projectId}`),
    create: (name: string) =>
      request<Project>("/projects", { method: "POST", body: JSON.stringify({ name }) }),
  },
  classes: {
    list: (projectId: string) => request<AnnotationClass[]>(`/projects/${projectId}/classes`),
    create: (projectId: string, payload: { name: string; method: ExtractionMethod }) =>
      request<AnnotationClass>(`/projects/${projectId}/classes`, {
        method: "POST",
        body: JSON.stringify(payload),
      }),
    update: (classId: string, payload: { name: string; method: ExtractionMethod }) =>
      request<AnnotationClass>(`/classes/${classId}`, { method: "PATCH", body: JSON.stringify(payload) }),
    remove: (classId: string) => request<void>(`/classes/${classId}`, { method: "DELETE" }),
  },
  attributes: {
    list: (projectId: string) => request<ProjectAttribute[]>(`/projects/${projectId}/attributes`),
    create: (projectId: string, payload: { name: string; values: string[] }) =>
      request<ProjectAttribute>(`/projects/${projectId}/attributes`, {
        method: "POST",
        body: JSON.stringify(payload),
      }),
    update: (attributeId: string, payload: { name: string; values: string[] }) =>
      request<ProjectAttribute>(`/attributes/${attributeId}`, {
        method: "PATCH",
        body: JSON.stringify(payload),
      }),
    remove: (attributeId: string) => request<void>(`/attributes/${attributeId}`, { method: "DELETE" }),
  },
  images: {
    list: (projectId: string, status?: DatasetImage["status"], page = 1, pageSize = 200) => {
      const params = new URLSearchParams({ page: String(page), pageSize: String(pageSize) });
      if (status) params.set("status", status);
      return request<ImagePage>(`/projects/${projectId}/images?${params}`);
    },
    get: (imageId: string) => request<DatasetImage>(`/images/${imageId}`),
    upload: (projectId: string, files: File[]) => {
      const body = new FormData();
      files.forEach((file) => body.append("files", file));
      return request<DatasetImage[]>(`/projects/${projectId}/images`, { method: "POST", body });
    },
    remove: (imageId: string) => request<void>(`/images/${imageId}`, { method: "DELETE" }),
  },
  annotations: {
    list: (imageId: string) => request<Annotation[]>(`/images/${imageId}/annotations`),
    create: (imageId: string, payload: AnnotationPayload) =>
      request<Annotation>(`/images/${imageId}/annotations`, {
        method: "POST",
        body: JSON.stringify(serializeAnnotationPayload(payload)),
      }),
    update: (annotationId: string, payload: AnnotationPayload) =>
      request<Annotation>(`/annotations/${annotationId}`, {
        method: "PATCH",
        body: JSON.stringify(serializeAnnotationPayload(payload)),
      }),
    remove: (annotationId: string) =>
      request<void>(`/annotations/${annotationId}`, { method: "DELETE" }),
  },
  export: (projectId: string) =>
    request<Job>(`/projects/${projectId}/export`, { method: "POST" }),
  trainings: {
    list: (projectId: string) => request<TrainingRun[]>(`/projects/${projectId}/trainings`),
    get: (trainingId: string) => request<TrainingRun>(`/trainings/${trainingId}`),
    start: (projectId: string) =>
      request<TrainingRun>(`/projects/${projectId}/trainings`, { method: "POST" }),
  },
};
