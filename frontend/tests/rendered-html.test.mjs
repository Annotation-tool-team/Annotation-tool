import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

async function render(path = "/") {
  const workerUrl = new URL("../dist/server/index.js", import.meta.url);
  workerUrl.searchParams.set("test", `${process.pid}-${Date.now()}`);
  const { default: worker } = await import(workerUrl.href);
  return worker.fetch(
    new Request(`http://localhost${path}`, { headers: { accept: "text/html" } }),
    { ASSETS: { fetch: async () => new Response("Not found", { status: 404 }) } },
    { waitUntil() {}, passThroughOnException() {} },
  );
}

test("renders the API-backed project dashboard shell", async () => {
  const response = await render();
  assert.equal(response.status, 200);
  const html = await response.text();
  assert.match(html, /Annotate - Veri etiketleme çalışma alanı/);
  assert.match(html, /Veriyi işaretle/);
  assert.match(html, /Projeler backend’den yükleniyor/);
  assert.doesNotMatch(html, /codex-preview/);
});

test("renders the API-backed annotation workspace shell", async () => {
  const response = await render("/projects/example/annotate");
  assert.equal(response.status, 200);
  const html = await response.text();
  assert.match(html, /Etiketleme alanı/);
  assert.match(html, /Çalışma alanı backend’den hazırlanıyor/);
});

test("keeps frontend routes aligned with the FastAPI implementation", async () => {
  const [client, workspace, backendImages, backendAnnotations] = await Promise.all([
    readFile(new URL("../app/lib/api-client.ts", import.meta.url), "utf8"),
    readFile(new URL("../app/components/AnnotationWorkspace.tsx", import.meta.url), "utf8"),
    readFile(new URL("../../backend/api/routers/images.py", import.meta.url), "utf8"),
    readFile(new URL("../../backend/api/routers/annotations.py", import.meta.url), "utf8"),
  ]);

  assert.match(client, /`\/projects\/\$\{projectId\}\/images\?\$\{params\}`/);
  assert.match(client, /body\.append\("files", file\)/);
  assert.match(client, /new URL\(path, apiUrl\.origin\)/);
  assert.match(client, /class_id: payload\.classId/);
  assert.match(client, /attribute_id: attribute\.attributeId/);
  assert.match(workspace, /pointFromEvent/);
  assert.match(workspace, /currentImage\.width/);
  assert.match(workspace, /currentImage\.height/);
  assert.match(workspace, /toPercent\(annotation\.bbox\.x/);
  assert.match(backendImages, /File\(\.\.\.\)/);
  assert.match(backendImages, /url=f"\/uploads\//);
  assert.match(backendAnnotations, /validate_annotation/);
});
