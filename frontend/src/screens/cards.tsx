import type { Place } from "../api";
import { Icon } from "../icons";
import { CATEGORY_NAME } from "../icons";
import { useStore } from "../store";
import { Glyph, OpenBadge } from "../ui";
import { distanceM, fmtDist, fmtMoney, fmtRating, walkText } from "../util";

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
          <small>{CATEGORY_NAME[p.category]} · {fmtDist(d)} по прямой · {walkText(d)}</small>
          <small>{fmtMoney(p.avgCheckKzt)}{fmtRating(p) ? <> · <span className="rating">{fmtRating(p)}</span></> : null}</small>
          {reasons?.length ? <small className="why">{reasons.slice(0, 3).join(" · ")}</small> : null}
          <span className="row-badges"><OpenBadge p={p} /></span>
        </span>
      </button>
      <button className={"icon-btn" + (on ? " active" : "")} aria-label={on ? "Убрать из сохранённого" : "Сохранить"} aria-pressed={on} onClick={() => toggleSaved(p.slug)}>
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
      <small>{CATEGORY_NAME[p.category]} · {fmtDist(d)}{p.dgis?.rating ? ` · рейтинг ${p.dgis.rating.toFixed(1).replace(".", ",")}` : ""}</small>
      <OpenBadge p={p} />
    </button>
  );
}
