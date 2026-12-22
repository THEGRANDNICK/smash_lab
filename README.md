# Smash Lab

## Project

Smash Lab is an independent badminton string finder and equipment
platform: an interactive quiz recommends a string + tension setup from a
player's own answers, a full browsable string comparison catalog lets
players explore the whole lineup, and — once a player has a setup they
like — professional stringing is available as a local service in
Heidelberg, Germany.

Stack: **Vite + React + TypeScript + Tailwind CSS v4 + Framer Motion**,
deployed as a static site to GitHub Pages. There is no server and no
database: all data is one file in this repository,
`src/data/content.json`, and the admin area edits it through GitHub.

## Getting started

```bash
npm install
npm run dev   # start local dev server
```

No configuration or environment variables are needed.

### Development commands

```bash
npm run dev        # local dev server
npm run build      # type-check + production build to dist/
npm run preview    # preview the production build
npm run lint        # oxlint
npm test            # the complete test suite (see "Testing" below)
npm run e2e         # browser tests against the last build
npm run verify      # test + lint + build + browser tests — the full pre-push check
```

## Architecture

See `docs/architecture.md` for the full breakdown. In short:

```
src/
  data/          The site's data (content.json) and texts (quiz questions, contact/legal/site config)
  config/        Tunable constants (recommendation weights, tension rules)
  logic/         Pure functions — recommendation engine, tension math, result sharing, etc.
  services/      Turns the data into what the site shows, and saves edits (catalog, inventory, specialist, retailer)
  hooks/         React hooks that hand the data to the components
  components/    UI, including components/admin/ and components/legal/
  lib/           Loading and checking the data, saving to GitHub
public/string-images/  Packet pictures
scripts/         Test suites (scripts/testX.ts) and reports
docs/            Topic-specific reference docs (this README links to all of them)
```

## Recommendation Engine

- **String Finder quiz** — a short multi-step quiz (`src/components/StringFinder.tsx`) that scores every catalog string against the player's answers and recommends a top match plus two alternatives, with a top-3 podium and a "feel map" visualization.
- **Tension recommendation** — a separate, independent calculation (`src/logic/tensionRecommendation.ts`) that never exceeds a stated racket maximum.
- **Manufacturer vs. specialist data-source toggle** — the quiz lets a player choose manufacturer-only data or manufacturer + Smash Lab specialist calibration.
- **Shareable results** — a `#result/<encoded>` link reproduces a recommendation deterministically client-side, and "Save this setup" remembers it locally for a return visit (`src/logic/resultShareState.ts`, `src/logic/savedSetup.ts`).

The engine (`src/logic/recommendationEngine.ts`) is pure. The catalog
and the specialist profiles are passed in as optional parameters; the UI
passes the ones from `content.json` via `src/hooks/*`. See
`docs/recommendation-engine.md` for the full scoring/tension/data-source
breakdown.

## Catalog

- **String comparison** — filterable, sortable browsing of the full catalog with radar/feel-map/table views (`src/components/StringComparison.tsx`).
- **Result-to-enquiry conversion** — the recommendation page's closing step ("Ready to try this setup?") sends the recommended string/tension/match/data-source straight to WhatsApp or email, or copies a summary — no account required (`src/components/StringingEnquiry.tsx`).
- Retailer pricing (price-per-metre, availability) is layered onto catalog entries where a matching retailer listing exists.

## Admin

`#admin`, opened with a GitHub token (see `docs/deployment.md`) — CRUD for the catalog, inventory,
specialist profiles, retailers, and retailer listings, plus a dashboard
summarizing catalog completeness and recent activity. Catalog ratings
(Repulsion, Control, Durability, Feel) use sliders for fast entry; less
frequently edited fields (commerce/description, media, hybrid
construction, tension metadata) live behind expandable "Advanced"
sections.

## Testing

```bash
npm test           # everything — Vitest + all legacy scripts/testX.ts suites
npm run test:all    # exact alias for npm test
npm run test:unit   # only the Vitest suites
```

How the site looks and speaks: `docs/DESIGN.md`.

See `docs/testing.md` for the full suite inventory, what each covers, and
the ongoing incremental migration off the older plain-assert
`scripts/testX.ts` pattern onto Vitest.

## Issues and board

Work is tracked in GitHub issues, with the same rules as Carnivinion.

- **Title:** what should happen, as an instruction ("Show the current string in the quiz").
- **Body:** `## Goal`, `## Tasks`, `## Done when`, `## Notes`. It must be clear enough to start work from the issue alone.
- **Labels:** one of `type:feature`, `type:bug`, `type:task`, `type:qa`, `type:docs`; one of `P1` (now), `P2` (next), `P3` (some day); `idea` if not decided; `blocked` if it waits on someone.
- **Milestones** are themes, named `N · Name`.
- **Board columns:** Ideas → Backlog → Ready → In progress → In review → Blocked → Done.
- Every bug fix comes with a test that failed before the fix.

## Deployment

Deployed to GitHub Pages via `.github/workflows/deploy.yml` on every push
to `main`. `.github/workflows/ci.yml` runs type-check/lint/test/build on
every pull request, plus browser tests; a push to `main` is only published when they all pass. See `docs/deployment.md` for the
full walkthrough.

### Security model

See `docs/security.md` for the full audit: dangerous-pattern scan
(none found), external-link/image hardening, Content-Security-Policy
design and its documented `<meta>`-delivery limitations, and how the
admin token is handled.

## Legal

Impressum and Datenschutzerklärung pages exist at `#impressum` /
`#datenschutz` (footer-linked as "Impressum (DE)" / "Privacy Policy
(DE)" — these two pages are the only place the site uses German; the
rest of the site is English), driven by `src/data/legalConfig.ts`. **No
personal, legal, tax, or business information is invented anywhere in
this codebase** — a field the site owner hasn't supplied is simply left
empty in the config, and the rendered page skips that line entirely
rather than showing a placeholder or an incomplete-page warning. See
`docs/legal-setup.md` for exactly what's currently configured and what
the Datenschutzerklärung covers.

All contact details (name, email, location, WhatsApp number for the
one-tap "Ask about it" links) live in one file: `src/data/contact.ts`.
Smash Lab is positioned as an independent string guide, not a stringing
service: the site makes no turnaround, pricing or service promises.

## Roadmap

- No image upload for retailer logos — URL only (packet pictures have an importer).
- No bulk edit or CSV import anywhere in the admin area.
- No per-string dedicated pages yet (`/strings/<slug>`) — see `docs/string-pages-architecture.md` for the planned approach.
- Editing a single quiz answer without restarting isn't built yet, though the state model already supports adding it later — see the comment in `src/components/StringFinder.tsx`.
- Retail Sync (automatic retailer catalog crawling) is a separate, paused initiative — see `docs/retail-sync-architecture.md`. Out of scope for day-to-day site development.
- `docs/CHANGELOG.md`'s phase-by-phase history may describe admin-area behavior in more granular detail than is repeated here; where it and a dedicated `docs/*.md` file disagree, trust the dedicated doc.

## Documentation

| Doc | Covers |
|---|---|
| [`docs/architecture.md`](docs/architecture.md) | Directory layout, data flow, how saving works |
| [`docs/recommendation-engine.md`](docs/recommendation-engine.md) | How scoring, tension, and the data-source toggle work |
| [`docs/testing.md`](docs/testing.md) | Full test-suite inventory and Vitest migration status |
| [`docs/security.md`](docs/security.md) | Security audit, CSP design, the admin token |
| [`docs/deployment.md`](docs/deployment.md) | GitHub Pages deployment, CI, setting up the admin token |
| [`docs/legal-setup.md`](docs/legal-setup.md) | Impressum/Datenschutz — what's configured, what's covered |
| [`docs/string-pages-architecture.md`](docs/string-pages-architecture.md) | Planned per-string page architecture (not yet built) |
| [`docs/retail-sync-architecture.md`](docs/retail-sync-architecture.md) | The paused Retail Sync initiative |
| [`docs/CHANGELOG.md`](docs/CHANGELOG.md) | Full phase-by-phase development history |

## Copyright

© 2026 Nicolas Vogt. All rights reserved.

This project is proprietary and is not distributed under an open-source
license. See [COPYRIGHT.md](./COPYRIGHT.md) for details.
