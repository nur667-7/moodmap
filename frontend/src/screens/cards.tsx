import type { Place } from "../api";
import { Icon } from "../icons";
import { catName } from "../icons";
import { useStore } from "../store";
import { Glyph, OpenBadge } from "../ui";
import { distanceM, fmtDist, fmtMoney, fmtRating, num1, walkText } from "../util";
import { plural, t } from "../i18n";

export function PlaceRow({ p, active, rank, reasons, onHover }: {
  p: Place; active?: boolean; rank?: number; reasons?: string[]; onHover?: (slug: string | null) => void;
}) {
  const { go, saved, toggleSaved, loc } = useStore();
  const d = distanceM(loc, p);
  const on = saved.includes(p.slug);
  return (
    <article className={"row-card" + (active ? " active" : "")} onMouseEnter={() => onHover?.(p.slug)} onMouseLeave={() => onHover?.(null)}>
      <button className="row-main" onClick={() => go("/place/" + p.slug)}>
        <Glyph p={p} />
        <span className="row-text">
          <span className="row-title">{rank ? <i className="rank">{rank}</i> : null}{p.name}</span>
          <small className="meta"><span>{catName(p.category)}</span><span>{fmtDist(d)}</span><span>{walkText(d)}</span></small>
          <small>{fmtMoney(p.avgCheckKzt)}{p.dgis?.rating ? <> · <span className="rating">{t("Рейтинг {r}", { r: num1(p.dgis.rating) })}</span></> : null}</small>
          {reasons?.length ? <small className="why">{reasons.slice(0, 3).join(" · ")}</small> : null}
          <span className="row-badges"><OpenBadge p={p} /></span>
        </span>
      </button>
      <button className={"icon-btn" + (on ? " active" : "")} aria-label={on ? t("Убрать из сохранённого") : t("Сохранить")} aria-pressed={on} onClick={() => toggleSaved(p.slug)}>
        <Icon name="bookmark" />
      </button>
    </article>
  );
}

export function PlaceTile({ p }: { p: Place }) {
  const { go, loc } = useStore();
  const d = distanceM(loc, p);
  return (
    <button className="tile" onClick={() => go("/place/" + p.slug)}>
      <Glyph p={p} size="lg" />
      <b>{p.name}</b>
      <small>{catName(p.category)} · {fmtDist(d)}{p.dgis?.rating ? " · " + t("рейтинг {r}", { r: num1(p.dgis.rating) }) : ""}</small>
      <OpenBadge p={p} />
    </button>
  );
}
