import { useEffect, useMemo, useState } from "react";
import { MapContainer, Marker, Polyline, TileLayer, useMap } from "react-leaflet";
import L from "leaflet";
import { dgis, type Place } from "../api";
import { CATEGORY_NAME, Icon } from "../icons";
import { useStore } from "../store";
import { Btn, Empty, Glyph } from "../ui";
import { almatyNow, distanceM, fmtDist, fmtRating, minutesOpen, walkMin } from "../util";

import { badWeather } from "./Widgets";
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
  const { places, loc, weather, go, setLocOpen } = useStore();
  const [seed, setSeed] = useState(() => Date.now() % 233280);
  const bad = badWeather(weather);
  const plan = useMemo(() => buildPlan(places, loc, bad, seed), [places, loc, bad, seed]);
  const pts = useMemo<[number, number][]>(() => [[loc.lat, loc.lng], ...plan.map((s) => [s.p.lat, s.p.lng] as [number, number])], [plan, loc]);
  const total = plan.length ? plan[plan.length - 1].arrive + plan[plan.length - 1].stay - (almatyNow() + 5) : 0;
  const km = plan.reduce((s, x, i) => s + distanceM(i ? plan[i - 1].p : loc, x.p), 0);

  return (
    <div className="page">
      <header className="page-head"><p className="eyebrow">Пеший маршрут</p><h1>Вечер за 2 часа</h1>
        <p className="muted">{bad ? "Из-за погоды маршрут составлен из мест в помещении." : "Прогулка, кафе и культурная или видовая точка."} Пешком от точки «{loc.label}».</p></header>
      {plan.length === 0 ? (
        <Empty icon="route" title="Маршрут не составлен" text="Рядом недостаточно открытых мест. Выберите другую точку отсчёта."
          action={<Btn onClick={() => setLocOpen(true)}>Сменить точку</Btn>} />
      ) : (
        <div className="plan-grid">
          <div>
            <div className="plan-sum"><div><b>{(Math.round(total / 6) / 10).toString().replace(".", ",")} ч</b><small>всего</small></div><div><b>{fmtDist(km)}</b><small>пешком, по прямой</small></div><div><b>{plan.length}</b><small>остановки</small></div></div>
            <ol className="timeline">
              <li className="tl-start"><span className="tl-time">{hhmm(almatyNow() + 5)}</span><div><b>Старт</b><small>{loc.label}</small></div></li>
              {plan.map((s, i) => (
                <li key={s.p.slug}>
                  <span className="tl-time">{hhmm(s.arrive)}</span>
                  <div className="tl-card">
                    <small className="tl-walk"><Icon name="walk" size={14} /> ≈ {s.walkMin} мин пешком</small>
                    <button className="tl-place" onClick={() => go("/place/" + s.p.slug)}>
                      <Glyph p={s.p} size="md" />
                      <span><i className="rank">{i + 1}</i><b>{s.p.name}</b>
                        <small>{CATEGORY_NAME[s.p.category]} · ~{s.stay} мин{fmtRating(s.p) ? " · " + fmtRating(s.p) : ""}</small></span>
                    </button>
                    <a className="text-link small" href={dgis(s.p)} target="_blank" rel="noreferrer">Открыть в 2GIS</a>
                  </div>
                </li>))}
            </ol>
            <div className="two"><Btn icon="compass" onClick={() => setSeed((s) => (s + 7919) % 233280)}>Другой вариант</Btn><Btn kind="ghost" icon="pin" onClick={() => setLocOpen(true)}>Сменить старт</Btn></div>
            <p className="muted small" style={{ marginTop: 12 }}>Время пешком оценено по прямой (≈15 мин/км). Учитываются часы работы на момент прибытия.</p>
          </div>
          <div className="plan-map">
            <MapContainer center={[loc.lat, loc.lng]} zoom={14} className="map">
              <TileLayer attribution="&copy; OpenStreetMap" url="https://tile.openstreetmap.org/{z}/{x}/{y}.png" />
              <Fit pts={pts} />
              <Polyline positions={pts} pathOptions={{ color: "#a44b37", weight: 3, dashArray: "6 8" }} />
              <Marker position={[loc.lat, loc.lng]} icon={meIcon} />
              {plan.map((s, i) => <Marker key={s.p.slug} position={[s.p.lat, s.p.lng]} icon={num(i + 1)} />)}
            </MapContainer>
          </div>
        </div>
      )}
    </div>
  );
}
