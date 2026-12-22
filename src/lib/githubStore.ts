// How the admin area saves: straight to this repository on GitHub, like Carnivinion does with its
// scores. There is no server and no database.
//
// The main branch only accepts pull requests, so saving has two steps:
//   save    -> one commit on the branch "admin-edits" (created from main when needed)
//   publish -> a pull request from that branch, merged at once; the site then rebuilds itself
//
// The token is a fine-grained GitHub token for this one repository (Contents and Pull requests:
// read and write). It is entered in the admin area and stays in that browser. Never put it in code.

import type { Content } from '../types/content.js'
import { checkContent } from './contentCheck.js'

export const REPO = 'THEGRANDNICK/smash_lab'
export const CONTENT_PATH = 'src/data/content.json'
const API = `https://api.github.com/repos/${REPO}`
const MAIN = 'main'
export const DRAFT = 'admin-edits'
const TOKEN_KEY = 'smashlab:githubToken'

export interface NewFile {
  path: string
  blob: Blob
}

/* ------------------------------------------------------------------ token */

export function getToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY)
  } catch {
    return null
  }
}

export function forgetToken(): void {
  try {
    localStorage.removeItem(TOKEN_KEY)
  } catch {
    // storage blocked: nothing was kept either
  }
}

/** Checks the token against the repository and keeps it in this browser. Throws in plain words if it doesn't work. */
export async function connect(token: string): Promise<void> {
  const repo = await request<{ permissions?: { push?: boolean } }>('GET', '', undefined, token)
  if (!repo.permissions?.push) throw new Error(`This token can't change ${REPO}.`)
  localStorage.setItem(TOKEN_KEY, token)
}

/* --------------------------------------------------------------- requests */

class GithubError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

function explain(status: number, detail: string): string {
  if (status === 401) return 'GitHub does not accept this token. It may be mistyped or expired. Use a new one.'
  if (status === 403 && /rate limit/i.test(detail)) return 'GitHub is limiting requests right now. Try again in a few minutes.'
  if (status === 403) return 'The token is missing a permission. It needs "Contents" and "Pull requests", both read and write.'
  return `GitHub answered ${status}: ${detail}`
}

async function request<T>(method: string, path: string, body?: unknown, token = getToken()): Promise<T> {
  if (!token) throw new Error('Not connected to GitHub.')
  let response: Response
  try {
    response = await fetch(API + path, {
      method,
      cache: 'no-store',
      headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
  } catch {
    throw new Error("Couldn't reach GitHub. Check your internet connection.")
  }
  if (!response.ok) {
    const detail = await response.json().then((j) => (j as { message?: string }).message ?? '', () => '')
    throw new GithubError(response.status, explain(response.status, detail))
  }
  return (response.status === 204 ? undefined : await response.json()) as T
}

const isStatus = (err: unknown, ...statuses: number[]) => err instanceof GithubError && statuses.includes(err.status)

/** The newest commit of a branch, or null if the branch doesn't exist. */
async function headOf(branch: string): Promise<string | null> {
  // Lists every branch starting with this name, so a missing one is an empty list and not a 404.
  const refs = await request<{ ref: string; object: { sha: string } }[]>('GET', `/git/matching-refs/heads/${branch}`)
  return refs.find((r) => r.ref === `refs/heads/${branch}`)?.object.sha ?? null
}

async function mainHead(): Promise<string> {
  const sha = await headOf(MAIN)
  if (!sha) throw new Error(`The branch "${MAIN}" was not found.`)
  return sha
}

function base64ToText(base64: string): string {
  return new TextDecoder().decode(Uint8Array.from(atob(base64.replace(/\s/g, '')), (c) => c.charCodeAt(0)))
}

async function blobToBase64(blob: Blob): Promise<string> {
  const bytes = new Uint8Array(await blob.arrayBuffer())
  let binary = ''
  for (let i = 0; i < bytes.length; i += 8192) binary += String.fromCharCode(...bytes.subarray(i, i + 8192))
  return btoa(binary)
}

async function contentAt(commit: string): Promise<Content> {
  const file = await request<{ content: string }>('GET', `/contents/${CONTENT_PATH}?ref=${commit}`)
  return JSON.parse(base64ToText(file.content)) as Content
}

/* ---------------------------------------------------------- read and save */

/** The newest saved data, including edits that aren't published yet. */
export async function readContent(): Promise<Content> {
  return contentAt((await headOf(DRAFT)) ?? (await mainHead()))
}

/**
 * Applies one edit to the newest data and saves it as one commit, together with any new files.
 * If someone else saved in between, the edit is applied again to their version. Throws (and saves
 * nothing) when the result would be invalid.
 */
export async function changeContent<T>(message: string, change: (content: Content) => T, files: NewFile[] = []): Promise<T> {
  const blobs = await Promise.all(
    files.map(async (file) => ({ path: file.path, sha: (await request<{ sha: string }>('POST', '/git/blobs', { content: await blobToBase64(file.blob), encoding: 'base64' })).sha })),
  )
  for (let attempt = 0; attempt < 3; attempt++) {
    const draft = await headOf(DRAFT)
    const parent = draft ?? (await mainHead())
    const content = await contentAt(parent)
    const result = change(content)
    const problems = checkContent(content)
    if (problems.length > 0) throw new Error(problems.slice(0, 3).join(' · '))

    const { tree: base } = await request<{ tree: { sha: string } }>('GET', `/git/commits/${parent}`)
    const tree = await request<{ sha: string }>('POST', '/git/trees', {
      base_tree: base.sha,
      tree: [
        { path: CONTENT_PATH, mode: '100644', type: 'blob', content: JSON.stringify(content, null, 2) + '\n' },
        ...blobs.map((b) => ({ path: b.path, mode: '100644', type: 'blob', sha: b.sha })),
      ],
    })
    const commit = await request<{ sha: string }>('POST', '/git/commits', { message, tree: tree.sha, parents: [parent] })
    try {
      if (draft) await request('PATCH', `/git/refs/heads/${DRAFT}`, { sha: commit.sha, force: false })
      else await request('POST', '/git/refs', { ref: `refs/heads/${DRAFT}`, sha: commit.sha })
    } catch (err) {
      if (isStatus(err, 409, 422)) continue // someone saved in between
      throw err
    }
    changes.dispatchEvent(new Event('change'))
    return result
  }
  throw new Error('Someone else is saving at the same time. Try again.')
}

/* ---------------------------------------------------------------- publish */

/** Fired after every save, publish and discard, so the publish bar can update itself. */
export const changes = new EventTarget()

/** What has been saved but isn't on the public site yet: one line per edit, oldest first. */
export async function unpublishedEdits(): Promise<string[]> {
  if (!(await headOf(DRAFT))) return []
  const { commits } = await request<{ commits: { commit: { message: string } }[] }>('GET', `/compare/${MAIN}...${DRAFT}`)
  return commits.map((c) => c.commit.message.split('\n')[0])
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

/** Puts all saved edits on the main branch. The public site shows them once its build has finished. */
export async function publish(): Promise<void> {
  const edits = await unpublishedEdits()
  if (edits.length === 0) return
  const owner = REPO.split('/')[0]
  const published = await headOf(DRAFT)
  const open = await request<{ number: number }[]>('GET', `/pulls?state=open&base=${MAIN}&head=${owner}:${DRAFT}`)
  const pull =
    open[0] ??
    (await request<{ number: number }>('POST', '/pulls', {
      title: edits.length === 1 ? edits[0] : `Admin: ${edits.length} edits`,
      head: DRAFT,
      base: MAIN,
      body: `Saved in the admin area:\n\n${edits.map((e) => `- ${e}`).join('\n')}`,
    }))
  for (let attempt = 0; ; attempt++) {
    try {
      await request('PUT', `/pulls/${pull.number}/merge`, { merge_method: 'squash', sha: published })
      break
    } catch (err) {
      // GitHub needs a moment to work out whether a new pull request can be merged.
      if (isStatus(err, 405) && attempt < 4) {
        await wait(1500)
        continue
      }
      if (isStatus(err, 405, 409)) throw new Error(`GitHub didn't publish yet. Your edits are safe. If checks are still running, press Publish again in a few minutes. Details: https://github.com/${REPO}/pull/${pull.number}`)
      throw err
    }
  }
  // Only what was merged may go: an edit saved in the meantime stays for the next publish.
  if ((await headOf(DRAFT)) === published) await deleteDraft()
  else changes.dispatchEvent(new Event('change'))
}

/** Throws away every saved edit that isn't published. */
export async function discardEdits(): Promise<void> {
  await deleteDraft()
}

async function deleteDraft(): Promise<void> {
  try {
    await request('DELETE', `/git/refs/heads/${DRAFT}`)
  } catch (err) {
    if (!isStatus(err, 404, 422)) throw err // already gone (GitHub can delete merged branches itself)
  }
  changes.dispatchEvent(new Event('change'))
}
