const CACHE = "callouts-monarch-v4-rpg-shell-v13";
const ASSETS = ["./", "./index.html", "./command.css", "./command.js", "./multiplayer.js", "./expansion.js", "./encounter.js", "./inventory.js", "./nexus.css", "./nexus.js", "./world-forge.css", "./world-forge.js", "./game-shell.css", "./game-shell.js", "./player-atlas.css", "./player-atlas.js", "./supabase-config.js", "./manifest.webmanifest", "./icon.svg"];
const urls = new Set(ASSETS.map(path => new URL(path, self.registration.scope).href));

self.addEventListener("install", event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(ASSETS.map(path => new Request(new URL(path, self.registration.scope), {cache: "reload"})))));
});

self.addEventListener("activate", event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key !== CACHE && (key.startsWith("callouts-monarch-") || key === "callouts-combat-v1")).map(key => caches.delete(key)))));
});

self.addEventListener("fetch", event => {
  if (event.request.method !== "GET") return;
  const url = new URL(event.request.url);
  url.hash = "";
  if (event.request.mode === "navigate") url.search = "";
  if (!urls.has(url.href)) return;
  event.respondWith(caches.open(CACHE).then(async cache => (await cache.match(url.href)) || fetch(event.request)));
});
