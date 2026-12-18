import { useEffect, useMemo, useRef, useState } from "react";
import type { Place } from "../api";
import { catName } from "../icons";
import { useStore } from "../store";
import { Btn, Glyph, OpenBadge } from "../ui";
import { almatyNow, distanceM, fmtDist, fmtRating, minutesOpen } from "../util";
import { plural, t } from "../i18n";

export const badWeather = (w: { tempC: number; precipitation: boolean } | null) => !!w && (w.precipitation || w.tempC < -10 || w.tempC > 35);

/** «Удиви меня»: прокрутка по подходящим местам с замедлением, остановка на случайном. */
export function Roulette() {
  const { places, loc, filters, weather, go } = useStore();
  const [shown, setShown] = useState<Place | null>(null);
  const [spinning, setSpinning] = useState(false);
  const timer = useRef<number>(0);
  const pool = useMemo(() => places.filter((p) =>
    distanceM(loc, p) < 6000 && (minutesOpen(p) ?? 60) >= 45 && !(badWeather(weather) && p.outdoor)
    && (!filters.mood || (p.moods[filters.mood] ?? 0) > 0)), [places, loc, filters.mood, weather]);
  useEffect(() => () => clearTimeout(timer.current), []);

  const spin = () => {
    if (!pool.length || spinning) return;
    setSpinning(true);
    const final = pool[Math.floor(Math.random() * pool.length)];
    let i = 0, delay = 45;
    const step = () => {
      i++; delay *= 1.12;
      if (delay > 420) { setShown(final); setSpinning(false); return; }
      setShown(pool[Math.floor(Math.random() * pool.length)]);
      timer.current = window.setTimeout(step, delay);
    };
    step();
  };

  return (
    <section className="panel roulette">
      <div className="section-head"><h2>{t("Случайный выбор")}</h2><span className="muted small">{pool.length} {t("вариантов в радиусе 6 км")}</span></div>
      {shown ? (
        <button className={"spin-card" + (spinning ? " spinning" : " landed")} onClick={() => !spinning && go("/place/" + shown.slug)} disabled={spinning}>
          <Glyph p={shown} size="md" />
          <span><b>{shown.name}</b><small>{catName(shown.category)} · {fmtDist(distanceM(loc, shown))}{fmtRating(shown) ? " · " + fmtRating(shown) : ""}</small>
            {!spinning && <span className="row-badges"><OpenBadge p={shown} /></span>}</span>
        </button>
      ) : <p className="muted">{t("Система выберет случайное открытое место поблизости")}{filters.mood ? t(" с учётом настроения") : ""}.</p>}
      <Btn kind={shown ? "ghost" : "primary"} icon="star" onClick={spin} disabled={spinning || !pool.length}>{spinning ? t("Подбор…") : shown ? t("Другой вариант") : t("Выбрать случайно")}</Btn>
    </section>
  );
}

/** Баннер «сейчас»: погода, закат и совет, что с этим делать. */
export function NowBanner() {
  const { weather, places, loc, go, setFilters } = useStore();
  if (!weather) return null;
  const now = almatyNow();
  const sunset = weather.sunset ? +weather.sunset.slice(0, 2) * 60 + +weather.sunset.slice(3) : null;
  const toSunset = sunset !== null ? sunset - now : null;
  const view = places.filter((p) => p.category === "viewpoint" && (minutesOpen(p) ?? 60) > 30)
    .sort((a, b) => distanceM(loc, a) - distanceM(loc, b))[0];
  let tip: { text: string; act: () => void; label: string } | null = null;
  if (badWeather(weather)) tip = { text: weather.tempC < -10 ? t("Мороз: рекомендуем места в помещении.") : t("Осадки: рекомендуем места в помещении."), label: t("Места в помещении"), act: () => { setFilters({ outdoor: false, sort: "rating" }); go("/collections?c=culture"); } };
  else if (toSunset !== null && toSunset > 25 && toSunset < 150 && view) tip = { text: t("До заката {n} мин. Ближайшая видовая точка: «{name}».", { n: Math.round(toSunset), name: view.name }), label: t("Открыть"), act: () => go("/place/" + view.slug) };
  else if (toSunset !== null && toSunset <= 0) tip = { text: t("После заката: кино, театр или кафе."), label: t("Вечер за 2 часа"), act: () => go("/plan") };
  return (
    <div className="now">
      <div className="now-main"><b>{Math.round(weather.tempC)}°</b>
        <span>{weather.precipitation ? t("Осадки") : t("Без осадков")}{weather.sunset ? " · " + t("закат в {time}", { time: weather.sunset }) : ""}</span></div>
      {tip && <div className="now-tip"><span>{tip.text}</span><Btn kind="quiet" onClick={tip.act}>{tip.label}</Btn></div>}
    </div>
  );
}

