---
title: 'Переменные окружения (.env)'
description: 'Полный справочник параметров .env SaviorBill: назначение каждой переменной, обязательность, безопасные значения по умолчанию и системные параметры, которые не стоит менять без необходимости.'
section: 'configuration'
order: 10
---

Файл `.env` — главный источник конфигурации стека SaviorBill. Официальный установщик `setup.sh` скачивает шаблон `deploy/.env.example` в `/opt/saviorbill/.env` (каталог можно переопределить переменной `SAVIORBILL_DIR`), сам заполняет домены, порты, CORS, `PUBLIC_URL`, генерирует пароль БД, `BUS_SIGNING_KEY` и пароль владельца, после чего запускает Docker Compose.

## Как читать эту страницу

В SaviorBill есть два класса переменных:

- **Постоянные (runtime)** — читаются приложением при каждом запуске или перезапуске контейнера. Изменение требует перезапуска/пересоздания контейнеров (`./setup.sh restart` или `docker compose up -d`).
- **Разовые (seed)** — при первом запуске засеваются в таблицу `settings` базы данных. После инициализации значения меняются из админ-панели; правка `.env` для уже существующего инстанса **ничего не меняет** (кроме случаев, когда приложение явно читает ENV как fallback).

Обозначения статусов и обязательности в таблицах:

| Статус | Что означает |
| :--- | :--- |
| <span class="env-status env-status-req">Обязательно</span> | Без корректного значения стек не запустится или сервис не будет работать. Такие переменные дополнительно помечены звёздочкой `*` в колонке «Переменная». |
| <span class="env-status env-status-req">Обязательно при витрине</span> | Нужно, если включена клиентская витрина (`COMPOSE_PROFILES=client`). |
| <span class="env-status env-status-req">Обязательно для Compose</span> | Нужно для штатного `deploy/docker-compose.yml`. |
| <span class="env-status env-status-rec">Рекомендуется</span> | Обычно заполняется мастером установки; менять стоит осознанно. |
| <span class="env-status env-status-opt">Опционально</span> | Есть безопасное значение по умолчанию; можно не задавать. |
| <span class="env-status env-status-sys">Системная</span> | Автогенерируемое, производное или внутреннее значение. Меняйте только если понимаете последствия и сделали бэкап. |
| <span class="env-status env-status-seed">Seed</span> | Применяется один раз при первичной инициализации; дальше редактируется в админке. |
| <span class="env-status env-status-boot">Bootstrap</span> | Читается один раз при первом запуске (учётная запись владельца); после инициализации меняется в админке. |

> [!WARNING]
> В продакшене (`DEBUG=false`) приложение откажется стартовать, если:
> - `DB_PASS` пуст или совпадает с плейсхолдером (`change-me`, `changeme`, `password`);
> - `OWNER_LOGIN` и `OWNER_PASS` одновременно равны известным значениям по умолчанию (`owner` / `owner` / `admin` / `password`);
> - `BUS_SIGNING_KEY` пуст;
> - `TRUSTED_PROXIES` содержит `*`.
> Также `CORS_ORIGINS=*` отклоняется всегда: в коде включён `allow_credentials=True`.

## Минимальный чек-лист для продакшена

Обычно всё это уже делает `setup.sh`. Проверьте перед первым запуском, если настраиваете `.env` вручную:

| Переменная | Что проверить |
| :--- | :--- |
| `DOMAIN` | Домен Admin UI, например `panel.example.com`. |
| `API_DOMAIN` | Домен API/вебхуков; можно оставить равным `DOMAIN`, тогда API работает по пути `/api/*`. |
| `MEDIA_DOMAIN` | Домен медиа; обязан быть поддоменом того же корневого домена, что и `DOMAIN` (иначе auth-cookie не долетит). |
| `CLIENT_DOMAIN`, `COMPOSE_PROFILES=client` | Домен и включение витрины `SBPersonalAccountClient`. |
| `DB_PASS` | Уникальный случайный пароль PostgreSQL (сгенерируйте `openssl rand -base64 32`). |
| `OWNER_LOGIN`, `OWNER_PASS`, `OWNER_EMAIL` | Учётная запись владельца, создаётся один раз при первом запуске. |
| `BUS_SIGNING_KEY` | Случайный общий секрет для подписи очередей (`openssl rand -hex 32`). |
| `TRUSTED_PROXIES` | Подсети reverse-proxy (для штатного Compose — `172.16.0.0/12,10.0.0.0/8,192.168.0.0/16,127.0.0.1`). |
| `CORS_ORIGINS` | Точные origin'ы UI через запятую; без `*`. |
| `PUBLIC_URL`, `MEDIA_PUBLIC_URL` | Реальные внешние URL (с `https://`), используются в редиректах OAuth, письмах и ссылках. |
| `CADDY_SCHEME` | Пусто для автоматического HTTPS; `http://` — только для localhost/IP-демо. |
| `LUA_WORKERS` | Число реплик LuaWorker, целое `>= 1` (по умолчанию 2). |
| `TAG` | Канал/тег образов: `latest` или `nightly` (управляется `./setup.sh update`). |

> [!NOTE]
> В штатном `deploy/docker-compose.yml` сервисы принудительно получают внутренние адреса: `DB_HOST=db`, `DB_PORT=5432`, `VALKEY_HOST=valkey`, `VALKEY_PORT=6379`, `BILLING_URL=http://billing:8000`. Менять `DB_HOST`/`DB_PORT`/`VALKEY_HOST`/`VALKEY_PORT` в `.env` для стандартного стека бессмысленно — они переопределяются compose-файлом.

---

## Деплой и образы

| Переменная | По умолчанию | Назначение |
| :--- | :--- | :--- |
| `IMAGE_PREFIX` | `ghcr.io/unvislate/saviorbill` | <span class="env-status env-status-sys">Системная</span> Префикс реестра образов billing/scheduler/luaworker/mediaworker/adminui. Меняйте только для зеркала/своего реестра. |
| `TAG` | `latest` | <span class="env-status env-status-rec">Рекомендуется</span> Тег образов (`latest`, `nightly` или конкретная версия). `setup.sh update` меняет его автоматически. |
| `COMPOSE_PROFILES` | пусто | <span class="env-status env-status-rec">Рекомендуется</span> `client` включает сервис `clientui` (витрину). Пусто — только Admin UI и API. |
| `CLIENT_IMAGE` | `ghcr.io/unvislate/sbpersonalaccountclient` | <span class="env-status env-status-opt">Опционально</span> Образ клиентской витрины. |
| `CLIENT_TAG` | `latest` | <span class="env-status env-status-rec">Рекомендуется</span> Тег образа витрины; мастер синхронизирует с `TAG`. |
| `CLIENT_DOMAIN`<span class="env-star" title="Обязательно">*</span> | `shop.localhost` | <span class="env-status env-status-req">Обязательно при витрине</span> Внешний домен витрины; должен отличаться от `DOMAIN` Admin UI. |
| `CLIENT_API_BASE_URL` | `/api/v1` | <span class="env-status env-status-sys">Системная</span> Базовый путь API для витрины. Меняется только при нестандартной схеме доменов/прокси. |
| `CLIENT_MEDIA_BASE_URL` | `/api/media` | <span class="env-status env-status-sys">Системная</span> Базовый путь медиа для витрины. Меняется только при отдельном CDN/домене медиа. |
| `CLIENT_AUTH_BASE_URL` | пусто | <span class="env-status env-status-opt">Опционально</span> Явный auth-base URL для витрины; по умолчанию `${CLIENT_API_BASE_URL}/auth`. Нужен редко. |
| `CLIENT_BRANDING_URL` | `http://billing:8000/api/v1/branding/client` | <span class="env-status env-status-sys">Системная</span> Внутренний URL, откуда витрина при старте/периодически подтягивает брендинг из БД. |
| `CLIENT_SITE_TITLE` | пусто | <span class="env-status env-status-opt">Опционально</span> Ручное переопределение названия витрины поверх настроек из админки. Лучше менять в админке. |
| `CLIENT_SITE_DESCRIPTION` | пусто | <span class="env-status env-status-opt">Опционально</span> Ручное переопределение SEO-описания витрины. |
| `CLIENT_FAVICON_URL` | пусто | <span class="env-status env-status-opt">Опционально</span> Ручное переопределение favicon витрины. |
| `CLIENT_LOGO_URL` | пусто | <span class="env-status env-status-opt">Опционально</span> Ручное переопределение логотипа витрины. |
| `CLIENT_OG_IMAGE_URL` | пусто | <span class="env-status env-status-opt">Опционально</span> Ручное переопределение OG-картинки витрины. |

> [!TIP]
> Брендинг, тема, логотип, ссылки поддержки/Telegram/Discord для клиентской витрины лучше настраивать в **админке** (`ui.client.*`): `CLIENT_SITE_*`, `CLIENT_*_URL` нужны только для жёсткого override во время запуска контейнера.

---

## Приложение и сеть

| Переменная | По умолчанию | Назначение |
| :--- | :--- | :--- |
| `HOST` | `0.0.0.0` | <span class="env-status env-status-sys">Системная</span> Адрес, который слушает billing внутри контейнера. |
| `PORT` | `8000` | <span class="env-status env-status-sys">Системная</span> Внутренний порт billing. |
| `DEBUG` | `false` | <span class="env-status env-status-rec">Рекомендуется</span> Режим разработки. В продакшене всегда `false`: при `true` отключаются fail-fast проверки безопасности и допустимы небезопасные дефолты. Мастер ставит `true` только для локального/IP-демо. |
| `DOCS_ENABLED` | `true` | <span class="env-status env-status-opt">Опционально</span> Публикует `/api/docs` и `/api/redoc` у billing. В закрытом продакшене можно выключить (`false`). |
| `CORS_ORIGINS` | пусто | <span class="env-status env-status-rec">Рекомендуется</span> CSV origin'ов, которым разрешены запросы к billing с другого домена/порта (Admin UI, витрина, API-домен). `*` запрещён. Для штатного Caddy-прокси заполняется установщиком. |
| `TRUSTED_PROXIES`<span class="env-star" title="Обязательно">*</span> | `172.16.0.0/12,10.0.0.0/8,192.168.0.0/16,127.0.0.1` | <span class="env-status env-status-req">Обязательно для Compose</span> CSV IP/CIDR доверенных reverse-proxy для `X-Forwarded-For`/`-Proto`. Должен включать сеть, из которой ходит Caddy. `*` запрещён (позволяет подделать IP). |
| `HTTP_PORT` | `80` | <span class="env-status env-status-opt">Опционально</span> Внешний HTTP-порт Caddy на хосте. |
| `HTTPS_PORT` | `443` | <span class="env-status env-status-opt">Опционально</span> Внешний HTTPS-порт Caddy (TCP и UDP/HTTP3). |
| `PUBLIC_URL` | `http://localhost` | <span class="env-status env-status-rec">Рекомендуется</span> Публичный URL API/панели с протоколом, используется в OAuth-редиректах, письмах и ссылках. В продакшене — `https://<DOMAIN>` (или с нестандартным портом). |
| `MEDIA_PUBLIC_URL` | `http://media.localhost` | <span class="env-status env-status-rec">Рекомендуется</span> Публичный URL медиа-сервера. Если медиа на общем домене — `https://<API_DOMAIN>/api/media`, если выделенный — `https://<MEDIA_DOMAIN>`. |
| `DOMAIN`<span class="env-star" title="Обязательно">*</span> | `localhost` | <span class="env-status env-status-req">Обязательно</span> Домен Admin UI. Caddy выпускает для него сертификат Let's Encrypt при пустом `CADDY_SCHEME`. |
| `API_DOMAIN` | `localhost` | <span class="env-status env-status-rec">Рекомендуется</span> Домен REST API/вебхуков. Если совпадает с `DOMAIN` — API доступен на том же домене по `/api/*`. |
| `MEDIA_DOMAIN` | `media.localhost` | <span class="env-status env-status-rec">Рекомендуется</span> Домен медиа-сервера. Обязан быть в одном регистрируемом домене с `DOMAIN` (проверяется при старте), иначе cookie авторизации не будут видны обоим сервисам. |
| `CADDY_SCHEME` | пусто | <span class="env-status env-status-opt">Опционально</span> Префикс схемы в site address Caddy: пусто — авто HTTPS, `http://` — HTTP для localhost/IP-демо. |
| `MEDIA_HOST` | `0.0.0.0` | <span class="env-status env-status-sys">Системная</span> Адрес прослушивания mediaworker. |
| `MEDIA_PORT` | `8001` | <span class="env-status env-status-sys">Системная</span> Внутренний порт mediaworker; Caddy проксирует `/api/media/*` сюда. |
| `MEDIA_DEBUG` | `false` | <span class="env-status env-status-sys">Системная</span> Debug-режим mediaworker; в продакшене `false`. |
| `MEDIA_DOCS_ENABLED` | `true` | <span class="env-status env-status-opt">Опционально</span> OpenAPI-документация mediaworker по `/api/media/docs`. Можно отключить в продакшене. |

---

## PostgreSQL

| Переменная | По умолчанию | Назначение |
| :--- | :--- | :--- |
| `DB_DRIVER` | `postgresql+asyncpg` | <span class="env-status env-status-sys">Системная</span> Драйвер SQLAlchemy для billing. |
| `DB_USER` | `saviorbill` | <span class="env-status env-status-sys">Системная</span> Пользователь БД. Менять только вместе с существующей БД (иначе потеряете доступ к данным). |
| `DB_PASS`<span class="env-star" title="Обязательно">*</span> | пусто | <span class="env-status env-status-req">Обязательно</span> Пароль PostgreSQL. Compose не запустит `db` без него; в проде запрещены плейсхолдеры. Сгенерируйте случайный пароль. |
| `DB_PASS_FILE` | пусто | <span class="env-status env-status-opt">Опционально</span> Путь к файлу с паролем (Docker secrets). Используется, если `DB_PASS` пуст. |
| `DB_HOST` | `db` | <span class="env-status env-status-sys">Системная</span> Хост БД. В штатном compose переопределяется на `db`. |
| `DB_PORT` | `5432` | <span class="env-status env-status-sys">Системная</span> Порт БД. В штатном compose переопределяется на `5432`. |
| `DB_NAME` | `saviorbill` | <span class="env-status env-status-sys">Системная</span> Имя базы данных. Менять только до первого запуска. |
| `DB_POOL_SIZE` | `10` | <span class="env-status env-status-opt">Опционально</span> Постоянный пул соединений SQLAlchemy на инстанс billing. |
| `DB_MAX_OVERFLOW` | `10` | <span class="env-status env-status-opt">Опционально</span> Дополнительные соединения при пиковой нагрузке. |
| `DB_POOL_TIMEOUT` | `10` | <span class="env-status env-status-opt">Опционально</span> Таймаут ожидания соединения из пула, сек. |
| `DB_POOL_RECYCLE` | `1800` | <span class="env-status env-status-opt">Опционально</span> Пересоздание соединений, сек; `-1` отключает. |

> [!NOTE]
> Формула нагрузки: `2 × (DB_POOL_SIZE + DB_MAX_OVERFLOW)` для двух реплик billing + scheduler (4) + mediaworker (5). При дефолтах это около 49 соединений из `max_connections=100` PostgreSQL. Не увеличивайте пул без PgBouncer.

---

## Valkey / Redis

| Переменная | По умолчанию | Назначение |
| :--- | :--- | :--- |
| `VALKEY_HOST` | `valkey` | <span class="env-status env-status-sys">Системная</span> Хост Valkey; в compose переопределяется на `valkey`. |
| `VALKEY_PORT` | `6379` | <span class="env-status env-status-sys">Системная</span> Порт Valkey; в compose переопределяется на `6379`. |
| `VALKEY_DB` | `0` | <span class="env-status env-status-sys">Системная</span> Номер логической БД Valkey. Менять только если все сервисы смотрят в тот же номер. |

---

## Аутентификация, JWT и Argon2id

| Переменная | По умолчанию | Назначение |
| :--- | :--- | :--- |
| `JWT_PRIVATE_KEY` | пусто | <span class="env-status env-status-sys">Системная</span> Приватный ключ RS256 в PEM (можно задать inline). Если пусто — генерируется автоматически в `PRIVATE_DATA_DIR/keys/jwt_private.pem`. |
| `JWT_PRIVATE_KEY_FILE` | авто | <span class="env-status env-status-sys">Системная</span> Путь к файлу приватного ключа; по умолчанию `$PRIVATE_DATA_DIR/keys/jwt_private.pem`. |
| `JWT_PUBLIC_KEY` | пусто | <span class="env-status env-status-sys">Системная</span> Публичный ключ RS256 inline; по умолчанию читается из общего `data/keys/jwt_public.pem` (нужен mediaworker). |
| `JWT_PUBLIC_KEY_FILE` | авто | <span class="env-status env-status-sys">Системная</span> Путь к файлу публичного ключа; по умолчанию `$DATA_DIR/keys/jwt_public.pem`. |
| `JWT_ALG` | `RS256` | <span class="env-status env-status-sys">Системная</span> Алгоритм подписи JWT. Допустимые алгоритмы зашиты в коде (key ring), смена на HS256 сломает проверку. |
| `ACCESS_TOKEN_TTL` | `900` | <span class="env-status env-status-opt">Опционально</span> Время жизни access-токена, сек (15 минут). |
| `REFRESH_TOKEN_TTL` | `2592000` | <span class="env-status env-status-opt">Опционально</span> Время жизни refresh-токена, сек (30 дней). |
| `JWT_ISS` | `saviorbill` | <span class="env-status env-status-sys">Системная</span> Issuer (`iss`) в JWT; менять без необходимости не стоит. |
| `ARGON2_PRESET` | `medium` | <span class="env-status env-status-opt">Опционально</span> Профиль хеширования паролей: `weak`, `owasp`, `medium`, `heavy`, `extreme`, `custom`. Меняйте с учётом CPU/RAM; повышение замедляет логин и регистрацию. |
| `ARGON2_CONCURRENCY` | `auto` | <span class="env-status env-status-opt">Опционально</span> Лимит одновременных Argon2-хешей; `auto` учитывает CPU affinity и cgroup-квоту. Целое число — ручной лимит. |
| `ARGON2_MEMORY_KIB` | — | <span class="env-status env-status-opt">Опционально</span> Только для `ARGON2_PRESET=custom`: память в КиБ (8192–1048576). |
| `ARGON2_TIME_COST` | — | <span class="env-status env-status-opt">Опционально</span> Только для `custom`: число итераций (1–10). |
| `ARGON2_PARALLELISM` | — | <span class="env-status env-status-opt">Опционально</span> Только для `custom`: параллелизм (1–8). |

> [!NOTE]
> Автоматически создаваемые ключи (`jwt_private.pem`, `jwt_public.pem`, `secret.key`, `lua_service.token`) хранятся в volume'ах `data/` и `data-private/`. **Не удаляйте** `data-private/`: потеря `secret.key` сделает нерасшифровываемыми сохранённые секреты провайдеров, а потеря JWT-ключей разлогинит всех пользователей.

---

## Фоновые задачи, LuaWorker и шина

| Переменная | По умолчанию | Назначение |
| :--- | :--- | :--- |
| `TASKLOG_ARCHIVE_MODE` | `all` | <span class="env-status env-status-opt">Опционально</span> Архивация журнала задач в PostgreSQL: `all` — все задачи, `errors` — только ошибки, `off` — отключить фоновый архиватор. |
| `IDEMPOTENCY_TTL_SEC` | `86400` | <span class="env-status env-status-opt">Опционально</span> TTL ключей идемпотентности HTTP-запросов создания/операций, сек (60–2592000). |
| `BILLING_TASK_LEASE_SEC` | `45` | <span class="env-status env-status-sys">Системная</span> Lease processing-задачи `scheduled_tasks`; consumer продлевает его heartbeat'ом. |
| `BILLING_RECLAIM_IDLE_MS` | `30000` | <span class="env-status env-status-sys">Системная</span> Порог idle для reclaim PEL billing-consumer, мс. |
| `STREAM_RETENTION_ENABLED` | `true` | <span class="env-status env-status-opt">Опционально</span> Ack-aware обрезка Valkey Streams (`XTRIM MINID`). |
| `STREAM_RETENTION_INTERVAL_SEC` | `30` | <span class="env-status env-status-opt">Опционально</span> Интервал прохода retention, сек (5–3600). |
| `OBSERVABILITY_COLLECTOR_ENABLED` | `true` | <span class="env-status env-status-opt">Опционально</span> Сбор эксплуатационных метрик пула/очередей/стримов/Argon2. |
| `OBSERVABILITY_INTERVAL_SEC` | `15` | <span class="env-status env-status-opt">Опционально</span> Интервал сбора, сек (5–300). |
| `BILLING_EXECUTOR_ENABLED` | `true` | <span class="env-status env-status-sys">Системная</span> Включает consumer фоновых операций billing. Выключать только для отладки. |
| `BILLING_READY_STREAM` | `billing:tasks:ready` | <span class="env-status env-status-sys">Системная</span> Имя Stream для готовых задач. Должно совпадать с scheduler. |
| `BILLING_READY_GROUP` | `billingexecutors` | <span class="env-status env-status-sys">Системная</span> Consumer group billing. Должна совпадать у всех инстансов billing. |
| `BILLING_CONCURRENCY` | `4` | <span class="env-status env-status-opt">Опционально</span> Backpressure: максимум одновременно исполняемых задач за итерацию. |
| `BILLING_QUEUE_DLQ` | `billing:queue:dead` | <span class="env-status env-status-sys">Системная</span> Dead-letter очередь billing; должна совпадать с scheduler. |
| `BILLING_PAY_RECHECK_AFTER` | `900` | <span class="env-status env-status-seed">Seed</span> Первичный seed `billing.pay_recheck.after_sec`: через сколько секунд ставить первую перепроверку pending-платежа. Далее меняется в **Настройки → Биллинг**. |
| `BILLING_PAY_RECHECK_INTERVAL` | `300` | <span class="env-status env-status-seed">Seed</span> Seed интервала повторных перепроверок платежа, сек. |
| `BILLING_PAY_RECHECK_MAX` | `5` | <span class="env-status env-status-seed">Seed</span> Seed максимума перепроверок до `review`/`cancelled`. |
| `LUA_TASK_STREAM` | `lua:tasks` | <span class="env-status env-status-sys">Системная</span> Stream задач LuaWorker. Должен совпадать в billing и luaworker. |
| `LUA_GROUP` | `luaworkers` | <span class="env-status env-status-sys">Системная</span> Consumer group LuaWorker. |
| `LUA_CALL_TIMEOUT` | `30` | <span class="env-status env-status-seed">Seed</span> Таймаут одного вызова Lua, сек; сидируется в `lua.call_timeout_sec`. |
| `LUA_WORKERS` | `2` | <span class="env-status env-status-rec">Рекомендуется</span> Количество реплик luaworker (`deploy.replicas`), целое `>= 1`. Учитывайте RAM при планировании. |
| `LUA_MEMORY_WARN_MB` | `64` | <span class="env-status env-status-seed">Seed</span> Мягкий порог памяти Lua-скрипта, МБ; сидируется в `lua.memory_warn_mb`. При превышении сохраняется диагностический дамп. |
| `LUA_DIAGNOSTICS_RETENTION_DAYS` | `7` | <span class="env-status env-status-seed">Seed</span> Срок хранения диагностических дампов Lua, дней. |
| `LUA_SERVICE_TOKEN` | пусто | <span class="env-status env-status-sys">Системная</span> Сервисный токен внутренних вызовов LuaWorker → billing. Если пусто, берётся из файла `LUA_SERVICE_TOKEN_FILE`. |
| `LUA_SERVICE_TOKEN_FILE` | авто | <span class="env-status env-status-sys">Системная</span> По умолчанию `$DATA_DIR/keys/lua_service.token`; генерируется автоматически. |
| `LUA_HTTP_CAFILE` | `/etc/ssl/certs/ca-certificates.crt` | <span class="env-status env-status-opt">Опционально</span> PEM-бандл корневых сертификатов для HTTPS из LuaWorker. Замените на объединённый PEM, если внешний API использует приватный CA. |
| `LUA_HTTP_TLS_VERIFY` | `1` | <span class="env-status env-status-sys">Системная</span> Проверка TLS-цепочки и hostname в LuaWorker. `0` — только для локальной отладки, отключает защиту. |
| `BUS_SIGNING_KEY`<span class="env-star" title="Обязательно">*</span> | пусто | <span class="env-status env-status-req">Обязательно</span> Общий HMAC-секрет подписи сообщений очередей `lua:tasks`, `media:tasks`, `media:results` и `billing:tasks:ready`. Должен быть одинаковым в billing, scheduler, luaworker и mediaworker. Сгенерируйте `openssl rand -hex 32`. Пустой в проде = отказ старта. |
| `BUS_SIGN_MAX_SKEW_SEC` | `86400` | <span class="env-status env-status-sys">Системная</span> Окно freshness HMAC-подписи, сек (300–604800). Должно покрывать максимальный backlog очереди. |
| `LUA_RECLAIM_INTERVAL_SEC` | `30` | <span class="env-status env-status-opt">Опционально</span> Как часто luaworker подхватывает зависшие PEL-записи, сек. |
| `LUA_RECLAIM_MIN_IDLE_MS` | `60000` | <span class="env-status env-status-opt">Опционально</span> Минимальный idle PEL-записи для reclaim, мс. |
| `LUA_TASK_LOCK_TTL_SEC` | `1800` | <span class="env-status env-status-opt">Опционально</span> TTL lock-ключа живой задачи; reclaim не трогает задачу, пока lock существует. |
| `LUA_TASK_MAX_ATTEMPTS` | `5` | <span class="env-status env-status-opt">Опционально</span> После стольких попыток задача считается провалившейся. |

---

## Бэкенд секретов (SecBox)

| Переменная | По умолчанию | Назначение |
| :--- | :--- | :--- |
| `SECRETS_BACKEND` | `file` | <span class="env-status env-status-sys">Системная</span> Хранилище мастер-ключа: `file` (локально), `aws`, `gcp`, `azure`, `vault`. |
| `SECRETS_PREFIX` | `saviorbill/` | <span class="env-status env-status-opt">Опционально</span> Префикс ключей в облачном/Vault-хранилище. |
| `SECRETS_KEY` | пусто | <span class="env-status env-status-sys">Системная</span> Мастер-ключ шифрования секретов (Fernet). Если пусто, читается из `SECRETS_KEY_PATH` или генерируется при первом запуске. Ротация — только по инструкции (новый ключ первым в списке + reencrypt). |
| `SECRETS_KEY_PATH` | авто | <span class="env-status env-status-sys">Системная</span> По умолчанию `$PRIVATE_DATA_DIR/secret.key`. |
| `SECRETS_AWS_REGION` | пусто | <span class="env-status env-status-opt">Опционально</span> Регион AWS для `SECRETS_BACKEND=aws`. |
| `SECRETS_GCP_PROJECT` | пусто | <span class="env-status env-status-opt">Опционально</span> Проект GCP для `SECRETS_BACKEND=gcp`. |
| `SECRETS_AZURE_VAULT_URL` | пусто | <span class="env-status env-status-opt">Опционально</span> URL Azure Key Vault для `SECRETS_BACKEND=azure`. |
| `SECRETS_VAULT_ADDR` | пусто | <span class="env-status env-status-opt">Опционально</span> Адрес HashiCorp Vault для `SECRETS_BACKEND=vault`. |
| `SECRETS_VAULT_TOKEN` | пусто | <span class="env-status env-status-opt">Опционально</span> Токен Vault (bootstrap/legacy). Для продакшена предпочтительнее AppRole. |
| `SECRETS_VAULT_AUTH` | `token` | <span class="env-status env-status-opt">Опционально</span> Метод аутентификации Vault: `token` или `approle`. |
| `SECRETS_VAULT_ROLE_ID` | пусто | <span class="env-status env-status-opt">Опционально</span> Role ID для Vault AppRole. |
| `SECRETS_VAULT_SECRET_ID` | пусто | <span class="env-status env-status-opt">Опционально</span> Secret ID для Vault AppRole. |
| `SECRETS_VAULT_AUTH_MOUNT` | `approle` | <span class="env-status env-status-opt">Опционально</span> Mount path метода AppRole. |
| `SECRETS_VAULT_MOUNT` | `secret` | <span class="env-status env-status-opt">Опционально</span> Mount KV v2 в Vault. |
| `SECRETS_VAULT_TLS_VERIFY` | `true` | <span class="env-status env-status-opt">Опционально</span> Проверять TLS Vault; не отключайте в продакшене. |
| `SECRETS_VAULT_CA_FILE` | пусто | <span class="env-status env-status-opt">Опционально</span> Путь к CA-сертификату Vault при приватном CA. |

---

## Пути и хранилище

| Переменная | По умолчанию | Назначение |
| :--- | :--- | :--- |
| `DATA_HOST_DIR` | `../data` (мастер ставит `./data`) | <span class="env-status env-status-sys">Системная</span> Каталог данных на хосте: Lua-скрипты, письма, загрузки, сгенерированные ключи, медиа. Относительный путь считается от каталога compose (`deploy/`). Смена на непустом инстансе = потеря доступа к данным. |
| `PRIVATE_DATA_HOST_DIR` | `../data-private` (мастер ставит `./data-private`) | <span class="env-status env-status-sys">Системная</span> Каталог приватных ключей (JWT private, `secret.key`). Монтируется **только** в billing. Не переносите в `DATA_HOST_DIR` и не удаляйте. |
| `DATA_DIR` | `/app/data` | <span class="env-status env-status-sys">Системная</span> Путь данных внутри контейнеров. |
| `PRIVATE_DATA_DIR` | `/app/private` | <span class="env-status env-status-sys">Системная</span> Путь приватных данных внутри billing. |
| `LUA_SCRIPTS_DIR` | `/app/data/lua` | <span class="env-status env-status-opt">Опционально</span> Каталог Lua-скриптов; если не задан — `$DATA_DIR/lua`. В контейнере менять не нужно. |
| `EMAIL_TEMPLATES_DIR` | `/app/data/email` | <span class="env-status env-status-opt">Опционально</span> Каталог Jinja2-шаблонов писем; по умолчанию `$DATA_DIR/email`. |
| `PLUGIN_MIGRATION_LOCK_TTL_SEC` | `900` | <span class="env-status env-status-sys">Системная</span> TTL advisory-lock миграций плагинов, сек. |
| `PLUGIN_MIGRATION_WAIT_SEC` | `120` | <span class="env-status env-status-sys">Системная</span> Максимум ожидания чужого lock миграций плагинов, сек. |
| `STORAGE_BACKEND` | `fs` | <span class="env-status env-status-opt">Опционально</span> Хранилище файлов: `fs` (локально в `DATA_DIR`) или `s3`. |
| `S3_ENDPOINT` | пусто | <span class="env-status env-status-opt">Опционально</span> Endpoint S3-совместимого хранилища (MinIO, R2 и т.п.). |
| `S3_BUCKET` | пусто | <span class="env-status env-status-opt">Опционально</span> Имя бакета. |
| `S3_REGION` | пусто | <span class="env-status env-status-opt">Опционально</span> Регион S3. |
| `S3_KEY` | пусто | <span class="env-status env-status-opt">Опционально</span> Access key S3. |
| `S3_SECRET` | пусто | <span class="env-status env-status-opt">Опционально</span> Secret key S3. |
| `S3_SECRET_FILE` | пусто | <span class="env-status env-status-opt">Опционально</span> Файл с secret key (если не хотите держать секрет в `.env`). |
| `S3_PUBLIC_URL` | пусто | <span class="env-status env-status-opt">Опционально</span> Публичный URL/CDN для отдачи файлов из S3. |

> [!NOTE]
> При `STORAGE_BACKEND=s3` должны быть заполнены минимум `S3_ENDPOINT`, `S3_BUCKET`, `S3_KEY`, `S3_SECRET` и `S3_PUBLIC_URL` (или публичный домен бакета). Иначе загрузка медиа и плагинов не заработает.

---

## Кэш, TTL и лимиты

| Переменная | По умолчанию | Назначение |
| :--- | :--- | :--- |
| `SETTINGS_CACHE_TTL` | `300` | <span class="env-status env-status-opt">Опционально</span> TTL локального/ValKey кэша настроек, сек. |
| `VERIFY_TOKEN_TTL` | `3600` | <span class="env-status env-status-seed">Seed</span> TTL кода подтверждения email/сброса пароля, сек; сидируется в `mail.code_ttl`. |
| `OAUTH_STATE_TTL` | `600` | <span class="env-status env-status-opt">Опционально</span> TTL OAuth state в Valkey, сек. |
| `LOG_ROW_LIMIT` | `1000000` | <span class="env-status env-status-opt">Опционально</span> Лимит строк в самоочищающихся таблицах логов. |

---

## Медиа: лимиты и конвейер

Часть лимитов ниже сидируется в `settings` при первом запуске и далее редактируется в админке (раздел медиа). ENV задаёт только начальные значения.

| Переменная | По умолчанию | Назначение |
| :--- | :--- | :--- |
| `MEDIA_SMALL_MAX_BYTES` | `1048576` | <span class="env-status env-status-seed">Seed</span> Порог «маленького» файла (1 MiB): до него достаточно права `media.upload.image`. |
| `MEDIA_MAX_BYTES` | `524288000` | <span class="env-status env-status-seed">Seed</span> Жёсткий потолок размера файла (500 MiB) для аккаунтов с правом загрузки видео. |
| `MEDIA_UPLOADS_PER_HOUR` | `30` | <span class="env-status env-status-seed">Seed</span> Лимит загрузок в час для обычных пользователей. |
| `USER_MEDIA_LIMIT` | `5` | <span class="env-status env-status-seed">Seed</span> Максимум медиа-файлов на обычного пользователя. |
| `MEDIA_STATUS_TTL` | `3600` | <span class="env-status env-status-opt">Опционально</span> TTL статуса конвертации в Valkey, сек. |
| `MEDIA_BAN_SECONDS` | `180` | <span class="env-status env-status-opt">Опционально</span> Время бана IP за фейковый `Content-Length`, сек. |
| `MEDIA_KEEP_ORIGINAL` | `false` | <span class="env-status env-status-opt">Опционально</span> Хранить ли оригинал после конвертации. |
| `MEDIA_WEBP_QUALITY` | `82` | <span class="env-status env-status-opt">Опционально</span> Качество WebP (0–100). |
| `MEDIA_WEBM_CRF` | `33` | <span class="env-status env-status-opt">Опционально</span> CRF WebM (0–63, меньше — лучше качество). |
| `MEDIA_THUMB_SIZE` | `96` | <span class="env-status env-status-opt">Опционально</span> Сторона мини-превью, px. |
| `MEDIA_THUMB_QUALITY` | `40` | <span class="env-status env-status-opt">Опционально</span> Качество мини-превью WebP. |
| `MEDIA_UPLOAD_TOKEN_TTL` | `60` | <span class="env-status env-status-opt">Опционально</span> TTL одноразового upload-token двухшаговой загрузки, сек. |
| `MEDIA_TASK_CONCURRENCY` | `4` | <span class="env-status env-status-opt">Опционально</span> Предел одновременно обрабатываемых медиа-задач. |
| `MEDIA_TASK_DLQ` | `media:tasks:dead` | <span class="env-status env-status-sys">Системная</span> Dead-letter очередь медиа-задач. |
| `MEDIA_TASK_MAX_ATTEMPTS` | `5` | <span class="env-status env-status-opt">Опционально</span> Максимум попыток медиа-задачи. |
| `MEDIA_MAX_PREVIEWS` | `20` | <span class="env-status env-status-opt">Опционально</span> Максимум preview-вариантов на одно видео. |
| `MEDIA_RESULT_DLQ` | `media:results:dead` | <span class="env-status env-status-sys">Системная</span> Dead-letter очередь результатов конвертации. |
| `MEDIA_RESULT_MAX_ATTEMPTS` | `5` | <span class="env-status env-status-opt">Опционально</span> Максимум попыток обработки результата. |
| `MEDIA_RECLAIM_INTERVAL_SEC` | `30` | <span class="env-status env-status-opt">Опционально</span> Интервал reclaim зависших PEL-записей, сек. |
| `MEDIA_RECLAIM_MIN_IDLE_MS` | `60000` | <span class="env-status env-status-opt">Опционально</span> Минимальный idle для reclaim, мс. |
| `MEDIA_JOB_LOCK_TTL_SEC` | `900` | <span class="env-status env-status-opt">Опционально</span> TTL лока задачи конвертации; должен быть больше самой долгой конвертации. |

---

## Наблюдаемость

| Переменная | По умолчанию | Назначение |
| :--- | :--- | :--- |
| `METRICS_ENABLED` | `false` (в шаблоне; дефолт кода `true`) | <span class="env-status env-status-opt">Опционально</span> Публикует `/metrics` Prometheus у billing/mediaworker. Caddy скрывает `/metrics` снаружи. |
| `METRICS_TOKEN` | пусто | <span class="env-status env-status-opt">Опционально</span> Дополнительный токен для `/metrics` (заголовок `X-Metrics-Token`). |
| `OTEL_ENABLED` | `false` | <span class="env-status env-status-opt">Опционально</span> Включает трейсинг OpenTelemetry; при `false` нулевой оверхед. Требует заданного OTLP-endpoint. |
| `OTEL_EXPORTER_OTLP_ENDPOINT` | пусто | <span class="env-status env-status-opt">Опционально</span> OTLP-эндпоинт коллектора: `http://jaeger:4317` для gRPC или `.../v1/traces` для HTTP. |
| `OTEL_EXPORTER_OTLP_PROTOCOL` | `grpc` | <span class="env-status env-status-opt">Опционально</span> Протокол экспорта: `grpc` или `http/protobuf`. |
| `OTEL_EXPORTER_OTLP_INSECURE` | `true` | <span class="env-status env-status-opt">Опционально</span> Плейнтекст для gRPC (внутренняя сеть). Для TLS-коллектора в проде — `false`. |
| `OTEL_SERVICE_NAME` | пусто | <span class="env-status env-status-opt">Опционально</span> Имя сервиса в трейсах; пусто — имя приложения. |

---

## Rate limiting

| Переменная | По умолчанию | Назначение |
| :--- | :--- | :--- |
| `RATE_LIMIT_ENABLED` | `true` | <span class="env-status env-status-opt">Опционально</span> Включить ограничение частоты запросов через Valkey. |
| `RATE_LIMIT_DEFAULT_MAX` | `60` | <span class="env-status env-status-opt">Опционально</span> Лимит запросов по умолчанию за окно. |
| `RATE_LIMIT_DEFAULT_WINDOW` | `60` | <span class="env-status env-status-opt">Опционально</span> Окно лимита по умолчанию, сек. |
| `RATE_LIMIT_AUTH_MAX` | `10` | <span class="env-status env-status-opt">Опционально</span> Лимит попыток входа/регистрации за окно. |
| `RATE_LIMIT_AUTH_WINDOW` | `60` | <span class="env-status env-status-opt">Опционально</span> Окно анти-брутфорса входа, сек. |
| `RATE_LIMIT_MAIL_MAX` | `3` | <span class="env-status env-status-opt">Опционально</span> Лимит запросов писем верификации/сброса за окно. |
| `RATE_LIMIT_MAIL_WINDOW` | `3600` | <span class="env-status env-status-opt">Опционально</span> Окно лимита писем, сек. |

> [!CAUTION]
> Не ставьте слишком маленькие лимиты на продакшене: пользователи и вебхуки платёжных систем начнут получать `429`. Лимиты также можно точечно переопределять в админке (`ratelimit.kind.*`).

---

## SSE (realtime-события аккаунта)

| Переменная | По умолчанию | Назначение |
| :--- | :--- | :--- |
| `SSE_ENABLED` | `true` | <span class="env-status env-status-opt">Опционально</span> Включить SSE `/api/v1/user/events/stream`; polling остаётся fallback. |
| `SSE_HEARTBEAT_SEC` | `15` | <span class="env-status env-status-opt">Опционально</span> Интервал heartbeat-комментариев, сек (5–60). |
| `SSE_AUTH_RECHECK_SEC` | `30` | <span class="env-status env-status-opt">Опционально</span> Период перепроверки авторизации соединения, сек (10–300). |
| `SSE_MAX_LIFETIME_SEC` | `300` | <span class="env-status env-status-opt">Опционально</span> Максимальное время жизни одного SSE-соединения, сек (60–3600). |
| `SSE_MAX_CONNECTIONS_PER_ACCOUNT` | `5` | <span class="env-status env-status-opt">Опционально</span> Лимит одновременных SSE-соединений на аккаунт (1–50). |
| `SSE_MAX_CONNECTIONS_PER_IP` | `50` | <span class="env-status env-status-opt">Опционально</span> Лимит одновременных SSE-соединений на IP (1–500). |

---

## Разовые (seed) параметры почты, ролей, UI и владельца

Эти переменные читаются **только при первичной инициализации**. После первого запуска меняйте соответствующие значения в админ-панели.

| Переменная | По умолчанию | Назначение |
| :--- | :--- | :--- |
| `SMTP_HOST` | пусто | <span class="env-status env-status-seed">Seed</span> SMTP-сервер. Пусто — почта не настроена (письма не отправляются). |
| `SMTP_PORT` | `587` | <span class="env-status env-status-seed">Seed</span> SMTP-порт. |
| `SMTP_USER` | пусто | <span class="env-status env-status-seed">Seed</span> SMTP-логин. |
| `SMTP_PASS` | пусто | <span class="env-status env-status-seed">Seed</span> SMTP-пароль (шифруется в settings). |
| `SMTP_FROM` | пусто | <span class="env-status env-status-seed">Seed</span> Адрес отправителя. |
| `SMTP_TLS` | `true` | <span class="env-status env-status-seed">Seed</span> Использовать TLS/STARTTLS. |
| `ROLE_OWNER` | `owner` | <span class="env-status env-status-seed">Seed</span> Имя роли владельца (применяется только при создании ролей). |
| `ROLE_ADMIN` | `admin` | <span class="env-status env-status-seed">Seed</span> Имя роли администратора. |
| `ROLE_MANAGER` | `manager` | <span class="env-status env-status-seed">Seed</span> Имя роли менеджера. |
| `ROLE_SUPPORT` | `support` | <span class="env-status env-status-seed">Seed</span> Имя зарезервированной роли поддержки. |
| `ROLE_USER` | `user` | <span class="env-status env-status-seed">Seed</span> Имя роли обычного пользователя. |
| `ROLE_BANNED` | `banned` | <span class="env-status env-status-seed">Seed</span> Имя роли заблокированного пользователя. |
| `UI_ADMIN_NAME` | `SaviorBill Admin` | <span class="env-status env-status-seed">Seed</span> Название интерфейса администратора (сидируется в `ui.admin.name`). |
| `UI_CLIENT_NAME` | `SaviorBill Client` | <span class="env-status env-status-seed">Seed</span> Название клиентского интерфейса (`ui.client.name`). |
| `OWNER_LOGIN` | `owner` | <span class="env-status env-status-boot">Bootstrap</span> Логин владельца, создаётся один раз при первом запуске. Смена после инициализации ни на что не влияет. |
| `OWNER_PASS` | `owner` | <span class="env-status env-status-boot">Bootstrap</span> Пароль владельца. **Замените до запуска**; в проде дефолт `owner`/`owner` вызывает отказ старта. |
| `OWNER_EMAIL` | `owner@example.com` | <span class="env-status env-status-boot">Bootstrap</span> Email владельца (используется для уведомлений/Let's Encrypt в мастере). |

---

## Дополнительные параметры из кода (нет в `.env.example`)

Обычно их не нужно задавать вручную — значения по умолчанию корректны для стандартного стека.

| Переменная | По умолчанию | Назначение |
| :--- | :--- | :--- |
| `MEDIAWORKER_URL` | `http://mediaworker:8001` | Внутренний URL mediaworker для служебных обращений billing. |
| `RELEASE_CHANNEL` | `latest` | Канал обновлений; compose подставляет его из `TAG`. |
| `PLUGINS_DIR` | `$DATA_DIR/plugins` | Каталог серверных плагинов. |
| `EMAIL_SYNC_TO_FS` | авто (`true` для `fs`) | Синхронизировать письма/шаблоны на ФС. |
| `PROMO_RESERVATION_TTL_SEC` | `3600` | Сколько секунд промокод держится за неоплаченным заказом. |
| `REFERRAL_PERCENT` | `0` | Seed глобального процента реферальных отчислений (0 — выключено). |
| `MEDIA_QUOTA_IMAGE_BYTES` | `52428800` | Seed квоты хранимых изображений на аккаунт (50 MiB). |
| `MEDIA_QUOTA_VIDEO_BYTES` | `2147483648` | Seed квоты видео на аккаунт (2 GiB). |
| `RATE_LIMIT_SENSITIVE_MAX` / `_WINDOW` | `20` / `60` | Лимит чувствительных действий (покупки, промокоды, выдачи). |
| `WS_HANDSHAKE_TIMEOUT_SEC` | `10` | Ожидание первого фрейма с токеном в WebSocket. |
| `WS_PREAUTH_MAX_PER_IP` | `20` | Лимит одновременных pre-auth WebSocket-соединений на IP. |
| `WS_MAX_FRAME_BYTES` | `16384` | Максимальный размер входящего WS-фрейма, байт. |
| `METRICS_RATE_LIMIT_MAX` / `_WINDOW` | `120` / `60` | Лимит обращений к `/metrics` на случай подбора токена. |
| `TASKLOG_MAXLEN` / `TASKLOG_TTL` | `500` / `604800` | Длина и TTL журнала задач в Valkey. |
| `LUA_TASK_STREAM_MAXLEN` | `10000` | Приблизительный потолок длины `lua:tasks`. |
| `LUA_HTTP_TIMEOUT` / `LUA_MAX_HTTP_TIMEOUT` | `15` / `30` | Таймаут HTTP из Lua по умолчанию и максимум, сек. |
| `LUA_MAX_HTTP_BODY_BYTES` | `10485760` | Максимальный размер тела HTTP-ответа для Lua (10 MiB). |
| `LUA_HTTP_BLOCK_PRIVATE` | `1` | Блокировка SSRF-запросов из Lua в приватные сети. `0` — только для осознанной отладки. |
| `LUA_MAX_INSTRUCTIONS` | `50000000` | Лимит инструкций Lua на один запуск. |
| `LUA_MAX_STRING_BYTES` | `1048576` | Лимит результата `string.rep` (1 MiB). |
| `LUA_CHUNK_CACHE_SIZE` | `64` | Размер кэша скомпилированных чанков в процессе luaworker. |
| `ALLOW_NATIVE_LUA_MODULES` | `false` | Разрешить `.so`-модули в `.tar.gz`-бандлах; оставляйте `false`, если не уверены. |
| `LUA_LOG_TTL` / `LUA_RESP_KEY_TTL_SEC` | `3600` / `300` | TTL логов и ответов Lua в Valkey. |
| `LUA_CACHE_PREFIX` / `LUA_CACHE_TIMEOUT_SEC` | `luacache:` / `2` | Префикс ключей и таймаут операций `cache.*` в Lua. |
| `JWT_KID*`, `JWT_PUBLIC_KEY_PREV*` | авто | Служебные поля ротации JWT-ключей; управляются автоматически, вручную не нужны. |
| `AUTH_SESSION_HASH_KEY(_FILE)` | авто | Ключ хеширования сессий; генерируется в `PRIVATE_DATA_DIR`. |
| `SMTP_FROM_NAME`, `SMTP_ENCRYPTION`, `SMTP_TIMEOUT`, `SMTP_PASS_FILE` | — / `starttls` / `10` / пусто | Доп. параметры SMTP (seed), меняются в админке. |
| `MAIL_DRIVER`, `MAIL_LUA_SCRIPT_ID`, `MAIL_LUA_SCRIPT_VERSION` | `smtp` / — / — | Выбор почтового транспорта: встроенный SMTP или Lua-скрипт. |
| `KEYS_LOW_THRESHOLD` | `5` | Seed порога «мало ключей» для stock-статуса `low_stock`. |
| `ROLE_MEDIA`, `ROLE_GUEST` | `media`, `guest` | Зарезервированные роли (гость — не подтверждённый email). |
| `SCHEDULER_HTTP_ADDR`, `SCHEDULER_HORIZON_SEC`, `SCHEDULER_SWEEP_INTERVAL_SEC` | `:8090`, `3600`, `10` | Адрес health-сервера, горизонт и частота sweep планировщика. |
| `SCHEDULER_BATCH_SIZE`, `SCHEDULER_MAX_PENDING`, `SCHEDULER_LOCK_KEY` | `50`, `5000`, `scheduler_leader` | Размер батча, backpressure и ключ advisory-lock лидера. |
| `SCHEDULER_CRON_MEDIA_CLEANUP_SEC`, `SCHEDULER_CRON_MEDIA_SWEEP_SEC` | `600`, `60` | Интервалы cron-задач очистки медиа. |
| `DATABASE_URL`, `VALKEY_URL`, `VALKEY_PASSWORD`, `DB_PASSWORD` | — | Альтернативные полные DSN/пароли для scheduler (и частично mediaworker); в стандартном compose не нужны. |
| `MEDIA_TASK_CONCURRENCY_IMAGE` / `_VIDEO` | `3` / `1` | Отдельные лимиты параллельной обработки изображений/видео. |
| `MEDIA_CONVERT_TIMEOUT_SEC`, `MEDIA_WEBM_CPU_USED` | `1800`, `4` | Таймаут конвертации и число CPU-потоков ffmpeg. |
| `MEDIA_JOB_EVENTS_STREAM` / `_GROUP` / `_MAXLEN`, `MEDIA_JOB_STALE_AFTER_SEC` | `media:job_events` / `billingjobevents` / `10000` / `1800` | События жизненного цикла медиа-задач и порог stale. |
| `LUA_METRICS_*`, `MEDIA_METRICS_*`, `SELF_METRICS_*` | `15`/`60`/`30` и т.п. | Периоды сбора/публикации метрик воркеров и billing. |

---

## Практика: как менять `.env` безопасно

1. **Сделайте бэкап** `.env`, `docker-compose.yml` и каталога `data-private/` (там ключи шифрования).
2. **Меняйте только нужное поле**, сохраняя формат `KEY=VALUE` без лишних пробелов и кавычек (кавычки нужны только для значений с пробелами/спецсимволами).
3. После правки перечитайте конфигурацию:
   ```bash
   cd /opt/saviorbill
   ./setup.sh restart        # или ./setup.sh up
   # проверить статус:
   docker compose ps
   ./setup.sh logs
   ```
4. Если меняете **seed-переменную** (SMTP, лимиты медиа, `lua.*`, `billing.pay_recheck.*`) на уже работающем инстансе — обновите значение в **админ-панели**, а не в `.env`.
5. **Не редактируйте** `.env` внутри контейнеров и не коммитьте его в git. Права файла должны быть `600` (`chmod 600 .env`).
6. **Обновление стека:** `./setup.sh update` сохраняет ваш `.env`, скачивает новый `docker-compose.yml`/`Caddyfile`/`.env.example` и добавляет в `.env` только отсутствующие ключи из нового шаблона. Старые значения не перезаписываются.
7. **Сменили домены** — обновите `DOMAIN`, `API_DOMAIN`, `MEDIA_DOMAIN`, `CLIENT_DOMAIN`, `PUBLIC_URL`, `MEDIA_PUBLIC_URL`, `CORS_ORIGINS`, затем перезапустите стек и проверьте, что DNS указывает на сервер (Caddy сам выпустит сертификаты при пустом `CADDY_SCHEME`).
8. **Потеряли пароль владельца** — не пытайтесь «пересидить» `OWNER_PASS` через `.env`: после первичной инициализации он не читается. Используйте восстановление доступа/админку или сброс в БД по инструкции эксплуатации.
