// Локализация интерфейса. Ключ — исходная русская строка; словари kk/en подгружаются только при выборе языка.
type Dict = Record<string, string>;
const DICTS: Record<string, Dict> = {};
let lang = "ru";

const loaders: Record<string, () => Promise<{ default: Dict }>> = {
  kk: () => import("./locales/kk.json"),
  en: () => import("./locales/en.json"),
};

/** Загрузить словарь языка (один раз) и сделать язык текущим. */
export async function loadLang(l: string): Promise<void> {
  if (l !== "ru" && !DICTS[l] && loaders[l]) DICTS[l] = (await loaders[l]()).default;
  setI18nLang(l);
}

export function setI18nLang(l: string) {
  lang = l;
  document.documentElement.lang = l;
}
export const getLang = () => lang;

/** t("Открыто до {time}", { time: "22:00" }). Нет перевода — показываем русский текст. */
export function t(ru: string, vars?: Record<string, string | number>): string {
  let s = ru;
  if (lang !== "ru") {
    const d = DICTS[lang] ?? {};
    if (d[ru] !== undefined) s = d[ru];
    else {
      // фрагменты фраз хранятся в словаре без пробелов по краям
      const core = ru.trim(), tr = d[core];
      if (tr !== undefined) s = ru.slice(0, ru.indexOf(core)) + tr + ru.slice(ru.indexOf(core) + core.length);
    }
  }
  if (vars) for (const [k, v] of Object.entries(vars)) s = s.split(`{${k}}`).join(String(v));
  return s;
}

/** Склонение по числу: plural(5, ["место", "места", "мест"]) с учётом языка. */
export function plural(n: number, ru: [string, string, string]): string {
  if (lang !== "ru") return t(ru[2]);
  const a = Math.abs(n) % 100, b = a % 10;
  return a > 10 && a < 20 ? ru[2] : b > 1 && b < 5 ? ru[1] : b === 1 ? ru[0] : ru[2];
}
