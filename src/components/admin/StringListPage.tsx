import { useEffect, useMemo, useState } from 'react'
import type { StockLevel } from '../../data/strings'
import { resolveImageUrl } from '../../services/catalogService'
import { fetchAdminStrings, setStockLevel, type AdminString } from '../../services/stringAdminService'
import { STOCK_OPTIONS } from './labels'

type Filter = 'all' | StockLevel | 'incomplete'

const STOCK_DOT: Record<StockLevel, string> = { 'in-stock': 'bg-emerald-600', 'low-stock': 'bg-amber-500', unavailable: 'bg-ink-700/40 dark:bg-white/40' }

const matches = (s: AdminString, filter: Filter) => filter === 'all' || (filter === 'incomplete' ? s.missing.length > 0 : s.stock.status === filter)

/** The admin's start page: every string on one line, with its stock level to change right there. */
export default function StringListPage({ lastOpened }: { lastOpened: string | null }) {
  const [strings, setStrings] = useState<AdminString[] | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState<Filter>('all')
  const [saving, setSaving] = useState<ReadonlySet<string>>(new Set())
  const [saveError, setSaveError] = useState<string | null>(null)

  useEffect(() => {
    let left = false
    void fetchAdminStrings().then((result) => {
      if (left) return
      if (result.ok) setStrings(result.data)
      else setLoadError(result.error)
    })
    return () => {
      left = true
    }
  }, [])

  // Coming back from a string: continue where you were in the list.
  const loaded = strings !== null
  useEffect(() => {
    if (loaded && lastOpened) document.getElementById(`row-${lastOpened}`)?.scrollIntoView({ block: 'center', behavior: 'instant' })
  }, [loaded, lastOpened])

  const visible = useMemo(() => {
    const words = search.toLowerCase().split(/\s+/)
    return (strings ?? []).filter((s) => matches(s, filter) && words.every((w) => `${s.catalog.brand} ${s.catalog.name}`.toLowerCase().includes(w)))
  }, [strings, search, filter])

  async function changeStock(string: AdminString, status: StockLevel) {
    const { id, name } = string.catalog
    const show = (level: StockLevel) => setStrings((all) => all && all.map((s) => (s.catalog.id === id ? { ...s, stock: { ...s.stock, status: level } } : s)))
    setSaveError(null)
    setSaving((all) => new Set(all).add(id))
    show(status)
    const result = await setStockLevel(id, name, status)
    if (!result.ok) {
      show(string.stock.status)
      setSaveError(`${name} was not saved. ${result.error}`)
    }
    setSaving((all) => new Set([...all].filter((other) => other !== id)))
  }

  if (loadError)
    return (
      <p role="alert" className="py-12 text-center">
        <span className="block font-semibold text-red-700 dark:text-red-400">The strings couldn't be loaded.</span>
        {loadError}
      </p>
    )
  if (!strings) return <p className="py-12 text-center">Loading strings…</p>

  const filters: (readonly [Filter, string])[] = [['all', 'All'], ...STOCK_OPTIONS, ['incomplete', 'Incomplete']]

  return (
    <div>
      <div className="flex items-center gap-2">
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search"
          aria-label="Search strings"
          className="focus-ring min-h-11 min-w-0 flex-1 rounded-full border-2 border-court-900/20 dark:border-white/25 card-stock px-4 text-base sm:text-sm"
        />
        <a href="#admin/new" className="focus-ring btn btn-outline shrink-0">
          New string
        </a>
      </div>

      <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="Show">
        {filters.map(([value, label]) => {
          const count = strings.filter((s) => matches(s, value)).length
          if (count === 0 && value !== filter) return null
          return (
            <button key={value} type="button" aria-pressed={filter === value} onClick={() => setFilter(value)} className="focus-ring chip">
              {label} <span className="tabular-nums opacity-80">{count}</span>
            </button>
          )
        })}
      </div>

      {saveError && (
        <p role="alert" className="mt-3 text-sm font-semibold text-red-700 dark:text-red-400">
          {saveError}
        </p>
      )}

      {visible.length === 0 ? (
        <p className="py-12 text-center">No string matches.</p>
      ) : (
        <ul className="mt-4 divide-y-2 divide-court-900/10 rounded-2xl border-2 border-court-900/15 card-stock dark:divide-white/10 dark:border-white/20">
          {visible.map((s) => {
            const { id, brand, name, imageUrl } = s.catalog
            return (
              <li key={id} id={`row-${id}`} className="flex items-center gap-2 pr-3 sm:gap-4">
                <a href={`#admin/string/${id}`} className="focus-ring group flex min-h-16 min-w-0 flex-1 items-center gap-3 py-2 pl-3">
                  <span className="h-12 w-12 shrink-0 overflow-hidden rounded-lg bg-court-900/5 dark:bg-white/10">
                    {imageUrl && <img src={resolveImageUrl(imageUrl)} alt="" loading="lazy" referrerPolicy="no-referrer" onError={(e) => (e.currentTarget.hidden = true)} className="h-full w-full object-cover" />}
                  </span>
                  <span className="min-w-0">
                    <span className="block text-xs text-ink-700/80 dark:text-shuttle-100/70">{brand}</span>
                    <span className="block font-semibold group-hover:underline underline-offset-4">{name}</span>
                    {s.missing.length > 0 && <span className="block text-xs text-shuttle-700 dark:text-shuttle-400">Missing: {s.missing.join(', ')}</span>}
                  </span>
                </a>
                <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${STOCK_DOT[s.stock.status]}`} aria-hidden="true" />
                <select
                  value={s.stock.status}
                  disabled={saving.has(id)}
                  onChange={(e) => void changeStock(s, e.target.value as StockLevel)}
                  aria-label={`Stock of ${brand} ${name}`}
                  className="focus-ring min-h-11 w-32 shrink-0 rounded-lg border-2 border-court-900/20 card-stock px-2 text-sm font-semibold disabled:opacity-50 dark:border-white/25"
                >
                  {STOCK_OPTIONS.map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </select>
              </li>
            )
          })}
        </ul>
      )}

      <p className="mt-6 text-center">
        <a href="#admin/imports" className="focus-ring btn-text underline underline-offset-4">
          Import pictures or research
        </a>
      </p>
    </div>
  )
}
