---
title: 'Стресс-тест биллинг-панелей: SaviorBill против Paymenter, SHM и FOSSBilling на 2 vCPU / 4 GB'
description: 'Стресс-тест SaviorBill v0.4.1 против Paymenter 1.6.1, SHM 3.10 и FOSSBilling 0.8.9 на 2 vCPU / 4 GB: 40 прогонов, 75.02 RPS при 100 VU, 55.47 успешных RPS при 1000 VU, 22.46 мс CPU на journey и 541 MiB RAM.'
date: '2026-12-24'
author: 'Andrey UNVI'
authorAvatar: '/images/avatars/andrey-unvi.jpg'
cover: '/images/og/ru-stress-test-billing-panels.png'
tags: ['Benchmark', 'StressTest', 'Billing', 'Performance', 'FastAPI', 'Lua']
faq:
  - question: 'Почему у SaviorBill 45.82% ошибок на 1000 VU и остаётся ли он лидером?'
    answer: 'Да, остаётся: 55.47 успешных journey/с — больше, чем у SHM (21.68), FOSSBilling (8.08) и Paymenter (2.22). 1000 VU — это конкурентные пользователи, а не 1000 RPS. В дефолтной конфигурации без тюнинга SaviorBill упирается в очередь запросов к БД и таймауты (503 database is temporarily overloaded, retry later и context deadline exceeded), при этом CPU занят на 167.2% из 200%, а RAM peak 788 MiB. Запас по железу есть, ограничение — в текущем пуле и таймаутах; при 10 и 100 VU ошибок в journey нет.'
  - question: 'Почему в catalog у SaviorBill 469.98 RPS, а у Paymenter 20.18 RPS — это честное сравнение?'
    answer: 'Профили запросов разные: у SaviorBill timed catalog — один API-запрос GET /api/v1/catalog/services, у Paymenter и FOSSBilling — HTML-страницы витрины и категории, у SHM — авторизованный API. Для покупателя в итоге важно, чтобы страница каталога открывалась быстро, а для селлера — чтобы клиент не ждал и доходил до покупки; поэтому catalog показывает скорость отдачи каталога в штатном пути каждой панели. На 1000 VU SaviorBill отдаёт 387.61 RPS с 0% ошибок. Для прямого сопоставления используйте mixed, login, register, purchase и таблицу по эндпоинтам, а catalog читайте вместе с ограничениями методики.'
  - question: 'Что именно проверяет сценарий purchase?'
    answer: 'Purchase проходит путь создания заказа/счёта/услуги через публичный HTTP API панели, но без вызова платёжного шлюза и внешнего провижининга. Успех — принятый заказ/счёт/услуга. Дополнительно для SaviorBill отдельным диагностическим сборщиком --wait-active проверена фактическая выдача: 10 VU за 10 секунд, 91 заказ принят, 91 доставлен, 0 таймаутов, 0 дублей.'
  - question: 'Какую нагрузку выдержал SaviorBill при 100 VU?'
    answer: 'В сценарии mixed при 100 VU SaviorBill выдал 75.02 успешных journey/с при 0% ошибок и p95 3.79 с. Весь стек из девяти контейнеров занял 168.5% CPU из 200% и 541 MiB RAM в пике; на один успешный journey пришлось 22.46 мс CPU. Для сравнения: у SHM 22.30 успешных RPS, у FOSSBilling 16.58, у Paymenter 13.05.'
  - question: 'Что входит в сценарий mixed?'
    answer: 'Mixed — детерминированная последовательность из 100 шагов с весами 40% catalog, 25% product, 15% login, 5% register и 15% purchase, привязанная к паре (VU, итерация). В матрице он запускается на 10, 100 и 1000 VU; перед каждым прогоном БД восстанавливается из фикстуры, кэш очищается, стек перезапускается.'
  - question: 'Какие панели и версии сравнивались в тесте?'
    answer: 'SaviorBill v0.4.1, Paymenter 1.6.1, SHM 3.10 и FOSSBilling 0.8.9. Каждая панель запускалась отдельным Docker Compose-стеком с лимитом 2 vCPU / 4 GB RAM; нагрузчик — общий Go-бинарник shopstress/loadgen, всего выполнено 40 прогонов по матрице A–F на одном хосте Docker Desktop / WSL2.'
  - question: 'Где лежат исходники теста, сырые данные и отчёт?'
    answer: 'В репозитории UNVISLATE/SBShopStress на GitHub: https://github.com/UNVISLATE/SBShopStress — там нагрузчик, конфигурации панелей, скрипты прогона, README.md с таблицами, DETAILS.md с методикой и наблюдениями, а также папка results/final-v041-20261220-014653 с report.html, summary.csv, matrix.json и сырыми прогонами.'
---

20 декабря 2026 года я прогнал четыре биллинг-панели в одинаковых условиях: **SaviorBill v0.4.1**, **Paymenter 1.6.1**, **SHM 3.10** и **FOSSBilling 0.8.9**. Каждой панели — **2 vCPU и 4 GB RAM**, один хост, общий Go-нагрузчик и 40 прогонов по матрице A–F. Ниже — результаты, методика и ссылки на открытые данные.

## Коротко о результатах

<div class="bench-dashboard" aria-label="Ключевые результаты стресс-теста">
  <div class="bench-metric bench-metric-accent">
    <span class="bench-metric-label">mixed @ 100 VU</span>
    <span class="bench-metric-value">75.02<small>RPS</small></span>
    <span class="bench-metric-note">0% ошибок · 120 секунд</span>
  </div>
  <div class="bench-metric">
    <span class="bench-metric-label">mixed @ 1000 VU</span>
    <span class="bench-metric-value">55.47<small>RPS</small></span>
    <span class="bench-metric-note">45.82% ошибок · дефолтный конфиг</span>
  </div>
  <div class="bench-metric">
    <span class="bench-metric-label">catalog @ 1000 VU</span>
    <span class="bench-metric-value">387.61<small>RPS</small></span>
    <span class="bench-metric-note">0% ошибок · 607 MiB RAM</span>
  </div>
  <div class="bench-metric">
    <span class="bench-metric-label">CPU на успешный journey</span>
    <span class="bench-metric-value">22.46<small>мс CPU</small></span>
    <span class="bench-metric-note">в 3.4–6.7 раза меньше, чем у остальных</span>
  </div>
  <div class="bench-metric">
    <span class="bench-metric-label">Пик RAM · mixed @ 100</span>
    <span class="bench-metric-value">541<small>MiB</small></span>
    <span class="bench-metric-note">9 контейнеров в лимите 4000 MiB</span>
  </div>
  <div class="bench-metric">
    <span class="bench-metric-label">login / register @ 100 VU</span>
    <span class="bench-metric-value">30.3 / 27.8<small>RPS</small></span>
    <span class="bench-metric-note">штатный Argon2id medium · 0% ошибок</span>
  </div>
</div>

Если совсем коротко: на 100 VU SaviorBill выдал **75.02 успешных RPS при 0% ошибок** — это больше, чем у SHM (22.30), FOSSBilling (16.58) и Paymenter (13.05). На 1000 VU он также остался первым по успешным RPS (**55.47**), но при 45.82% ошибок в дефолтном конфиге. Стоимость одного успешного journey — **22.46 мс CPU**, весь стек из девяти контейнеров в пике занял **541 MiB RAM**.

## Методика теста

Стенд — один Windows-хост с Docker Desktop / WSL2. Каждый стек запускался отдельным compose-проектом с фиксированными образами: панель закреплена за `cpuset 0-1`, нагрузчик — за `cpuset 2-11`, суммарный `mem_limit` сервисов стека не превышает **4000 MiB**.

Нагрузчик `shopstress/loadgen` — отдельный Go-бинарник в контейнере. Он работает внутри сети панели по HTTP/1.1, держит keep-alive и ведёт отдельную сессию и cookie jar на каждого виртуального пользователя. Перед каждым прогоном состояние сбрасывается: БД восстанавливается из `fixtures/<panel>/ready.sql.gz`, Redis/Valkey очищается через `FLUSHALL`, файловый кэш приложения очищается, стек перезапускается и ожидает готовности. В метаданных сохраняются `reset_started_at`, `reset_ended_at` и `reset_duration_ms`.

Фикстуры: **1200 пользователей**, каталог **6×10 товаров**, для SaviorBill баланс пользователей пополнен через admin API. В базе SaviorBill v0.4.1 — Alembic `0015_lua_diagnostics`, settings seed version 2 и 60 Lua-услуг.

```mermaid
flowchart TB
  subgraph host["Один хост · Docker Desktop / WSL2"]
    lg["Go loadgen<br/>cpuset 2-11 · HTTP/1.1 keep-alive"]
    subgraph panel["Стек панели · cpuset 0-1 · ≤ 4000 MiB"]
      app["Billing panel / API"]
      db[("PostgreSQL / MariaDB")]
      cache[("Valkey / Redis")]
      app --- db
      app --- cache
    end
    lg -->|"A–F · 40 прогонов"| app
  end
```

### Матрица прогонов A–F

| Блок | Сценарий | VU | Длительность | Повторов |
| :--- | :--- | :---: | :---: | :---: |
| A | `mixed` | 10 / 100 / 1000 | 90 / 120 / 180 с | 1 |
| B | `catalog` | 100 / 1000 | 90 / 180 с | 1 |
| C | `register` | 100 | 120 с | 1 |
| D | `login` | 100 | 120 с | 1 |
| E | `purchase` | 100 | 120 с | 1 |
| F | `mixed` | 100 | 120 с | 2 |

Всего 40 прогонов, по 10 на панель. Есть warmup 15–30 с, ramp 15–30 с (у 1000 VU — 30/30) и cooldown 90 с после 1000 VU.

### Сценарий mixed и метрики

`mixed` детерминирован: фиксированная последовательность из 100 шагов с весами 40% `catalog` / 25% `product` / 15% `login` / 5% `register` / 15% `purchase`, привязанная к паре `(VU, итерация)`.

Основные метрики: завершённые journey/с (`RPS`), успешные journey/с (`RPS × (1 − error_rate)`), ошибки (неожидаемый статус, таймаут или ошибка проверки контракта), перцентили задержки journey p50/p95/p99, CPU и RAM контейнеров по `docker stats` (100% = одно ядро, 200% = два vCPU) и разбивка по эндпоинтам.

> [!WARNING]
> **Профили запросов различаются.** Paymenter и FOSSBilling измеряются на HTML-запросах витрины (Twig/Livewire/API), SHM — на HTML-оболочке и `/shm/v1/*`, SaviorBill — на API-маршрутах. Timed `catalog` SaviorBill — это один запрос `GET /api/v1/catalog/services`, а не рендер HTML-страницы. Для прямого сравнения используйте `mixed`, `login`, `register`, `purchase` и таблицу по эндпоинтам. Статика (JS/CSS/картинки) в нагрузке не участвует.

## Тест 1: mixed при 100 VU — 75.02 RPS и 0% ошибок

100 одновременно активных пользователей, 120 секунд. SaviorBill отдал **75.02 успешных journey/с** при **0% ошибок** — это в 3.4 раза больше SHM (22.30 RPS), в 4.5 раза больше FOSSBilling (16.58 RPS) и в 5.7 раза больше Paymenter (13.05 успешных RPS при 1.57% ошибок).

<div class="bench-chart">
  <div class="bench-chart-head">
    <div>
      <div class="bench-chart-title">mixed @ 100 VU · успешных journey/с</div>
      <div class="bench-chart-sub">RPS × (1 − error_rate) · выше — лучше · 120 секунд</div>
    </div>
    <span class="bench-chart-tag">40 прогонов</span>
  </div>
  <div class="bench-bar-row bench-bar-head">
    <span class="bench-bar-name">Панель</span>
    <span></span>
    <span class="bench-bar-value">RPS</span>
    <span class="bench-bar-err">Ошибки</span>
  </div>
  <div class="bench-bar-row is-own">
    <span class="bench-bar-name">SaviorBill</span>
    <div class="bench-bar-track"><div class="bench-bar-fill" style="--bar: 100%; --bar-color: #009080; --i: 0;"></div></div>
    <span class="bench-bar-value">75.02</span>
    <span class="bench-bar-err is-ok">0%</span>
  </div>
  <div class="bench-bar-row">
    <span class="bench-bar-name">SHM</span>
    <div class="bench-bar-track"><div class="bench-bar-fill" style="--bar: 29.7%; --bar-color: #3b82f6; --i: 1;"></div></div>
    <span class="bench-bar-value">22.30</span>
    <span class="bench-bar-err is-ok">0%</span>
  </div>
  <div class="bench-bar-row">
    <span class="bench-bar-name">FOSSBilling</span>
    <div class="bench-bar-track"><div class="bench-bar-fill" style="--bar: 22.1%; --bar-color: #8b5cf6; --i: 2;"></div></div>
    <span class="bench-bar-value">16.58</span>
    <span class="bench-bar-err is-bad">11.87%</span>
  </div>
  <div class="bench-bar-row">
    <span class="bench-bar-name">Paymenter</span>
    <div class="bench-bar-track"><div class="bench-bar-fill" style="--bar: 17.4%; --bar-color: #f97316; --i: 3;"></div></div>
    <span class="bench-bar-value">13.05</span>
    <span class="bench-bar-err is-warn">1.57%</span>
  </div>
  <div class="bench-chart-foot">p95 задержки journey: SaviorBill 3.79 с · SHM 8.84 с · Paymenter 15.16 с · FOSSBilling 25.98 с</div>
</div>

| Панель | Успешных RPS | Ошибки | p95, мс | CPU avg · RAM peak |
| :--- | ---: | ---: | ---: | ---: |
| **SaviorBill** | **75.02** | **0.00%** | 3 793 | 168.5% · 541 MiB |
| SHM | 22.30 | 0.00% | 8 845 | 171.3% · 1 595 MiB |
| FOSSBilling | 16.58 | 11.87% | 25 979 | 195.5% · 839 MiB |
| Paymenter | 13.05 | 1.57% | 15 159 | 196.1% · 462 MiB |

Весь стек SaviorBill из девяти контейнеров занимает 541 MiB в пике и 168.5% CPU из 200%. У SHM 1595 MiB RAM, у FOSSBilling 839 MiB, у Paymenter 462 MiB; Paymenter и FOSSBilling при этом упираются в CPU (около 196%), а не в память.

## Тест 2: mixed при 1000 VU — 55.47 успешных RPS и 45.82% ошибок

1000 VU — это 1000 конкурентных пользователей, а не 1000 RPS. При насыщении p95 и p99 уже включают время ожидания в очереди, поэтому основная метрика — успешные RPS с учётом error rate.

<div class="bench-chart">
  <div class="bench-chart-head">
    <div>
      <div class="bench-chart-title">mixed @ 1000 VU · успешных journey/с</div>
      <div class="bench-chart-sub">Цифры рядом с названием — доля ошибок · 180 секунд</div>
    </div>
    <span class="bench-chart-tag is-warn">насыщение</span>
  </div>
  <div class="bench-bar-row bench-bar-head">
    <span class="bench-bar-name">Панель</span>
    <span></span>
    <span class="bench-bar-value">RPS</span>
    <span class="bench-bar-err">Ошибки</span>
  </div>
  <div class="bench-bar-row is-own">
    <span class="bench-bar-name">SaviorBill</span>
    <div class="bench-bar-track"><div class="bench-bar-fill" style="--bar: 100%; --bar-color: #009080; --i: 0;"></div></div>
    <span class="bench-bar-value">55.47</span>
    <span class="bench-bar-err is-warn">45.82%</span>
  </div>
  <div class="bench-bar-row">
    <span class="bench-bar-name">SHM</span>
    <div class="bench-bar-track"><div class="bench-bar-fill" style="--bar: 39.1%; --bar-color: #3b82f6; --i: 1;"></div></div>
    <span class="bench-bar-value">21.68</span>
    <span class="bench-bar-err is-bad">84.78%</span>
  </div>
  <div class="bench-bar-row">
    <span class="bench-bar-name">FOSSBilling</span>
    <div class="bench-bar-track"><div class="bench-bar-fill" style="--bar: 14.6%; --bar-color: #8b5cf6; --i: 2;"></div></div>
    <span class="bench-bar-value">8.08</span>
    <span class="bench-bar-err is-bad">76.59%</span>
  </div>
  <div class="bench-bar-row">
    <span class="bench-bar-name">Paymenter</span>
    <div class="bench-bar-track"><div class="bench-bar-fill" style="--bar: 4%; --bar-color: #f97316; --i: 3;"></div></div>
    <span class="bench-bar-value">2.22</span>
    <span class="bench-bar-err is-bad">92.84%</span>
  </div>
  <div class="bench-chart-foot">SaviorBill: CPU avg 167.2% / peak 180.4% из 200%, RAM peak 788 MiB — ограничение в очереди и таймаутах БД, а не в CPU/RAM</div>
</div>

| Панель | Успешных RPS | Ошибки | p95, мс | CPU avg · RAM peak |
| :--- | ---: | ---: | ---: | ---: |
| **SaviorBill** | **55.47** | 45.82% | 24 055 | 167.2% · 788 MiB |
| SHM | 21.68 | 84.78% | 30 302 | 181.2% · 1 667 MiB |
| FOSSBilling | 8.08 | 76.59% | 44 524 | 192.9% · 1 148 MiB |
| Paymenter | 2.22 | 92.84% | 60 574 | 188.1% · 542 MiB |

Даже с 45.82% ошибок SaviorBill остаётся первым по успешным RPS: **55.47** против 21.68 у SHM, 8.08 у FOSSBilling и 2.22 у Paymenter. В сэмплах ошибок — `503 database is temporarily overloaded, retry later` и `context deadline exceeded`. CPU занят на 167.2% из 200%, RAM — 788 MiB из 4000 MiB: упор в текущую конфигурацию пула и таймаутов, а не в железо.

## Тест 3: сценарии catalog, login, register и purchase при 100 VU

Значения — успешные RPS (доля ошибок). `purchase` — принятый заказ/счёт/услуга без платёжного шлюза и провижининга.

| Панель | catalog | register | login | purchase |
| :--- | ---: | ---: | ---: | ---: |
| **SaviorBill** | **469.98** (0%) | **27.77** (0%) | **30.32** (0%) | **43.73** (0%) |
| SHM | 60.47 (0%) | 10.35 (0%) | 9.43 (0%) | 15.51 (0%) |
| FOSSBilling | 36.42 (0%) | 4.31 (0%) | 8.72 (0%) | 0.40 (98.92%) |
| Paymenter | 20.18 (0%) | 8.26 (0%) | 8.46 (0%) | 5.37 (34.42%) |

В `login` и `register` SaviorBill держит 30.32 и 27.77 RPS на штатном **Argon2id `medium`** (memory 32768 KiB, time 2, parallelism 2, `ARGON2_CONCURRENCY=auto` → 2 на 2 vCPU). У остальных в этих сценариях 4.31–10.35 RPS. В `purchase` у SaviorBill 43.73 RPS, у SHM 15.51 RPS, у Paymenter 5.37 и у FOSSBilling 0.40 RPS.

### catalog при 1000 VU

| Панель | Успешных RPS | Ошибки | p50 / p95, мс | CPU avg · RAM peak |
| :--- | ---: | ---: | ---: | ---: |
| **SaviorBill** | **387.61** | **0.00%** | 2 582 / 3 512 | 120.1% · 607 MiB |
| SHM | 57.17 | 61.36% | 1 506 / 30 302 | 151.7% · 1 715 MiB |
| FOSSBilling | 29.81 | 33.13% | 24 055 / 30 302 | 191.9% · 1 004 MiB |
| Paymenter | 20.83 | 0.29% | 51 932 / 51 932 | 195.0% · 533 MiB |

## Почему результаты отличаются

Разница между панелями объясняется архитектурой и дефолтными настройками, а не только железом.

- **Paymenter** рендерит витрину через HTML/Livewire. В официальном образе `pm.max_children = 9`, и этот параметр не менялся: на `catalog@100` панель выдаёт 20.18 RPS при p50 5 161 мс и CPU avg 195%, а на 1000 VU — 20.83 RPS и p50 51 932 мс. Запросы не падают, а ждут в очереди PHP-FPM.
- **SHM** на 1000 VU упирается в пул воркеров: в сэмплах `502 Bad Gateway`, `No free worker available` и таймауты. На `catalog@1000` это 57.17 успешных RPS и 61.36% ошибок, на `mixed@1000` — 21.68 RPS и 84.78% ошибок при RAM peak 1667 MiB.
- **FOSSBilling** на `catalog@1000` отдаёт 29.81 успешных RPS при 33.13% ошибок и таймаутах, на `mixed@1000` — 8.08 RPS и 76.59% ошибок.
- **SaviorBill** выносит интеграционную логику в отдельный LuaWorker, а ядро на FastAPI держит компактным. В `mixed@100` вклад контейнеров выглядит так (39 снимков `docker stats`):

| Контейнер | CPU avg | CPU peak | RAM avg | RAM peak |
| :--- | ---: | ---: | ---: | ---: |
| `billing` | 142.9% | 161.0% | 212.4 MiB | 254.6 MiB |
| `db` (PostgreSQL 16) | 13.3% | 25.6% | 160.2 MiB | 164.7 MiB |
| `caddy` | 5.3% | 6.8% | 30.5 MiB | 31.2 MiB |
| `valkey` | 2.7% | 4.2% | 5.9 MiB | 6.4 MiB |
| `mediaworker` | 2.5% | 22.9% | 72.9 MiB | 82.1 MiB |
| `scheduler` | 1.0% | 2.8% | 7.4 MiB | 7.9 MiB |
| `luaworker` | 0.3% | 2.0% | 2.0 MiB | 2.4 MiB |
| `adminui` | 0.2% | 2.0% | 3.4 MiB | 4.1 MiB |
| `clientui` | 0.3% | 2.0% | 3.4 MiB | 3.9 MiB |
| **Итого стек** | **168.5%** | **185.6%** | — | **541 MiB** |

```mermaid
flowchart LR
  lg["Go loadgen · 100 VU"] --> caddy["Caddy"]
  caddy --> billing["billing · FastAPI<br/>142.9% CPU avg"]
  caddy --> clientui["clientui · React SPA"]
  caddy --> adminui["adminui"]
  billing <--> db[("PostgreSQL 16<br/>160 MiB")]
  billing <--> valkey[("Valkey 8")]
  valkey --> lua["LuaWorker · Lua 5.4<br/>0.3% CPU avg"]
  valkey --> media["MediaWorker"]
  valkey --> sched["Scheduler"]
```

В timed-сценариях LuaWorker почти простаивает (0.3% CPU), потому что внешние API, платёжный шлюз и провижининг не вызываются. Тест измеряет ядро биллинга и создание сущностей, а не скорость внешней панели VPN или эквайринга — это стоит учитывать при переносе выводов на реальный продакшен.

Внутри `mixed@100` billing обслуживал примерно 60 RPS списка `/api/v1/catalog/services`, 30 RPS карточек, 11.4 RPS логина и создания услуги, 3.8 RPS регистрации.

Отдельные проверки не входят в матрицу A–F: smoke для SaviorBill — 9/9 (HTML-оболочка, каталоги, пагинация, карточка товара, регистрация, логин, создание заказа и active-выдача), у Paymenter, SHM и FOSSBilling — 5/5. HTTPS/HTTP/2: `HTTP/2.0`, 10 VU, 5 секунд, 0 ошибок. Диагностический `--wait-active` (10 VU, 10 секунд): 91 заказ принят, 91 доставлен, 0 таймаутов, 0 дублей.

## Повторяемость и стоимость одного journey

Повторные прогоны `mixed@100` (A и два F):

| Панель | A / F #1 / F #2, RPS | Разброс | RPS на 1 vCPU | CPU-мс / journey |
| :--- | ---: | ---: | ---: | ---: |
| **SaviorBill** | 75.02 / 76.03 / 75.58 | **1.3%** | **37.51** | **22.46** |
| Paymenter | 13.26 / 13.18 / 13.28 | 0.8% | 6.63 | 150.30 |
| SHM | 22.30 / 23.38 / 24.12 | 7.6% | 11.15 | 76.82 |
| FOSSBilling | 18.82 / 18.94 / 19.04 | 1.2% | 9.41 | 117.90 |

<div class="bench-chart">
  <div class="bench-chart-head">
    <div>
      <div class="bench-chart-title">CPU-мс на один успешный journey · mixed @ 100 VU</div>
      <div class="bench-chart-sub">Меньше — лучше · чем короче полоса, тем эффективнее расходуется CPU</div>
    </div>
    <span class="bench-chart-tag">эффективность</span>
  </div>
  <div class="bench-bar-row is-own">
    <span class="bench-bar-name">SaviorBill</span>
    <div class="bench-bar-track"><div class="bench-bar-fill" style="--bar: 14.9%; --bar-color: #009080; --i: 0;"></div></div>
    <span class="bench-bar-value">22.46</span>
    <span class="bench-bar-err is-ok">×1.0</span>
  </div>
  <div class="bench-bar-row">
    <span class="bench-bar-name">SHM</span>
    <div class="bench-bar-track"><div class="bench-bar-fill" style="--bar: 51.1%; --bar-color: #3b82f6; --i: 1;"></div></div>
    <span class="bench-bar-value">76.82</span>
    <span class="bench-bar-err is-warn">×3.4</span>
  </div>
  <div class="bench-bar-row">
    <span class="bench-bar-name">FOSSBilling</span>
    <div class="bench-bar-track"><div class="bench-bar-fill" style="--bar: 78.4%; --bar-color: #8b5cf6; --i: 2;"></div></div>
    <span class="bench-bar-value">117.90</span>
    <span class="bench-bar-err is-bad">×5.2</span>
  </div>
  <div class="bench-bar-row">
    <span class="bench-bar-name">Paymenter</span>
    <div class="bench-bar-track"><div class="bench-bar-fill" style="--bar: 100%; --bar-color: #f97316; --i: 3;"></div></div>
    <span class="bench-bar-value">150.30</span>
    <span class="bench-bar-err is-bad">×6.7</span>
  </div>
  <div class="bench-chart-foot">SaviorBill: 37.51 RPS на 1 vCPU · 1.68 средних ядра · RAM peak 541 MiB</div>
</div>

SaviorBill использует 1.68 ядра из 2.0 при 75 RPS, отдаёт 37.51 RPS на ядро и тратит 22.46 мс CPU на успешный journey. У SHM — 11.15 RPS/vCPU и 76.82 мс, у FOSSBilling — 9.41 и 117.90, у Paymenter — 6.63 и 150.30. Разброс между A и F у SaviorBill 1.3%, у SHM 7.6%.

> [!NOTE]
> Полные таблицы по всем 40 прогонам, разбивка по эндпоинтам (`endpoints.csv`) и контейнерам (`containers.csv`), а также HTML-отчёт лежат в папке [`results/final-v041-20261220-014653`](https://github.com/UNVISLATE/SBShopStress/tree/main/results/final-v041-20261220-014653).

## Ограничения теста

- Один хост Docker Desktop / WSL2: панель и нагрузчик разведены по `cpuset`, но делят диск, ядро и сеть. Абсолютные числа привязаны к этому хосту, относительное сравнение в одинаковых условиях корректно.
- Конфигурации не тюнились: для capacity-прогонов отключены/подняты rate limit, отключены email, captcha, 2FA и подтверждение почты, у FOSSBilling остановлен cron с sendmail. У Paymenter `pm.max_children=9` — дефолт образа. У SaviorBill — штатный Argon2id `medium`.
- В `catalog` профили разные: HTML-витрина против API-запроса. В `purchase` не вызываются платёжный шлюз и провижининг, статические ресурсы не загружаются.
- 1000 VU — конкурентные пользователи, а не 1000 RPS; при насыщении p95/p99 отражают очередь.
- Часть ошибок `purchase` у Paymenter и FOSSBilling связана с поведением их checkout под конкуренцией — это видно в error rate; логи и наблюдения по панелям собраны в [`DETAILS.md`](https://github.com/UNVISLATE/SBShopStress/blob/main/DETAILS.md).

## Исходники, отчёт и ссылки

<div class="bench-links">
  <a class="bench-link-card" href="https://github.com/UNVISLATE/SBShopStress" target="_blank" rel="noopener noreferrer">
    <span class="bench-link-kicker">GitHub · Apache-2.0</span>
    <span class="bench-link-title">UNVISLATE/SBShopStress →</span>
    <span class="bench-link-desc">Нагрузчик, compose-конфиги, фикстуры, скрипты прогона и все 40 сырых прогонов.</span>
  </a>
  <a class="bench-link-card" href="https://github.com/UNVISLATE/SBShopStress/blob/main/README.md" target="_blank" rel="noopener noreferrer">
    <span class="bench-link-kicker">Результаты</span>
    <span class="bench-link-title">README.md с таблицами →</span>
    <span class="bench-link-desc">Сводные таблицы mixed, сценариев при 100 VU, catalog@1000, повторяемости и стоимости запроса.</span>
  </a>
  <a class="bench-link-card" href="https://github.com/UNVISLATE/SBShopStress/blob/main/DETAILS.md" target="_blank" rel="noopener noreferrer">
    <span class="bench-link-kicker">Методика</span>
    <span class="bench-link-title">DETAILS.md — методика и наблюдения →</span>
    <span class="bench-link-desc">Версии и дайджесты образов, методика, наблюдения по панелям, ограничения и воспроизведение.</span>
  </a>
  <a class="bench-link-card" href="https://github.com/UNVISLATE/SBShopStress/tree/main/results/final-v041-20261220-014653" target="_blank" rel="noopener noreferrer">
    <span class="bench-link-kicker">Сырые данные</span>
    <span class="bench-link-title">report.html · summary.csv · raw/ →</span>
    <span class="bench-link-desc">HTML-отчёт, CSV/JSON, статистика по эндпоинтам и контейнерам, метаданные каждого прогона.</span>
  </a>
</div>

Сам SaviorBill v0.4.1, релиз и документация: [релиз v0.4.1](/releases/saviorbill/v0.4.1), [быстрый старт](/docs/quickstart), [справочник `.env`](/docs/env), [каталог Hub](/hub).

Коротко: 75.02 RPS и 0% ошибок на 100 VU, 55.47 успешных RPS на 1000 VU, 22.46 мс CPU на journey и 541 MiB RAM на весь стек из девяти контейнеров при лимите 2 vCPU / 4 GB. Логи ошибок `purchase` у Paymenter и FOSSBilling и остальные наблюдения по панелям — в [`DETAILS.md`](https://github.com/UNVISLATE/SBShopStress/blob/main/DETAILS.md) и [`report.html`](https://github.com/UNVISLATE/SBShopStress/tree/main/results/final-v041-20261220-014653).

> [!NOTE]
> Сразу дисклеймер: тест делал автор SaviorBill, поэтому возможна непреднамеренная предвзятость в выборе сценариев и трактовке. Чтобы всё можно было проверить, репозиторий полностью открыт: нагрузчик, compose-конфиги, фикстуры, методика, 40 сырых прогонов, CSV/JSON и отчёт лежат в [UNVISLATE/SBShopStress](https://github.com/UNVISLATE/SBShopStress). Никаких закрытых скриптов и «магии» — только воспроизводимые данные.
