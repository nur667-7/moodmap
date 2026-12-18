import { useEffect, useMemo, useState } from "react";
import { Circle, MapContainer, Marker, Polygon, TileLayer, useMap, useMapEvents } from "react-leaflet";
import L from "leaflet";
import { api, type Place } from "../api";
import { navigate, locLabel } from "../geo";
import { catName, Icon } from "../icons";
import { useStore } from "../store";
import { Btn, Empty, Segmented, Skeleton } from "../ui";
import { distanceM, minutesOpen } from "../util";
import { PlaceRow } from "./cards";
import { plural, t } from "../i18n";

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

/** Группировка меток: на мелком масштабе близкие места объединяются в кружок с числом (сетка 56 px). */
function Clusters({ list, pinned, hover, setHover, icon }: {
  list: Place[]; pinned: Set<string>; hover: string | null; setHover: (s: string | null) => void;
  icon: (p: Place) => L.DivIcon;
}) {
  const map = useMap();
  const [, setTick] = useState(0);
  useMapEvents({ zoomend: () => setTick((x) => x + 1), moveend: () => setTick((x) => x + 1) });
  const zoom = map.getZoom();
  const single = (p: Place) => (
    <Marker key={p.slug} position={[p.lat, p.lng]} title={p.name} alt={p.name} icon={icon(p)} zIndexOffset={pinned.has(p.slug) ? 500 : hover === p.slug ? 900 : 0}
      eventHandlers={{ click: () => navigate("/place/" + p.slug), mouseover: () => setHover(p.slug), mouseout: () => setHover(null) }} />
  );
  if (zoom >= 15) return <>{list.map(single)}</>;
  const cells = new Map<string, Place[]>();
  const loose: Place[] = [];
  for (const p of list) {
    if (pinned.has(p.slug) || hover === p.slug) { loose.push(p); continue; }
    const pt = map.project([p.lat, p.lng], zoom);
    const k = Math.floor(pt.x / 56) + ":" + Math.floor(pt.y / 56);
    cells.set(k, [...(cells.get(k) ?? []), p]);
  }
  return <>
    {[...cells.values()].map((g) => g.length === 1 ? single(g[0]) : (
      <Marker key={g[0].slug + "+" + g.length} position={[g.reduce((a, p) => a + p.lat, 0) / g.length, g.reduce((a, p) => a + p.lng, 0) / g.length]}
        title={t("{n} мест", { n: g.length })} alt={t("{n} мест", { n: g.length })}
        icon={L.divIcon({ className: "", iconSize: [36, 36], iconAnchor: [18, 18], html: `<div class="cluster">${g.length}</div>` })}
        eventHandlers={{ click: (e) => map.setView(e.latlng, Math.min(zoom + 2, 17)) }} />))}
    {loose.map(single)}
  </>;
}

/** Точка внутри многоугольника (луч вправо). */
function inside(lat: number, lng: number, poly: [number, number][]) {
  let ins = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [yi, xi] = poly[i], [yj, xj] = poly[j];
    if ((yi > lat) !== (yj > lat) && lng < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) ins = !ins;
  }
  return ins;
}

const SORTS = [{ v: "match" as const, t: "Подходящие" }, { v: "near" as const, t: "Ближе" }, { v: "cheap" as const, t: "Дешевле" }, { v: "rating" as const, t: "Рейтинг" }];

export default function Explore({ query }: { query: string }) {
  const { places, result, loc, setLoc, filters, setFilters, moods, loading, searching, search, toast } = useStore();
  const [hover, setHover] = useState<string | null>(null);
  const [pick, setPick] = useState(query.includes("pick"));
  const [limit, setLimit] = useState(40);
  const [q, setQ] = useState("");
  const [walk, setWalk] = useState<number | null>(null); // минуты пешком; null — зона выключена
  const [zone, setZone] = useState<[number, number][] | null>(null);
  const [zoneState, setZoneState] = useState<"idle" | "loading" | "fail">("idle");
  useEffect(() => {
    if (!walk) { setZone(null); return; }
    setZoneState("loading");
    api.isochrone(loc.lat, loc.lng, walk).then((z) => { setZone(z); setZoneState("idle"); }).catch(() => { setZone(null); setZoneState("fail"); });
  }, [walk, loc.lat, loc.lng]);

  const ranked = useMemo(() => new Map((result?.items ?? []).map((it, i) => [it.place.slug, { rank: i + 1, reasons: it.reasons }])), [result]);
  const rest = useMemo(() => {
    let l = places.filter((p) => !ranked.has(p.slug));
    if (filters.mood) l = l.filter((p) => (p.moods[filters.mood!] ?? 0) > 0);
    if (filters.budget !== null) l = l.filter((p) => p.avgCheckKzt <= filters.budget!);
    if (filters.openNow) l = l.filter((p) => (minutesOpen(p) ?? 1) > 0);
    if (filters.outdoor) l = l.filter((p) => p.outdoor);
    if (zone) l = l.filter((p) => inside(p.lat, p.lng, zone));
    const needle = q.trim().toLowerCase();
    if (needle) l = l.filter((p) => (p.name + " " + p.address + " " + catName(p.category)).toLowerCase().includes(needle));
    const d = (p: typeof l[number]) => distanceM(loc, p);
    return l.sort((a, b) => filters.sort === "near" ? d(a) - d(b)
      : filters.sort === "cheap" ? a.avgCheckKzt - b.avgCheckKzt || d(a) - d(b)
      : filters.sort === "rating" ? (b.dgis?.rating ?? 0) - (a.dgis?.rating ?? 0) || (b.dgis?.reviewCount ?? 0) - (a.dgis?.reviewCount ?? 0)
      : (b.moods[filters.mood ?? ""] ?? 0) - (a.moods[filters.mood ?? ""] ?? 0) || d(a) - d(b));
  }, [places, ranked, filters, loc, zone, q]);

  const shown = [...(result?.items.map((i) => i.place) ?? []), ...rest];
  const pts = useMemo<[number, number][]>(() => zone ?? [[loc.lat, loc.lng], ...shown.slice(0, 8).map((p) => [p.lat, p.lng] as [number, number])],
    [loc, result, zone]); // eslint-disable-line
  const token = loc.lat + "," + loc.lng + (result ? "r" : "a") + (zone ? "z" + walk : "");

  return (
    <div className="explore">
      <section className="ex-list">
        <header className="ex-head">
          <h1>{filters.mood ? t("Настроение: ") + (moods[filters.mood] ?? "").toLowerCase() : t("Все места")}</h1>
          <p className="muted small">{shown.length} {shown.length === 1 ? t("место") : t("мест")} {t("· от «")}{locLabel(loc)}»</p>
        </header>
        <div className="ex-filters">
          <label className="ex-search"><Icon name="search" size={18} />
            <input type="search" value={q} onChange={(e) => { setQ(e.target.value); setLimit(40); }} placeholder={t("Название, адрес или категория")} aria-label={t("Поиск в списке")} /></label>
          <Segmented label={t("Настроение")} value={filters.mood} onChange={(v) => setFilters({ mood: v })}
            options={[{ v: null, t: t("Любое") }, ...Object.entries(moods).map(([v, t]) => ({ v: v as string | null, t }))]} />
          <div className="chips">
            <button className={"chip" + (filters.openNow ? " on" : "")} aria-pressed={filters.openNow} onClick={() => setFilters({ openNow: !filters.openNow })}>{t("Открыто сейчас")}</button>
            <button className={"chip" + (filters.outdoor ? " on" : "")} aria-pressed={filters.outdoor} onClick={() => setFilters({ outdoor: !filters.outdoor })}>{t("На улице")}</button>
            <button className={"chip" + (filters.budget === 0 ? " on" : "")} aria-pressed={filters.budget === 0} onClick={() => setFilters({ budget: filters.budget === 0 ? null : 0 })}>{t("Бесплатно")}</button>
          </div>
          <div className="walk-row"><span className="lbl">{t("Пешком от точки")}</span>
            <Segmented label={t("Пешая доступность")} value={walk} onChange={setWalk}
              options={[{ v: null as number | null, t: t("Любое") }, { v: 10, t: t("10 мин") }, { v: 15, t: t("15 мин") }, { v: 20, t: t("20 мин") }]} />
            {zoneState === "loading" && <small className="muted">{t("Строим зону доступности…")}</small>}
            {zoneState === "fail" && <small className="err">{t("Зона доступности сейчас недоступна")}</small>}</div>
          <div className="sort-row"><Segmented label={t("Сортировка")} value={filters.sort} options={SORTS.map((s) => ({ ...s, t: t(s.t) }))} onChange={(v) => setFilters({ sort: v })} />
            <Btn kind="quiet" icon="compass" onClick={async () => { if (await search()) toast(t("Подборка обновлена")); }} disabled={searching}>{searching ? "…" : t("Подобрать")}</Btn></div>
        </div>

        {result?.relaxed.map((r) => <p key={r} className="note">{r}</p>)}
        {result?.weather && <p className="muted small weather"><Icon name="sun" size={16} />{t("Сейчас")} {result.weather.label}</p>}

        <div className="ex-scroll">
          {loading && [0, 1, 2, 3].map((k) => <Skeleton key={k} h={92} />)}
          {result && result.items.length > 0 && <h2 className="grp">{t("Рекомендации")}</h2>}
          {result?.items.map((it, i) => <PlaceRow key={it.place.slug} p={it.place} rank={i + 1} reasons={it.reasons} active={hover === it.place.slug} onHover={setHover} />)}
          {result && result.items.length === 0 && <p className="note">{t("По заданным условиям ничего не найдено. Измените фильтры.")}</p>}
          {result && rest.length > 0 && <h2 className="grp">{t("Ещё места")}</h2>}
          {rest.slice(0, limit).map((p) => <PlaceRow key={p.slug} p={p} active={hover === p.slug} onHover={setHover} />)}
          {rest.length > limit && <Btn kind="ghost" onClick={() => setLimit(limit + 40)}>{t("Показать ещё (")}{rest.length - limit})</Btn>}
          {!loading && shown.length === 0 && (
            <Empty icon="filter" title={t("Ничего не найдено")} text={t("Отключите часть фильтров, чтобы увидеть больше мест.")}
              action={<Btn kind="ghost" onClick={() => setFilters({ mood: null, budget: null, openNow: false, outdoor: false })}>{t("Сбросить фильтры")}</Btn>} />)}
        </div>
      </section>

      <section className="ex-map" aria-label={t("Карта")}>
        <MapContainer center={[loc.lat, loc.lng]} zoom={13} className="map" zoomControl>
          <TileLayer attribution='&copy; OpenStreetMap'
            url="https://tile.openstreetmap.org/{z}/{x}/{y}.png" />
          <Fit points={pts} token={token} />
          <Picker on={pick} onPick={(lat, lng) => { setLoc({ lat, lng, source: "map", label: t("Точка на карте") }); setPick(false); toast(t("Точка отсчёта выбрана")); }} />
          {zone && <Polygon positions={zone} pathOptions={{ color: "#a44b37", weight: 1.5, fillOpacity: 0.07, dashArray: "4 4" }} />}
          <Marker position={[loc.lat, loc.lng]} icon={me} interactive={false} keyboard={false} />
          {loc.accuracyM ? <Circle center={[loc.lat, loc.lng]} radius={loc.accuracyM} pathOptions={{ color: "#a44b37", weight: 1, fillOpacity: 0.08 }} /> : null}
          <Clusters list={places} pinned={new Set(ranked.keys())} hover={hover} setHover={setHover}
            icon={(p) => { const r = ranked.get(p.slug); return pin(r ? String(r.rank) : "", hover === p.slug ? "on" : r ? "rank" : "dot"); }} />
        </MapContainer>
        <Btn kind={pick ? "primary" : "ghost"} className="map-pick" icon="pin" onClick={() => setPick(!pick)} aria-pressed={pick}>
          {pick ? t("Выберите точку на карте") : t("Указать точку")}
        </Btn>
      </section>
    </div>
  );
}
