const RELEASE_ID = "2019eb6cee835310d1365b11";
const PRECACHE_PATHS = [
  "LICENSE.txt",
  "app-icon-180.png",
  "app-icon-192.png",
  "app-icon-512.png",
  "app-icon-maskable.png",
  "css/app.098e2004.css",
  "css/chunk-vendors.ee48f387.css",
  "fonts/fa-regular-400.2ffd018f..woff2",
  "fonts/fa-regular-400.da02cb7e..ttf",
  "fonts/fa-solid-900.3a463ec3..ttf",
  "fonts/fa-solid-900.40ddefd7..woff2",
  "index.html",
  "js/app.d552c556.js",
  "js/chunk-vendors.3021f18e.js",
  "manifest.webmanifest",
  "own-game.css",
  "own-mark.svg",
  "snapshots/01-escape.txt",
  "snapshots/02-break.txt",
  "snapshots/03-last.txt",
  "snapshots/index.json",
  "version.txt",
  "zones-map.webp"
];

const scope = new URL(self.registration.scope);
const GAME_CACHE_PREFIX = `infinite-simulation-mobile:${scope.pathname}:`;
const cacheName = GAME_CACHE_PREFIX + RELEASE_ID;
const index = new URL("index.html", scope);
const files = new Map(PRECACHE_PATHS.map(file => [new URL(file, scope).pathname, file]));

self.addEventListener("install", event => {
  event.waitUntil(caches.open(cacheName).then(cache => cache.addAll(
    PRECACHE_PATHS.map(path => new Request(new URL(path, scope), { cache: "reload" }))
  )));
});

self.addEventListener("activate", event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(key => key.startsWith(GAME_CACHE_PREFIX) && key !== cacheName)
      .map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});

async function gamePage(request) {
  try {
    const response = await fetch(request);
    if (response.status < 500) return response;
  } catch {
    // An offline launch still has the complete application from this service worker's install.
  }
  const cache = await caches.open(cacheName);
  const page = await cache.match(index.href);
  return page || new Response("게임을 온라인에서 다시 열어 주세요.", {
    status: 503, headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
}

async function gameFile(request, path, file) {
  const cache = await caches.open(cacheName);
  const saved = await cache.match(path);
  const versioned = /^(js|css|fonts)\//.test(file);
  if (versioned && saved) return saved;
  try {
    const response = await fetch(request);
    return response.ok || !saved ? response : saved;
  } catch (error) {
    if (saved) return saved;
    throw error;
  }
}

self.addEventListener("fetch", event => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== scope.origin) return;
  if (request.mode === "navigate" && (url.pathname === scope.pathname || url.pathname === index.pathname)) {
    event.respondWith(gamePage(request));
  } else if (files.has(url.pathname)) {
    event.respondWith(gameFile(request, url.pathname, files.get(url.pathname)));
  }
});
