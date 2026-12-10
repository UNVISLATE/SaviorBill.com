# Content data

Hand-written content and configuration for the website. Edit these files directly; they are validated at build time.

- `docs-sections.json` — documentation sections: stable `id`, display order, sort mode and localized titles/descriptions.
- `roadmap.json` — roadmap milestones and items.
- `hub-tabs.json` — Hub filter tabs.
- `repositories.json` — GitHub repositories shown on the releases pages.
- `community-scripts.json` — community scripts shown in the Hub.

## Docs

Each doc in `src/content/docs/<lang>/*.md` declares `section` (an `id` from `docs-sections.json`) and `order` inside that section.

- `sort: "manual"` (default) uses `order`, then slug. This keeps the same reading order in every language.
- `sort: "title"` sorts by the localized title; the order is intentionally language-specific.
- `sort: "date"` sorts by the doc `date` field, newest first.

Generated data (for example `releases-cache.json`) lives in `src/generated/` and is not committed.
