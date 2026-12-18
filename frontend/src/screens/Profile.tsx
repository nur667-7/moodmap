import { useMemo, useState } from "react";
import { api } from "../api";
import { Icon } from "../icons";
import { useStore, type Theme } from "../store";
import { Btn, Empty, Link, Segmented } from "../ui";
import { weekStart } from "../util";

function Ring({ value, max, label }: { value: number; max: number; label: string }) {
  const r = 44, c = 2 * Math.PI * r, f = Math.min(1, value / Math.max(max, 1));
  return (
    <svg width="112" height="112" viewBox="0 0 112 112" role="img" aria-label={`Уровень ${label}, ${Math.round(f * 100)}% до следующего`}>
      <circle cx="56" cy="56" r={r} fill="none" stroke="var(--line)" strokeWidth="8" />
      <circle cx="56" cy="56" r={r} fill="none" stroke="var(--accent)" strokeWidth="8" strokeLinecap="round" strokeDasharray={`${c * f} ${c}`} transform="rotate(-90 56 56)" />
      <text x="56" y="52" textAnchor="middle" className="ring-n">{label}</text>
      <text x="56" y="70" textAnchor="middle" className="ring-s">уровень</text>
    </svg>
  );
}

export function Me() {
  const { user, progress, quests, go, places } = useStore();
  const weeks = useMemo(() => {
    const now = weekStart(new Date()).getTime(), W = 7 * 864e5;
    const bins = Array.from({ length: 8 }, (_, i) => ({ t: now - (7 - i) * W, n: 0 }));
    progress?.visited.forEach((v) => { const t = weekStart(new Date(v.at)).getTime(); const b = bins.find((x) => x.t === t); if (b) b.n++; });
    return bins;
  }, [progress]);
  if (!user) return <div className="page"><header className="page-head"><h1>Профиль</h1></header>
    <Empty icon="user" title="Требуется вход" text="Статистика визитов, уровень и задания доступны после входа." action={<Btn onClick={() => go("/login")}>Войти</Btn>} /></div>;
  const pr = progress, max = Math.max(...weeks.map((w) => w.n), 1);
  const name = (s: string) => places.find((p) => p.slug === s)?.name ?? s;
  return (
    <div className="page">
      <header className="page-head"><p className="eyebrow">{user.email}</p><h1>{user.name}</h1></header>
      <div className="profile-grid">
        <section className="panel level">
          {pr && <Ring value={pr.xp - pr.xpForCurrent} max={pr.xpForNext - pr.xpForCurrent} label={String(pr.level)} />}
          <div><h2>{pr?.xp ?? 0} XP</h2>
            <p className="muted">До уровня {(pr?.level ?? 1) + 1} осталось {pr ? pr.xpForNext - pr.xp : 100} XP</p>
            <p className="streak"><Icon name="flame" size={18} /> Серия {pr?.streak.current ?? 0} нед. <span className="muted">· рекорд {pr?.streak.longest ?? 0}</span></p></div>
        </section>
        <section className="panel"><h2>Визиты по неделям</h2>
          <div className="bars" role="img" aria-label="Визиты за последние 8 недель">
            {weeks.map((w) => <div key={w.t} className="bar"><i style={{ height: `${(w.n / max) * 100}%` }} className={w.n ? "has" : ""} /><small>{w.n || ""}</small></div>)}
          </div></section>
        <section className="panel"><h2>Задания недели</h2>
          {quests.map((q) => (
            <div key={q.code} className={"quest" + (q.completed ? " done" : "")}>
              <div className="quest-top"><span>{q.title}</span><b>{q.completed ? "Готово" : `+${q.xp} XP`}</b></div>
              <progress value={q.progress} max={q.target} aria-label={q.title} /></div>))}
          {quests.length === 0 && <p className="muted">Задания появятся после первого входа.</p>}</section>
        <section className="panel"><h2>Достижения</h2>
          {pr?.achievements.length ? <div className="chips">{pr.achievements.map((a) => <span key={a.code} className="chip static on">{a.title}</span>)}</div>
            : <p className="muted">Пока нет. Отметьте первый визит.</p>}
          <h2 style={{ marginTop: 20 }}>Последние визиты</h2>
          {pr?.visited.length ? pr.visited.slice(0, 6).map((v) => (
            <button key={v.slug + v.at} className="line-btn" onClick={() => go("/place/" + v.slug)}><span>{name(v.slug)}</span><small>{new Date(v.at).toLocaleDateString("ru")}</small></button>))
            : <p className="muted">Пока пусто.</p>}</section>
      </div>
    </div>
  );
}

export function Settings() {
  const { theme, setTheme, user, logout, toast, progress, saved, go, loc } = useStore();
  const [confirm, setConfirm] = useState(false);
  const exportData = () => { location.href = "/api/me/export"; toast("Готовим файл с данными…"); };
  return (
    <div className="page narrow">
      <header className="page-head"><p className="eyebrow">Приложение</p><h1>Настройки</h1></header>
      <section className="panel"><h2>Оформление</h2>
        <Segmented<Theme> label="Тема" value={theme} onChange={setTheme} options={[{ v: "system", t: "Как в системе" }, { v: "light", t: "Светлая" }, { v: "dark", t: "Тёмная" }]} /></section>
      <section className="panel"><h2>Клавиши</h2>
        <dl className="keys"><dt><kbd>Ctrl</kbd> <kbd>K</kbd> или <kbd>/</kbd></dt><dd>поиск по местам и разделам</dd>
          <dt><kbd>Esc</kbd></dt><dd>закрыть окно</dd></dl></section>
      <section className="panel"><h2>Приватность</h2>
        <p className="muted">Координаты визитов не сохраняются: храним только расстояние до места и точность. Точка отсчёта хранится в вашем браузере. Для пешеходного маршрута сервер отправляет в OSRM (FOSSGIS) точку старта, округлённую примерно до 10 м.</p>
        {user && <Btn kind="ghost" icon="download" onClick={exportData}>Скачать мои данные</Btn>}</section>
      {user ? (
        <section className="panel"><h2>Аккаунт</h2><p className="muted">{user.email}</p>
          <Btn kind="ghost" onClick={logout}>Выйти</Btn>
          {!confirm ? <Btn kind="quiet" icon="trash" onClick={() => setConfirm(true)}>Удалить аккаунт</Btn>
            : <div className="note danger"><p>Аккаунт и все данные будут удалены без возможности восстановления.</p>
              <div className="two"><Btn onClick={async () => { await api.deleteAccount(); await logout(); }}>Удалить навсегда</Btn><Btn kind="ghost" onClick={() => setConfirm(false)}>Отмена</Btn></div></div>}</section>
      ) : <section className="panel"><h2>Аккаунт</h2><Btn onClick={() => go("/login")}>Войти</Btn></section>}
      <p className="muted small"><Link to="/privacy">Политика конфиденциальности</Link> · <Link to="/terms">Условия</Link> · <Link to="/about">Источники</Link></p>
      <p className="muted small">MoodMap 0.3 · Алматы. Карты и часть мест: © OpenStreetMap contributors (ODbL). Маршруты: OSRM / FOSSGIS. Фото: Wikimedia Commons (автор и лицензия на странице места). Погода: Open-Meteo.</p>
    </div>
  );
}
