import { useState } from "react";
import { useStore } from "../store";
import { Btn, Empty, Glyph } from "../ui";
import { COLLECTIONS } from "../util";
import { PlaceRow, PlaceTile } from "./cards";
import { plural, t } from "../i18n";

export function Saved() {
  const { saved, places, user, go } = useStore();
  const list = saved.map((s) => places.find((p) => p.slug === s)).filter((p) => !!p);
  return (
    <div className="page">
      <header className="page-head"><p className="eyebrow">{t("Библиотека")}</p><h1>{t("Сохранённое")}</h1></header>
      {!user ? <Empty icon="lock" title={t("Нужен аккаунт")} text={t("Войдите, чтобы сохранять места и открывать их с любого устройства.")} action={<Btn onClick={() => go("/login")}>{t("Войти")}</Btn>} />
        : list.length === 0 ? <Empty icon="bookmark" title={t("Список пуст")} text={t("Откройте страницу места и нажмите «Сохранить».")} action={<Btn onClick={() => go("/explore")}>{t("Найти место")}</Btn>} />
        : <div className="list-2">{list.map((p) => p && <PlaceRow key={p.slug} p={p} />)}</div>}
    </div>
  );
}

export function Collections() {
  const { places } = useStore();
  const [open, setOpen] = useState<string | null>(() => new URLSearchParams(location.search).get("c"));
  const cur = COLLECTIONS.find((c) => c.id === open);
  return (
    <div className="page">
      <header className="page-head"><p className="eyebrow">{t("Редакция")}</p><h1>{t("Подборки")}</h1></header>
      <div className="coll-grid">
        {COLLECTIONS.map((c) => {
          const n = places.filter(c.match).length;
          return (
            <button key={c.id} className={"coll" + (open === c.id ? " on" : "")} aria-pressed={open === c.id} onClick={() => setOpen(open === c.id ? null : c.id)}>
              <span className="coll-pics" aria-hidden>{places.filter(c.match).sort((a, b) => Number(!!b.photoUrl) - Number(!!a.photoUrl)).slice(0, 3).map((p) => <Glyph key={p.slug} p={p} size="sm" />)}</span>
              <b>{t(c.title)}</b><span>{t(c.text)}</span><small>{n} {plural(n, ["место", "места", "мест"])}</small>
            </button>);
        })}
      </div>
      {cur && (
        <section className="section"><div className="section-head"><h2>{t(cur.title)}</h2></div>
          <div className="tile-grid">{places.filter(cur.match).map((p) => <PlaceTile key={p.slug} p={p} />)}</div></section>
      )}
    </div>
  );
}
