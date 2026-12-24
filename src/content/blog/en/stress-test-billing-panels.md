---
title: 'Billing Panel Stress Test: SaviorBill vs Paymenter, SHM & FOSSBilling'
description: 'Billing stress test: SaviorBill v0.4.1 vs Paymenter 1.6.1, SHM 3.10 and FOSSBilling 0.8.9 on 2 vCPU / 4 GB — 40 runs, 75.02 RPS at 100 VUs, 55.47 successful RPS at 1000 VUs, 22.46 ms CPU per journey and 541 MiB RAM.'
date: '2026-12-24'
author: 'Andrey UNVI'
authorAvatar: '/images/avatars/andrey-unvi.jpg'
cover: '/images/og/en-stress-test-billing-panels.png'
tags: ['Benchmark', 'StressTest', 'Billing', 'Performance', 'FastAPI', 'Lua']
faq:
  - question: 'Why does SaviorBill have 45.82% errors at 1000 VUs and does it still lead?'
    answer: 'Yes, it still leads: 55.47 successful journeys/s versus SHM (21.68), FOSSBilling (8.08) and Paymenter (2.22). 1000 VUs are concurrent users, not 1000 RPS. In the default untuned configuration SaviorBill hits the DB request queue and timeouts (503 database is temporarily overloaded, retry later and context deadline exceeded), while CPU averages 167.2% out of 200% and peak RAM is 788 MiB. There is hardware headroom; the limit is the current pool and timeouts. At 10 and 100 VUs there are zero journey errors.'
  - question: 'Why does SaviorBill show 469.98 RPS in catalog while Paymenter shows 20.18 RPS — is that a fair comparison?'
    answer: 'The request profiles differ: timed catalog for SaviorBill is one GET /api/v1/catalog/services request, for Paymenter and FOSSBilling it is storefront/category HTML, and for SHM it is an authenticated API. What matters to the customer is that the catalog page opens quickly, and what matters to the seller is that the buyer does not wait and reaches checkout; catalog therefore shows catalog delivery speed along each panel’s own path. At 1000 VUs SaviorBill serves 387.61 RPS with 0% errors. For direct comparison use mixed, login, register, purchase and the per-endpoint table, and read catalog together with the methodology limitations.'
  - question: 'What exactly does the purchase scenario test?'
    answer: 'Purchase follows the order/invoice/service creation path through the public HTTP API, without calling a payment gateway or external provisioning. Success means an accepted order/invoice/service. For SaviorBill we also ran a separate diagnostic --wait-active collector: 10 VUs for 10 seconds, 91 orders accepted, 91 delivered, 0 timeouts, 0 duplicates.'
  - question: 'What load did SaviorBill handle at 100 VUs?'
    answer: 'In mixed at 100 VUs SaviorBill delivered 75.02 successful journeys/s with 0% errors and p95 3.79 s. The whole nine-container stack used 168.5% CPU out of 200% and 541 MiB peak RAM; one successful journey cost 22.46 ms CPU. For comparison: SHM 22.30 successful RPS, FOSSBilling 16.58, Paymenter 13.05.'
  - question: 'What scenarios are included in mixed?'
    answer: 'Mixed is a deterministic 100-step sequence weighted 40% catalog, 25% product, 15% login, 5% register and 15% purchase, keyed by (VU, iteration). The matrix runs it at 10, 100 and 1000 VUs; before every run the DB is restored from a fixture, caches are cleared and the stack is restarted.'
  - question: 'Which panels and versions were compared?'
    answer: 'SaviorBill v0.4.1, Paymenter 1.6.1, SHM 3.10 and FOSSBilling 0.8.9. Each panel ran as a separate Docker Compose stack limited to 2 vCPU / 4 GB RAM; the load generator was a shared Go binary, shopstress/loadgen, with 40 runs across the A–F matrix on one Docker Desktop / WSL2 host.'
  - question: 'Where are the test sources, raw data and report?'
    answer: 'In the UNVISLATE/SBShopStress GitHub repository: https://github.com/UNVISLATE/SBShopStress — load generator, panel configs, run scripts, README.md with tables, DETAILS.md with methodology and observations, and the results/final-v041-20261220-014653 folder with report.html, summary.csv, matrix.json and raw runs.'
---

On 20 December 2026 I ran four billing panels under identical constraints: **SaviorBill v0.4.1**, **Paymenter 1.6.1**, **SHM 3.10** and **FOSSBilling 0.8.9**. Each panel got **2 vCPU and 4 GB RAM**, one host, a shared Go load generator and 40 runs across the A–F matrix. Below are the results, methodology and links to the open data.

## Key results at a glance

<div class="bench-dashboard" aria-label="Key stress test results">
  <div class="bench-metric bench-metric-accent">
    <span class="bench-metric-label">mixed @ 100 VUs</span>
    <span class="bench-metric-value">75.02<small>RPS</small></span>
    <span class="bench-metric-note">0% errors · 120 seconds</span>
  </div>
  <div class="bench-metric">
    <span class="bench-metric-label">mixed @ 1000 VUs</span>
    <span class="bench-metric-value">55.47<small>RPS</small></span>
    <span class="bench-metric-note">45.82% errors · default config</span>
  </div>
  <div class="bench-metric">
    <span class="bench-metric-label">catalog @ 1000 VUs</span>
    <span class="bench-metric-value">387.61<small>RPS</small></span>
    <span class="bench-metric-note">0% errors · 607 MiB RAM</span>
  </div>
  <div class="bench-metric">
    <span class="bench-metric-label">CPU per successful journey</span>
    <span class="bench-metric-value">22.46<small>ms CPU</small></span>
    <span class="bench-metric-note">3.4× to 6.7× less than the rest</span>
  </div>
  <div class="bench-metric">
    <span class="bench-metric-label">Peak RAM · mixed @ 100</span>
    <span class="bench-metric-value">541<small>MiB</small></span>
    <span class="bench-metric-note">9 containers within a 4000 MiB limit</span>
  </div>
  <div class="bench-metric">
    <span class="bench-metric-label">login / register @ 100 VUs</span>
    <span class="bench-metric-value">30.3 / 27.8<small>RPS</small></span>
    <span class="bench-metric-note">stock Argon2id medium · 0% errors</span>
  </div>
</div>

In short: at 100 VUs SaviorBill delivered **75.02 successful RPS with 0% errors** — more than SHM (22.30), FOSSBilling (16.58) and Paymenter (13.05). At 1000 VUs it also remained first by successful RPS (**55.47**), but with 45.82% errors in the default config. One successful journey cost **22.46 ms CPU**, and the whole nine-container stack peaked at **541 MiB RAM**.

## Test methodology

The stand is one Windows host with Docker Desktop / WSL2. Each stack ran as a separate Compose project with pinned images: the panel is pinned to `cpuset 0-1`, the load generator to `cpuset 2-11`, and the total `mem_limit` of stack services never exceeds **4000 MiB**.

The load generator `shopstress/loadgen` is a separate Go binary in a container. It runs inside the panel network over HTTP/1.1, keeps keep-alive connections and uses an independent session and cookie jar per virtual user. Before every run the state is reset: the DB is restored from `fixtures/<panel>/ready.sql.gz`, Redis/Valkey is flushed with `FLUSHALL`, the app file cache is cleared, the stack restarts and waits until ready. Metadata stores `reset_started_at`, `reset_ended_at` and `reset_duration_ms`.

Fixtures: **1200 users**, a **6×10 product catalog**, and for SaviorBill user balances are credited through the admin API. The SaviorBill v0.4.1 DB uses Alembic `0015_lua_diagnostics`, settings seed version 2 and 60 Lua services.

```mermaid
flowchart TB
  subgraph host["Single host · Docker Desktop / WSL2"]
    lg["Go loadgen<br/>cpuset 2-11 · HTTP/1.1 keep-alive"]
    subgraph panel["Panel stack · cpuset 0-1 · ≤ 4000 MiB"]
      app["Billing panel / API"]
      db[("PostgreSQL / MariaDB")]
      cache[("Valkey / Redis")]
      app --- db
      app --- cache
    end
    lg -->|"A–F · 40 runs"| app
  end
```

### A–F run matrix

| Block | Scenario | VUs | Duration | Repeats |
| :--- | :--- | :---: | :---: | :---: |
| A | `mixed` | 10 / 100 / 1000 | 90 / 120 / 180 s | 1 |
| B | `catalog` | 100 / 1000 | 90 / 180 s | 1 |
| C | `register` | 100 | 120 s | 1 |
| D | `login` | 100 | 120 s | 1 |
| E | `purchase` | 100 | 120 s | 1 |
| F | `mixed` | 100 | 120 s | 2 |

40 runs in total, 10 per panel. There is a 15–30 s warmup, 15–30 s ramp (30/30 at 1000 VUs) and a 90 s cooldown after 1000 VUs.

### The mixed scenario and metrics

`mixed` is deterministic: a fixed 100-step sequence with weights 40% `catalog` / 25% `product` / 15% `login` / 5% `register` / 15% `purchase`, keyed by `(VU, iteration)`.

Main metrics: completed journeys/s (`RPS`), successful journeys/s (`RPS × (1 − error_rate)`), errors (unexpected status, timeout or contract check failure), journey latency percentiles p50/p95/p99, container CPU and RAM from `docker stats` (100% = one core, 200% = two vCPUs), and per-endpoint breakdown.

> [!WARNING]
> **Request profiles differ.** Paymenter and FOSSBilling are measured on storefront HTML requests (Twig/Livewire/API), SHM on the HTML shell and `/shm/v1/*`, and SaviorBill on API routes. Timed `catalog` for SaviorBill is one `GET /api/v1/catalog/services` request, not an HTML page render. For direct comparison use `mixed`, `login`, `register`, `purchase` and the per-endpoint table. Static assets (JS/CSS/images) are not loaded.

## Test 1: mixed at 100 VUs — 75.02 RPS and 0% errors

100 concurrent users, 120 seconds. SaviorBill delivered **75.02 successful journeys/s** with **0% errors** — 3.4× SHM (22.30 RPS), 4.5× FOSSBilling (16.58 RPS) and 5.7× Paymenter (13.05 successful RPS with 1.57% errors).

<div class="bench-chart">
  <div class="bench-chart-head">
    <div>
      <div class="bench-chart-title">mixed @ 100 VUs · successful journeys/s</div>
      <div class="bench-chart-sub">RPS × (1 − error_rate) · higher is better · 120 seconds</div>
    </div>
    <span class="bench-chart-tag">40 runs</span>
  </div>
  <div class="bench-bar-row bench-bar-head">
    <span class="bench-bar-name">Panel</span>
    <span></span>
    <span class="bench-bar-value">RPS</span>
    <span class="bench-bar-err">Errors</span>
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
  <div class="bench-chart-foot">p95 journey latency: SaviorBill 3.79 s · SHM 8.84 s · Paymenter 15.16 s · FOSSBilling 25.98 s</div>
</div>

| Panel | Successful RPS | Errors | p95, ms | CPU avg · RAM peak |
| :--- | ---: | ---: | ---: | ---: |
| **SaviorBill** | **75.02** | **0.00%** | 3,793 | 168.5% · 541 MiB |
| SHM | 22.30 | 0.00% | 8,845 | 171.3% · 1,595 MiB |
| FOSSBilling | 16.58 | 11.87% | 25,979 | 195.5% · 839 MiB |
| Paymenter | 13.05 | 1.57% | 15,159 | 196.1% · 462 MiB |

The entire SaviorBill stack of nine containers uses 541 MiB at peak and 168.5% CPU out of 200%. SHM uses 1595 MiB RAM, FOSSBilling 839 MiB and Paymenter 462 MiB; Paymenter and FOSSBilling are limited by CPU (around 196%), not memory.

## Test 2: mixed at 1000 VUs — 55.47 successful RPS and 45.82% errors

1000 VUs are 1000 concurrent users, not 1000 RPS. At saturation p95 and p99 already include queue time, so the primary metric is successful RPS with error rate.

<div class="bench-chart">
  <div class="bench-chart-head">
    <div>
      <div class="bench-chart-title">mixed @ 1000 VUs · successful journeys/s</div>
      <div class="bench-chart-sub">The number next to each panel is its error rate · 180 seconds</div>
    </div>
    <span class="bench-chart-tag is-warn">saturation</span>
  </div>
  <div class="bench-bar-row bench-bar-head">
    <span class="bench-bar-name">Panel</span>
    <span></span>
    <span class="bench-bar-value">RPS</span>
    <span class="bench-bar-err">Errors</span>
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
  <div class="bench-chart-foot">SaviorBill: CPU avg 167.2% / peak 180.4% out of 200%, RAM peak 788 MiB — limited by the DB queue and timeouts, not CPU/RAM</div>
</div>

| Panel | Successful RPS | Errors | p95, ms | CPU avg · RAM peak |
| :--- | ---: | ---: | ---: | ---: |
| **SaviorBill** | **55.47** | 45.82% | 24,055 | 167.2% · 788 MiB |
| SHM | 21.68 | 84.78% | 30,302 | 181.2% · 1,667 MiB |
| FOSSBilling | 8.08 | 76.59% | 44,524 | 192.9% · 1,148 MiB |
| Paymenter | 2.22 | 92.84% | 60,574 | 188.1% · 542 MiB |

Even with 45.82% errors SaviorBill remains first by successful RPS: **55.47** versus 21.68 for SHM, 8.08 for FOSSBilling and 2.22 for Paymenter. Error samples show `503 database is temporarily overloaded, retry later` and `context deadline exceeded`. CPU averages 167.2% out of 200% and RAM is 788 MiB out of 4000 MiB: the limit is the current pool and timeout configuration, not the hardware.

## Test 3: catalog, login, register and purchase at 100 VUs

Values are successful RPS (error rate). `purchase` means an accepted order/invoice/service without a payment gateway or provisioning.

| Panel | catalog | register | login | purchase |
| :--- | ---: | ---: | ---: | ---: |
| **SaviorBill** | **469.98** (0%) | **27.77** (0%) | **30.32** (0%) | **43.73** (0%) |
| SHM | 60.47 (0%) | 10.35 (0%) | 9.43 (0%) | 15.51 (0%) |
| FOSSBilling | 36.42 (0%) | 4.31 (0%) | 8.72 (0%) | 0.40 (98.92%) |
| Paymenter | 20.18 (0%) | 8.26 (0%) | 8.46 (0%) | 5.37 (34.42%) |

In `login` and `register` SaviorBill sustains 30.32 and 27.77 RPS with stock **Argon2id `medium`** (memory 32768 KiB, time 2, parallelism 2, `ARGON2_CONCURRENCY=auto` → 2 on 2 vCPUs). The other panels show 4.31–10.35 RPS in these scenarios. In `purchase`, SaviorBill gets 43.73 RPS, SHM 15.51 RPS, Paymenter 5.37 and FOSSBilling 0.40 RPS.

### catalog at 1000 VUs

| Panel | Successful RPS | Errors | p50 / p95, ms | CPU avg · RAM peak |
| :--- | ---: | ---: | ---: | ---: |
| **SaviorBill** | **387.61** | **0.00%** | 2,582 / 3,512 | 120.1% · 607 MiB |
| SHM | 57.17 | 61.36% | 1,506 / 30,302 | 151.7% · 1,715 MiB |
| FOSSBilling | 29.81 | 33.13% | 24,055 / 30,302 | 191.9% · 1,004 MiB |
| Paymenter | 20.83 | 0.29% | 51,932 / 51,932 | 195.0% · 533 MiB |

## Why the results differ

The difference between panels comes from architecture and default settings, not just hardware.

- **Paymenter** renders the storefront through HTML/Livewire. The official image ships with `pm.max_children = 9`, and that was not changed: `catalog@100` gives 20.18 RPS at p50 5,161 ms and CPU avg 195%, while at 1000 VUs it gives 20.83 RPS and p50 51,932 ms. Requests do not fail; they wait in the PHP-FPM queue.
- **SHM** hits its worker pool limit at 1000 VUs: samples show `502 Bad Gateway`, `No free worker available` and timeouts. `catalog@1000` gives 57.17 successful RPS with 61.36% errors, `mixed@1000` gives 21.68 RPS with 84.78% errors at RAM peak 1667 MiB.
- **FOSSBilling** at `catalog@1000` gives 29.81 successful RPS with 33.13% errors and timeouts; at `mixed@1000` it gives 8.08 RPS with 76.59% errors.
- **SaviorBill** moves integration logic into a separate LuaWorker and keeps the FastAPI core compact. In `mixed@100` the container breakdown looks like this (39 `docker stats` samples):

| Container | CPU avg | CPU peak | RAM avg | RAM peak |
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
| **Total stack** | **168.5%** | **185.6%** | — | **541 MiB** |

```mermaid
flowchart LR
  lg["Go loadgen · 100 VUs"] --> caddy["Caddy"]
  caddy --> billing["billing · FastAPI<br/>142.9% CPU avg"]
  caddy --> clientui["clientui · React SPA"]
  caddy --> adminui["adminui"]
  billing <--> db[("PostgreSQL 16<br/>160 MiB")]
  billing <--> valkey[("Valkey 8")]
  valkey --> lua["LuaWorker · Lua 5.4<br/>0.3% CPU avg"]
  valkey --> media["MediaWorker"]
  valkey --> sched["Scheduler"]
```

In timed scenarios LuaWorker is almost idle (0.3% CPU) because external APIs, the payment gateway and provisioning are not called. The test measures the billing core and entity creation, not the speed of an external VPN panel or payment provider — keep that in mind when applying the conclusions to production.

Inside `mixed@100` billing served roughly 60 RPS of `/api/v1/catalog/services` list, 30 RPS of product cards, 11.4 RPS of login and service creation, and 3.8 RPS of registration.

Separate checks are not part of matrix A–F: SaviorBill smoke — 9/9 (HTML shell, catalogs, pagination, product page, registration, login, order creation and active delivery), Paymenter, SHM and FOSSBilling — 5/5. HTTPS/HTTP/2: `HTTP/2.0`, 10 VUs, 5 seconds, 0 errors. Diagnostic `--wait-active` (10 VUs, 10 seconds): 91 orders accepted, 91 delivered, 0 timeouts, 0 duplicates.

## Repeatability and cost per journey

Repeated `mixed@100` runs (A and two F runs):

| Panel | A / F #1 / F #2, RPS | Spread | RPS per 1 vCPU | CPU-ms / journey |
| :--- | ---: | ---: | ---: | ---: |
| **SaviorBill** | 75.02 / 76.03 / 75.58 | **1.3%** | **37.51** | **22.46** |
| Paymenter | 13.26 / 13.18 / 13.28 | 0.8% | 6.63 | 150.30 |
| SHM | 22.30 / 23.38 / 24.12 | 7.6% | 11.15 | 76.82 |
| FOSSBilling | 18.82 / 18.94 / 19.04 | 1.2% | 9.41 | 117.90 |

<div class="bench-chart">
  <div class="bench-chart-head">
    <div>
      <div class="bench-chart-title">CPU ms per successful journey · mixed @ 100 VUs</div>
      <div class="bench-chart-sub">Lower is better · shorter bar means more efficient CPU use</div>
    </div>
    <span class="bench-chart-tag">efficiency</span>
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
  <div class="bench-chart-foot">SaviorBill: 37.51 RPS per 1 vCPU · 1.68 average cores · RAM peak 541 MiB</div>
</div>

SaviorBill uses 1.68 of 2.0 cores at 75 RPS, delivering 37.51 RPS per core and spending 22.46 ms CPU per successful journey. SHM: 11.15 RPS/vCPU and 76.82 ms, FOSSBilling: 9.41 and 117.90, Paymenter: 6.63 and 150.30. SaviorBill's spread between A and F is 1.3%, SHM's spread is 7.6%.

> [!NOTE]
> Full tables for all 40 runs, per-endpoint (`endpoints.csv`) and container (`containers.csv`) breakdowns, and the HTML report are in [`results/final-v041-20261220-014653`](https://github.com/UNVISLATE/SBShopStress/tree/main/results/final-v041-20261220-014653).

## Test limitations

- One Docker Desktop / WSL2 host: panel and load generator are separated by `cpuset`, but share disk, kernel and network. Absolute numbers belong to this host; relative comparison under identical conditions is valid.
- Configurations were not tuned: for capacity runs, rate limits were disabled/raised, email, captcha, 2FA and email verification were disabled, and FOSSBilling's sendmail cron was stopped. Paymenter's `pm.max_children=9` is the image default. SaviorBill uses stock Argon2id `medium`.
- In `catalog` the profiles differ: HTML storefront vs API request. In `purchase`, the payment gateway and provisioning are not called; static assets are not loaded.
- 1000 VUs are concurrent users, not 1000 RPS; at saturation p95/p99 reflect queueing.
- Some `purchase` errors in Paymenter and FOSSBilling come from their checkout behaviour under concurrency; they are reflected in the error rate, and logs and panel observations are collected in [`DETAILS.md`](https://github.com/UNVISLATE/SBShopStress/blob/main/DETAILS.md).

## Sources, report and links

<div class="bench-links">
  <a class="bench-link-card" href="https://github.com/UNVISLATE/SBShopStress" target="_blank" rel="noopener noreferrer">
    <span class="bench-link-kicker">GitHub · Apache-2.0</span>
    <span class="bench-link-title">UNVISLATE/SBShopStress →</span>
    <span class="bench-link-desc">Load generator, Compose configs, fixtures, run scripts and all 40 raw runs.</span>
  </a>
  <a class="bench-link-card" href="https://github.com/UNVISLATE/SBShopStress/blob/main/README.en.md" target="_blank" rel="noopener noreferrer">
    <span class="bench-link-kicker">Results</span>
    <span class="bench-link-title">README.en.md with tables →</span>
    <span class="bench-link-desc">Summary tables for mixed, scenarios at 100 VUs, catalog@1000, repeatability and cost per journey.</span>
  </a>
  <a class="bench-link-card" href="https://github.com/UNVISLATE/SBShopStress/blob/main/DETAILS.en.md" target="_blank" rel="noopener noreferrer">
    <span class="bench-link-kicker">Methodology</span>
    <span class="bench-link-title">DETAILS.en.md — methodology and notes →</span>
    <span class="bench-link-desc">Versions and image digests, methodology, panel observations, limitations and reproduction steps.</span>
  </a>
  <a class="bench-link-card" href="https://github.com/UNVISLATE/SBShopStress/tree/main/results/final-v041-20261220-014653" target="_blank" rel="noopener noreferrer">
    <span class="bench-link-kicker">Raw data</span>
    <span class="bench-link-title">report.html · summary.csv · raw/ →</span>
    <span class="bench-link-desc">HTML report, CSV/JSON, endpoint and container stats, metadata for every run.</span>
  </a>
</div>

SaviorBill v0.4.1, its release and docs: [v0.4.1 release](/en/releases/saviorbill/v0.4.1), [quickstart](/en/docs/quickstart), [`.env` reference](/en/docs/env), [Hub catalog](/en/hub).

In short: 75.02 RPS and 0% errors at 100 VUs, 55.47 successful RPS at 1000 VUs, 22.46 ms CPU per journey and 541 MiB RAM for the whole nine-container stack under a 2 vCPU / 4 GB limit. Logs for `purchase` errors in Paymenter and FOSSBilling and other panel observations are in [`DETAILS.md`](https://github.com/UNVISLATE/SBShopStress/blob/main/DETAILS.md) and [`report.html`](https://github.com/UNVISLATE/SBShopStress/tree/main/results/final-v041-20261220-014653).

> [!NOTE]
> A quick disclaimer: the test was run by the SaviorBill author, so unintentional bias in scenario selection and interpretation is possible. To make everything verifiable, the repository is fully open: load generator, Compose configs, fixtures, methodology, 40 raw runs, CSV/JSON and the report live in [UNVISLATE/SBShopStress](https://github.com/UNVISLATE/SBShopStress). No closed scripts or magic — only reproducible data.
