import { t } from "./i18n";
// Собственный набор линейных иконок 24×24, один штрих 1.6.
const P: Record<string, string> = {
  home: "M4 11 12 4l8 7v8a1 1 0 0 1-1 1h-4v-6H9v6H5a1 1 0 0 1-1-1z",
  compass: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zm3.2-12.2-1.6 4.8-4.8 1.6 1.6-4.8z",
  bookmark: "M7 4h10a1 1 0 0 1 1 1v15l-6-4-6 4V5a1 1 0 0 1 1-1z",
  grid: "M4 4h6v6H4zm10 0h6v6h-6zM4 14h6v6H4zm10 0h6v6h-6z",
  user: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zm-7 8a7 7 0 0 1 14 0",
  settings: "M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zm7-3a7 7 0 0 0-.1-1.2l2-1.5-2-3.4-2.3 1a7 7 0 0 0-2-1.2L14.2 3h-4l-.4 2.7a7 7 0 0 0-2 1.2l-2.3-1-2 3.4 2 1.5a7 7 0 0 0 0 2.4l-2 1.5 2 3.4 2.3-1a7 7 0 0 0 2 1.2l.4 2.7h4l.4-2.7a7 7 0 0 0 2-1.2l2.3 1 2-3.4-2-1.5c.1-.4.1-.8.1-1.2z",
  search: "M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zm5-2 5 5",
  sun: "M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.4 1.4m11.2 11.2L19 19M5 19l1.4-1.4M17.6 6.4 19 5",
  moon: "M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5z",
  pin: "M12 21s7-6.2 7-11a7 7 0 0 0-14 0c0 4.8 7 11 7 11zm0-8.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z",
  crosshair: "M12 20a8 8 0 1 0 0-16 8 8 0 0 0 0 16zm0-12v-4m0 16v-4m-8-4h4m8 0h4m-8 1a1 1 0 1 0 0-2 1 1 0 0 0 0 2z",
  check: "m5 12.5 4.5 4.5L19 7.5",
  share: "M12 15V4m0 0L8 8m4-4 4 4M5 13v6a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-6",
  clock: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zm0-14v5l3 2",
  walk: "M13 5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3zm-2 17 1.5-6L10 14l1-5 3 3 3 1m-6.5 2L8 22M10 9 7 12l-1 3",
  arrow: "M4 12h16m-6-6 6 6-6 6",
  back: "M20 12H4m6-6-6 6 6 6",
  close: "m6 6 12 12M18 6 6 18",
  chevron: "m9 6 6 6-6 6",
  flame: "M12 3c1 3 5 5 5 10a5 5 0 0 1-10 0c0-2 1-3 2-4 0 2 1 3 2 3 0-3-1-6 1-9z",
  star: "m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z",
  download: "M12 4v11m0 0-4-4m4 4 4-4M5 20h14",
  trash: "M5 7h14M10 7V4h4v3m-7 0 1 13h8l1-13",
  external: "M14 4h6v6m0-6-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5",
  filter: "M4 6h16M7 12h10M10 18h4",
  list: "M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01",
  map: "m9 4-5 2v14l5-2 6 2 5-2V4l-5 2zm0 0v14m6-12v14",
  leaf: "M5 19c0-8 5-14 15-14 0 10-6 15-14 15m-1 0c2-5 5-8 9-10",
  cup: "M5 9h11v5a4 4 0 0 1-4 4H9a4 4 0 0 1-4-4zm11 1h2a2 2 0 0 1 0 4h-2M7 4v2m4-2v2",
  museum: "M3 9l9-5 9 5M5 9v9m4-9v9m6-9v9m4-9v9M3 20h18",
  mountain: "m3 19 6-10 4 6 2-3 6 7z",
  basket: "M4 10h16l-1.5 9h-13zM8 10l3-5m5 5-3-5",
  film: "M4 5h16v14H4zM8 5v14m8-14v14M4 9h4m8 0h4M4 15h4m8 0h4",
  glass: "M6 4h12l-6 8zm6 8v8m-4 0h8",
  route: "M6 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4zm12-10a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM8 17h6a3 3 0 0 0 0-6h-4a3 3 0 0 1 0-6h6",
  info: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zm0-10v6m0-9h.01",
  book: "M5 4h9a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3zm0 13a3 3 0 0 1 3-3h9",
  frame: "M4 5h16v14H4zm3 11 4-5 3 3 2-2 2 4",
  phone: "M5 4h4l2 5-3 2a11 11 0 0 0 5 5l2-3 5 2v4a1 1 0 0 1-1 1A17 17 0 0 1 4 5a1 1 0 0 1 1-1z",
  globe: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM3 12h18M12 3c2.5 2.5 3.5 5.5 3.5 9s-1 6.5-3.5 9c-2.5-2.5-3.5-5.5-3.5-9s1-6.5 3.5-9z",
  lock: "M7 11V8a5 5 0 0 1 10 0v3M6 11h12v9H6z",
};
export type IconName = keyof typeof P;
export function Icon({ name, size = 20, className }: { name: IconName; size?: number; className?: string }) {
  return (
    <svg className={className} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d={P[name]} />
    </svg>
  );
}
export const CATEGORY_ICON: Record<string, IconName> = {
  park: "leaf", cafe: "cup", museum: "museum", theatre: "museum", viewpoint: "mountain", market: "basket",
  walk: "walk", cinema: "film", bar: "glass", gallery: "frame", library: "book", bookshop: "book",
};
export const CATEGORY_NAME: Record<string, string> = {
  park: "Парк", cafe: "Кофейня", museum: "Музей", theatre: "Театр", viewpoint: "Виды", market: "Рынок",
  walk: "Прогулка", cinema: "Кино", bar: "Бар", gallery: "Галерея", library: "Библиотека", bookshop: "Книжный",
};

/** Название категории на текущем языке. */
export const catName = (c: string) => t(CATEGORY_NAME[c] ?? "Место");
