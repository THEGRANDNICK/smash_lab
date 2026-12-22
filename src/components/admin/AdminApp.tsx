import { useEffect, useState } from 'react'
import { useAdminAuth } from '../../hooks/useAdminAuth'
import AdminLogin from './AdminLogin'
import AdminUmpire from './AdminUmpire'
import ImportsAdminPage from './ImportsAdminPage'
import PublishBar from './PublishBar'
import RetailerAdminPage from './RetailerAdminPage'
import RetailerListingAdminPage from './RetailerListingAdminPage'
import StringListPage from './StringListPage'
import StringPage from './StringPage'

const currentRoute = () => window.location.hash.replace(/^#admin\/?/, '')

/**
 * The admin area: one list of strings, and one page per string. The hash says which.
 * Older links (#admin/inventory, #admin/catalog and so on) open the list.
 */
export default function AdminApp({ onExit }: { onExit: () => void }) {
  const { connected, signIn, signOut } = useAdminAuth()
  const [route, setRoute] = useState(currentRoute)
  const [dirty, setDirty] = useState(false)
  // Bumped after discarding edits, so the open page loads the published data again.
  const [reloadKey, setReloadKey] = useState(0)
  const [lastOpened, setLastOpened] = useState<string | null>(null)

  const stringId = route.startsWith('string/') ? route.slice('string/'.length) : null

  useEffect(() => {
    const onHashChange = () => {
      const next = currentRoute()
      setRoute(next)
      if (next.startsWith('string/')) setLastOpened(next.slice('string/'.length))
    }
    window.addEventListener('hashchange', onHashChange)
    return () => window.removeEventListener('hashchange', onHashChange)
  }, [])

  if (!connected) return <AdminLogin onSignIn={signIn} />

  function page() {
    if (stringId) return <StringPage id={stringId} onDirty={setDirty} />
    if (route === 'new') return <StringPage id={null} onDirty={setDirty} />
    // Shops and their prices are not in the menu; their links still work.
    if (route === 'retailers') return <RetailerAdminPage />
    if (route === 'retailer-listings') return <RetailerListingAdminPage />
    if (route === 'imports')
      return (
        <>
          <a href="#admin" className="focus-ring btn-text mb-3 underline underline-offset-4">
            ← All strings
          </a>
          <ImportsAdminPage />
        </>
      )
    return <StringListPage lastOpened={lastOpened} />
  }

  return (
    <main className="mx-auto max-w-3xl px-3 pb-10 sm:px-4">
      <header className="flex items-center gap-2 py-3">
        <AdminUmpire className="h-12 w-auto shrink-0" />
        <h1 className="min-w-0 flex-1 font-display text-lg font-bold sm:text-xl">Smash Lab Admin</h1>
        <button type="button" onClick={onExit} className="focus-ring btn-text px-2">
          Website
        </button>
        <button type="button" onClick={signOut} className="focus-ring btn-text px-2">
          Log out
        </button>
      </header>

      <PublishBar paused={dirty} onDiscarded={() => setReloadKey((k) => k + 1)} />

      <div key={`${route}#${reloadKey}`}>{page()}</div>
    </main>
  )
}
