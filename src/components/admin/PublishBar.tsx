import { useCallback, useEffect, useState } from 'react'
import { changes, discardEdits, publish, unpublishedEdits } from '../../lib/githubStore'

/**
 * Saved edits wait on GitHub until they are published together. Shown only while there are some.
 * `paused`: a form has changes that aren't saved yet, so saving comes first.
 */
export default function PublishBar({ paused, onDiscarded }: { paused: boolean; onDiscarded: () => void }) {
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
    <section aria-label="Publish" className={`${paused ? '' : 'sticky top-2'} z-30 mb-4 rounded-2xl border-2 border-court-900/15 dark:border-white/20 card-stock px-4 py-2 text-sm`}>
      {edits.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-x-3">
          <details>
            <summary className="focus-ring min-h-10 cursor-pointer py-2 font-semibold">
              {edits.length} edit{edits.length === 1 ? '' : 's'} not published
            </summary>
            <ul className="mt-2 list-disc pl-5">
              {edits.map((edit, i) => (
                <li key={i}>{edit}</li>
              ))}
            </ul>
          </details>
          <div className="flex flex-wrap items-center gap-4">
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
                className="focus-ring btn-text underline underline-offset-4 disabled:opacity-40 text-red-700 dark:text-red-400"
              >
                Yes, discard all
              </button>
            ) : (
              <button
                type="button"
                disabled={busy || paused}
                onClick={() => setConfirmDiscard(true)}
                className="focus-ring btn-text underline underline-offset-4 disabled:opacity-40"
              >
                Discard
              </button>
            )}
            <button
              type="button"
              disabled={busy || paused}
              onClick={() => void run(publish, 'Published. The site shows it in a few minutes.')}
              className={`focus-ring btn ${paused ? 'btn-outline' : 'btn-primary'}`}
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
