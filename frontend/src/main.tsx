import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./styles.css";
import App from "./App";
import { loadLang } from "./i18n";

// ошибки JavaScript в продакшене уходят в лог сервера (без персональных данных)
if (import.meta.env.PROD) {
  const send = (message: string, stack?: string) => navigator.sendBeacon?.("/api/client-errors",
    new Blob([JSON.stringify({ message: message.slice(0, 300), stack: stack?.slice(0, 2000), path: location.pathname })], { type: "application/json" }));
  addEventListener("error", (e) => send(e.message || "error", e.error?.stack));
  addEventListener("unhandledrejection", (e) => send(String(e.reason?.message ?? e.reason), e.reason?.stack));
}

// словарь выбранного языка грузится до первого рендера, чтобы не мигал русский текст
const saved = new URLSearchParams(location.search).get("lang") ?? localStorage.getItem("moodmap.lang") ?? navigator.language.slice(0, 2);
loadLang(saved === "kk" || saved === "en" ? saved : "ru").finally(() =>
  createRoot(document.getElementById("root")!).render(<StrictMode><App /></StrictMode>));

// офлайн-оболочка только в продакшене: в разработке service worker мешает горячей перезагрузке
if (import.meta.env.PROD && "serviceWorker" in navigator) {
  addEventListener("load", () => navigator.serviceWorker.register("/sw.js").catch(() => {}));
}
