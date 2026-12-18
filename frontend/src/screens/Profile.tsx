import { useEffect, useMemo, useState, type FormEvent } from "react";
import { api, errText } from "../api";
import { Icon } from "../icons";
import { useStore, type Lang, type Theme } from "../store";
import { Btn, Empty, Link, Segmented } from "../ui";
import { weekStart } from "../util";
import { plural, t } from "../i18n";

function Ring({ value, max, label }: { value: number; max: number; label: string }) {
  const r = 44, c = 2 * Math.PI * r, f = Math.min(1, value / Math.max(max, 1));
  return (
    <svg width="112" height="112" viewBox="0 0 112 112" role="img" aria-label={t("Уровень {n}, {p}% до следующего", { n: label, p: Math.round(f * 100) })}>
      <circle cx="56" cy="56" r={r} fill="none" stroke="var(--line)" strokeWidth="8" />
      <circle cx="56" cy="56" r={r} fill="none" stroke="var(--accent)" strokeWidth="8" strokeLinecap="round" strokeDasharray={`${c * f} ${c}`} transform="rotate(-90 56 56)" />
      <text x="56" y="52" textAnchor="middle" className="ring-n">{label}</text>
      <text x="56" y="70" textAnchor="middle" className="ring-s">{t("уровень")}</text>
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
  if (!user) return <div className="page"><header className="page-head"><h1>{t("Профиль")}</h1></header>
    <Empty icon="user" title={t("Требуется вход")} text={t("Статистика визитов, уровень и задания доступны после входа.")} action={<Btn onClick={() => go("/login")}>{t("Войти")}</Btn>} /></div>;
  const pr = progress, max = Math.max(...weeks.map((w) => w.n), 1);
  const name = (s: string) => places.find((p) => p.slug === s)?.name ?? s;
  return (
    <div className="page">
      <header className="page-head"><p className="eyebrow">{user.email}</p><h1>{user.name}</h1></header>
      <div className="profile-grid">
        <section className="panel level">
          {pr && <Ring value={pr.xp - pr.xpForCurrent} max={pr.xpForNext - pr.xpForCurrent} label={String(pr.level)} />}
          <div><h2>{pr?.xp ?? 0} XP</h2>
            <p className="muted">{t("До уровня")} {(pr?.level ?? 1) + 1} {t("осталось")} {pr ? pr.xpForNext - pr.xp : 100} XP</p>
            <p className="streak"><Icon name="flame" size={18} /> {t("Серия")} {pr?.streak.current ?? 0} {t("нед.")} <span className="muted">{t("· рекорд")} {pr?.streak.longest ?? 0}</span></p></div>
        </section>
        <section className="panel"><h2>{t("Визиты по неделям")}</h2>
          <div className="bars" role="img" aria-label={t("Визиты за последние 8 недель")}>
            {weeks.map((w) => <div key={w.t} className="bar"><i style={{ height: `${(w.n / max) * 100}%` }} className={w.n ? "has" : ""} /><small>{w.n || ""}</small></div>)}
          </div></section>
        <section className="panel"><h2>{t("Задания недели")}</h2>
          {quests.map((q) => (
            <div key={q.code} className={"quest" + (q.completed ? " done" : "")}>
              <div className="quest-top"><span>{q.title}</span><b>{q.completed ? t("Готово") : `+${q.xp} XP`}</b></div>
              <progress value={q.progress} max={q.target} aria-label={q.title} /></div>))}
          {quests.length === 0 && <p className="muted">{t("Задания появятся после первого входа.")}</p>}</section>
        <section className="panel"><h2>{t("Достижения")}</h2>
          {pr?.achievements.length ? <div className="chips">{pr.achievements.map((a) => <span key={a.code} className="chip static on">{a.title}</span>)}</div>
            : <p className="muted">{t("Пока нет. Отметьте первый визит.")}</p>}
          <h2 style={{ marginTop: 20 }}>{t("Последние визиты")}</h2>
          {pr?.visited.length ? pr.visited.slice(0, 6).map((v) => (
            <button key={v.slug + v.at} className="line-btn" onClick={() => go("/place/" + v.slug)}><span>{name(v.slug)}</span><small>{new Date(v.at).toLocaleDateString("ru")}</small></button>))
            : <p className="muted">{t("Пока пусто.")}</p>}</section>
      </div>
    </div>
  );
}

const b64ToBytes = (s: string) => { const b = atob((s + "=".repeat((4 - (s.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/")); return Uint8Array.from(b, (c) => c.charCodeAt(0)); };

/** Web Push: подписка через service worker, ключ VAPID берётся с сервера. */
function PushToggle() {
  const { toast } = useStore();
  const supported = "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
  const [on, setOn] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (supported) api.pushStatus().then((s) => setOn(s.subscribed)).catch(() => setOn(false)); }, [supported]);
  if (!supported) return <p className="muted">{t("Браузер не поддерживает уведомления. На iPhone они работают после добавления сайта на экран «Домой».")}</p>;
  const enable = async () => {
    setBusy(true);
    try {
      if (await Notification.requestPermission() !== "granted") { toast(t("Уведомления запрещены в настройках браузера")); return; }
      const reg = await navigator.serviceWorker.ready;
      const { publicKey } = await api.pushKey();
      const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToBytes(publicKey) });
      await api.pushSubscribe(sub.toJSON()); setOn(true); toast(t("Уведомления включены"));
    } catch { toast(t("Не удалось включить уведомления")); } finally { setBusy(false); }
  };
  const disable = async () => {
    setBusy(true);
    try {
      const sub = await (await navigator.serviceWorker.ready).pushManager.getSubscription();
      if (sub) { await api.pushUnsubscribe(sub.endpoint); await sub.unsubscribe(); }
      setOn(false); toast(t("Уведомления выключены"));
    } finally { setBusy(false); }
  };
  return (<>
    <p className="muted">{t("Не больше двух уведомлений в неделю: новые задания по понедельникам и напоминание о серии в воскресенье.")}</p>
    <div className="two">
      {on ? <Btn kind="ghost" onClick={disable} disabled={busy}>{t("Выключить уведомления")}</Btn> : <Btn onClick={enable} disabled={busy || on === null}>{t("Включить уведомления")}</Btn>}
      {on && <Btn kind="quiet" onClick={() => api.pushTest().then((r) => toast(r.delivered ? t("Тестовое уведомление отправлено") : t("Не доставлено")))}>{t("Проверить")}</Btn>}
    </div>
  </>);
}

/** Смена имени и пароля. */
function AccountForm() {
  const { user, toast, refreshUser } = useStore();
  const [name, setName] = useState(user?.name ?? "");
  const [cur, setCur] = useState("");
  const [next, setNext] = useState("");
  const [busy, setBusy] = useState(false);
  const saveName = async (e: FormEvent) => {
    e.preventDefault(); setBusy(true);
    try { await api.updateProfile(name); await refreshUser(); toast(t("Имя сохранено")); } catch (x) { toast(errText(x)); } finally { setBusy(false); }
  };
  const savePw = async (e: FormEvent) => {
    e.preventDefault(); setBusy(true);
    try { await api.changePassword(cur, next); setCur(""); setNext(""); toast(t("Пароль изменён")); } catch (x) { toast(errText(x)); } finally { setBusy(false); }
  };
  return (<>
    <form className="inline-form" onSubmit={saveName}>
      <label className="field"><span>{t("Имя")}</span><input value={name} maxLength={60} onChange={(e) => setName(e.target.value)} autoComplete="name" /></label>
      <Btn kind="ghost" type="submit" disabled={busy || !name.trim() || name.trim() === user?.name}>{t("Сохранить")}</Btn>
    </form>
    <form className="pw-form" onSubmit={savePw}>
      <h3>{t("Смена пароля")}</h3>
      <div className="two">
        <label className="field"><span>{t("Текущий пароль")}</span><input type="password" value={cur} onChange={(e) => setCur(e.target.value)} autoComplete="current-password" /></label>
        <label className="field"><span>{t("Новый пароль")}</span><input type="password" value={next} onChange={(e) => setNext(e.target.value)} autoComplete="new-password" minLength={8} /></label>
      </div>
      <Btn kind="ghost" type="submit" disabled={busy || !cur || next.length < 8}>{t("Изменить пароль")}</Btn>
    </form>
  </>);
}

export function Settings() {
  const { theme, setTheme, user, logout, toast, go, lang, setLang } = useStore();
  const [confirm, setConfirm] = useState(false);
  const exportData = () => { location.href = "/api/me/export"; toast(t("Готовим файл с данными…")); };
  return (
    <div className="page narrow">
      <header className="page-head"><p className="eyebrow">{t("Приложение")}</p><h1>{t("Настройки")}</h1></header>
      <section className="panel"><h2>{t("Оформление")}</h2>
        <Segmented<Theme> label={t("Тема")} value={theme} onChange={setTheme} options={[{ v: "system", t: t("Как в системе") }, { v: "light", t: t("Светлая") }, { v: "dark", t: t("Тёмная") }]} /></section>
      <section className="panel"><h2>{t("Язык")}</h2>
        <Segmented<Lang> label={t("Язык")} value={lang} onChange={setLang} options={[{ v: "ru", t: t("Русский") }, { v: "kk", t: t("Қазақша") }, { v: "en", t: "English" }]} /></section>
      {user && <section className="panel"><h2>{t("Уведомления")}</h2><PushToggle /></section>}
      <section className="panel"><h2>{t("Клавиши")}</h2>
        <dl className="keys"><dt><kbd>Ctrl</kbd> <kbd>K</kbd> {t("или")} <kbd>/</kbd></dt><dd>{t("поиск по местам и разделам")}</dd>
          <dt><kbd>Esc</kbd></dt><dd>{t("закрыть окно")}</dd></dl></section>
      <section className="panel"><h2>{t("Приватность")}</h2>
        <p className="muted">{t("Координаты визитов не сохраняются: храним только расстояние до места и точность. Точка отсчёта хранится в вашем браузере. Для пешеходного маршрута сервер отправляет в OSRM (FOSSGIS) точку старта, округлённую примерно до 10 м.")}</p>
        {user && <Btn kind="ghost" icon="download" onClick={exportData}>{t("Скачать мои данные")}</Btn>}</section>
      {user ? (
        <section className="panel"><h2>{t("Аккаунт")}</h2><p className="muted">{user.email}</p>
          <AccountForm />
          <Btn kind="ghost" onClick={logout}>{t("Выйти")}</Btn>
          {!confirm ? <Btn kind="quiet" icon="trash" onClick={() => setConfirm(true)}>{t("Удалить аккаунт")}</Btn>
            : <div className="note danger"><p>{t("Аккаунт и все данные будут удалены без возможности восстановления.")}</p>
              <div className="two"><Btn onClick={async () => { await api.deleteAccount(); await logout(); }}>{t("Удалить навсегда")}</Btn><Btn kind="ghost" onClick={() => setConfirm(false)}>{t("Отмена")}</Btn></div></div>}</section>
      ) : <section className="panel"><h2>{t("Аккаунт")}</h2><Btn onClick={() => go("/login")}>{t("Войти")}</Btn></section>}
      <p className="muted small"><Link to="/privacy">{t("Политика конфиденциальности")}</Link> · <Link to="/terms">{t("Условия")}</Link> · <Link to="/about">{t("Источники")}</Link></p>
      <p className="muted small">{t("MoodMap 0.3 · Алматы. Карты и часть мест: © OpenStreetMap contributors (ODbL). Маршруты: OSRM / FOSSGIS. Фото: Wikimedia Commons (автор и лицензия на странице места). Погода: Open-Meteo.")}</p>
    </div>
  );
}
