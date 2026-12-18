import { useState } from "react";
import { useStore } from "../store";
import { Btn, Empty } from "../ui";
import { COLLECTIONS } from "../util";
import { PlaceRow, PlaceTile } from "./cards";

export function Saved() {
  const { saved, places, user, go } = useStore();
  const list = saved.map((s) => places.find((p) => p.slug === s)).filter((p) => !!p);
  return (
    <div className="page">
      <header className="page-head"><p className="eyebrow">Библиотека</p><h1>Сохранённое</h1></header>
      {!user ? <Empty icon="lock" title="Нужен аккаунт" text="Войди, чтобы сохранять места и находить их на любом устройстве." action={<Btn onClick={() => go("/login")}>Войти</Btn>} />
        : list.length === 0 ? <Empty icon="bookmark" title="Пока ничего нет" text="Открой место и нажми «Сохранить». Оно появится здесь." action={<Btn onClick={() => go("/explore")}>Найти место</Btn>} />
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
      <header className="page-head"><p className="eyebrow">Редакция</p><h1>Подборки</h1></header>
      <div className="coll-grid">
        {COLLECTIONS.map((c) => {
          const n = places.filter(c.match).length;
          return (
            <button key={c.id} className={"coll" + (open === c.id ? " on" : "")} aria-pressed={open === c.id} onClick={() => setOpen(open === c.id ? null : c.id)}>
              <b>{c.title}</b><span>{c.text}</span><small>{n} {n === 1 ? "место" : "мест"}</small>
            </button>);
        })}
      </div>
      {cur && (
        <section className="section"><div className="section-head"><h2>{cur.title}</h2></div>
          <div className="tile-grid">{places.filter(cur.match).map((p) => <PlaceTile key={p.slug} p={p} />)}</div></section>
      )}
    </div>
  );
}
