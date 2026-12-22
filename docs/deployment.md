# Deployment

## GitHub Pages

`.github/workflows/deploy.yml` builds and deploys on every push to
`main` (and via manual `workflow_dispatch`). It first runs every check
from `ci.yml`; if one fails, nothing is published and the live site keeps
its last good version. Then it runs `npm ci` and
`npm run build`, uploads `dist/` as a Pages artifact, and deploys it —
`contents: read`, `pages: write`, `id-token: write` permissions only,
concurrency-grouped so overlapping deploys don't race.

The site is served at `https://<owner>.github.io/<repo>/` — `vite.config.ts`'s
`base: '/smash_lab/'` must match the actual repository name, and
`src/data/siteConfig.ts` / `index.html`'s canonical/OG URLs are hand-kept
in sync with it (see `docs/architecture.md`).

## CI

`.github/workflows/ci.yml` runs on every pull request, and on every push to
`main` as the first step of `deploy.yml`. It has two jobs. `browser` opens
the built site in a real browser (see `docs/testing.md`). `verify` runs `npm ci`, type-check (`tsc -b`), lint, the full test suite
(`npm test`), and a production build — as separate steps so a failure's
category is obvious. `contents: read` only, third-party actions pinned to
full commit SHAs, dependency caching via `setup-node`'s built-in `cache:
npm`, and a concurrency group that cancels a superseded run on the same
PR/ref. It does not need any repository secrets or variables.

## Dependabot

`.github/dependabot.yml` covers both the `npm` and `github-actions`
ecosystems, weekly (Mondays), capped at 5 open PRs each, with
minor/patch updates grouped into one PR per ecosystem per week. Major
version bumps are deliberately left out of the group so a breaking
change always gets its own reviewable PR.

## Setting up the admin area

The admin area (`#admin`) saves with a GitHub token that only works for
this repository.

1. Open [GitHub → Settings → Developer settings → Fine-grained tokens](https://github.com/settings/personal-access-tokens/new).
2. **Resource owner**: the owner of this repository. **Repository
   access**: only `smash_lab`. Pick an expiry date.
3. **Permissions → Repository permissions**: set **Contents** and **Pull
   requests** to *Read and write*. Nothing else.
4. Create the token, open `#admin` on the site and paste it there.

The token stays in that browser until you log out. Every person and
every device can have its own token. A token that leaks or expires is
deleted or replaced on the same GitHub page.

**Publish** merges a pull request. If `main` requires checks to pass first,
press **Publish** again once they are done. If another rule blocks the
merge, the edits stay on `admin-edits` and the admin area links to the
pull request.
