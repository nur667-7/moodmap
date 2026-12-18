import type { Place } from "./api";

const ALMATY_TZ = "Asia/Almaty";

export const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
export const DAY_RU = ["Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Вс"];
/** Минуты от полуночи и индекс дня недели (0 = пн) по времени Алматы. */
export function almatyClock(d = new Date()) {
  const parts = new Intl.DateTimeFormat("en", { timeZone: ALMATY_TZ, hour: "2-digit", minute: "2-digit", weekday: "short", hourCycle: "h23" }).formatToParts(d);
  const get = (t: string) => parts.find((p) => p.type === t)!.value;
  return { min: +get("hour") * 60 + +get("minute"), day: DAYS.indexOf(get("weekday")) };
}
export const almatyNow = () => almatyClock().min;
export function dayPart(min = almatyNow()) {
  const h = Math.floor(min / 60);
  return h >= 5 && h < 12 ? "morning" : h >= 12 && h < 17 ? "day" : h >= 17 && h < 22 ? "evening" : "night";
}
export const greeting = () => ({ morning: "Доброе утро", day: "Добрый день", evening: "Добрый вечер", night: "Доброй ночи" })[dayPart()];

const toMin = (s: string) => +s.slice(0, 2) * 60 + +s.slice(3, 5);

type Week = Record<string, [string, string][]>;
/** Та же логика, что OpeningHours.java: перерывы, выходные, работа после полуночи, "24:00". */
function weekLeft(w: Week, now: number, day: number): number {
  for (const [f, t] of w[DAYS[(day + 6) % 7]] ?? []) if (toMin(t) < toMin(f) && now < toMin(t)) return toMin(t) - now;
  for (const [f0, t0] of w[DAYS[day]] ?? []) {
    const f = toMin(f0); let t = toMin(t0); if (t <= f) t += 1440;
    if (now >= f && now < t) {
      let left = t - now;
      if (t === 1440) for (const [nf, nt] of w[DAYS[(day + 1) % 7]] ?? []) if (toMin(nf) === 0) left += toMin(nt) === 1440 ? 1440 : toMin(nt);
      return left;
    }
  }
  return 0;
}
/** Ближайшее открытие: «в 15:30» сегодня или «Пт в 10:00». */
function nextOpen(w: Week, now: number, day: number): string | null {
  for (let k = 0; k < 7; k++) {
    const d = (day + k) % 7;
    const starts = (w[DAYS[d]] ?? []).map(([f]) => f).filter((f) => k > 0 || toMin(f) > now).sort();
    if (starts.length) return k === 0 ? `в ${starts[0]}` : k === 1 ? `завтра в ${starts[0]}` : `${DAY_RU[d]} в ${starts[0]}`;
  }
  return null;
}

/** Минут до закрытия; null — часы неизвестны; 0 — закрыто; 1440 — круглосуточно. */
export function minutesOpen(p: Place, now = almatyNow()): number | null {
  if (p.dgis?.schedule) return weekLeft(p.dgis.schedule, now, almatyClock().day);
  if (!p.opens || !p.closes) return null;
  const o = toMin(p.opens), c = toMin(p.closes);
  if (o === c) return 1440;
  if (c > o) return now >= o && now < c ? c - now : 0;
  if (now >= o) return 1440 - now + c;
  return now < c ? c - now : 0;
}
const hhmm = (min: number) => `${String(Math.floor(min / 60) % 24).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`;
export function openStatus(p: Place): { state: "open" | "closed" | "unknown"; text: string } {
  const { min: now, day } = almatyClock();
  const m = minutesOpen(p, now);
  if (m === null) return { state: "unknown", text: "Часы не указаны" };
  if (m === 0) {
    const nx = p.dgis?.schedule ? nextOpen(p.dgis.schedule, now, day) : p.opens ? `в ${p.opens}` : null;
    return { state: "closed", text: nx ? `Закрыто · откроется ${nx}` : "Закрыто" };
  }
  if (m >= 1440) return { state: "open", text: "Круглосуточно" };
  const close = (now + m) % 1440;
  return { state: "open", text: close === 0 ? "Открыто до полуночи" : `Открыто до ${hhmm(close)}${m <= 60 ? " · скоро закроется" : ""}` };
}
export const fmtRating = (p: Place) => p.dgis?.rating
  ? `Рейтинг ${p.dgis.rating.toFixed(1).replace(".", ",")}${p.dgis.reviewCount ? ` · ${p.dgis.reviewCount >= 1000 ? Math.round(p.dgis.reviewCount / 1000) + " тыс." : p.dgis.reviewCount} оценок` : ""}` : null;

export const distanceM = (a: { lat: number; lng: number }, b: { lat: number; lng: number }) => {
  const r = 6371000, rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad, dLng = (b.lng - a.lng) * rad;
  const x = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * r * Math.asin(Math.sqrt(x));
};
export const fmtDist = (m: number) => (m < 1000 ? `${Math.round(m / 10) * 10} м` : `${(m / 1000).toFixed(1).replace(".", ",")} км`);
export const walkMin = (m: number) => Math.max(1, Math.round((m / 1000) * 15));
/** Пешком имеет смысл показывать до ~4 км, дальше это уже поездка. */
export const walkText = (m: number) => (m > 4000 ? "лучше на транспорте" : `≈ ${walkMin(m)} мин пешком`);
export const fmtMoney = (k: number) => (k === 0 ? "Бесплатно" : `≈ ${k.toLocaleString("ru")} ₸`);
export const fmtDuration = (min: number) => (min >= 120 ? `${Math.round(min / 60)} ч` : `${Math.round(min * 0.5)}–${min} мин`);
export const NOISE = ["Тихо", "Умеренно", "Шумно"];

export type Collection = { id: string; title: string; text: string; match: (p: Place) => boolean };
export const COLLECTIONS: Collection[] = [
  { id: "quiet", title: "Для тишины", text: "Парки, музеи и сады с низким уровнем шума.", match: (p) => (p.moods.QUIET ?? 0) >= 1 },
  { id: "free", title: "Бесплатно", text: "Парки, скверы, библиотеки и другие места со свободным входом.", match: (p) => p.avgCheckKzt === 0 },
  { id: "evening", title: "На вечер", text: "Места, которые работают вечером: кино, театры, кафе, видовые площадки.", match: (p) => p.bestTimes.includes("evening") },
  { id: "heights", title: "Выше города", text: "Обзорные площадки и горные локации.", match: (p) => p.category === "viewpoint" },
  { id: "culture", title: "Культура", text: "Музеи, театр и кино.", match: (p) => ["museum", "theatre", "cinema"].includes(p.category) },
  { id: "halfday", title: "На полдня", text: "Места, на которые стоит выделить от трёх часов.", match: (p) => p.typicalDurationMin >= 180 },
];
export const weekStart = (d: Date) => { const x = new Date(d); x.setHours(0, 0, 0, 0); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x; };

const ABOUT: Record<string, string> = {
  park: "Городской парк.", museum: "Музей: экспозиции и выставки.", gallery: "Галерея: выставки современного искусства.",
  viewpoint: "Обзорная точка с видом на город или горы.", theatre: "Театр: спектакли и концерты.", cinema: "Кинотеатр.",
  library: "Библиотека: читальные залы.", bookshop: "Книжный магазин.", cafe: "Кофейня.", market: "Рынок.",
};
/** Описание из источника, иначе нейтральная строка по категории (без выдуманных деталей). */
export const describe = (p: Place) => p.description ?? ABOUT[p.category] ?? "";
