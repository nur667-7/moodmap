import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { api, errText, setApiLang, type District, type Place, type Progress, type Quest, type Result, type User, type Weather } from "./api";
import { type Loc, loadLoc, navigate, saveLoc } from "./geo";
import { setI18nLang, plural, t } from "./i18n";

export type Filters = {
  mood: string | null; time: number; budget: number | null;
  openNow: boolean; outdoor: boolean; sort: "match" | "near" | "cheap" | "rating";
};
export type Theme = "system" | "light" | "dark";
export type Lang = "ru" | "kk" | "en";
const initialLang = (): Lang => { const q = new URLSearchParams(location.search).get("lang"); if (q === "ru" || q === "kk" || q === "en") { localStorage.setItem("moodmap.lang", q); return q; } const s = localStorage.getItem("moodmap.lang"); if (s === "ru" || s === "kk" || s === "en") return s; const n = navigator.language.slice(0, 2); return n === "kk" ? "kk" : n === "en" ? "en" : "ru"; };
type Toast = { id: number; text: string };

type Store = {
  user: User | null | undefined;
  moods: Record<string, string>; districts: District[]; places: Place[];
  saved: string[]; progress: Progress | null; quests: Quest[];
  loc: Loc; setLoc: (l: Loc) => void;
  filters: Filters; setFilters: (f: Partial<Filters>) => void;
  result: Result | null; searching: boolean; search: () => Promise<boolean>;
  toggleSaved: (slug: string) => Promise<void>;
  afterAuth: (u: User) => Promise<void>; logout: () => Promise<void>; refreshProgress: () => Promise<void>; refreshUser: () => Promise<void>;
  go: (path: string) => void;
  theme: Theme; setTheme: (t: Theme) => void;
  lang: Lang; setLang: (l: Lang) => void;
  recent: string[]; pushRecent: (slug: string) => void;
  toasts: Toast[]; toast: (text: string) => void;
  palette: boolean; setPalette: (v: boolean) => void;
  locOpen: boolean; setLocOpen: (v: boolean) => void;
  loading: boolean; error: string; weather: Weather | null;
};

const Ctx = createContext<Store>(null as never);
export const useStore = () => useContext(Ctx);

const ls = <T,>(k: string, d: T): T => { try { return JSON.parse(localStorage.getItem(k) ?? "") as T; } catch { return d; } };

export function StoreProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null | undefined>(undefined);
  const [moods, setMoods] = useState<Record<string, string>>({});
  const [districts, setDistricts] = useState<District[]>([]);
  const [places, setPlaces] = useState<Place[]>([]);
  const [saved, setSaved] = useState<string[]>([]);
  const [progress, setProgress] = useState<Progress | null>(null);
  const [quests, setQuests] = useState<Quest[]>([]);
  const [loc, setLocState] = useState<Loc>(loadLoc);
  const [filters, setF] = useState<Filters>(() => ({ mood: null, time: 60, budget: null, openNow: false, outdoor: false, sort: "match", ...ls("moodmap.filters", {}) }));
  const [result, setResult] = useState<Result | null>(null);
  const [searching, setSearching] = useState(false);
  const [theme, setThemeState] = useState<Theme>(() => ls<Theme>("moodmap.theme", "system"));
  const [lang, setLangState] = useState<Lang>(() => { const l = initialLang(); setApiLang(l); setI18nLang(l); return l; });
  const setLang = (l: Lang) => {
    localStorage.setItem("moodmap.lang", l); setApiLang(l); setI18nLang(l); setLangState(l);
    // справочники и подбор зависят от языка
    api.moods().then(setMoods).catch(() => {}); setResult(null);
    if (user) refreshProgress().catch(() => {});
  };
  const [recent, setRecent] = useState<string[]>(() => ls<string[]>("moodmap.recent", []));
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [palette, setPalette] = useState(false);
  const [locOpen, setLocOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [weather, setWeather] = useState<Weather | null>(null);

  const go = useCallback((p: string) => navigate(p), []);
  const toast = useCallback((text: string) => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t, { id, text }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 3600);
  }, []);
  const setLoc = (l: Loc) => { setLocState(l); saveLoc(l); setResult(null); };
  const setFilters = (f: Partial<Filters>) => setF((old) => { const n = { ...old, ...f }; localStorage.setItem("moodmap.filters", JSON.stringify(n)); return n; });
  const setTheme = (t: Theme) => { setThemeState(t); localStorage.setItem("moodmap.theme", JSON.stringify(t)); };
  const pushRecent = useCallback((slug: string) => setRecent((r) => {
    const n = [slug, ...r.filter((s) => s !== slug)].slice(0, 8);
    localStorage.setItem("moodmap.recent", JSON.stringify(n)); return n;
  }), []);

  useEffect(() => {
    const apply = () => {
      const dark = theme === "dark" || (theme === "system" && matchMedia("(prefers-color-scheme: dark)").matches);
      document.documentElement.dataset.theme = dark ? "dark" : "light";
    };
    apply();
    const mq = matchMedia("(prefers-color-scheme: dark)");
    mq.addEventListener("change", apply);
    return () => mq.removeEventListener("change", apply);
  }, [theme]);

  const loadUserData = useCallback(async () => {
    const [s, p, q] = await Promise.all([api.saved(), api.progress(), api.quests()]);
    setSaved(s); setProgress(p); setQuests(q);
  }, []);
  const refreshProgress = useCallback(async () => {
    const [p, q, s] = await Promise.all([api.progress(), api.quests(), api.saved()]); setProgress(p); setQuests(q); setSaved(s);
  }, []);

  useEffect(() => {
    Promise.all([api.moods().then(setMoods), api.districts().then(setDistricts), api.places().then(setPlaces)])
      .catch(() => setError(t("Сервер недоступен. Проверьте подключение и обновите страницу.")))
      .finally(() => setLoading(false));
    api.weather().then(setWeather).catch(() => {});
    api.session().then(async ({ user: u }) => { setUser(u); if (u) await loadUserData(); }).catch(() => setUser(null));
  }, [loadUserData]);

  const refreshUser = async () => { const s = await api.session(); setUser(s.user); };

  const afterAuth = async (u: User) => {
    setUser(u);
    const pending = sessionStorage.getItem("moodmap.pending"); // действие гостя, прерванное входом
    sessionStorage.removeItem("moodmap.pending");
    if (pending?.startsWith("save:")) await api.save(pending.slice(5)).catch(() => {});
    await loadUserData();
    toast(t("Вы вошли как {name}", { name: u.name }));
    go(pending?.startsWith("save:") ? "/place/" + pending.slice(5) : "/");
  };

  const logout = async () => {
    await api.logout().catch(() => {});
    setUser(null); setSaved([]); setProgress(null); setQuests([]); go("/"); toast(t("Вы вышли из аккаунта"));
  };

  const toggleSaved = async (slug: string) => {
    if (!user) { sessionStorage.setItem("moodmap.pending", "save:" + slug); toast(t("Войдите, чтобы сохранять места")); go("/login"); return; }
    const has = saved.includes(slug);
    setSaved(has ? saved.filter((s) => s !== slug) : [slug, ...saved]);
    try { await (has ? api.unsave(slug) : api.save(slug)); toast(has ? t("Удалено из сохранённого") : t("Добавлено в сохранённое")); }
    catch (e) { setSaved(saved); toast(errText(e)); }
  };

  const search = async () => {
    setSearching(true);
    try {
      setResult(await api.recommend({ mood: filters.mood, timeBudget: filters.time, budget: filters.budget,
        lat: loc.lat, lng: loc.lng, accuracyM: loc.accuracyM, visited: [] }));
      return true;
    } catch (e) { toast(errText(e)); return false; } finally { setSearching(false); }
  };

  const value = useMemo<Store>(() => ({
    user, moods, districts, places, saved, progress, quests, loc, setLoc, filters, setFilters, result, searching, search,
    toggleSaved, afterAuth, logout, refreshProgress, refreshUser, go, theme, setTheme, lang, setLang, recent, pushRecent, toasts, toast,
    palette, setPalette, locOpen, setLocOpen, loading, error, weather,
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [user, moods, districts, places, saved, progress, quests, loc, filters, result, searching, theme, lang, recent, toasts, palette, locOpen, loading, error, weather]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
