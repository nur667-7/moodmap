// MoodMap service worker: оболочка приложения и каталог доступны офлайн.
const VERSION = "mm-v3";
const SHELL = ["/", "/manifest.webmanifest", "/favicon.svg", "/icon-192.png"];
const DATA = ["/api/places", "/api/moods", "/api/districts"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", (e) => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== "GET" || url.origin !== location.origin) return; // POST, тайлы и фото — мимо кэша
  if (req.mode === "navigate") { // страницы: сеть, без сети — оболочка
    e.respondWith(fetch(req).catch(() => caches.match("/")));
    return;
  }
  if (url.pathname.startsWith("/assets/")) { // файлы с хешем в имени не меняются
    e.respondWith(caches.match(req).then((hit) => hit || fetch(req).then((res) => {
      if (res.ok) { const copy = res.clone(); caches.open(VERSION).then((c) => c.put(req, copy)); }
      return res;
    })));
    return;
  }
  if (DATA.includes(url.pathname)) { // каталог: отдаём кэш сразу, обновляем в фоне
    e.respondWith(caches.open(VERSION).then((c) => c.match(req).then((hit) => {
      const net = fetch(req).then((res) => { if (res.ok) c.put(req, res.clone()); return res; }).catch(() => hit);
      return hit || net;
    })));
  }
  // остальное /api (аккаунт, визиты) — только сеть, личные данные не кэшируем
});
