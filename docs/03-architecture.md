# MoodMap: архитектура и реализация

## 1. Общая схема

Модульный монолит: один Spring Boot сервис отдаёт REST API и собранный React SPA с того же домена. Микросервисов нет. Мобильный клиент в будущем подключится к тому же API.

```mermaid
flowchart LR
    U[Браузер / PWA<br/>React + TS] -->|HTTPS, cookie-сессия| S[Spring Boot]
    S --> DB[(PostgreSQL)]
    S -->|OAuth2| G[Google]
    S -->|погода, кэш 30 мин| W[Open-Meteo]
    S -->|Web Push| P[Push-сервисы браузеров]
    U -->|тайлы| T[Тайлы карты]
    U -->|ссылка| D[2GIS]
```

## 2. Стек

| Слой | Выбор | Зачем |
| --- | --- | --- |
| Язык | Java 21 (LTS, по требованию курса; Java 25 тоже подойдёт) | — |
| Backend | Spring Boot 4.x: Web MVC, Data JPA, Validation, Security + OAuth2 Client, Actuator | Основа курса |
| БД | PostgreSQL 17, Flyway | Схема и seed в миграциях, воспроизводимо |
| Кэш | Spring Cache + Caffeine | Каталог мест и погода в памяти |
| Тесты | JUnit 5, Spring Boot Test, Testcontainers | Интеграционные тесты на настоящем Postgres |
| Frontend | React + TypeScript + Vite, React Router, TanStack Query | SPA с кэшированием запросов |
| UI | Tailwind CSS, Motion (анимации празднований) | Быстрая вёрстка, анимации в стиле Duolingo |
| Карта | Leaflet (react-leaflet) | Свои метки; маршрут в 2GIS (см. [01-product.md](01-product.md#7-карта-решение)) |
| PWA | vite-plugin-pwa | Установка на экран, офлайн-кэш, Web Push |
| i18n | react-i18next, сначала RU | Тексты не зашиваются в код, KZ добавится без переделки |
| Инфраструктура | docker-compose (Postgres локально), Dockerfile в несколько стадий, GitHub Actions | — |
| Границы модулей | Spring Modulith, только тест `ApplicationModules.verify()` (по желанию) | Тест падает, если модули лезут во внутренности друг друга |

## 3. Структура репозитория

```
moodmap/
  backend/   pom.xml, src/main/java/kz/moodmap/...
  frontend/  package.json, src/...
  docs/
  docker-compose.yml
  Dockerfile        # node build → копия в static → mvn package → JRE-образ
  .github/workflows/ci.yml
```

## 4. Модули backend

Пакеты верхнего уровня = модули. У каждого модуля свои `web` (контроллеры, DTO), `domain` (сущности, правила), `repo`. Наружу модуль отдаёт только свой публичный сервис.

| Модуль | Что делает | Ключевые классы |
| --- | --- | --- |
| `identity` | Вход через Google, пользователь, настройки, удаление аккаунта | `SecurityConfig`, `UserService`, `CurrentUser` |
| `catalog` | Места, настроения, районы, часы работы, коллекции (только чтение, seed из Flyway) | `PlaceService`, `OpeningHours` |
| `discovery` | Подбор мест: фильтры, скоринг, объяснения, погода | `RecommendationService`, `PlaceScorer`, `WeatherClient` |
| `engagement` | Сохранённые, визиты, XP, уровни, серия, квесты, достижения, голоса | `VisitService`, `RewardService`, `StreakCalculator`, `QuestService` |
| `notification` | Подписки Web Push, расписание, лимит 2 пуша в неделю | `PushService`, `NotificationScheduler` |
| `shared` | Время (`Clock`, зона Asia/Almaty), гео (Haversine), ошибки | `Geo`, `ApiErrors` |

**Чистые функции без Spring:** `PlaceScorer`, `StreakCalculator`, `CheckInValidator`, `Levels`, `OpeningHours.isOpenFor(...)`. На них приходится большинство unit-тестов. Время передаётся через `Clock`, поэтому тесты не зависят от текущей даты.

## 5. Модель данных

```mermaid
erDiagram
    USERS ||--|| USER_SETTINGS : has
    USERS ||--|| STREAKS : has
    USERS ||--o{ SAVED_PLACES : saves
    USERS ||--o{ VISITS : makes
    USERS ||--o{ XP_EVENTS : earns
    USERS ||--o{ USER_QUESTS : gets
    USERS ||--o{ USER_ACHIEVEMENTS : earns
    USERS ||--o{ PUSH_SUBSCRIPTIONS : has
    PLACES ||--o{ PLACE_MOODS : tagged
    MOODS ||--o{ PLACE_MOODS : tags
    PLACES ||--o{ OPENING_HOURS : opens
    DISTRICTS ||--o{ PLACES : contains
    PLACES ||--o{ VISITS : visited
    VISITS ||--o{ MOOD_VOTES : votes
    COLLECTIONS ||--o{ COLLECTION_PLACES : includes
    PLACES ||--o{ COLLECTION_PLACES : in
```

| Таблица | Поля | Ограничения |
| --- | --- | --- |
| `users` | id, google_sub, email, name, avatar_url, xp, created_at | `google_sub` UNIQUE |
| `user_settings` | user_id, locale, home_district_id, push_weekend, push_streak, push_quests | PK user_id |
| `streaks` | user_id, current, longest, last_active_week (понедельник), freezes | `freezes` от 0 до 2 |
| `moods` | id, code, name | 4 строки: QUIET, INSPIRED, CONNECTED, ADVENTUROUS |
| `districts` | id, name, center_lat, center_lng | — |
| `places` | id, slug, name, description, address, district_id, lat, lng, category, avg_check_kzt, noise_level 1–3, typical_duration_min, outdoor, best_times (массив), photo_url, photo_credit, dgis_firm_id, check_in_radius_m, active | `slug` UNIQUE, CHECK на диапазоны |
| `place_moods` | place_id, mood_id, editorial_weight (0.5 или 1) | PK (place, mood) |
| `opening_hours` | place_id, day_of_week, opens, closes | если `closes < opens`, место работает после полуночи |
| `saved_places` | user_id, place_id, created_at | PK (user, place) |
| `visits` | id, user_id, place_id, created_at, distance_m, accuracy_m | INDEX (user_id, created_at). **Сырые координаты пользователя не храним** |
| `mood_votes` | visit_id, mood_id | PK (visit, mood): один голос на визит |
| `xp_events` | id, user_id, type, amount, ref, created_at | UNIQUE (user_id, type, ref): повторное начисление невозможно |
| `user_quests` | id, user_id, week_start, template_code, params (jsonb), target, progress, completed_at | UNIQUE (user_id, week_start, template_code) |
| `collections` / `collection_places` | slug, name, order_index, unlock_after | — |
| `user_achievements` | user_id, code, earned_at | PK (user, code) |
| `push_subscriptions` | id, user_id, endpoint, p256dh, auth | `endpoint` UNIQUE |
| `notification_log` | user_id, type, sent_at | Отсюда считается лимит 2 пуша в неделю |

Шаблоны квестов и достижений живут в коде (`enum`), а не в БД: без админки их всё равно никто не будет редактировать.

`PlaceMood` остаётся отдельной таблицей с полем `editorial_weight`. Это уже не просто `@ManyToMany`, потому что вес участвует в скоринге.

## 6. REST API

Ошибки возвращаются в формате `ProblemDetail` (RFC 9457) с полем `code` для фронтенда.

| Метод | Путь | Доступ | Описание |
| --- | --- | --- | --- |
| GET | `/api/moods`, `/api/districts` | G | Справочники |
| GET | `/api/places?mood&maxBudget&lat&lng&radiusM&openNow&outdoor` | G | Карта и список |
| GET | `/api/places/{slug}` | G | Карточка; для вошедшего плюс `saved`, `visitedAt` |
| POST | `/api/recommendations` | G | `{mood?, timeBudget, budget, lat,lng \| districtId}` → `{items[3], reasons, relaxed[], weather}` |
| GET | `/api/collections` | G | Для вошедшего вместе с прогрессом |
| GET | `/api/me` | A | 401 для гостя, так фронт определяет статус |
| GET | `/oauth2/authorization/google` | G | Начало входа (Spring Security) |
| POST | `/api/logout` | A | — |
| GET | `/api/me/saved` | A | — |
| PUT / DELETE | `/api/me/saved/{placeId}` | A | Идемпотентно |
| POST | `/api/visits` | A | `{placeId, lat, lng, accuracyM}` → `VisitResult` |
| POST | `/api/visits/{id}/mood-votes` | A | `{moods[]}`, только свой визит |
| GET | `/api/me/visits`, `/api/me/progress`, `/api/me/quests`, `/api/me/achievements` | A | Профиль и прогресс |
| GET / PUT | `/api/me/settings` | A | — |
| POST / DELETE | `/api/me/push-subscriptions` | A | — |
| DELETE | `/api/me` | A | Удаление аккаунта со всеми данными (каскадом) |

`VisitResult` (на нём строятся экраны S14, S24, S25):

```json
{
  "visitId": 42,
  "xp": [{"type": "VISIT", "amount": 50}, {"type": "FIRST_PLACE", "amount": 25}],
  "totalXp": 375, "level": 3, "levelUp": false,
  "streak": {"current": 3, "longest": 5, "extended": true},
  "completedQuests": [], "newAchievements": ["FIRST_STEP"]
}
```

Коды ошибок визита: `TOO_FAR`, `LOW_ACCURACY`, `ALREADY_CHECKED_IN`, `DAILY_LIMIT`, `IMPOSSIBLE_SPEED`, `PLACE_INACTIVE`.

## 7. Ключевые алгоритмы

### Визит: одна транзакция, синхронно

```
VisitService.checkIn(user, req):
  place = catalog.get(req.placeId)
  CheckInValidator.validate(req, place, lastVisit, todayCount, clock)  → ошибка с code
  visit = save(Visit)
  return RewardService.apply(user, visit)
     1. XP:      VISIT, FIRST_PLACE?, FIRST_MOOD?   (insert ... on conflict do nothing)
     2. Серия:   StreakCalculator.onActivity(streak, week(now))
     3. Квесты:  прогресс по шаблонам этой недели
     4. Коллекции и достижения
     5. Уровень: Levels.of(totalXp), levelUp = новый > старого
```

Сознательно без асинхронных событий: ответ должен сразу содержать все награды, а синхронный код проще отлаживать. Позже в события можно вынести только побочные эффекты (пуши, статистику).

### Серия (неделя = пн–вс, Asia/Almaty)

```
onActivity(s, w):
  if s.lastWeek == w:       nothing
  elif s.lastWeek == w-1:   s.current += 1
  else:                     s.current = 1
  s.longest = max(s.longest, s.current); s.lastWeek = w

Понедельник 00:10, задача для каждого со s.current > 0 и s.lastWeek == w-2:
  if s.freezes > 0:  s.freezes -= 1; s.lastWeek = w-1; флаг «заморозка использована» (экран S29a)
  else:              s.current = 0                        (экран S29b)
1-го числа: s.freezes = max(s.freezes, 1)
```

### Подбор

Каталог (≤ 100 мест) хранится в кэше целиком, фильтрация и скоринг идут в памяти. Формулы и порядок ослабления фильтров описаны в [01-product.md §3](01-product.md#3-логика-рекомендаций-что-предлагать).

`ponytail:` пока мест сотни, Haversine в Java достаточно. Начиная с ~10 тыс. мест нужен PostGIS и `ST_DWithin` в SQL.

### Плановые задачи (`@Scheduled`, зона Asia/Almaty)

| Когда | Задача |
| --- | --- |
| Пн 00:05 | Выдать квесты недели |
| Пн 00:10 | Серии: заморозка или сброс |
| 1-е число 00:15 | Пополнить заморозки |
| Пт 18:00, Вс 17:00, Пн 09:00 | Пуши по правилам из [01-product.md §4](01-product.md#4-когда-предлагать-триггеры) |

Экземпляр сервиса один, поэтому ShedLock не нужен. Если экземпляров станет больше одного, его придётся добавить.

## 8. Безопасность

- **Вход:** Spring Security `oauth2Login()` с Google, после него серверная сессия в cookie `HttpOnly`, `Secure`, `SameSite=Lax`. JWT в localStorage не храним.
- **CSRF:** включён, режим для SPA (`csrf.spa()`): фронт читает `XSRF-TOKEN` и отправляет заголовок.
- **Один домен:** в продакшене SPA и API отдаются с одного origin, поэтому CORS не нужен. При разработке запросы идут через прокси Vite.
- **Владение данными:** `userId` всегда берётся из сессии и никогда из запроса. Голосовать можно только за свой визит.
- **Валидация:** Bean Validation на всех DTO; координаты в пределах Алматы ± запас, бюджет ≥ 0.
- **Секреты** (Google client secret, ключ VAPID, ключ тайлов) только в переменных окружения, в git не попадают.
- **Персональные данные:** храним минимум (имя, email, аватар), координаты визитов не храним, аккаунт удаляется полностью. Ссылка на политику обработки данных стоит на экране входа.
- **На будущее, мобильный клиент:** `POST /api/auth/google` с Google ID token → проверка на сервере → та же сессия или собственный токен.

## 9. Frontend

```
src/
  app/          роутер, провайдеры, таб-бар
  api/          fetch-клиент (CSRF, 401 → S12), типы DTO, хуки TanStack Query
  features/
    onboarding/ S01–S06
    discovery/  S07, S30
    map/        S08, S09, S11
    place/      S10, ссылки 2GIS
    auth/       S12, pending action
    checkin/    S13–S17, очередь празднований S24/S25
    progress/   S18–S23, S29
    saved/      S26
    settings/   S27, S28
  shared/ui/    кнопки, карточки, шторка, тост, скелетон
  i18n/ru.json
```

- Pending action: если гость нажал ♡, действие кладётся в `sessionStorage` перед входом и выполняется после возврата с OAuth.
- Очередь празднований: `VisitResult` превращается в последовательность экранов (XP → уровень → квест → достижение), они показываются по одному.
- Геолокация: `getCurrentPosition` с `enableHighAccuracy` и таймаутом 15 с. Отказ ведёт на выбор района.

## 10. Тесты (что, где, зачем)

| Уровень | Что проверяем |
| --- | --- |
| Unit (чистые функции) | `PlaceScorer` (веса, ослабление фильтров, разнообразие), `StreakCalculator` (неделя, разрыв, заморозка, смена года), `CheckInValidator` (все коды ошибок), `OpeningHours` (работа после полуночи), `Levels` |
| Интеграция (Testcontainers) | Миграции Flyway применяются, seed валиден; повторный визит не даёт XP дважды (UNIQUE); удаление аккаунта каскадом |
| Web (MockMvc + Security) | Гость получает 401 на `/api/me/**`, без CSRF ответ 403, чужой визит при голосовании даёт 403/404 |
| Frontend | Vitest для форматирования и очереди празднований; один e2e на Playwright: гостевой сценарий S01 → S10 |

## 11. План реализации (вертикальные срезы)

Каждый этап заканчивается работающим приложением и проверкой.

| Этап | Результат | Проверка |
| --- | --- | --- |
| 0. Основа | Репозиторий, docker-compose, Spring Boot + Flyway, Vite, CI | `mvn verify` и `npm run build` зелёные в CI, `/actuator/health` = UP |
| 1. Каталог и карта | Seed 30–50 мест, `/api/places`, экраны S08–S11, ссылки 2GIS | Метки на карте; ссылка 2GIS открывает маршрут на телефоне (ручная проверка) |
| 2. Подбор | S01–S07, S30, скоринг, часы работы, погода | Unit-тесты скоринга; ночью закрытые места не попадают в выдачу |
| 3. Вход и сохранённые | Google OAuth, S12, S26, pending action | Тесты безопасности; гость → ♡ → вход → место сохранено |
| 4. Визит и награды | S13–S17, XP, уровни, серия, голоса | Unit-тесты серии и валидатора; повторный визит не даёт XP |
| 5. Прогресс | S18–S25, S29, квесты, коллекции, достижения, задачи по расписанию | Тест задачи понедельника с фиксированным `Clock` |
| 6. PWA и пуши | Установка, офлайн S32, Web Push, S27, S28, удаление аккаунта | Пуш приходит на Android Chrome; лимит 2 пуша в неделю соблюдается |
| 7. Полировка и деплой | Доступность (контраст, 44 px, клавиатура), Lighthouse, деплой, README с GIF | Lighthouse mobile ≥ 90 по Performance и Accessibility; публичный URL |

**Этап 2 продукта** (после MVP): казахский язык, друзья и недельные лиги, мобильное приложение на том же API, предложение мест от пользователей с модерацией, персональные веса скоринга по истории.
