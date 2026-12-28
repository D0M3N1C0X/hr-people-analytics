// Keeps a copy of the page's own files so the tool opens without a connection. The network always comes first, so a new
// version is never hidden by an old copy. It only sees this folder's files: what the person loads never passes here.
const CACHE = "retention-check-tool", SCOPE = new URL(self.registration.scope);
const FILES = ["./", "index.html", "app.css", "app.js", "engine.js", "summary.js", "text.js", "charts.js", "docx.js", "workfile.js",
  "ws/data.js", "ws/overview.js", "ws/cross.js", "ws/signs.js", "ws/pay.js", "ws/scenarios.js", "ws/documents.js",
  "shelf/peek.js", "shelf/shelf.js", "shelf/strip.js", "shelf/shelf.css", "design/strumenti.css", "design/i18n.js", "design/table.js", "design/values.js", "design/docx.js", "design/workfile.js", "design/xlsx.js",
  "sample_employees.csv", "template_employees.csv",
  "fonts/cabin-latin-wght-normal.woff2", "fonts/cabin-latin-ext-wght-normal.woff2", "icon.svg", "manifest.webmanifest"];
self.addEventListener("install", (e) => {
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE).then((c) => Promise.allSettled(FILES.map((f) => c.add(f)))));
});
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));
self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== SCOPE.origin || !url.pathname.startsWith(SCOPE.pathname)) return;
  e.respondWith(fetch(e.request).then((r) => {
    if (r.ok) { const copy = r.clone(); e.waitUntil(caches.open(CACHE).then((c) => c.put(url.origin + url.pathname, copy))); }
    return r;
  }).catch(async () => (await caches.match(e.request, { ignoreSearch: true })) || Response.error()));
});
