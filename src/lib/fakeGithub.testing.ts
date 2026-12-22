// A tiny in-memory GitHub for tests: just the endpoints lib/githubStore.ts uses, with the same
// status codes. Answers one repository; `main` can only change through a merged pull request.
import { CONTENT_PATH, REPO } from './githubStore.js'

type Files = Record<string, string>
interface Commit { files: Files; message: string; parents: string[] }
interface Pull { number: number; head: string; title: string; body: string; open: boolean }

export class FakeGithub {
  commits: Record<string, Commit> = {}
  refs: Record<string, string> = {}
  pulls: Pull[] = []
  log: string[] = []
  token = 'good-token'
  /** Answer the next merge attempts with 405, as GitHub does while it works out a new pull request. */
  mergeRefusals = 0
  /** Runs once before the next branch update: somebody else saving at the same moment. */
  beforeRefUpdate: (() => void) | null = null
  private blobs: Record<string, string> = {}
  private trees: Record<string, Files> = {}
  private n = 0

  constructor(content: string) {
    this.refs.main = this.commit({ [CONTENT_PATH]: content }, 'start', [])
  }

  commit(files: Files, message: string, parents: string[]): string {
    const sha = `c${++this.n}`
    this.commits[sha] = { files, message, parents }
    return sha
  }

  file(branch: string, path = CONTENT_PATH): string | undefined {
    return this.commits[this.refs[branch]]?.files[path]
  }

  handle(method: string, url: string, token: string, body: Record<string, unknown> = {}): { status: number; json: unknown } {
    const answer = (status: number, json: unknown = {}) => ({ status, json })
    const fail = (status: number, message: string) => answer(status, { message })
    const { pathname, searchParams } = new URL(url)
    const path = pathname.replace(`/repos/${REPO}`, '')
    this.log.push(`${method} ${path}`)
    if (token !== `Bearer ${this.token}`) return fail(401, 'Bad credentials')

    if (path === '') return answer(200, { permissions: { push: true } })
    const prefix = path.match(/^\/git\/matching-refs\/heads\/(.+)$/)?.[1]
    if (prefix) return answer(200, Object.entries(this.refs).filter(([name]) => name.startsWith(prefix)).map(([name, sha]) => ({ ref: `refs/heads/${name}`, object: { sha } })))
    const branch = path.match(/^\/git\/refs\/heads\/(.+)$/)?.[1]
    if (branch) {
      this.beforeRefUpdate?.()
      this.beforeRefUpdate = null
      if (!(branch in this.refs)) return fail(422, 'Reference does not exist')
      if (branch === 'main') return fail(422, 'Changes must be made through a pull request.')
      if (method === 'DELETE') {
        delete this.refs[branch]
        return answer(204)
      }
      if (method === 'PATCH') {
        const sha = body.sha as string
        if (!this.commits[sha].parents.includes(this.refs[branch])) return fail(422, 'Update is not a fast forward')
        this.refs[branch] = sha
      }
      return answer(200, { object: { sha: this.refs[branch] } })
    }
    if (path === '/git/refs') {
      this.beforeRefUpdate?.()
      this.beforeRefUpdate = null
      const name = (body.ref as string).replace('refs/heads/', '')
      if (name in this.refs) return fail(422, 'Reference already exists')
      this.refs[name] = body.sha as string
      return answer(201)
    }
    if (path.startsWith('/contents/')) {
      const text = this.commits[searchParams.get('ref')!].files[path.replace('/contents/', '')]
      return answer(200, { content: btoa(String.fromCharCode(...new TextEncoder().encode(text))).replace(/(.{60})/g, '$1\n') })
    }
    if (path.startsWith('/git/commits/')) return answer(200, { tree: { sha: path.split('/').pop() } })
    if (path === '/git/blobs') {
      const sha = `b${++this.n}`
      this.blobs[sha] = body.content as string
      return answer(201, { sha })
    }
    if (path === '/git/trees') {
      const sha = `t${++this.n}`
      const files = { ...this.commits[body.base_tree as string].files }
      for (const e of body.tree as { path: string; content?: string; sha?: string }[]) files[e.path] = e.content ?? this.blobs[e.sha!]
      this.trees[sha] = files
      return answer(201, { sha })
    }
    if (path === '/git/commits') return answer(201, { sha: this.commit(this.trees[body.tree as string], body.message as string, body.parents as string[]) })
    if (path.startsWith('/compare/')) {
      const [base, head] = path.replace('/compare/', '').split('...')
      const commits: unknown[] = []
      const inMain = new Set<string>()
      for (let c: string | undefined = this.refs[base]; c; c = this.commits[c].parents[0]) inMain.add(c)
      for (let c: string | undefined = this.refs[head]; c && !inMain.has(c); c = this.commits[c].parents[0]) commits.unshift({ commit: { message: this.commits[c].message } })
      return answer(200, { commits })
    }
    if (path === '/pulls' && method === 'GET') return answer(200, this.pulls.filter((p) => p.open))
    if (path === '/pulls') {
      const pull: Pull = { number: this.pulls.length + 1, head: body.head as string, title: body.title as string, body: body.body as string, open: true }
      this.pulls.push(pull)
      return answer(201, pull)
    }
    const number = path.match(/^\/pulls\/(\d+)\/merge$/)?.[1]
    if (number) {
      const pull = this.pulls[Number(number) - 1]
      if (this.mergeRefusals > 0) {
        this.mergeRefusals--
        return fail(405, 'Pull Request is not mergeable')
      }
      if (body.sha !== this.refs[pull.head]) return fail(409, 'Head branch was modified')
      this.refs.main = this.commit(this.commits[this.refs[pull.head]].files, pull.title, [this.refs.main])
      pull.open = false
      return answer(200, { merged: true })
    }
    return fail(404, `not in the fake: ${method} ${path}`)
  }
}
