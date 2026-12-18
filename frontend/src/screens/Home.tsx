import { useMemo } from "react";
import { Icon } from "../icons";
import { locLabel } from "../geo";
import { useStore } from "../store";
import { Btn, Segmented, Skeleton } from "../ui";
import { distanceM, greeting, minutesOpen } from "../util";
import { PlaceRow } from "./cards";
import { NowBanner, Roulette } from "./Widgets";
import { plural, t } from "../i18n";

const HINT: Record<string, string> = {
  QUIET: "Спокойные места: парки, музеи, библиотеки", INSPIRED: "Галереи, театры, выставки",
  CONNECTED: "Места для встреч: кафе, кино, рынки", ADVENTUROUS: "Активный отдых: горы, видовые точки",
};
const TIMES = [{ v: 30, t: "30 мин" }, { v: 60, t: "1 час" }, { v: 120, t: "2 часа" }, { v: 0, t: "Весь день" }];
const BUDGETS: { v: number | null; t: string }[] = [{ v: 0, t: "Бесплатно" }, { v: 3000, t: "до 3 000 ₸" }, { v: 7000, t: "до 7 000 ₸" }, { v: null, t: "Любой" }];

export default function Home() {
  const { moods, filters, setFilters, search, searching, go, places, loc, user, quests, progress, recent, loading } = useStore();
  const nearby = useMemo(() => places.filter((p) => (minutesOpen(p) ?? 1) > 30)
    .sort((a, b) => distanceM(loc, a) - distanceM(loc, b)).slice(0, 4), [places, loc]);
  const recents = recent.map((s) => places.find((p) => p.slug === s)).filter((p) => !!p).slice(0, 3);
  const run = async () => { if (await search()) go("/explore?r=1"); };
  const active = quests.filter((q) => !q.completed).slice(0, 2);

  return (
    <div className="page">
      <header className="page-head">
        <p className="eyebrow">{t("Алматы")}</p>
        <h1>{greeting()}.<br /><span className="soft">{t("Куда сходить в Алматы")}</span></h1>
        <NowBanner />
      </header>

      <div className="home-grid">
        <section className="panel">
          <h2>{t("Настроение")}</h2>
          <div className="mood-grid" role="radiogroup" aria-label={t("Настроение")}>
            {Object.entries(moods).map(([code, name]) => (
              <button key={code} role="radio" aria-checked={filters.mood === code} className={"mood" + (filters.mood === code ? " on" : "")}
                onClick={() => setFilters({ mood: filters.mood === code ? null : code })}>
                <b>{name}</b><small>{t(HINT[code])}</small>
                <i className="tick"><Icon name="check" size={14} /></i>
              </button>
            ))}
          </div>
          <div className="controls">
            <div><label className="lbl">{t("Сколько времени")}</label><Segmented label={t("Время")} value={filters.time} options={TIMES.map((o) => ({ ...o, t: t(o.t) }))} onChange={(v) => setFilters({ time: v })} /></div>
            <div><label className="lbl">{t("Бюджет")}</label><Segmented label={t("Бюджет")} value={filters.budget} options={BUDGETS.map((o) => ({ ...o, t: t(o.t) }))} onChange={(v) => setFilters({ budget: v })} /></div>
          </div>
          <div className="cta-row">
            <Btn onClick={run} disabled={searching} icon="compass">{searching ? t("Подбираем…") : t("Подобрать места")}</Btn>
            <span className="muted small">{t("Отсчёт от точки:")} {locLabel(loc)}</span>
          </div>
        </section>

        <aside className="stack-col">
          <Roulette />
          <section className="panel plan-promo"><h2>{t("Вечер за 2 часа")}</h2>
            <p className="muted">{t("Маршрут из трёх мест пешком с расписанием и картой.")}</p>
            <Btn kind="ghost" icon="route" onClick={() => go("/plan")}>{t("Собрать маршрут")}</Btn></section>
          {user ? (
            <section className="panel">
              <h2>{t("Эта неделя")}</h2>
              <div className="kpis">
                <div><b>{progress?.streak.current ?? 0}</b><small>{t("нед. серия")}</small></div>
                <div><b>{progress?.level ?? 1}</b><small>{t("уровень")}</small></div>
                <div><b>{progress?.xp ?? 0}</b><small>XP</small></div>
              </div>
              {active.map((q) => (
                <div key={q.code} className="quest-line"><span>{q.title}</span><small>{q.progress}/{q.target}</small></div>))}
              <Btn kind="quiet" onClick={() => go("/me")}>{t("Профиль и задания")}</Btn>
            </section>
          ) : (
            <section className="panel soft-panel">
              <h2>{t("Аккаунт")}</h2>
              <p className="muted">{t("Сохранённые места, история визитов и статистика доступны после регистрации.")}</p>
              <Btn kind="ghost" onClick={() => go("/register")}>{t("Создать аккаунт")}</Btn>
            </section>
          )}
          {recents.length > 0 && (
            <section className="panel"><h2>{t("Недавно просмотренные")}</h2>
              {recents.map((p) => p && <PlaceRow key={p.slug} p={p} />)}</section>
          )}
        </aside>
      </div>

      <section className="section">
        <div className="section-head"><h2>{t("Открыто рядом")}</h2><Btn kind="quiet" onClick={() => go("/explore")}>{t("Все места")}</Btn></div>
        <div className="list-2">
          {loading ? [0, 1, 2, 3].map((k) => <Skeleton key={k} h={96} />) : nearby.map((p) => <PlaceRow key={p.slug} p={p} />)}
        </div>
      </section>
    </div>
  );
}
