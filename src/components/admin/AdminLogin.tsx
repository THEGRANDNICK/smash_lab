import { useState } from 'react'
import Shuttlecock from '../Shuttlecock'
import { REPO } from '../../lib/githubStore'

interface AdminLoginProps {
  onSignIn: (token: string) => Promise<void>
}

/** Connects this browser to GitHub with a token, the same way Carnivinion's score sync does. */
export default function AdminLogin({ onSignIn }: AdminLoginProps) {
  const [token, setToken] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (busy) return
    setBusy(true)
    setError(null)
    try {
      await onSignIn(token.trim())
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Connecting failed.')
      setBusy(false)
    }
  }

  return (
    <div className="max-w-md mx-auto px-4 py-16">
      <div className="text-center mb-8">
        <h1 className="inline-flex items-center gap-2 font-display font-bold text-xl text-ink-900 dark:text-shuttle-50">
          <Shuttlecock className="w-6 h-6 text-shuttle-500" />
          Smash Lab Admin
        </h1>
        <p className="text-ink-700/80 dark:text-shuttle-100/80 text-sm mt-2">Connect to GitHub to edit strings, stock and ratings.</p>
      </div>

      <form onSubmit={handleSubmit} className="rounded-2xl border-2 border-court-900/10 dark:border-white/10 card-stock p-6 space-y-4">
        <ol className="list-decimal pl-5 space-y-2 text-sm text-ink-700/80 dark:text-shuttle-100/80">
          <li>
            <a href="https://github.com/settings/personal-access-tokens/new" target="_blank" rel="noopener noreferrer" className="focus-ring font-semibold underline">
              Create a fine-grained token on GitHub
            </a>{' '}
            for the repository {REPO} only.
          </li>
          <li>Under permissions, set “Contents” and “Pull requests” to “Read and write”.</li>
          <li>Paste it here. It stays in this browser.</li>
        </ol>
        <div>
          <label htmlFor="admin-token" className="block text-sm font-semibold text-ink-900 dark:text-shuttle-50 mb-1.5">
            GitHub token
          </label>
          <input
            id="admin-token"
            type="password"
            autoComplete="off"
            required
            placeholder="github_pat_…"
            value={token}
            onChange={(e) => setToken(e.target.value)}
            disabled={busy}
            className="focus-ring w-full rounded-xl border-2 border-court-900/10 dark:border-white/15 card-stock px-4 py-2.5 text-ink-900 dark:text-shuttle-50 disabled:opacity-60"
          />
        </div>

        {error && (
          <p role="alert" className="text-sm font-semibold text-red-600 dark:text-red-400">
            {error}
          </p>
        )}

        <button
          type="submit"
          disabled={busy}
          className="focus-ring w-full rounded-full bg-shuttle-500 hover:bg-shuttle-600 disabled:opacity-60 disabled:cursor-not-allowed text-court-900 font-bold px-6 py-3 transition-colors cursor-pointer"
        >
          {busy ? 'Connecting…' : 'Connect'}
        </button>
      </form>
    </div>
  )
}
