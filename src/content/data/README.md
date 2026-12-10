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

## Hub banners

`HubBannerArt` reads the `banner` field from a module manifest:

- `"banner": "/images/..."` — full banner image.
- `"banner": { "pattern": "outline" }` — animated outline logo (the animated SVG watermark).
- `"banner": { "pattern": "pulse", "icon": "/images/..." }` — breathing diamonds with an optional centered icon.
- `"banner": { "pattern": "none" }` or no `banner` — plain gradient background.
- `"banner": { "logo": "..." }` — any pattern can also show an overlay logo.

`logo` can be a URL or an object with independent placement:

```json
"logo": {
  "src": "/images/hub/marzban.png",
  "x": "72%",
  "y": "42%",
  "size": "36%",
  "rotate": -12,
  "opacity": 1
}
```

Defaults depend on the pattern: `outline` uses `x=76%`, `y=54%`, `size=19%`, `rotate=-12`; everything else uses `x=74%`, `y=60%`, `size=19%`, `rotate=-12`. The logo is rendered without a backing plate.

To add a new pattern, extend the `BannerPattern` union in `src/components/hub/HubBannerArt.astro` and add a matching markup branch. The old `loader` value is kept as an alias for `outline`.

