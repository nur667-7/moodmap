# MoodMap — Алматы по настроению

Веб-приложение, которое отвечает на вопрос «куда сходить прямо сейчас»: под настроение, свободное время, бюджет и погоду.
Три места с объяснением выбора, карта, пешие маршруты, «Вечер за 2 часа», подборки, визиты с XP и недельной серией.

![Главная](docs/screenshots/home.png)

| Место | Вечер за 2 часа | Обзор |
| --- | --- | --- |
| ![](docs/screenshots/place.png) | ![](docs/screenshots/plan.png) | ![](docs/screenshots/explore.png) |

## Возможности
- **Подбор** по настроению (Тихо, Вдохновение, Вместе, Приключение), времени и бюджету. Скоринг учитывает близость, часы работы (с перерывами и работой после полуночи), погоду, время суток, новизну и рейтинг; на карточке — причины выбора.
- **Точное местоположение**: GPS с точностью ±м, точка на карте, поиск адреса, район.
- **Карта и обзор**: список + карта, фильтры «открыто сейчас», «на улице», «бесплатно», сортировки.
- **Пешие маршруты** по графу OpenStreetMap (OSRM), **«Вечер за 2 часа»** — три точки с таймлайном, **«Удиви меня»**, баннер с погодой и закатом.
- **Аккаунт**: сохранённое, визиты по геолокации (антифрод), XP и уровни, недельная серия, квесты, достижения, голос за настроение.
- **Продуктовая гигиена**: тёмная тема, палитра Ctrl+K, PWA с офлайн-оболочкой, SEO (Open Graph, sitemap, JSON-LD), доступность (клавиатура, ARIA, skip-link, reduced motion), адаптив.
- **Соответствие требованиям**: согласие на обработку ПД при регистрации (Закон РК № 94-V), политика конфиденциальности и условия, выгрузка и удаление своих данных, только необходимые cookies, CSP и заголовки безопасности, ограничение попыток входа.

## Стек
Java 21 · Spring Boot 4 (Web MVC, Security, Data JPA, Validation, Actuator) · H2/PostgreSQL · React 19 · TypeScript · Vite · Leaflet.

```
backend/    Spring Boot: catalog, discovery (подбор, погода, маршруты), identity (вход), engagement (визиты, XP, квесты)
frontend/   React SPA; functions/api — прокси Cloudflare Pages на бэкенд
tools/      импорт данных: OpenStreetMap, Wikimedia, 2GIS (офлайн)
docs/       продукт, экраны, архитектура, 100 пунктов зрелости
```

## Запуск локально
```bash
cd frontend && npm ci && npm run build          # собирает в backend/src/main/resources/static
cd ../backend && mvn package && java -jar target/moodmap-0.1.0.jar
```
Открыть http://localhost:8080. Разработка: `mvn spring-boot:run` и `npm run dev` (Vite проксирует `/api` на :8080).
Тесты: `mvn test`. Docker: `docker build -t moodmap . && docker run -p 8080:8080 moodmap`.

## Деплой
- **Фронт** — Cloudflare Pages: корень `frontend`, команда `npm ci && OUT_DIR=dist npm run build`, каталог `dist`, переменные `SITE_URL` и `BACKEND_URL`.
  `/api/*` проксируется Pages Function на бэкенд — один origin, cookie сессии и CSRF работают без CORS.
- **Бэк** — любой хостинг Docker (`Dockerfile`), профиль `prod`, база PostgreSQL через `DB_URL`, `DB_USER`, `DB_PASSWORD` (см. `.env.example`).

## Данные
| Источник | Что | Лицензия |
| --- | --- | --- |
| Ручная подборка | 21 место с настроениями | MIT |
| OpenStreetMap (Overpass) | 201 место: часы, адреса, сайты | ODbL |
| Wikimedia Commons / Wikidata | фото и описания | лицензия каждого файла |
| Сайты заведений | обложки и логотипы | принадлежат заведениям |
| OSRM FOSSGIS · Open-Meteo · Nominatim | маршруты · погода и закат · поиск адреса | ODbL · CC BY 4.0 · ODbL |
| 2GIS Catalog API | рейтинги, расписания | **в репозиторий не входит**: условия API; скрипт `tools/import_2gis.py` с вашим ключом |

Обновление: `python tools/import_osm.py` → `python tools/import_2gis.py` (нужен `DGIS_API_KEY`) → `python tools/import_media.py`.

## Ограничения
Цены у мест из OSM — оценка по категории. Публичные OSRM/Overpass/Nominatim не рассчитаны на нагрузку. Для эксплуатации с пользователями из РК базу персональных данных нужно размещать в Казахстане.

Лицензия кода — MIT, см. [LICENSE](LICENSE).
