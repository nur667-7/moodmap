import { useEffect, useMemo, useState } from "react";
import { MapContainer, Marker, Polyline, TileLayer, useMap } from "react-leaflet";
import L from "leaflet";
import { dgis, type Place } from "../api";
import { catName, Icon } from "../icons";
import { locLabel } from "../geo";
import { useStore } from "../store";
import { Btn, Empty, Glyph } from "../ui";
import { almatyNow, distanceM, fmtDist, fmtRating, minutesOpen, walkMin } from "../util";

import { badWeather } from "./Widgets";
import { plural, t } from "../i18n";
const hhmm = (m: number) => `${String(Math.floor(m / 60) % 24).padStart(2, "0")}:${String(Math.round(m) % 60).padStart(2, "0")}`;

// ---------- «Вечер за 2 часа» ----------
type Stop = { p: Place; walkMin: number; arrive: number; stay: number };
const LEGS_GOOD = [["walk", "park", "viewpoint"], ["cafe", "bar"], ["viewpoint", "theatre", "cinema", "museum", "gallery", "bookshop"]];
const LEGS_BAD = [["museum", "gallery", "bookshop", "library"], ["cafe"], ["cinema", "theatre", "bar", "cafe"]];

function buildPlan(places: Place[], start: { lat: number; lng: number }, bad: boolean, seed: number): Stop[] {
  let rnd = seed; const rand = () => ((rnd = (rnd * 9301 + 49297) % 233280) / 233280);
  const legs = bad ? LEGS_BAD : LEGS_GOOD;
  const out: Stop[] = []; let at = start, t = almatyNow() + 5;
  for (const cats of legs) {
    const cand = places.filter((p) => cats.includes(p.category) && !out.some((s) => s.p.slug === p.slug))
      .map((p) => ({ p, d: distanceM(at, p) })).filter((x) => x.d < 2500)
      .filter((x) => { const m = minutesOpen(x.p, (t + walkMin(x.d)) % 1440); return m === null ? x.p.outdoor : m >= 40; })
      .sort((a, b) => a.d - b.d).slice(0, 4);
    if (!cand.length) continue;
    const pick = cand[Math.floor(rand() * cand.length)];
    const w = walkMin(pick.d), stay = Math.min(pick.p.typicalDurationMin, out.length === 1 ? 40 : 35);
    out.push({ p: pick.p, walkMin: w, arrive: t + w, stay });
    t += w + stay; at = pick.p;
  }
  // обещание «за 2 часа»: если вышло дольше, сокращаем остановки (не меньше 20 минут каждая)
  const t0 = almatyNow() + 5, total = out.length ? out[out.length - 1].arrive + out[out.length - 1].stay - t0 : 0;
  if (total > 120) {
    const walk = out.reduce((s, x) => s + x.walkMin, 0);
    const k = Math.max(0, 120 - walk) / out.reduce((s, x) => s + x.stay, 0);
    let tt = t0;
    for (const s of out) { s.stay = Math.max(20, Math.round(s.stay * k)); s.arrive = tt + s.walkMin; tt = s.arrive + s.stay; }
  }
  return out;
}

const num = (n: number) => L.divIcon({ className: "", iconSize: [30, 30], iconAnchor: [15, 15], html: `<div class="pin rank">${n}</div>` });
const meIcon = L.divIcon({ className: "", iconSize: [20, 20], iconAnchor: [10, 10], html: '<div class="me"></div>' });
function Fit({ pts }: { pts: [number, number][] }) {
  const map = useMap();
  useEffect(() => { if (pts.length > 1) map.fitBounds(pts, { padding: [40, 40], maxZoom: 16 }); }, [pts, map]);
  return null;
}

export function Plan() {
  const { places, loc, weather, go, setLocOpen, toast } = useStore();
  const qs = new URLSearchParams(location.search);
  const shared = qs.get("seed") ? { seed: +qs.get("seed")!, lat: +(qs.get("lat") ?? NaN), lng: +(qs.get("lng") ?? NaN) } : null;
  const [seed, setSeed] = useState(() => shared?.seed || Date.now() % 233280);
  // маршрут из ссылки строится от той же точки старта, что у отправителя
  const start = shared && Number.isFinite(shared.lat) && Number.isFinite(shared.lng) ? { ...loc, lat: shared.lat, lng: shared.lng, source: "map" as const, label: "" } : loc;
  const bad = badWeather(weather);
  const share = async () => {
    const url = `${location.origin}/plan?seed=${seed}&lat=${start.lat.toFixed(5)}&lng=${start.lng.toFixed(5)}`;
    try { if (navigator.share) await navigator.share({ title: t("Вечер за 2 часа"), url }); else { await navigator.clipboard.writeText(url); toast(t("Ссылка скопирована")); } } catch { /* отмена */ }
  };
  const plan = useMemo(() => buildPlan(places, start, bad, seed), [places, start.lat, start.lng, bad, seed]);
  const pts = useMemo<[number, number][]>(() => [[start.lat, start.lng], ...plan.map((s) => [s.p.lat, s.p.lng] as [number, number])], [plan, start.lat, start.lng]);
  const total = plan.length ? plan[plan.length - 1].arrive + plan[plan.length - 1].stay - (almatyNow() + 5) : 0;
  const km = plan.reduce((s, x, i) => s + distanceM(i ? plan[i - 1].p : start, x.p), 0);

  return (
    <div className="page">
      <header className="page-head"><p className="eyebrow">{t("Пеший маршрут")}</p><h1>{t("Вечер за 2 часа")}</h1>
        <p className="muted">{bad ? t("Из-за погоды маршрут составлен из мест в помещении.") : t("Прогулка, кафе и культурная или видовая точка.")} {t("Пешком от точки «")}{locLabel(loc)}».</p></header>
      {plan.length === 0 ? (
        <Empty icon="route" title={t("Маршрут не составлен")} text={t("Рядом недостаточно открытых мест. Выберите другую точку отсчёта.")}
          action={<Btn onClick={() => setLocOpen(true)}>{t("Сменить точку")}</Btn>} />
      ) : (
        <div className="plan-grid">
          <div>
            <div className="plan-sum"><div><b>{(Math.round(total / 6) / 10).toString().replace(".", ",")} {t("ч")}</b><small>{t("всего")}</small></div><div><b>{fmtDist(km)}</b><small>{t("пешком, по прямой")}</small></div><div><b>{plan.length}</b><small>{t("остановки")}</small></div></div>
            <ol className="timeline">
              <li className="tl-start"><span className="tl-time">{hhmm(almatyNow() + 5)}</span><div><b>{t("Старт")}</b><small>{locLabel(loc)}</small></div></li>
              {plan.map((s, i) => (
                <li key={s.p.slug}>
                  <span className="tl-time">{hhmm(s.arrive)}</span>
                  <div className="tl-card">
                    <small className="tl-walk"><Icon name="walk" size={14} /> ≈ {s.walkMin} {t("мин пешком")}</small>
                    <button className="tl-place" onClick={() => go("/place/" + s.p.slug)}>
                      <Glyph p={s.p} size="md" />
                      <span><i className="rank">{i + 1}</i><b>{s.p.name}</b>
                        <small>{catName(s.p.category)} · ~{s.stay} {t("мин")}{fmtRating(s.p) ? " · " + fmtRating(s.p) : ""}</small></span>
                    </button>
                    <a className="text-link small" href={dgis(s.p)} target="_blank" rel="noreferrer">{t("Открыть в 2GIS")}</a>
                  </div>
                </li>))}
            </ol>
            <div className="two"><Btn icon="compass" onClick={() => setSeed((s) => (s + 7919) % 233280)}>{t("Другой вариант")}</Btn><Btn kind="ghost" icon="pin" onClick={() => setLocOpen(true)}>{t("Сменить старт")}</Btn></div>
            <Btn kind="quiet" icon="share" onClick={share}>{t("Поделиться маршрутом")}</Btn>
            <p className="muted small" style={{ marginTop: 12 }}>{t("Время пешком оценено по прямой (≈15 мин/км). Учитываются часы работы на момент прибытия.")}</p>
          </div>
          <div className="plan-map">
            <MapContainer center={[start.lat, start.lng]} zoom={14} className="map">
              <TileLayer attribution="&copy; OpenStreetMap" url="https://tile.openstreetmap.org/{z}/{x}/{y}.png" />
              <Fit pts={pts} />
              <Polyline positions={pts} pathOptions={{ color: "#a44b37", weight: 3, dashArray: "6 8" }} />
              <Marker position={[start.lat, start.lng]} icon={meIcon} interactive={false} keyboard={false} />
              {plan.map((s, i) => <Marker key={s.p.slug} position={[s.p.lat, s.p.lng]} icon={num(i + 1)} title={s.p.name} alt={s.p.name} interactive={false} keyboard={false} />)}
            </MapContainer>
          </div>
        </div>
      )}
    </div>
  );
}
