# Деплой MoodMap

Бэкенд на Java (Spring Boot) не запускается ни на Vercel, ни на Cloudflare Pages: обе платформы выполняют
только JavaScript-функции. Поэтому схема всегда из двух частей: **статический фронт** на CDN и **API** в контейнере.
Фронт проксирует `/api/*` на бэкенд, поэтому для браузера это один сайт: cookie сессии и CSRF работают без CORS.

## Рекомендуемая схема (бесплатно)

| Часть | Сервис | Почему |
| --- | --- | --- |
| Фронт | **Cloudflare Pages** | Без лимита трафика, коммерческое использование разрешено на бесплатном тарифе, узел CDN в Алматы, прокси `/api` уже готов (`frontend/functions/api`) |
| API | **Render** (Docker, `render.yaml`) | Запускает `Dockerfile` из репозитория, автодеплой из GitHub. Бесплатный тариф засыпает через 15 минут простоя, первый запрос после сна около минуты |
| База | **Neon** (PostgreSQL) | Бесплатный Postgres без ограничения по сроку (бесплатная база Render удаляется через 30 дней) |

Vercel подходит так же хорошо технически (готов `frontend/vercel.json`), но бесплатный тариф Hobby разрешён только для
некоммерческих проектов, а адрес бэкенда в `vercel.json` нужно прописать вручную.

## Шаги

1. **База (Neon).** Создать проект на neon.tech, регион Frankfurt. Скопировать строку подключения и привести к виду
   `jdbc:postgresql://<host>/<db>?sslmode=require`, отдельно взять пользователя и пароль.
2. **API (Render).** Открыть `https://dashboard.render.com/blueprint/new?repo=https://github.com/nur667-7/moodmap`, нажать Apply.
   В настройках сервиса `moodmap-api` задать переменные:
   `DB_URL`, `DB_USER`, `DB_PASSWORD` (из Neon; имеют приоритет над базой Render), `ADMIN_EMAILS`,
   `APP_URL=https://<адрес фронта>`, `VAPID_PUBLIC_KEY` и `VAPID_PRIVATE_KEY` (ключи печатаются в лог при первом запуске без них),
   при необходимости SMTP (`SPRING_MAIL_*`, `MAIL_FROM`). Если используется Neon, базу `moodmap-db` из blueprint можно удалить.
   Проверка: `https://<адрес API>/actuator/health` отвечает `{"status":"UP"}`.
3. **Фронт (Cloudflare Pages).** Workers & Pages, Create, Pages, подключить репозиторий GitHub:
   корневая папка `frontend`, команда сборки `npm ci && OUT_DIR=dist npm run build`, каталог `dist`.
   Переменные: `BACKEND_URL=https://<адрес API>`, `SITE_URL=https://<адрес фронта>`, `NODE_VERSION=22`.
   Либо из консоли: `npx wrangler login`, затем в `frontend`: `OUT_DIR=dist SITE_URL=... npm run build && npx wrangler pages deploy dist --project-name moodmap`.
4. **Проверка.** Открыть сайт, зарегистрироваться, сохранить место, сменить язык. В Render должен появиться пользователь,
   в `/admin` (для `ADMIN_EMAILS`) видна статистика.

## Альтернатива: всё на Render

`Dockerfile` собирает фронт внутрь jar, поэтому один сервис Render уже отдаёт весь сайт. Минус: при засыпании
бесплатного тарифа не открывается и сама страница, а не только данные. Схема «Pages + Render» отдаёт интерфейс мгновенно всегда.

## Продакшен для реальных пользователей из Казахстана

Закон РК № 94-V требует хранить базу персональных данных граждан РК на территории Казахстана. Для этого API и базу нужно
разместить у казахстанского провайдера (например, PS Cloud, Kazteleport, QazCloud) по той же схеме Docker + PostgreSQL;
фронт может оставаться на Cloudflare.
