import { Component, lazy, Suspense, useCallback, useEffect, useState, type ReactNode } from "react";
import "leaflet/dist/leaflet.css";
import { useRoute } from "./geo";
import Auth from "./screens/Auth";
import Home from "./screens/Home";
import { About, Privacy, Terms } from "./screens/Legal";
import { Collections, Saved } from "./screens/Library";
import { Me, Settings } from "./screens/Profile";
import { StoreProvider, useStore } from "./store";
import { Btn, Empty, Link, LocationDialog, MobileTabs, Palette, Sidebar, Skeleton, Toasts, Topbar } from "./ui";

// Карта (Leaflet) тяжёлая: экраны с ней грузятся отдельными чанками
const Explore = lazy(() => import("./screens/Explore"));
const PlacePage = lazy(() => import("./screens/Place"));
const Plan = lazy(() => import("./screens/Fun").then((m) => ({ default: m.Plan })));

const TITLES: Record<string, string> = {
  "/": "Главная", "/explore": "Обзор", "/plan": "Вечер за 2 часа", "/collections": "Подборки", "/saved": "Сохранённое",
  "/me": "Профиль", "/settings": "Настройки", "/login": "Вход", "/register": "Регистрация",
  "/privacy": "Политика конфиденциальности", "/terms": "Условия использования", "/about": "Источники и лицензии",
};

class ErrorBoundary extends Component<{ children: ReactNode; resetKey: string }, { error: Error | null }> {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) { return { error }; }
  componentDidUpdate(p: { resetKey: string }) { if (p.resetKey !== this.props.resetKey && this.state.error) this.setState({ error: null }); }
  render() {
    if (!this.state.error) return this.props.children;
    return <div className="page narrow"><Empty icon="info" title="Что-то пошло не так" text="Страница не загрузилась. Обновите её; если ошибка повторится, сообщите нам."
      action={<Btn onClick={() => location.reload()}>Обновить</Btn>} /></div>;
  }
}

function useOnline() {
  const [on, setOn] = useState(navigator.onLine);
  useEffect(() => {
    const up = () => setOn(true), down = () => setOn(false);
    addEventListener("online", up); addEventListener("offline", down);
    return () => { removeEventListener("online", up); removeEventListener("offline", down); };
  }, []);
  return on;
}

function Footer() {
  return (
    <footer className="foot">
      <span>© {new Date().getFullYear()} MoodMap · Алматы</span>
      <nav aria-label="Документы"><Link to="/about">Источники и лицензии</Link><Link to="/privacy">Конфиденциальность</Link><Link to="/terms">Условия</Link>
        <a href="https://github.com/nur667-7/moodmap" target="_blank" rel="noreferrer">GitHub</a></nav>
    </footer>
  );
}

function Router() {
  const [url, setUrl] = useState("/");
  useRoute(useCallback((u: string) => setUrl(u), []));
  const { error, setPalette, go, palette } = useStore();
  const online = useOnline();
  const [path, query = ""] = url.split("?");

  useEffect(() => {
    if (!path.startsWith("/place/")) document.title = (TITLES[path] ?? "Страница не найдена") + " · MoodMap";
    window.scrollTo(0, 0);
    // фокус на заголовок нового экрана: скринридер объявит смену страницы
    requestAnimationFrame(() => (document.querySelector("main h1") as HTMLElement | null)?.focus({ preventScroll: true }));
  }, [path]);
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      const typing = ["INPUT", "TEXTAREA", "SELECT"].includes(t.tagName);
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") { e.preventDefault(); setPalette(!palette); }
      else if (e.key === "/" && !typing) { e.preventDefault(); setPalette(true); }
    };
    addEventListener("keydown", k); return () => removeEventListener("keydown", k);
  }, [palette, setPalette]);

  if (path === "/login" || path === "/register") return <><Auth mode={path === "/login" ? "login" : "register"} /><Toasts /></>;

  let view;
  if (path === "/") view = <Home />;
  else if (path === "/explore") view = <Explore key={query} query={query} />;
  else if (path.startsWith("/place/")) view = <PlacePage slug={decodeURIComponent(path.slice(7))} />;
  else if (path === "/plan") view = <Plan />;
  else if (path === "/collections") view = <Collections />;
  else if (path === "/saved") view = <Saved />;
  else if (path === "/me") view = <Me />;
  else if (path === "/settings") view = <Settings />;
  else if (path === "/privacy") view = <Privacy />;
  else if (path === "/terms") view = <Terms />;
  else if (path === "/about") view = <About />;
  else view = <div className="page narrow"><Empty icon="compass" title="Страница не найдена" text="Такого адреса нет. Возможно, ссылка устарела." action={<Btn onClick={() => go("/")}>На главную</Btn>} /></div>;

  return (
    <div className="shell">
      <a className="skip" href="#main" onClick={(e) => { e.preventDefault(); document.getElementById("main")?.focus(); }}>К содержимому</a>
      <Sidebar route={path} />
      <div className="content">
        <Topbar />
        {!online && <p className="banner" role="status">Нет подключения к интернету. Показаны сохранённые данные, подбор и маршруты недоступны.</p>}
        {error && <p className="banner" role="alert">{error}</p>}
        <main id="main" tabIndex={-1} className={path === "/explore" ? "full" : ""}>
          <ErrorBoundary resetKey={path}>
            <Suspense fallback={<div className="page"><Skeleton h={40} w="40%" /><Skeleton h={220} /></div>}>{view}</Suspense>
          </ErrorBoundary>
        </main>
        {path !== "/explore" && <Footer />}
      </div>
      <MobileTabs route={path} />
      <LocationDialog /><Palette /><Toasts />
    </div>
  );
}

export default function App() { return <StoreProvider><Router /></StoreProvider>; }
