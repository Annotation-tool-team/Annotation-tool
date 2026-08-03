import assert from "node:assert/strict";
import test from "node:test";

async function render(path = "/") {
  const workerUrl = new URL("../dist/server/index.js", import.meta.url);
  workerUrl.searchParams.set("test", `${process.pid}-${Date.now()}`);
  const { default: worker } = await import(workerUrl.href);
  return worker.fetch(new Request(`http://localhost${path}`, { headers: { accept: "text/html" } }), { ASSETS: { fetch: async () => new Response("Not found", { status: 404 }) } }, { waitUntil() {}, passThroughOnException() {} });
}

test("renders the project dashboard", async () => {
  const response = await render();
  assert.equal(response.status, 200);
  const html = await response.text();
  assert.match(html, /Annotate - Veri etiketleme çalışma alanı/);
  assert.match(html, /Veriyi işaretle/);
  assert.match(html, /Valorant Envanteri/);
  assert.doesNotMatch(html, /codex-preview/);
});

test("renders the annotation workspace", async () => {
  const response = await render("/projects/valorant-inventory/annotate");
  assert.equal(response.status, 200);
  const html = await response.text();
  assert.match(html, /Etiketleme alanı/);
  assert.match(html, /COLLECTION/);
  assert.match(html, /Denetleyici/);
});
