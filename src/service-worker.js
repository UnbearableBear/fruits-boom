/*
 * Keeps the whole game in a cache so that it works offline.
 * The build replaces __VERSION__ and __FILES__ (see vite.config.ts). New content gets a new cache,
 * used once every page of the game is closed.
 */
const PREFIX = "fruits-boom-";
const CACHE = PREFIX + "__VERSION__";
const FILES = "__FILES__";

self.addEventListener("install", (event) => {
  const requests = FILES.map((file) => new Request(file, { cache: "reload" }));
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(requests)));
});

self.addEventListener("activate", (event) => {
  const removeOld = async () => {
    const names = await caches.keys();
    await Promise.all(
      names.filter((n) => n.startsWith(PREFIX) && n !== CACHE).map((n) => caches.delete(n)),
    );
  };
  event.waitUntil(removeOld());
});

self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;
  const respond = async () => {
    const cache = await caches.open(CACHE);
    const key = event.request.mode === "navigate" ? "./" : event.request;
    // Hosts often send "Vary: Origin", which would hide the cached scripts.
    const cached = await cache.match(key, { ignoreSearch: true, ignoreVary: true });
    return cached ?? fetch(event.request);
  };
  event.respondWith(respond());
});
