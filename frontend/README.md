# Inventory Annotation Frontend

The frontend is the browser-based project and annotation workspace for Inventory Annotation Tool. It follows the repository’s canonical OpenAPI contract and sends real image-pixel coordinates to the FastAPI backend.

## Product experience

- Project dashboard with aggregate progress and status filters.
- Project creation, export requests, and training controls.
- Image upload and dataset navigation.
- Pixel-accurate bounding-box drawing with keyboard shortcuts.
- Annotation class and reusable attribute assignment.
- Class and attribute administration with backend conflict feedback.
- Optional mock mode for an independent product demonstration.
- Responsive layout for desktop and smaller screens.

## Technology

| Area | Technology |
| --- | --- |
| UI | React 19, TypeScript |
| Application framework | Vinext / Next-compatible App Router |
| Build system | Vite |
| Hosting target | Cloudflare Workers / Sites |
| Quality checks | TypeScript, ESLint, Node test runner |

## Setup

Start the backend first, then run from `frontend`:

```powershell
Copy-Item .env.example .env.local
pnpm install
pnpm dev
```

The application is available at `http://localhost:3000` and expects the API at `http://localhost:8000/api/v1` by default.

## Environment variables

| Variable | Default | Purpose |
| --- | --- | --- |
| `NEXT_PUBLIC_API_BASE_URL` | `http://localhost:8000/api/v1` | FastAPI base URL |
| `NEXT_PUBLIC_USE_MOCKS` | `false` | Enables standalone demo data when set to `true` |

Use mock mode only for an isolated product demonstration. Development and integrated testing should use the real backend.

## API integration

- Projects, classes, attributes, images, annotations, exports, and training runs are accessed through `app/lib/api-client.ts`.
- Uploads use repeated `files` fields in `multipart/form-data`.
- Relative `/uploads/...` paths are resolved against the API origin.
- Bounding boxes are converted between responsive display coordinates and the image’s real width and height.
- Annotation bodies follow the camelCase OpenAPI fields `classId` and `attributeId`.
- Backend `409`, `422`, `503`, timeout, and connection failures are presented to the user through a shared error model.

## Application structure

```text
frontend/
├── app/
│   ├── components/
│   │   ├── Dashboard.tsx
│   │   ├── AnnotationWorkspace.tsx
│   │   └── ProjectSettings.tsx
│   ├── lib/
│   │   ├── api-client.ts
│   │   ├── config.ts
│   │   ├── mock-data.ts
│   │   └── types.ts
│   └── projects/[projectId]/
├── docs/                 # API copy and project report
├── public/               # Brand and social-preview assets
├── tests/                # Rendering and API-alignment checks
└── worker/               # Cloudflare Worker entry point
```

## Validation

```powershell
pnpm exec tsc --noEmit
pnpm lint
pnpm test
```

`pnpm test` creates a production build, verifies the dashboard and annotation routes, and checks frontend endpoint usage against the FastAPI implementation.

## Build and deployment

```powershell
pnpm build
pnpm start
```

The committed `.openai/hosting.json` identifies the existing private Sites project. Deployment secrets and runtime values are managed by the hosting platform and must not be committed.

## Development policy

Create changes in a dedicated feature branch, keep API and TypeScript models aligned, and merge to `main` only after type checking, linting, tests, and the production build pass.
