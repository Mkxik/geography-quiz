# Flags of the World

A local flag quiz built with React, TypeScript, Vite and Tailwind CSS v4. Flag images are bundled in `public/flags/` (SVGs downloaded from [flagcdn.com](https://flagcdn.com)) and the globe's map data in `public/geo/world.json` ([Natural Earth](https://www.naturalearthdata.com) 1:50m), so the app makes no requests to external servers.

## Setup from scratch

```bash
npm create vite@latest geography-quiz -- --template react-ts
cd geography-quiz
npm install
npm install react-router-dom
npm install -D tailwindcss @tailwindcss/vite
```

Tailwind v4 needs no `tailwind.config.js`: the `@tailwindcss/vite` plugin goes in `vite.config.ts` and `src/index.css` starts with `@import "tailwindcss";`.

## Run locally

```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # type-check + production build into dist/
npm run preview  # serve the production build
```

## Deploy (GitHub Pages)

Every push to `main` builds the app and deploys it with `.github/workflows/deploy.yml`.
One-time setup: **Settings → Pages → Build and deployment → Source: GitHub Actions**.
The app uses hash routing (`/#/classic`), so links keep working on Pages without a server-side fallback.

## Modes

| Route | Mode |
| --- | --- |
| `#/classic` | **A · Classic Type**: type the name of every flag in a region. Aliases, accents and small typos are accepted (Enter checks close spellings, Esc skips). Optional time level |
| `#/random` | **Random Flags**: x random flags (10–100) from countries, territories and/or US states, against the clock |
| `#/map` | **Map Quiz**: on a 3D globe, find a flag (Flag → map), a name (Name → map), or name the flag and then find it (Flag → name + map). Drag to rotate, scroll / pinch / buttons to zoom; small places are dots |
| `#/learn` | **Learn**: spaced-repetition flashcards (Leitner boxes in localStorage) and a browsable gallery; decks for countries, territories, US states, everything |
| `#/continents` | **B · Continent Clicker**: find each named flag in a continent's grid |
| `#/doppelgangers` | **C · Doppelgängers**: pick the right flag from 2 to 6 lookalikes in the same `similarityGroup` |
| `#/explorer` | **D · Explorer**: filter the gallery by color (all / any / only these), feature, continent and name |

## Time levels

Classic, Random and Map Quiz take a time level: Relaxed (stopwatch only), Easy 20 s, Medium 10 s, Hard 6 s, Expert 3 s per flag. The budget is for the whole round (Map Quiz stretches it ×1.2–2.5); when it runs out, the remaining flags count as not reached. The best result per configuration is kept in localStorage.

## Structure

```
src/
  data/flagsData.ts     flagsData: 197 countries + 52 territories; usStates: 50 US states; allFlags
  lib/matching.ts       normalize + Levenshtein answer checking
  lib/timing.ts         time levels, budgets, best results
  lib/learning.ts       Leitner boxes for the Learn mode
  lib/world.ts          loads world.json, hit testing, distances
  components/Globe.tsx  canvas orthographic globe (d3-geo): rotate, zoom to cursor, pick, fly-to
  components/TypedGame  type-the-name round shared by Classic and Random
  lib/groups.ts         builds lookalike groups from similarityGroup
  lib/random.ts         shuffle / sample
  lib/feedback.ts       green/red flash + shake (Web Animations API)
  components/           Layout, FlagImage (fade-in + skeleton), UI primitives
  pages/                Home + the modes
scripts/build-geo.mjs   rebuilds public/geo/world.json from Natural Earth GeoJSON
```

## Data notes

- The 197 countries are JetPunk's list: 193 UN members plus Vatican City, Palestine, Kosovo and Taiwan. The 52 territories are every other ISO 3166-1 entry flagcdn has, plus the four UK home nations. Bouvet Island, Svalbard, Heard Island, Saint Martin and the US Minor Outlying Islands are left out because their flag is the sovereign's.
- US states have no `colors` / `features` tags, so they appear in Learn and Random only, not in Explorer or Doppelgängers.
- Map data: `node scripts/build-geo.mjs <dir>` with `ne_50m_admin_0_countries`, `ne_50m_admin_0_map_units` and `ne_50m_admin_0_tiny_countries` GeoJSON (v5.1.2, e.g. from `https://cdn.jsdelivr.net/gh/nvkelso/natural-earth-vector@v5.1.2/geojson/`). Map units give the UK home nations and French overseas departments their own shapes; tiny-country points give every small place a clickable dot.
- `colors`, `features` and `similarityGroup` were tagged by hand for every flag. Correct them in `COUNTRY_ROWS` / `TERRITORY_ROWS`.
- A fuzzy answer is rejected if it is closer to another country's name, so "Austria" never counts as Australia.
