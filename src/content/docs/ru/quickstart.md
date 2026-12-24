---
title: 'Быстрый старт'
description: 'Развёртывание SaviorBill на сервере с помощью официального интерактивного установщика: домены, HTTPS, секреты, витрина и запуск стека.'
section: 'getting-started'
order: 1
---

## Установка одной командой

Для развёртывания SaviorBill на чистом Linux-сервере (Ubuntu 22.04+ / Debian 12+) выполните официальный скрипт быстрой установки:

```bash
curl -fsSL https://get.saviorbill.com | bash
```

Скрипт устанавливает стек в `/opt/saviorbill` (каталог можно переопределить переменной `SAVIORBILL_DIR`).

### Что делает установщик

1. Проверяет наличие `Docker` и `Docker Compose` и при необходимости устанавливает их.
2. Скачивает актуальные `docker-compose.yml`, `Caddyfile`, шаблон `.env.example` и шаблоны Caddy для отдельных доменов.
3. Предлагает выбрать режим:
   - **Production** — собственные домены и автоматический HTTPS (Let's Encrypt через Caddy);
   - **Local / IP Demo** — стенд на IP или `localhost` без SSL (`DEBUG=true`, `CADDY_SCHEME=http://`).
4. Настраивает маршрутизацию: общий домен для панели и API или отдельный поддомен API, общий/отдельный домен медиа.
5. Опционально включает клиентскую витрину [`SBPersonalAccountClient`](https://github.com/UNVISLATE/SBPersonalAccountClient) (`COMPOSE_PROFILES=client`, `CLIENT_DOMAIN`).
6. Генерирует `DB_PASS`, `BUS_SIGNING_KEY`, пароль владельца, `PUBLIC_URL`, `MEDIA_PUBLIC_URL` и `CORS_ORIGINS`, записывает их в `.env` с правами `600`.
7. Спрашивает количество реплик `luaworker` (`LUA_WORKERS`, по умолчанию `2`), канал обновлений (`latest` / `nightly`), логин/пароль/email владельца.
8. Загружает образы (`docker compose pull`) и запускает стек (`docker compose up -d`).

Все параметры `.env` подробно разобраны в отдельном справочнике: **[Переменные окружения (.env)](/docs/env)**.

---

## Доступ к сервисам после запуска

После завершения работы установщика будут доступны:

- **Панель управления администратора (Admin UI):** `https://<DOMAIN>/`
- **REST API ядра биллинга:** `https://<DOMAIN>/api/v1/` (или `https://<API_DOMAIN>/api/v1/` при отдельном API-домене)
- **OpenAPI / ReDoc (billing):** `https://<DOMAIN>/api/docs` и `https://<DOMAIN>/api/redoc` (если `DOCS_ENABLED=true`)
- **Медиа-сервер:** `https://<MEDIA_DOMAIN>/` и OpenAPI по пути `/api/media/docs`
- **Клиентский личный кабинет (витрина):** `https://<CLIENT_DOMAIN>/` — если витрина выбрана при установке
- **Webhook-URL платёжных провайдеров:** `https://<DOMAIN>/api/v1/callback/payment/<slug>`

В локальном/IP-режиме используется `http://` и порты из `HTTP_PORT` / `HTTPS_PORT` (по умолчанию 80/443).

---

## Управление стеком

Установщик сохраняет `setup.sh` в каталог установки. Повторный запуск без аргументов при наличии `.env` открывает интерактивное меню.

```bash
cd /opt/saviorbill

./setup.sh                 # интерактивное меню
./setup.sh up              # запустить стек
./setup.sh down            # остановить стек
./setup.sh restart         # перезапустить контейнеры
./setup.sh logs [service]  # смотреть логи (можно указать сервис)
./setup.sh update          # обновить compose/Caddy/образы, сохранив .env и данные
./setup.sh info            # показать итоговые доступы и учётные данные
./setup.sh --reconfigure   # заново пройти мастер настройки
```

При обновлении через `./setup.sh update` существующий `.env` и каталоги `data/`, `data-private/` сохраняются; новые ключи из `.env.example` дописываются в конец `.env` без перезаписи ваших значений.

---

## Системные требования

| Ресурс | Минимальные | Рекомендуемые |
| :--- | :--- | :--- |
| **Процессор (CPU)** | 1 ядро | 2+ ядра |
| **Память (RAM)** | 1 GB | 2–4 GB |
| **Диск (NVMe/SSD)** | 20 GB | 40+ GB |
| **ОС** | Ubuntu 22.04+, Debian 12+ | Ubuntu 24.04 LTS |

> [!TIP]
> Если вы планируете обрабатывать видео через mediaworker или запускать несколько реплик `LUA_WORKERS`, закладывайте больше RAM и CPU: ffmpeg и Argon2id чувствительны к ресурсам.

---

## Что дальше

- **[Переменные окружения (.env)](/docs/env)** — что зачем отвечает и какие значения лучше не менять.
- **[Спецификация manifest.json](/docs/lua-manifest)** — как упаковать и описать собственный Lua-модуль.
- **[Контракты Lua-скриптов](/docs/lua-contracts)** — сервисы, платежи, OAuth, триггеры, email и курсы.
- **[Hub](/hub)** — готовые модули (ЮKassa, CryptoBot, Marzban и др.).
