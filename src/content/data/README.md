# Content data

Hand-written content and configuration for the website. Edit these files directly; they are validated at build time.

- `docs-sections.json` — documentation sections: stable `id`, display order, sort mode and localized titles/descriptions.
- `roadmap.json` — roadmap milestones and items.
- `hub-tabs.json` — Hub filter tabs.
- `repositories.json` — GitHub repositories shown on the releases pages.
- `community-scripts.json` — community scripts shown in the Hub.

## Docs

Each doc in `src/content/docs/<lang>/*.md` declares `section` (an `id` from `docs-sections.json`) and `order` inside that section.

- `index.md` in each language renders the `/docs` landing page (and `/en/docs` for English). It is intentionally excluded from the sidebar, prev/next navigation and search results.
- `env.md` is the full `.env` reference and lives in the `configuration` section right after `getting-started`.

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
  "anchor": "outline",
  "offsetX": 0,
  "offsetY": 60,
  "size": "31.25%",
  "rotate": -12,
  "opacity": 1
}
```

- `anchor: "outline"` positions the logo from the animated outline logo, so compact cards and the detail page stay consistent. `offsetX` is positive to the right, `offsetY` is positive upwards. Offsets are authored for the compact outline and scale with it on larger banners.
- `anchor: "banner"` uses `x`/`y` percentages of the banner (defaults `74%`/`60%`).
- Defaults: `anchor` is `outline` for the outline pattern and `banner` otherwise; `size=31.25%`, `rotate=-12`, `opacity=1`; outline offsets default to `0px`/`60px`.
- For `anchor: "outline"`, `size` is a percentage of the animated outline; for `anchor: "banner"` it is a percentage of the banner width.
- The logo is rendered without a backing plate.

To add a new pattern, extend the `BannerPattern` union in `src/components/hub/HubBannerArt.astro` and add a matching markup branch. The old `loader` value is kept as an alias for `outline`.

