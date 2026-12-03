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
| `#/map` | **Map Quiz**: on a 3D globe, find a flag (Flag → map), a name (Name → map), or name the flag and then find it (Flag → name + map). Countries, territories and US states in any combination. Drag to rotate (with momentum), scroll / pinch / buttons to zoom towards the cursor; small places are dots |
| `#/learn` | **Learn**: spaced-repetition flashcards (Leitner boxes in localStorage) and a browsable gallery; decks for countries, territories, US states, everything |
| `#/continents` | **B · Continent Clicker**: find each named flag in a continent's grid |
| `#/doppelgangers` | **C · Doppelgängers**: pick the right flag from 2 to 6 lookalikes in the same `similarityGroup` |
| `#/explorer` | **D · Explorer**: filter the gallery by color (all / any / only these), feature, continent and name |
| `#/challenge` | **Challenge friends**: pick a game (Name the flags, Map Quiz, Doppelgängers) and settings, get a link like `#/c/m.flag.10.c.0.medium.k3j9x2?by=Anna`. The link holds the settings and a seed, so everyone plays the same round; results go to the challenge's own standings (first saved result per browser) |
| `#/leaderboard` | **Leaderboard**: best score per player for every game and setting |

Games start from a settings card (mode, flags, typing, time level) and keep those settings until the round ends or you end it. While a round is running, leaving it (header links, Back, End game, reload) asks for confirmation first.

## Time levels

Classic, Random and Map Quiz take a time level: Relaxed (stopwatch only), Easy 20 s, Medium 10 s, Hard 6 s, Expert 3 s per flag. The budget is for the whole round (Map Quiz stretches it ×1.2–2.5); when it runs out, the remaining flags count as not reached. The best result per configuration is kept in localStorage.

## Points

Every mode scores points (`src/lib/scoring.ts`):

| | Points |
| --- | --- |
| Name typed / flag picked / place found | 100 / 100 / 150 |
| Speed bonus (falls to 0 over 12 s / 8 s / 20 s) | up to 100 / 50 / 100 |
| Missed click within 2,500 km | up to 100, the closer the more |
| Streak | +10 per answer in a row, up to +50 |
| Time left when the round ends early | 3 per second |
| Typo accepted / wrong name / wrong pick | −15 / −10 / −25 |

Earned points are multiplied by the time level (×1 Relaxed … ×3 Expert) and by ×0.6 in **speed typing** (after 3 letters, a start that fits only one place is completed and submitted; one that fits several shows them to pick with a click or Tab). Penalties are not multiplied, so a round can end below zero. The best points per configuration are kept in localStorage.

## Hints

Hints cost points: names have Region (−25), Capital (−40), next letter (−30 each) and 4 choices (−60); the globe has Show region (−30, highlights the UN subregion / US census division and flies there), 3 places (−50, the target and its two nearest neighbours), Facts (−20: capital, population, area, hemisphere, sovereign) and, in Name → map, Show flag (−30); Continent Clicker has Narrow to 4 (−40) and Flag colors (−25); Doppelgängers has 50 / 50 (−40).

## Shared leaderboard (Supabase)

After a round, players can put their name and score on the leaderboard. Scores are stored in a [Supabase](https://supabase.com) table through its REST API; without configuration they stay in the browser (localStorage), so the app works without it.

1. Create a free Supabase project and run [`supabase/schema.sql`](supabase/schema.sql) in its SQL editor. Row level security lets the public key only read and add scores.
2. In the repository settings, *Secrets and variables → Actions → Variables*, add `SUPABASE_URL` (Project URL) and `SUPABASE_KEY` (the publishable / anon key; it is public by design), as repository variables or as variables of the `github-pages` environment.
3. Re-run the *Deploy to GitHub Pages* workflow. Locally, put the same values in `.env.local` as `VITE_SUPABASE_URL` and `VITE_SUPABASE_KEY`.

Scores are sent by the browser, so a determined player can fake one; it is a leaderboard for friends, not a tournament.

## Structure

```
src/
  data/flagsData.ts     flagsData: 197 countries + 52 territories; usStates: 50 US states; allFlags
  lib/matching.ts       normalize + Levenshtein answer checking
  lib/timing.ts         time levels, budgets, best results
  lib/scoring.ts        points, multipliers, useScore
  lib/facts.ts          region / capital / population for hints (data/regions.json, data/capitals.ts)
  lib/learning.ts       Leitner boxes for the Learn mode
  lib/world.ts          loads world.json, hit testing, distances
  lib/globeGeometry.ts  globe drawing data: per-polygon culling caps, lazy simplified levels of detail
  components/Globe.tsx  canvas orthographic globe (d3-geo): rotate, zoom to cursor, pick, fly-to
  components/TypedGame  type-the-name round shared by Classic and Random
  components/NameAnswer answer field with speed typing and name hints (typing games + map quiz)
  components/GameSetup  settings card before a game, read-only settings while playing
  lib/gameGuard.ts      "a game is running" context; Layout blocks leaving it (useBlocker)
  lib/leaderboard.ts    shared scores (Supabase REST) with a localStorage fallback
  lib/challenge.ts      challenge links: settings + seed in the URL
  lib/random.ts         shuffle / sample, seeded RNG for challenges
  lib/groups.ts         builds lookalike groups from similarityGroup
  lib/feedback.ts       green/red flash + shake (Web Animations API)
  components/           Layout, FlagImage (fade-in + skeleton), UI primitives
  pages/                Home + the modes
scripts/build-geo.mjs   rebuilds public/geo/world.json from Natural Earth GeoJSON
```

## Data notes

- The 197 countries are JetPunk's list: 193 UN members plus Vatican City, Palestine, Kosovo and Taiwan. The 52 territories are every other ISO 3166-1 entry flagcdn has, plus the four UK home nations. Bouvet Island, Svalbard, Heard Island, Saint Martin and the US Minor Outlying Islands are left out because their flag is the sovereign's.
- US states have no `colors` / `features` tags, so they appear in Learn, Classic, Random and Map Quiz, not in Explorer or Doppelgängers.
- Map data: `node scripts/build-geo.mjs <dir>` with `ne_50m_admin_0_countries`, `ne_50m_admin_0_map_units`, `ne_50m_admin_0_tiny_countries` and `ne_50m_admin_1_states_provinces` GeoJSON (v5.1.2, e.g. from `https://cdn.jsdelivr.net/gh/nvkelso/natural-earth-vector@v5.1.2/geojson/`). Map units give the UK home nations and French overseas departments their own shapes; tiny-country points give every small place a clickable dot. The script also writes `src/data/regions.json` (subregion and population per id) for the hints. Capitals in `src/data/capitals.ts` are written by hand.
- `colors`, `features` and `similarityGroup` were tagged by hand for every flag. Correct them in `COUNTRY_ROWS` / `TERRITORY_ROWS`.
- A fuzzy answer is rejected if it is closer to another country's name, so "Austria" never counts as Australia.
