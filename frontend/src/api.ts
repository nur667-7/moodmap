export type Place = {
  slug: string; name: string; description: string; address: string; district: string;
  lat: number; lng: number; category: string; avgCheckKzt: number; noiseLevel: number; typicalDurationMin: number;
  outdoor: boolean; bestTimes: string[]; moods: Record<string, number>; opens: string | null; closes: string | null; dgisQuery: string;
  source: "curated" | "osm"; osmUrl: string | null; website: string | null; phone: string | null;
  priceEstimated: boolean | null; photoUrl: string | null; photoCredit: string | null;
  photoSource: string | null; logoUrl: string | null;
  dgis: { firmId: string; rating: number | null; reviewCount: number | null; schedule: Record<string, [string, string][]> | null; scheduleComment: string | null } | null;
};
export type Weather = { tempC: number; precipitation: boolean; label: string; sunset: string | null };
export type Route = { distanceM: number; durationMin: number; line: [number, number][] };
export type Item = { place: Place; distanceM: number; walkMin: number; reasons: string[]; openMinutes: number | null };
export type Result = { items: Item[]; relaxed: string[]; weather: { tempC: number; precipitation: boolean; label: string } | null };
export type District = { id: string; name: string; lat: number; lng: number };
export type User = { id: number; name: string; email: string };
export type Req = { mood: string | null; timeBudget: number; budget: number | null; lat: number; lng: number; accuracyM?: number; visited: string[] };
export type Quest = { code: string; title: string; progress: number; target: number; xp: number; completed: boolean };
export type VisitResult = {
  visitId: number; xp: { type: string; amount: number }[]; totalXp: number; level: number; levelUp: boolean;
  streak: { current: number; longest: number; extended: boolean };
  completedQuests: Quest[]; newAchievements: { code: string; title: string }[];
};
export type Progress = {
  xp: number; level: number; xpForCurrent: number; xpForNext: number; streak: { current: number; longest: number };
  visited: { slug: string; at: string }[]; achievements: { code: string; title: string; earnedAt: string }[];
};

export class ApiError extends Error {
  constructor(public status: number, public code: string, public body: Record<string, unknown>) { super(code); }
}

const xsrf = () => decodeURIComponent(document.cookie.match(/(?:^|; )XSRF-TOKEN=([^;]*)/)?.[1] ?? "");

async function call<T>(method: string, url: string, body?: unknown): Promise<T> {
  const headers: Record<string, string> = {};
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (method !== "GET") headers["X-XSRF-TOKEN"] = xsrf();
  const r = await fetch(url, { method, headers, body: body === undefined ? undefined : JSON.stringify(body), credentials: "same-origin" });
  if (r.status === 204) return undefined as T;
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new ApiError(r.status, (data as { code?: string }).code ?? "ERROR", data);
  return data as T;
}
const get = <T,>(u: string) => call<T>("GET", u);

export const api = {
  moods: () => get<Record<string, string>>("/api/moods"),
  districts: () => get<District[]>("/api/districts"),
  places: () => get<Place[]>("/api/places"),
  weather: () => fetch("/api/weather").then((r) => (r.status === 200 ? (r.json() as Promise<Weather>) : null)),
  route: (slug: string, lat: number, lng: number) => get<Route>(`/api/places/${slug}/route?lat=${lat}&lng=${lng}`),
  recommend: (b: Req) => call<Result>("POST", "/api/recommendations", b),
  me: () => get<User>("/api/me"),
  register: (b: { name: string; email: string; password: string; consent: boolean }) => call<User>("POST", "/api/auth/register", b),
  login: (b: { email: string; password: string }) => call<User>("POST", "/api/auth/login", b),
  logout: () => call<void>("POST", "/api/auth/logout"),
  deleteAccount: () => call<void>("DELETE", "/api/me"),
  saved: () => get<string[]>("/api/me/saved"),
  save: (slug: string) => call<void>("PUT", `/api/me/saved/${slug}`),
  unsave: (slug: string) => call<void>("DELETE", `/api/me/saved/${slug}`),
  progress: () => get<Progress>("/api/me/progress"),
  quests: () => get<Quest[]>("/api/me/quests"),
  visit: (b: { slug: string; lat: number; lng: number; accuracyM: number }) => call<VisitResult>("POST", "/api/visits", b),
  vote: (id: number, moods: string[]) => call<unknown>("POST", `/api/visits/${id}/mood-votes`, { moods }),
};

/** Карточка организации в 2GIS (с кнопкой «Проехать»), если знаем firmId; иначе поиск. */
export const dgis = (p: Place) => p.dgis?.firmId ? `https://2gis.kz/almaty/firm/${p.dgis.firmId}` : "https://2gis.kz/almaty/search/" + encodeURIComponent(p.dgisQuery);
export const dgisReviews = (p: Place) => p.dgis?.firmId ? `https://2gis.kz/almaty/firm/${p.dgis.firmId}/tab/reviews` : null;

export const ERRORS: Record<string, string> = {
  EMAIL_TAKEN: "Этот email уже зарегистрирован",
  BAD_CREDENTIALS: "Неверный email или пароль",
  VALIDATION: "Проверьте введённые данные",
  LOW_ACCURACY: "Низкая точность GPS. Выйдите на открытое место и повторите попытку",
  TOO_FAR: "Вы находитесь дальше 150 м от места. Подойдите ближе",
  ALREADY_CHECKED_IN: "Визит в это место уже отмечен за последние 24 часа",
  DAILY_LIMIT: "Достигнут дневной лимит: 6 визитов",
  IMPOSSIBLE_SPEED: "Визит отклонён: слишком быстрое перемещение между местами",
  ALREADY_VOTED: "Оценка для этого визита уже отправлена",
  TOO_MANY_ATTEMPTS: "Слишком много попыток входа. Повторите через 15 минут",
  BAD_REQUEST_BODY: "Некорректный запрос",
};
export const errText = (e: unknown) => e instanceof ApiError ? (ERRORS[e.code] ?? "Ошибка " + e.status) : "Сервер недоступен";
