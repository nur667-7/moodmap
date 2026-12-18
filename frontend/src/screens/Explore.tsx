import { useEffect, useMemo, useState } from "react";
import { Circle, MapContainer, Marker, TileLayer, useMap, useMapEvents } from "react-leaflet";
import L from "leaflet";
import { navigate } from "../geo";
import { Icon } from "../icons";
import { useStore } from "../store";
import { Btn, Empty, Segmented, Skeleton } from "../ui";
import { distanceM, minutesOpen } from "../util";
import { PlaceRow } from "./cards";

const pin = (label: string, tone: "dot" | "rank" | "on") =>
  L.divIcon({ className: "", iconSize: [30, 30], iconAnchor: [15, 15], html: `<div class="pin ${tone}">${label}</div>` });
const me = L.divIcon({ className: "", iconSize: [20, 20], iconAnchor: [10, 10], html: '<div class="me"></div>' });

function Fit({ points, token }: { points: [number, number][]; token: string }) {
  const map = useMap();
  useEffect(() => { if (points.length > 1) map.fitBounds(points, { padding: [60, 60], maxZoom: 15 }); }, [token]); // eslint-disable-line
  return null;
}
function Picker({ on, onPick }: { on: boolean; onPick: (lat: number, lng: number) => void }) {
  const map = useMap();
  useEffect(() => { map.getContainer().style.cursor = on ? "crosshair" : ""; }, [on, map]);
  useMapEvents({ click: (e) => { if (on) onPick(e.latlng.lat, e.latlng.lng); } });
  return null;
}

const SORTS = [{ v: "match" as const, t: "Подходящие" }, { v: "near" as const, t: "Ближе" }, { v: "cheap" as const, t: "Дешевле" }, { v: "rating" as const, t: "Рейтинг" }];

export default function Explore({ query }: { query: string }) {
  const { places, result, loc, setLoc, filters, setFilters, moods, loading, searching, search, toast } = useStore();
  const [hover, setHover] = useState<string | null>(null);
  const [pick, setPick] = useState(query.includes("pick"));
  const [limit, setLimit] = useState(40);

  const ranked = useMemo(() => new Map((result?.items ?? []).map((it, i) => [it.place.slug, { rank: i + 1, reasons: it.reasons }])), [result]);
  const rest = useMemo(() => {
    let l = places.filter((p) => !ranked.has(p.slug));
    if (filters.mood) l = l.filter((p) => (p.moods[filters.mood!] ?? 0) > 0);
    if (filters.budget !== null) l = l.filter((p) => p.avgCheckKzt <= filters.budget!);
    if (filters.openNow) l = l.filter((p) => (minutesOpen(p) ?? 1) > 0);
    if (filters.outdoor) l = l.filter((p) => p.outdoor);
    const d = (p: typeof l[number]) => distanceM(loc, p);
    return l.sort((a, b) => filters.sort === "near" ? d(a) - d(b)
      : filters.sort === "cheap" ? a.avgCheckKzt - b.avgCheckKzt || d(a) - d(b)
      : filters.sort === "rating" ? (b.dgis?.rating ?? 0) - (a.dgis?.rating ?? 0) || (b.dgis?.reviewCount ?? 0) - (a.dgis?.reviewCount ?? 0)
      : (b.moods[filters.mood ?? ""] ?? 0) - (a.moods[filters.mood ?? ""] ?? 0) || d(a) - d(b));
  }, [places, ranked, filters, loc]);

  const shown = [...(result?.items.map((i) => i.place) ?? []), ...rest];
  const pts = useMemo<[number, number][]>(() => [[loc.lat, loc.lng], ...shown.slice(0, 8).map((p) => [p.lat, p.lng] as [number, number])],
    [loc, result]); // eslint-disable-line
  const token = loc.lat + "," + loc.lng + (result ? "r" : "a");

  return (
    <div className="explore">
      <section className="ex-list">
        <header className="ex-head">
          <h1>{filters.mood ? "Настроение: " + (moods[filters.mood] ?? "").toLowerCase() : "Все места"}</h1>
          <p className="muted small">{shown.length} {shown.length === 1 ? "место" : "мест"} · от «{loc.label}»</p>
        </header>
        <div className="ex-filters">
          <Segmented label="Настроение" value={filters.mood} onChange={(v) => setFilters({ mood: v })}
            options={[{ v: null, t: "Любое" }, ...Object.entries(moods).map(([v, t]) => ({ v: v as string | null, t }))]} />
          <div className="chips">
            <button className={"chip" + (filters.openNow ? " on" : "")} aria-pressed={filters.openNow} onClick={() => setFilters({ openNow: !filters.openNow })}>Открыто сейчас</button>
            <button className={"chip" + (filters.outdoor ? " on" : "")} aria-pressed={filters.outdoor} onClick={() => setFilters({ outdoor: !filters.outdoor })}>На улице</button>
            <button className={"chip" + (filters.budget === 0 ? " on" : "")} aria-pressed={filters.budget === 0} onClick={() => setFilters({ budget: filters.budget === 0 ? null : 0 })}>Бесплатно</button>
          </div>
          <div className="sort-row"><Segmented label="Сортировка" value={filters.sort} options={SORTS} onChange={(v) => setFilters({ sort: v })} />
            <Btn kind="quiet" icon="compass" onClick={async () => { if (await search()) toast("Подборка обновлена"); }} disabled={searching}>{searching ? "…" : "Подобрать"}</Btn></div>
        </div>

        {result?.relaxed.map((r) => <p key={r} className="note">{r}</p>)}
        {result?.weather && <p className="muted small weather"><Icon name="sun" size={16} />Сейчас {result.weather.label}</p>}

        <div className="ex-scroll">
          {loading && [0, 1, 2, 3].map((k) => <Skeleton key={k} h={92} />)}
          {result && result.items.length > 0 && <h2 className="grp">Рекомендации</h2>}
          {result?.items.map((it, i) => <PlaceRow key={it.place.slug} p={it.place} rank={i + 1} reasons={it.reasons} active={hover === it.place.slug} onHover={setHover} />)}
          {result && result.items.length === 0 && <p className="note">По заданным условиям ничего не найдено. Измените фильтры.</p>}
          {result && rest.length > 0 && <h2 className="grp">Ещё места</h2>}
          {rest.slice(0, limit).map((p) => <PlaceRow key={p.slug} p={p} active={hover === p.slug} onHover={setHover} />)}
          {rest.length > limit && <Btn kind="ghost" onClick={() => setLimit(limit + 40)}>Показать ещё ({rest.length - limit})</Btn>}
          {!loading && shown.length === 0 && (
            <Empty icon="filter" title="Ничего не найдено" text="Отключите часть фильтров, чтобы увидеть больше мест."
              action={<Btn kind="ghost" onClick={() => setFilters({ mood: null, budget: null, openNow: false, outdoor: false })}>Сбросить фильтры</Btn>} />)}
        </div>
      </section>

      <section className="ex-map" aria-label="Карта">
        <MapContainer center={[loc.lat, loc.lng]} zoom={13} className="map" zoomControl>
          <TileLayer attribution='&copy; OpenStreetMap'
            url="https://tile.openstreetmap.org/{z}/{x}/{y}.png" />
          <Fit points={pts} token={token} />
          <Picker on={pick} onPick={(lat, lng) => { setLoc({ lat, lng, source: "map", label: "Точка на карте" }); setPick(false); toast("Точка отсчёта выбрана"); }} />
          <Marker position={[loc.lat, loc.lng]} icon={me} />
          {loc.accuracyM ? <Circle center={[loc.lat, loc.lng]} radius={loc.accuracyM} pathOptions={{ color: "#a44b37", weight: 1, fillOpacity: 0.08 }} /> : null}
          {places.map((p) => {
            const r = ranked.get(p.slug);
            return <Marker key={p.slug} position={[p.lat, p.lng]} zIndexOffset={r ? 500 : hover === p.slug ? 900 : 0}
              icon={pin(r ? String(r.rank) : "", hover === p.slug ? "on" : r ? "rank" : "dot")}
              eventHandlers={{ click: () => navigate("/place/" + p.slug), mouseover: () => setHover(p.slug), mouseout: () => setHover(null) }} />;
          })}
        </MapContainer>
        <Btn kind={pick ? "primary" : "ghost"} className="map-pick" icon="pin" onClick={() => setPick(!pick)} aria-pressed={pick}>
          {pick ? "Выберите точку на карте" : "Указать точку"}
        </Btn>
      </section>
    </div>
  );
}
