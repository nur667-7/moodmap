import { useEffect, useState } from "react";
import { MapContainer, Marker, Polyline, TileLayer, useMap } from "react-leaflet";
import L from "leaflet";
import { api, dgis, dgisReviews, errText, type Route, type VisitResult } from "../api";
import { locateExact } from "../geo";
import { catName, Icon } from "../icons";
import { useStore } from "../store";
import { Badge, Btn, Empty, Glyph, OpenBadge, Skeleton } from "../ui";
import { DAYS, DAY_RU, NOISE, todayHours, almatyClock, describe, distanceM, fmtDist, fmtDuration, fmtMoney, fmtRating, walkMin } from "../util";
import { PlaceRow } from "./cards";
import { ReportDialog, ReviewsBlock } from "./Community";
import { plural, t } from "../i18n";

const pinIcon = L.divIcon({ className: "", iconSize: [30, 30], iconAnchor: [15, 15], html: '<div class="pin on"></div>' });
const meIcon = L.divIcon({ className: "", iconSize: [16, 16], iconAnchor: [8, 8], html: '<div class="me small"></div>' });
function FitRoute({ line }: { line: [number, number][] }) {
  const map = useMap();
  useEffect(() => { if (line.length > 1) map.fitBounds(line, { padding: [18, 18] }); }, [line, map]);
  return null;
}
const XP_LABEL: Record<string, string> = { VISIT: "Визит", FIRST_PLACE: "Первое посещение", FIRST_MOOD: "Новое настроение", QUEST: "Задание", VOTE: "Оценка" };

function Celebration({ r, name, onClose }: { r: VisitResult; name: string; onClose: () => void }) {
  const { moods, toast } = useStore();
  const [picked, setPicked] = useState<string[]>([]);
  const [voted, setVoted] = useState(false);
  const gained = r.xp.reduce((s, x) => s + x.amount, 0);
  const vote = async () => { try { await api.vote(r.visitId, picked); setVoted(true); toast(t("Оценка сохранена, +5 XP")); } catch (e) { toast(errText(e)); } };
  return (
    <div className="modal" role="dialog" aria-modal="true" aria-label={t("Визит засчитан")}>
      <div className="sheet">
        <p className="eyebrow">{t("Визит засчитан")}</p>
        <h2 className="sheet-title">{name}</h2>
        <p className="big-xp">+{gained} <span>XP</span></p>
        <ul className="plain">{r.xp.map((x, n) => <li key={n}><span>{XP_LABEL[x.type] ? t(XP_LABEL[x.type]) : x.type}</span><b>+{x.amount}</b></li>)}</ul>
        {r.levelUp && <p className="note">{t("Новый уровень:")} {r.level}</p>}
        <p className="muted">{t("Серия")} {r.streak.current} {t("нед.")}{r.streak.extended ? t(", продлена") : ""} {t("· всего")} {r.totalXp} XP</p>
        {r.completedQuests.map((q) => <p key={q.code} className="note">{t("Задание выполнено:")} {q.title} (+{q.xp})</p>)}
        {r.newAchievements.map((a) => <p key={a.code} className="note">{t("Достижение:")} {a.title}</p>)}
        {!voted && (<>
          <h3>{t("Оцените атмосферу места")}</h3>
          <div className="chips">{Object.entries(moods).map(([c, n]) => (
            <button key={c} className={"chip" + (picked.includes(c) ? " on" : "")} aria-pressed={picked.includes(c)}
              onClick={() => setPicked(picked.includes(c) ? picked.filter((x) => x !== c) : [...picked, c])}>{n}</button>))}</div>
          <Btn kind="ghost" disabled={!picked.length} onClick={vote}>{t("Отправить оценку")}</Btn>
        </>)}
        <Btn onClick={onClose}>{t("Готово")}</Btn>
      </div>
    </div>
  );
}

export default function PlacePage({ slug }: { slug: string }) {
  const { places, saved, toggleSaved, user, go, refreshProgress, loc, recent, pushRecent, toast, loading } = useStore();
  const p = places.find((x) => x.slug === slug);
  const [busy, setBusy] = useState(false);
  const [res, setRes] = useState<VisitResult | null>(null);
  const [route, setRoute] = useState<Route | null>(null);
  const [reportOpen, setReportOpen] = useState(false);
  const [routeState, setRouteState] = useState<"idle" | "loading" | "fail">("idle");
  useEffect(() => {
    if (!p) return;
    const far = distanceM(loc, p) > 8000; // дальше 8 км пешком не считаем
    setRoute(null); setRouteState(far ? "idle" : "loading");
    if (!far) api.route(p.slug, loc.lat, loc.lng).then((r) => { setRoute(r); setRouteState("idle"); }).catch(() => setRouteState("fail"));
  }, [p?.slug, loc.lat, loc.lng]); // eslint-disable-line
  useEffect(() => { if (p) { pushRecent(p.slug); document.title = p.name + " · MoodMap"; } }, [p?.slug]); // eslint-disable-line
  void recent;

  if (!p) return loading
    ? <div className="page narrow"><Skeleton h={200} /><Skeleton h={32} w="60%" /></div>
    : <div className="page narrow"><Empty icon="pin" title={t("Место не найдено")} text={t("Возможно, ссылка устарела.")} action={<Btn kind="ghost" onClick={() => go("/explore")}>{t("К списку мест")}</Btn>} /></div>;

  const isSaved = saved.includes(p.slug);
  const d = distanceM(loc, p);
  const similar = places.filter((x) => x.slug !== p.slug && x.category === p.category || (x.slug !== p.slug && x.district === p.district)).slice(0, 3);

  const checkIn = async () => {
    if (!user) { toast(t("Войдите, чтобы отмечать визиты")); go("/login"); return; }
    setBusy(true);
    try {
      const l = await locateExact();
      setRes(await api.visit({ slug: p.slug, lat: l.lat, lng: l.lng, accuracyM: l.accuracyM ?? 0 }));
      await refreshProgress();
    } catch (e) {
      toast((e as GeolocationPositionError)?.code === 1 ? t("Разрешите доступ к геолокации в настройках браузера")
        : e instanceof Error && !("status" in e) ? t("Не удалось определить местоположение") : errText(e));
    } finally { setBusy(false); }
  };
  const share = async () => {
    const url = location.href;
    try { if (navigator.share) await navigator.share({ title: p.name, url }); else { await navigator.clipboard.writeText(url); toast(t("Ссылка скопирована")); } } catch { /* отмена */ }
  };

  return (
    <div className="page place">
      <button className="back-link" onClick={() => history.length > 1 ? history.back() : go("/explore")}><Icon name="back" size={18} />{t("Назад")}</button>
      <div className="place-grid">
        <div>
          <figure className="hero-tile"><Glyph p={p} size="lg" />
            {p.photoCredit && <figcaption>{t("Фото:")} {p.photoCredit}</figcaption>}</figure>
          <div className="title-row">
            <div><p className="eyebrow">{catName(p.category)} · {p.address}</p><h1>{p.name}</h1></div>
          </div>
          <div className="row-badges"><OpenBadge p={p} />{fmtRating(p) && <Badge tone="accent">{fmtRating(p)} (2GIS)</Badge>}<Badge>{p.outdoor ? t("На улице") : t("В помещении")}</Badge><Badge>{NOISE[p.noiseLevel - 1]}</Badge></div>
          <dl className="facts">
            <div><dt>{t("Пешком")}</dt>
              {route ? <dd>{route.durationMin} {t("мин")}<small>{fmtDist(route.distanceM)} {t("по маршруту")}</small></dd>
                : <dd>{routeState === "loading" ? "…" : d > 4000 ? t("нет") : `≈ ${walkMin(d)} ${t("мин")}`}<small>{fmtDist(d)} {t("по прямой")}</small></dd>}</div>
            <div><dt>{t("Время")}</dt><dd>{fmtDuration(p.typicalDurationMin)}<small>{t("обычно")}</small></dd></div>
            <div><dt>{t("Цена")}</dt><dd>{fmtMoney(p.avgCheckKzt)}<small>{p.priceEstimated ? t("оценка по категории") : t("на человека")}</small></dd></div>
            <div><dt>{t("Часы")}</dt><dd>{todayHours(p).main}<small>{todayHours(p).note}</small></dd></div>
          </dl>
          <h2>{t("О месте")}</h2>
          <p className="lead-p">{describe(p)}</p>
          {p.dgis?.schedule && (<>
            <h2>{t("Часы работы")}</h2>
            <table className="hours"><tbody>{DAYS.map((d, i) => (
              <tr key={d} className={i === almatyClock().day ? "today" : ""}><th>{DAY_RU[i]}</th>
                <td>{(p.dgis!.schedule![d] ?? []).map(([f, t]) => `${f}–${t}`).join(", ") || t("выходной")}</td></tr>))}</tbody></table>
            {p.dgis.scheduleComment && <p className="muted small">{t("Примечание:")} {p.dgis.scheduleComment}</p>}
          </>)}
          {(p.website || p.phone) && <div className="contacts">
            {p.website && /^https?:\/\//i.test(p.website) && <a href={p.website} target="_blank" rel="noreferrer"><Icon name="globe" size={16} />{p.website.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "")}</a>}
            {p.phone && <a href={"tel:" + p.phone.replace(/[^+\d]/g, "")}><Icon name="phone" size={16} />{p.phone}</a>}</div>}
          <p className="muted small">{route ? t("Время пешком посчитано по пешеходному графу OpenStreetMap.") : routeState === "fail" ? t("Маршрут сейчас недоступен, показана оценка по прямой.") : t("Расстояние и время приблизительные.")} {t("Точный маршрут с транспортом построит 2GIS.")}</p>
          {p.dgis && <p className="muted small">{t("Рейтинг, часы и контакты:")} <a href={dgis(p)} target="_blank" rel="noreferrer">{t("2ГИС")}</a>.</p>}
          {p.source === "osm" && <p className="muted small">{t("Данные:")} <a href={p.osmUrl ?? "#"} target="_blank" rel="noreferrer">OpenStreetMap</a> {t("(ODbL). Место добавлено автоматически и не проверено редакцией.")}</p>}
          <ReviewsBlock slug={p.slug} />
          {similar.length > 0 && <><h2>{t("Похожее рядом")}</h2><div className="stack-col">{similar.map((s) => <PlaceRow key={s.slug} p={s} />)}</div></>}
        </div>

        <aside className="place-side">
          <div className="panel sticky">
            <Btn icon="bookmark" onClick={() => toggleSaved(p.slug)}>{isSaved ? t("Сохранено") : t("Сохранить")}</Btn>
            <Btn kind="ghost" icon="crosshair" onClick={checkIn} disabled={busy}>{busy ? t("Определяем положение…") : t("Отметить визит")}</Btn>
            <a className="btn ghost" href={dgis(p)} target="_blank" rel="noreferrer"><Icon name="route" size={18} />{p.dgis ? t("Открыть в 2GIS") : t("Найти в 2GIS")}</a>
            {dgisReviews(p) && <a className="btn quiet" href={dgisReviews(p)!} target="_blank" rel="noreferrer"><Icon name="star" size={18} />{t("Отзывы в 2GIS")}{p.dgis?.reviewCount ? ` (${p.dgis.reviewCount.toLocaleString("ru")})` : ""}</a>}
            <Btn kind="quiet" icon="share" onClick={share}>{t("Поделиться")}</Btn>
            <Btn kind="quiet" icon="info" onClick={() => setReportOpen(true)}>{t("Сообщить о неточности")}</Btn>
            <div className="mini-map">
              <MapContainer center={[p.lat, p.lng]} zoom={15} className="map" zoomControl={false} dragging={false} scrollWheelZoom={false} doubleClickZoom={false} attributionControl={false}>
                <TileLayer url="https://tile.openstreetmap.org/{z}/{x}/{y}.png" />
                <Marker position={[p.lat, p.lng]} icon={pinIcon} interactive={false} keyboard={false} />
                {route && <><Polyline positions={route.line} pathOptions={{ color: "#a44b37", weight: 4, opacity: .85 }} />
                  <Marker position={[loc.lat, loc.lng]} icon={meIcon} interactive={false} keyboard={false} /><FitRoute line={route.line} /></>}
              </MapContainer>
            </div>
            <p className="muted small">{t("Визит засчитывается в радиусе 150 м от места при точности GPS до 100 м.")}</p>
          </div>
        </aside>
      </div>
      <ReportDialog slug={p.slug} open={reportOpen} onClose={() => setReportOpen(false)} />
      {res && <Celebration r={res} name={p.name} onClose={() => setRes(null)} />}
    </div>
  );
}
