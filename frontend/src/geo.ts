import { t } from "./i18n";
import { useEffect } from "react";

export type Loc = { lat: number; lng: number; accuracyM?: number; source: "gps" | "map" | "address" | "district" | "default"; label: string };
export const ALMATY: Loc = { lat: 43.2385, lng: 76.945, source: "default", label: "Центр Алматы" };
export const inAlmaty = (lat: number, lng: number) => lat >= 42.5 && lat <= 44 && lng >= 76 && lng <= 78;

const KEY = "moodmap.loc";
export const loadLoc = (): Loc => { try { return JSON.parse(localStorage.getItem(KEY) ?? "") ?? ALMATY; } catch { return ALMATY; } };
export const saveLoc = (l: Loc) => localStorage.setItem(KEY, JSON.stringify(l));

/** Точное положение: слушаем GPS до 15 с и берём лучшее показание; останавливаемся раньше при точности ≤ 20 м. */
export function locateExact(onProgress?: (accuracyM: number) => void): Promise<Loc> {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) return reject(new Error("unsupported"));
    let best: GeolocationPosition | null = null;
    const finish = () => {
      navigator.geolocation.clearWatch(id); clearTimeout(timer);
      best ? resolve({ lat: best.coords.latitude, lng: best.coords.longitude, accuracyM: Math.round(best.coords.accuracy), source: "gps", label: "Моё местоположение" })
           : reject(new Error("timeout"));
    };
    const id = navigator.geolocation.watchPosition(
      (p) => {
        if (!best || p.coords.accuracy < best.coords.accuracy) best = p;
        onProgress?.(Math.round(p.coords.accuracy));
        if (p.coords.accuracy <= 20) finish();
      },
      (e) => { if (!best) { clearTimeout(timer); navigator.geolocation.clearWatch(id); reject(e); } },
      { enableHighAccuracy: true, maximumAge: 0, timeout: 15000 });
    const timer = setTimeout(finish, 15000);
  });
}

/** Поиск адреса через Nominatim (OpenStreetMap), в пределах Алматы. Запрос уходит только по нажатию кнопки. */
export async function searchAddress(q: string): Promise<Loc[]> {
  const url = "https://nominatim.openstreetmap.org/search?format=jsonv2&limit=5&accept-language=ru&countrycodes=kz"
    + "&viewbox=76.7,43.45,77.2,43.05&bounded=1&q=" + encodeURIComponent(q + " Алматы");
  const r = await fetch(url);
  if (!r.ok) throw new Error("search");
  const rows = (await r.json()) as { lat: string; lon: string; display_name: string }[];
  return rows.map((x) => ({ lat: +x.lat, lng: +x.lon, source: "address" as const, label: x.display_name.split(",").slice(0, 2).join(",") }));
}

/** Навигация без «#»: History API. Старые ссылки вида /#/place/x переводятся на /place/x. */
export function navigate(path: string, replace = false) {
  if (path === location.pathname + location.search) return;
  history[replace ? "replaceState" : "pushState"](null, "", path);
  dispatchEvent(new Event("mm:navigate"));
}

export function useRoute(set: (path: string) => void) {
  useEffect(() => {
    if (location.hash.startsWith("#/")) history.replaceState(null, "", location.hash.slice(1));
    const on = () => set(location.pathname + location.search);
    on();
    addEventListener("popstate", on);
    addEventListener("mm:navigate", on);
    return () => { removeEventListener("popstate", on); removeEventListener("mm:navigate", on); };
  }, [set]);
}

/** Подпись точки на текущем языке: для стандартных источников — перевод, для адреса и района — как есть. */
export const locLabel = (l: Loc) =>
  l.source === "default" ? t("Центр Алматы") : l.source === "gps" ? t("Моё местоположение") : l.source === "map" ? t("Точка на карте") : l.label;
