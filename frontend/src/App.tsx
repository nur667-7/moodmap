import { Component, lazy, Suspense, useCallback, useEffect, useState, type ReactNode } from "react";
import "leaflet/dist/leaflet.css";
import Footer from "./Footer";
import { navigate, useRoute } from "./geo";
import Auth, { Forgot, Reset } from "./screens/Auth";
import Home from "./screens/Home";
import { About, Privacy, Terms } from "./screens/Legal";
import { Collections, Saved } from "./screens/Library";
import { Me, Settings } from "./screens/Profile";
import { StoreProvider, useStore } from "./store";
import { Btn, Empty, Link, LocationDialog, MobileTabs, Palette, Sidebar, Skeleton, Toasts, Topbar } from "./ui";
import { plural, t } from "./i18n";

// Карта (Leaflet) тяжёлая: экраны с ней грузятся отдельными чанками
const Explore = lazy(() => import("./screens/Explore"));
const PlacePage = lazy(() => import("./screens/Place"));
const Admin = lazy(() => import("./screens/Admin"));
const Landing = lazy(() => import("./screens/Landing"));
const Help = lazy(() => import("./screens/Help"));
const Plan = lazy(() => import("./screens/Fun").then((m) => ({ default: m.Plan })));

const TITLES: Record<string, string> = {
  "/": "Главная", "/explore": "Обзор", "/plan": "Вечер за 2 часа", "/collections": "Подборки", "/saved": "Сохранённое",
  "/me": "Профиль", "/settings": "Настройки", "/login": "Вход", "/register": "Регистрация",
  "/welcome": "Куда сходить в Алматы", "/help": "Вопросы и ответы", "/forgot": "Восстановление пароля", "/reset": "Новый пароль", "/admin": "Панель управления",
  "/privacy": "Политика конфиденциальности", "/terms": "Условия использования", "/about": "Источники и лицензии",
};

class ErrorBoundary extends Component<{ children: ReactNode; resetKey: string }, { error: Error | null }> {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) { return { error }; }
  componentDidUpdate(p: { resetKey: string }) { if (p.resetKey !== this.props.resetKey && this.state.error) this.setState({ error: null }); }
  render() {
    if (!this.state.error) return this.props.children;
    return <div className="page narrow"><Empty icon="info" title={t("Что-то пошло не так")} text={t("Страница не загрузилась. Обновите её; если ошибка повторится, сообщите нам.")}
      action={<Btn onClick={() => location.reload()}>{t("Обновить")}</Btn>} /></div>;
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


function Router() {
  const [url, setUrl] = useState("/");
  useRoute(useCallback((u: string) => setUrl(u), []));
  const { error, setPalette, go, palette, user } = useStore();
  const online = useOnline();
  const [path, query = ""] = url.split("?");

  useEffect(() => {
    if (!path.startsWith("/place/")) document.title = (TITLES[path] ? t(TITLES[path]) : t("Страница не найдена")) + " · MoodMap";
    window.scrollTo(0, 0);
    // фокус на заголовок нового экрана: скринридер объявит смену страницы
    requestAnimationFrame(() => (document.querySelector("main h1") as HTMLElement | null)?.focus({ preventScroll: true }));
  }, [path]);
  // статистика посещаемости: только путь страницы, без cookies; Do Not Track уважается
  useEffect(() => {
    if (navigator.doNotTrack === "1" || !import.meta.env.PROD) return;
    navigator.sendBeacon?.("/api/events", new Blob([JSON.stringify({ path })], { type: "application/json" }));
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

  // первый визит гостя: сначала ознакомительная страница
  if (path === "/" && user === null && !localStorage.getItem("moodmap.seen")) { navigate("/welcome", true); return null; }
  if (path === "/welcome") return <><Suspense fallback={null}><Landing /></Suspense><LocationDialog /><Palette /><Toasts /></>;
  if (path === "/forgot") return <><Forgot /><Toasts /></>;
  if (path === "/reset") return <><Reset /><Toasts /></>;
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
  else if (path === "/admin") view = <Admin />;
  else if (path === "/help") view = <Help />;
  else if (path === "/privacy") view = <Privacy />;
  else if (path === "/terms") view = <Terms />;
  else if (path === "/about") view = <About />;
  else view = <div className="page narrow"><Empty icon="compass" title={t("Страница не найдена")} text={t("Такого адреса нет. Возможно, ссылка устарела.")} action={<Btn onClick={() => go("/")}>{t("На главную")}</Btn>} /></div>;

  return (
    <div className="shell">
      <a className="skip" href="#main" onClick={(e) => { e.preventDefault(); document.getElementById("main")?.focus(); }}>{t("К содержимому")}</a>
      <Sidebar route={path} />
      <div className="content">
        <Topbar />
        {!online && <p className="banner" role="status">{t("Нет подключения к интернету. Показаны сохранённые данные, подбор и маршруты недоступны.")}</p>}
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

function Keyed() {
  const { lang } = useStore();
  return <Router key={lang} />; // смена языка перерисовывает весь интерфейс
}

export default function App() { return <StoreProvider><Keyed /></StoreProvider>; }
