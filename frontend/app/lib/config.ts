const configuredBaseUrl = process.env.NEXT_PUBLIC_API_BASE_URL?.trim();

export const appConfig = {
  name: "Annotate",
  description: "Inventory Annotation Studio",
  apiBaseUrl: (configuredBaseUrl || "http://localhost:8000/api/v1").replace(/\/$/, ""),
  useMocks: process.env.NEXT_PUBLIC_USE_MOCKS === "true",
  requestTimeoutMs: 12_000,
} as const;
