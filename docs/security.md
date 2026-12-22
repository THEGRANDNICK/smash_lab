# Security model

This document records the security audit performed during the
stability/legal/conversion phase and the security model that already
existed before it. It reports what was checked, not just what was fixed —
most of this codebase was already correct.

## Audit: dangerous DOM/JS patterns

Repo-wide search across `src/` for `dangerouslySetInnerHTML`, `.innerHTML`,
`eval(`, `new Function`, and `javascript:` URL construction. **Result: zero
occurrences of any of them.** Nothing renders arbitrary/unsanitized HTML
anywhere in this app; all content is plain JSX text/attribute interpolation,
which React escapes by default.

## Audit: external links (`target="_blank"`)

7 occurrences repo-wide, all of them already carrying `rel="noopener
noreferrer"` (three also add `nofollow` for retailer purchase links):
`Footer.tsx`, `StringCard.tsx`, `PurchaseOptions.tsx`,
`StringingEnquiry.tsx` (WhatsApp link), `Impressum.tsx`, `Datenschutz.tsx`,
`RetailerAdminCard.tsx`. No unsafe occurrence found; nothing needed fixing.

## Audit + fix: external images

Three `<img>` elements load a URL that isn't a bundled local asset: the
retailer logo in `PurchaseOptions.tsx` (public-facing), and two admin-only
logo/image previews (`RetailerAdminCard.tsx`, `CatalogStringForm.tsx`).
All three already validated the URL as `http(s)`-only before rendering
(`SAFE_URL_PATTERN` in `services/catalogService.ts`, or `parseNullableUrl`
at write time for admin input) and already handled load failure
gracefully (`onError` clears the image, never shows a broken-image icon).

**Fixed**: none of the three previously set `referrerPolicy`, `loading`,
or explicit `width`/`height` — added `referrerPolicy="no-referrer"` (the
retailer's server never learns which Smash Lab page linked to it),
`loading="lazy"`, and explicit dimensions (prevents layout shift while
loading) to all three.

## Audit: `localStorage` / `sessionStorage` usage

| Key | Storage | Contents | Written by |
|---|---|---|---|
| `smashlab:comparisonView` | session | `'radar' \| 'table' \| 'map'` | `logic/comparisonViewPreference.ts` |
| `smashlab:pendingComparisonSelection` | session | array of string ids, consumed once | `logic/pendingComparisonSelection.ts` |
| `smashlab:savedSetup` | local | recommended string/tension/match%/racket model | `logic/savedSetup.ts` |
| `smashlab:githubToken` | local | admin GitHub token, `#admin` only | `lib/githubStore.ts` |

Nothing here is personally identifying beyond what the visitor themselves
typed into the optional "Racket model" field, and none of it is ever sent
to a server (the token goes to GitHub only) — see `Datenschutz.tsx` section 6, kept in sync with this
table. Every read/write helper follows the same never-throws contract
(privacy modes that block storage access degrade to "nothing saved," not
a crash).

## The admin token

- There is no key in the code or the build. The admin area asks for a
  fine-grained GitHub token, keeps it in that browser's `localStorage`
  and sends it only to `api.github.com`.
- The token should cover this repository only, with Contents and Pull
  requests (see `docs/deployment.md`). It can't change `main` directly:
  the ruleset on `main` only accepts pull requests.
- `localStorage` is shared by every page on the same origin, so any other
  site published under `thegrandnick.github.io` could read the token.
  Publish only your own code there, and log out on shared devices.
- GitHub checks every write. Hiding the login page is not what protects
  the data.

## Content-Security-Policy

Delivered via `<meta http-equiv="Content-Security-Policy">` in
`index.html`, because GitHub Pages (static hosting) cannot set custom
response headers.

**Known limitation, not silently omitted**: `frame-ancestors`,
`report-uri`/`report-to`, and `sandbox` are all ignored by browsers when
set via `<meta>` — the CSP spec requires these as an HTTP response header.
This deployment cannot prevent the site being framed by another origin;
there is no server-side workaround available on static GitHub Pages
hosting. This is documented directly in `index.html`'s own comment above
the CSP tag, not assumed or hidden.

Directives set: `default-src 'self'`, `script-src 'self' 'sha256-...'`
(one hash for the single inline JSON-LD structured-data block — **not**
`'unsafe-inline'**; see the full reasoning, and the hash-maintenance
requirement if that script's content ever changes, in `index.html`'s own
comment), `style-src 'self' 'unsafe-inline'` (justified — Framer Motion
and the bar/radar/String Map charts set inline `style` with values
computed at render time, which can never be pre-hashed; CSS-injection-only
risk without script execution is materially lower than `script-src`'s),
`img-src 'self' https:` (retailer logos come from admin-configured URLs
whose exact domains aren't known ahead of time), `font-src 'self'` (every
font is self-hosted), `connect-src 'self' https://api.github.com` (admin area only),
`object-src 'none'`, `base-uri 'self'`, `form-action 'self'`,
`frame-src 'none'` (no `<iframe>`/`<object>`/`<embed>` exists anywhere in
this app).

Verified in-browser (Chromium, built `dist/`) that the full app — home,
quiz (including Framer Motion transitions), comparison (bar/radar charts,
String Map), and the admin shell — loads and functions with zero CSP
violations.
