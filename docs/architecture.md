# Architecture

## Directory layout

```
src/
  data/
    content.json                # All site data: strings, stock, specialist profiles, shops, prices
    strings.ts                  # String types, and the catalog built from content.json
    quizQuestions.ts            # Quiz copy: question text, options, emoji
    stringSpecialistProfiles.ts # Specialist-profile types, and Nick's own ratings (engine default)
    faqContent.ts                # FAQ questions/answers (plain data — imported by both the component and its test)
    contact.ts                   # Owner contact details + optional WhatsApp number
    legalConfig.ts                # Impressum/Datenschutz required fields — see docs/legal-setup.md
    siteConfig.ts                 # Canonical site URL/name/description (mirrored by hand into index.html's meta tags)
  config/
    recommendationWeights.ts     # How each quiz answer nudges the string-matching score
    tensionRules.ts               # Base tension ranges, goal/feel adjustments, safety margins
  logic/
    recommendationEngine.ts       # Scores every string against a player's answers (pure)
    recommendationExplanation.ts  # Human-readable reasons built from the engine's own output
    tensionRecommendation.ts      # Tension math, independent of string scoring
    dataSourcePreference.ts       # Manufacturer-only vs. manufacturer+specialist toggle
    stringMapPosition.ts          # Derives the "feel map" x/y position from real data fields
    resultShareState.ts           # Encodes/decodes a shareable #result/<...> link
    savedSetup.ts                  # localStorage "save my setup" helpers
    contactMessage.ts              # Builds the WhatsApp/email enquiry message
    comparisonViewPreference.ts    # Remembers Radar/Table/Feel-map choice for the session
    pricing.ts, units.ts, ...      # Small pure helpers
  services/                        # Map the data for the site and save edits (one per table/feature)
  hooks/                           # React hooks that hand the data to the components
  components/
    admin/                         # Admin-only CRUD UI, isolated from the public shell
    legal/                         # Impressum/Datenschutz pages, isolated from the public shell
    (everything else)              # Public site UI
  lib/
    content.ts                     # content.json, typed
    contentCheck.ts                # Rules the data must meet (checked before every save and in tests)
    githubStore.ts                 # Admin area: read, save, publish and discard through GitHub
public/string-images/               # Packet pictures, one folder per string
scripts/                            # Test suites (testX.ts) and reports
docs/                                # This file and its siblings
```

## Data and saving

`src/data/content.json` holds everything that is edited in the admin
area. It is built into the site, so visitors make no data requests and
there is no second copy that could get out of date.

The admin area saves through the GitHub API, in two steps, because
`main` only accepts pull requests:

1. **Save** adds one commit to the branch `admin-edits`. Nothing changes
   on the site. If somebody else saved in the meantime, the edit is
   applied to their version.
2. **Publish** opens a pull request from that branch and squash-merges
   it. The deploy workflow then rebuilds the site.

`checkContent()` runs before every save and as a test, and stands in for
the database's constraints: valid values, unique ids, no rows pointing
nowhere. The history of the file is the backup: to undo an edit, revert
its commit.

This repository is public. Don't put anything in `content.json` that
visitors shouldn't be able to read, such as exact stock counts.

## Recommendation engine isolation

`recommendStrings(answers, pool?, specialistProfiles?)` — both `pool` and
`specialistProfiles` are optional parameters with defaults.
The engine itself never calls a service function; every caller (the live UI, via `useStringPool()` /
`useSpecialistProfiles()`) decides what to pass in. This is what makes
the manufacturer-only data-source toggle possible without touching the
engine: passing `{}` for `specialistProfiles` reproduces exactly the
manufacturer-only scoring path the engine already had. See
`docs/recommendation-engine.md` for the full scoring detail.

Retailer/pricing data is never passed into the engine at all — there is
no retailer parameter, so there's nothing to isolate beyond keeping it
that way (enforced at compile time in `scripts/testRetailers.ts` via a
`@ts-expect-error` on a call with an extra argument).

## Routing

Hash-based (`#finder`, `#compare`, `#admin`, `#impressum`, `#datenschutz`,
`#result/<encoded>`), parsed by `src/App.tsx`'s `viewFromHash()`. GitHub
Pages serves the exact same `index.html` for every path, and a hash
fragment is never sent to the server — so every route above is really the
same document, distinguished only client-side. This has real
consequences documented elsewhere: `public/robots.txt`/`sitemap.xml`
only list the root URL and the string pages (see `docs/deployment.md`), and a shared
`#result/<encoded>` link falls back to the site's generic Open Graph
preview rather than one describing that specific result — there's no
server to generate a per-result preview for.

The admin area and legal pages are deliberately isolated from the main
public shell (no shared `Nav`/`Footer`) — each is a simple, always-
reachable page even if something else on the site errors.
