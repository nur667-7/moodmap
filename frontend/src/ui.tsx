import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";
import type { Place } from "./api";
import { ALMATY, type Loc, inAlmaty, locLabel, locateExact, navigate, searchAddress } from "./geo";
import { CATEGORY_ICON, catName, Icon, type IconName } from "./icons";
import { useStore } from "./store";
import { openStatus } from "./util";
import { plural, t } from "./i18n";

/** Ссылка внутри приложения: обычный <a href> (открывается в новой вкладке, индексируется), переход без перезагрузки. */
export function Link({ to, children, ...p }: React.AnchorHTMLAttributes<HTMLAnchorElement> & { to: string }) {
  return (
    <a {...p} href={to} onClick={(e) => {
      p.onClick?.(e);
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      e.preventDefault(); navigate(to);
    }}>{children}</a>
  );
}

export const Btn = ({ kind = "primary", icon, children, className = "", ...p }:
  React.ButtonHTMLAttributes<HTMLButtonElement> & { kind?: "primary" | "ghost" | "quiet"; icon?: IconName }) => (
  <button {...p} className={`btn ${kind} ${className}`}>{icon && <Icon name={icon} size={18} />}{children}</button>
);

export function Segmented<T extends string | number | null>({ value, options, onChange, label }: {
  value: T; options: { v: T; t: string }[]; onChange: (v: T) => void; label: string;
}) {
  return (
    <div className="seg" role="radiogroup" aria-label={label}>
      {options.map((o) => (
        <button key={String(o.v)} role="radio" aria-checked={o.v === value} className={o.v === value ? "on" : ""} onClick={() => onChange(o.v)}>{o.t}</button>
      ))}
    </div>
  );
}

export const Badge = ({ tone = "neutral", children }: { tone?: "neutral" | "open" | "closed" | "accent"; children: ReactNode }) => (
  <span className={"badge " + tone}>{children}</span>
);

export function OpenBadge({ p }: { p: Place }) {
  const s = openStatus(p);
  return <Badge tone={s.state === "open" ? "open" : s.state === "closed" ? "closed" : "neutral"}>{s.text}</Badge>;
}

/** Картинка места: фото → иначе мини-карта OSM с меткой; поверх — значок категории и логотип заведения. */
const TINT: Record<string, number> = { gallery: 250, library: 45, bookshop: 60, park: 140, cafe: 30, museum: 215, theatre: 340, viewpoint: 200, market: 20, walk: 100, cinema: 265, bar: 320 };

function MapThumb({ p }: { p: Place }) {
  const z = 16, n = 2 ** z;
  const xf = ((p.lng + 180) / 360) * n;
  const r = (p.lat * Math.PI) / 180;
  const yf = ((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * n;
  const x0 = Math.floor(xf - 0.5), y0 = Math.floor(yf - 0.5);
  // точка места в координатах сетки 2×2 тайлов (512×512)
  const px = (xf - x0) * 256, py = (yf - y0) * 256;
  return (
    <div className="mapthumb" style={{ ["--px" as string]: `${px}px`, ["--py" as string]: `${py}px` }}>
      <div className="tiles">
        {[0, 1].map((dy) => [0, 1].map((dx) => (
          <img key={dx + "-" + dy} src={`https://tile.openstreetmap.org/${z}/${x0 + dx}/${y0 + dy}.png`} alt="" loading="lazy" decoding="async"
            style={{ left: dx * 256, top: dy * 256 }} />)))}
      </div>
      <span className="mt-pin" />
    </div>
  );
}

/** Превью Wikimedia: …/thumb/…/960px-Name.jpg. Разрешены только стандартные ширины (120, 250, 330, 500, 960, 1280). */
const WM = /(\/thumb\/.+\/)(\d+)px-/;
const sized = (url: string, w: number) => (WM.test(url) ? url.replace(WM, `$1${w}px-`) : url);
const srcset = (url: string) => (WM.test(url) ? [250, 500, 960].map((w) => `${sized(url, w)} ${w}w`).join(", ") : undefined);

export function Glyph({ p, size = "md" }: { p: Place; size?: "sm" | "md" | "lg" }) {
  const h = TINT[p.category] ?? 150;
  return (
    <div className={"glyph media " + size} style={{ ["--h" as string]: h }} role="img" aria-label={catName(p.category) + ": " + p.name}>
      {p.photoUrl ? <img className="ph" src={sized(p.photoUrl, size === "lg" ? 960 : 250)} srcSet={srcset(p.photoUrl)}
        sizes={size === "lg" ? "(max-width: 900px) 100vw, 680px" : "96px"} alt="" loading={size === "lg" ? "eager" : "lazy"}
        {...(size === "lg" ? { fetchPriority: "high" as const } : {})} decoding="async" referrerPolicy="no-referrer"
        onError={(e) => { e.currentTarget.style.visibility = "hidden"; }} /> : <MapThumb p={p} />}
      <span className="cat"><Icon name={CATEGORY_ICON[p.category] ?? "pin"} size={size === "lg" ? 18 : 13} /></span>
      {p.logoUrl && <img className="logo-badge" src={p.logoUrl} alt="" loading="lazy" referrerPolicy="no-referrer" onError={(e) => { e.currentTarget.style.display = "none"; }} />}
    </div>
  );
}

export const Skeleton = ({ h = 16, w = "100%" }: { h?: number; w?: string | number }) => <div className="skel" style={{ height: h, width: w }} />;

export function Empty({ icon, title, text, action }: { icon: IconName; title: string; text: string; action?: ReactNode }) {
  return (
    <div className="empty"><div className="empty-ic"><Icon name={icon} size={26} /></div>
      <h3>{title}</h3><p className="muted">{text}</p>{action}</div>
  );
}

export function Toasts() {
  const { toasts } = useStore();
  return <div className="toasts" role="status" aria-live="polite">{toasts.map((t) => <div key={t.id} className="toast">{t.text}</div>)}</div>;
}

// ---------- оболочка ----------
const NAV: [string, string, IconName][] = [
  ["/", t("Главная"), "home"], ["/explore", t("Обзор"), "compass"], ["/plan", t("Вечер за 2 часа"), "route"], ["/collections", t("Подборки"), "grid"], ["/saved", t("Сохранённое"), "bookmark"],
];

export function Sidebar({ route }: { route: string }) {
  const { user, go, progress } = useStore();
  const active = (p: string) => (p === "/" ? route === "/" : route.startsWith(p));
  return (
    <aside className="side">
      <Link className="logo" to="/"><svg width="26" height="26" viewBox="0 0 26 26" aria-hidden><rect width="26" height="26" rx="7" fill="var(--accent)" /><path d="M6 19V8.5L13 6l7 2.5V19M13 6v13" fill="none" stroke="#fff" strokeWidth="1.5" strokeLinejoin="round" /></svg>moodmap</Link>
      <nav aria-label={t("Основная навигация")}>
        {NAV.map(([p, label, i]) => (
          <button key={p} className={active(p) ? "on" : ""} aria-current={active(p) ? "page" : undefined} onClick={() => go(p)}><Icon name={i} />{t(label)}</button>
        ))}
      </nav>
      <div className="grow" />
      <button className={"me-card" + (route.startsWith("/me") ? " on" : "")} onClick={() => go(user ? "/me" : "/login")}>
        <span className="avatar">{user ? user.name.slice(0, 1).toUpperCase() : <Icon name="user" size={18} />}</span>
        <span className="me-text"><b>{user ? user.name : t("Войти")}</b>
          <small>{user ? (progress ? t("Уровень {n} · {xp} XP", { n: progress.level, xp: progress.xp }) : t("Профиль")) : t("Сохранённые места и прогресс")}</small></span>
      </button>
      {user?.admin && <button className={"side-link" + (route.startsWith("/admin") ? " on" : "")} onClick={() => go("/admin")}><Icon name="grid" />{t("Панель управления")}</button>}
      <button className={"side-link" + (route.startsWith("/settings") ? " on" : "")} onClick={() => go("/settings")}><Icon name="settings" />{t("Настройки")}</button>
    </aside>
  );
}

export function MobileTabs({ route }: { route: string }) {
  const { go } = useStore();
  const tabs: [string, string, IconName][] = [NAV[0], NAV[1], ["/plan", "Маршрут", "route"], NAV[4], ["/me", "Профиль", "user"]];
  return (
    <nav className="tabs" aria-label={t("Основная навигация")}>
      {tabs.map(([p, label, i]) => {
        const on = p === "/" ? route === "/" : route.startsWith(p);
        return <button key={p} className={on ? "on" : ""} aria-current={on ? "page" : undefined} onClick={() => go(p)}><Icon name={i} size={22} />{t(label)}</button>;
      })}
    </nav>
  );
}

export function Topbar() {
  const { loc, setLocOpen, setPalette, theme, setTheme } = useStore();
  const dark = document.documentElement.dataset.theme === "dark";
  return (
    <div className="topbar">
      <button className="search-btn" onClick={() => setPalette(true)} aria-label={t("Поиск по местам")}>
        <Icon name="search" size={18} /><span>{t("Поиск мест и разделов")}</span><kbd>Ctrl K</kbd>
      </button>
      <button className="loc-btn" onClick={() => setLocOpen(true)} title={t("Изменить местоположение")}>
        <Icon name={loc.source === "gps" ? "crosshair" : "pin"} size={18} />
        <span>{locLabel(loc)}{loc.accuracyM ? " · ±" + loc.accuracyM + " " + t("м") : ""}</span>
      </button>
      <button className="icon-btn" aria-label={dark ? t("Светлая тема") : t("Тёмная тема")} onClick={() => setTheme(dark ? "light" : theme === "system" || theme === "light" ? "dark" : "light")}>
        <Icon name={dark ? "sun" : "moon"} />
      </button>
    </div>
  );
}

// ---------- местоположение ----------
export function LocationDialog() {
  const { loc, setLoc, districts, locOpen, setLocOpen, go, toast } = useStore();
  const [busy, setBusy] = useState(false);
  const [live, setLive] = useState<number | null>(null);
  const [msg, setMsg] = useState("");
  const [q, setQ] = useState("");
  const [found, setFound] = useState<Loc[]>([]);
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => { const d = ref.current; if (!d) return; if (locOpen && !d.open) d.showModal(); if (!locOpen && d.open) d.close(); }, [locOpen]);

  const choose = (l: Loc) => { setLoc(l); setLocOpen(false); toast(t("Точка отсчёта: ") + locLabel(l)); };

  const exact = async () => {
    setBusy(true); setMsg(""); setLive(null);
    try {
      const l = await locateExact(setLive);
      if (!inAlmaty(l.lat, l.lng)) { setMsg(t("Вы находитесь за пределами Алматы. Выберите точку в городе.")); return; }
      choose(l);
    } catch (e) {
      setMsg((e as GeolocationPositionError)?.code === 1
        ? t("Доступ к геолокации запрещён. Разрешите его в настройках браузера или выберите точку вручную.")
        : t("Не удалось определить местоположение. Выберите точку вручную."));
    } finally { setBusy(false); }
  };
  const find = async (e: FormEvent) => {
    e.preventDefault(); if (!q.trim()) return; setMsg("");
    try { const r = await searchAddress(q.trim()); setFound(r); if (!r.length) setMsg(t("Адрес не найден")); }
    catch { setMsg(t("Поиск адреса временно недоступен. Укажите точку на карте.")); }
  };

  return (
    <dialog ref={ref} className="dialog" onClose={() => setLocOpen(false)} onClick={(e) => { if (e.target === ref.current) setLocOpen(false); }}>
      <div className="dlg-body">
        <div className="dlg-head"><h2>{t("Точка отсчёта")}</h2><button className="icon-btn" aria-label={t("Закрыть")} onClick={() => setLocOpen(false)}><Icon name="close" /></button></div>
        <div className="loc-now"><Icon name="pin" /><div><b>{locLabel(loc)}</b>
          <small>{loc.accuracyM ? t("Точность ±{n} м", { n: loc.accuracyM }) + " · " : ""}{loc.lat.toFixed(5)}, {loc.lng.toFixed(5)}</small></div></div>
        <Btn icon="crosshair" onClick={exact} disabled={busy}>{busy ? (live ? t("Уточняем… ±{n} м", { n: live }) : t("Определяем…")) : t("Определить по GPS")}</Btn>
        <form onSubmit={find} className="search-row">
          <input aria-label={t("Адрес")} placeholder={t("Адрес, например «Абая 52»")} value={q} onChange={(e) => setQ(e.target.value)} />
          <Btn kind="ghost" type="submit">{t("Найти")}</Btn>
        </form>
        {found.map((r) => <button key={r.lat + "," + r.lng} className="list-opt" onClick={() => choose(r)}><Icon name="pin" size={16} />{r.label}</button>)}
        <div className="two">
          <Btn kind="ghost" icon="map" onClick={() => { setLocOpen(false); go("/explore?pick=1"); }}>{t("Указать на карте")}</Btn>
          <Btn kind="ghost" onClick={() => choose(ALMATY)}>{t("Центр города")}</Btn>
        </div>
        <h3>{t("Район")}</h3>
        <div className="chips">{districts.map((d) => (
          <button key={d.id} className="chip" onClick={() => choose({ lat: d.lat, lng: d.lng, source: "district", label: d.name })}>{d.name}</button>))}</div>
        {msg && <p className="note" role="status">{msg}</p>}
        <p className="muted small">{t("Координаты хранятся только в вашем браузере. Сервер получает их при подборе и не сохраняет.")}</p>
      </div>
    </dialog>
  );
}

// ---------- палитра команд (Ctrl+K) ----------
export function Palette() {
  const { palette, setPalette, places, go, setTheme, theme } = useStore();
  const [q, setQ] = useState("");
  const [i, setI] = useState(0);
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { const d = ref.current; if (!d) return; if (palette && !d.open) { d.showModal(); setQ(""); setI(0); } if (!palette && d.open) d.close(); }, [palette]);

  const items = useMemo(() => {
    const cmds = [
      { t: t("Главная"), s: t("Раздел"), run: () => go("/") }, { t: t("Обзор мест"), s: t("Раздел"), run: () => go("/explore") },
      { t: t("Подборки"), s: t("Раздел"), run: () => go("/collections") }, { t: t("Сохранённое"), s: t("Раздел"), run: () => go("/saved") },
      { t: t("Профиль"), s: t("Раздел"), run: () => go("/me") }, { t: t("Настройки"), s: t("Раздел"), run: () => go("/settings") },
      { t: t("Вопросы и ответы"), s: t("Раздел"), run: () => go("/help") }, { t: t("О сервисе"), s: t("Раздел"), run: () => go("/welcome") },
      { t: t("Переключить тему"), s: t("Действие"), run: () => setTheme(document.documentElement.dataset.theme === "dark" ? "light" : "dark") },
    ];
    const n = q.trim().toLowerCase();
    const pl = places.filter((p) => !n || (p.name + " " + p.address + " " + catName(p.category)).toLowerCase().includes(n))
      .slice(0, 8).map((p) => ({ t: p.name, s: catName(p.category), run: () => go("/place/" + p.slug) }));
    return [...pl, ...cmds.filter((c) => !n || c.t.toLowerCase().includes(n))];
  }, [q, places, go, setTheme, theme]);

  const run = (k: number) => { const it = items[k]; if (it) { setPalette(false); it.run(); } };
  return (
    <dialog ref={ref} className="dialog palette" onClose={() => setPalette(false)} onClick={(e) => { if (e.target === ref.current) setPalette(false); }}>
      <div className="dlg-body tight">
        <div className="pal-input"><Icon name="search" /><input autoFocus aria-label={t("Поиск")} placeholder={t("Найти место или раздел")} value={q}
          onChange={(e) => { setQ(e.target.value); setI(0); }}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") { e.preventDefault(); setI((x) => Math.min(x + 1, items.length - 1)); }
            if (e.key === "ArrowUp") { e.preventDefault(); setI((x) => Math.max(x - 1, 0)); }
            if (e.key === "Enter") run(i);
          }} /></div>
        <ul className="pal-list" role="listbox">
          {items.map((it, k) => (
            <li key={it.t + k} role="option" aria-selected={k === i} className={k === i ? "on" : ""} onMouseEnter={() => setI(k)} onClick={() => run(k)}>
              <span>{it.t}</span><small>{it.s}</small></li>))}
          {!items.length && <li className="muted">{t("Ничего не найдено")}</li>}
        </ul>
      </div>
    </dialog>
  );
}
