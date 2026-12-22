import { useCallback, useEffect, useState } from 'react'
import { changes, discardEdits, publish, unpublishedEdits } from '../../lib/githubStore'

/** Saved edits wait on GitHub until they are published together. Shown only while there are some. */
export default function PublishBar({ onDiscarded }: { onDiscarded: () => void }) {
  const [edits, setEdits] = useState<string[]>([])
  const [busy, setBusy] = useState(false)
  const [confirmDiscard, setConfirmDiscard] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const refresh = useCallback(() => {
    unpublishedEdits().then(setEdits, (err: unknown) => setError(err instanceof Error ? err.message : String(err)))
  }, [])

  useEffect(() => {
    refresh()
    const onChanged = () => {
      setMessage(null)
      refresh()
    }
    changes.addEventListener('change', onChanged)
    return () => changes.removeEventListener('change', onChanged)
  }, [refresh])

  async function run(work: () => Promise<void>, done: string) {
    setBusy(true)
    setError(null)
    setConfirmDiscard(false)
    try {
      await work()
      setMessage(done)
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setBusy(false)
    }
  }

  if (edits.length === 0 && !message && !error) return null

  return (
    <section aria-label="Publish" className="mb-5 rounded-2xl border-2 border-court-900/15 dark:border-white/20 card-stock p-4 text-sm">
      {edits.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <details>
            <summary className="focus-ring cursor-pointer font-semibold">
              {edits.length} saved edit{edits.length === 1 ? '' : 's'}, not on the site yet
            </summary>
            <ul className="mt-2 list-disc pl-5">
              {edits.map((edit, i) => (
                <li key={i}>{edit}</li>
              ))}
            </ul>
          </details>
          <div className="flex flex-wrap gap-2">
            {confirmDiscard ? (
              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  void run(async () => {
                    await discardEdits()
                    onDiscarded()
                  }, 'Edits discarded.')
                }
                className="focus-ring rounded-full border-2 border-red-600 text-red-700 dark:text-red-400 font-semibold px-4 py-2 cursor-pointer disabled:opacity-60"
              >
                Yes, discard all
              </button>
            ) : (
              <button
                type="button"
                disabled={busy}
                onClick={() => setConfirmDiscard(true)}
                className="focus-ring rounded-full border-2 border-court-900/15 dark:border-white/20 font-semibold px-4 py-2 cursor-pointer disabled:opacity-60"
              >
                Discard
              </button>
            )}
            <button
              type="button"
              disabled={busy}
              onClick={() => void run(publish, 'Published. The site shows it in a few minutes.')}
              className="focus-ring rounded-full bg-shuttle-500 hover:bg-shuttle-600 text-court-900 font-bold px-5 py-2 cursor-pointer disabled:opacity-60"
            >
              {busy ? 'Working…' : 'Publish'}
            </button>
          </div>
        </div>
      )}
      <p role="status" className={message ? 'font-semibold text-green-700 dark:text-green-400' : 'sr-only'}>
        {message}
      </p>
      {error && (
        <p role="alert" className="mt-2 font-semibold text-red-600 dark:text-red-400">
          {error}
        </p>
      )}
    </section>
  )
}
