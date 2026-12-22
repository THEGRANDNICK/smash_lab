import { useState } from 'react'
import StockBadge from '../StockBadge'
import { containsUnambiguousDelimiter, containsSlash, splitColorList, parseLegacyHybridPair } from '../../logic/colorParsing'
import type { StockLevel } from '../../data/strings'
import {
  STOCK_STATUS_OPTIONS,
  PACKAGE_TYPE_OPTIONS,
  normalizeOptionalText,
  updateInventoryRow,
  type AdminInventoryRow,
  type InventoryUpdateInput,
  type PackageType,
} from '../../services/adminInventoryService'

interface InventoryAdminRowProps {
  row: AdminInventoryRow
  onSaved: (updated: AdminInventoryRow) => void
}

type RowState = 'viewing' | 'editing' | 'saving'

export default function InventoryAdminRow({ row, onSaved }: InventoryAdminRowProps) {
  const [state, setState] = useState<RowState>('viewing')
  const [stockStatus, setStockStatus] = useState<StockLevel>(row.stockStatus)
  const [packageType, setPackageType] = useState<PackageType>(row.packageType)
  const [color, setColor] = useState(row.color ?? '')
  const initialPair = parseLegacyHybridPair(row.color ?? undefined)
  const [mainColorText, setMainColorText] = useState(initialPair?.main ?? '')
  const [crossColorText, setCrossColorText] = useState(initialPair?.cross ?? '')
  const [saveError, setSaveError] = useState<string | null>(null)
  const [savedFlash, setSavedFlash] = useState(false)

  function startEditing() {
    setStockStatus(row.stockStatus)
    setPackageType(row.packageType)
    setColor(row.color ?? '')
    const pair = parseLegacyHybridPair(row.color ?? undefined)
    setMainColorText(pair?.main ?? '')
    setCrossColorText(pair?.cross ?? '')
    setSaveError(null)
    setState('editing')
  }

  function cancelEditing() {
    setState('viewing')
    setSaveError(null)
  }

  async function save() {
    setSaveError(null)
    setState('saving')

    // For a hybrid row, the two clean Main/Cross fields are joined into
    // the same single legacy "Main/Cross" text value the public site
    // already knows how to split back apart (logic/colorParsing.ts's
    // parseLegacyHybridPair) — the admin never has to type the slash.
    const resolvedColor = row.isHybrid
      ? mainColorText.trim() && crossColorText.trim()
        ? `${mainColorText.trim()}/${crossColorText.trim()}`
        : mainColorText.trim() || crossColorText.trim() || ''
      : color

    const patch: InventoryUpdateInput = {
      stockStatus,
      packageType,
      color: normalizeOptionalText(resolvedColor),
    }

    const result = await updateInventoryRow(row.stringId, patch)

    if (!result.ok) {
      setSaveError(result.error)
      setState('editing')
      return
    }

    onSaved({ ...row, ...patch, updatedAt: new Date().toISOString() })
    setState('viewing')
    setSavedFlash(true)
    window.setTimeout(() => setSavedFlash(false), 2500)
  }

  const isEditing = state === 'editing' || state === 'saving'

  return (
    <div className="rounded-2xl border-2 border-court-900/10 dark:border-white/10 card-stock p-5">
      <div className="flex flex-wrap items-start justify-between gap-3 mb-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-shuttle-700 dark:text-shuttle-400">{row.brand}</p>
          <h3 className="font-display text-lg font-bold text-ink-900 dark:text-shuttle-50">{row.name}</h3>
          <p className="text-xs text-ink-700/70 dark:text-shuttle-100/60 font-mono">{row.stringId}</p>
        </div>
        {!isEditing && <StockBadge stock={row.stockStatus} />}
      </div>

      {!isEditing ? (
        <>
          <dl className="grid grid-cols-2 gap-3 text-sm mb-4">
            <Field label="Package" value={row.packageType} />
            <div>
              <dt className="text-xs font-semibold uppercase tracking-wide text-ink-700/70 dark:text-shuttle-100/50">Color</dt>
              <dd className="text-ink-900 dark:text-shuttle-50">
                <InventoryColorPreview row={row} />
              </dd>
            </div>
          </dl>
          <div className="flex items-center justify-between gap-3">
            <p className="text-xs text-ink-700/70 dark:text-shuttle-100/60">Updated {new Date(row.updatedAt).toLocaleString()}</p>
            <div className="flex items-center gap-3">
              {savedFlash && <span className="text-xs font-semibold text-green-700 dark:text-green-400">✓ Saved</span>}
              <button
                type="button"
                onClick={startEditing}
                className="focus-ring rounded-full border-2 border-court-900/15 dark:border-white/20 font-semibold text-sm px-4 py-1.5 hover:bg-court-900/5 dark:hover:bg-white/10 transition-colors cursor-pointer"
              >
                Edit
              </button>
            </div>
          </div>
        </>
      ) : (
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <label className="block text-sm">
              <span className="block font-semibold text-ink-900 dark:text-shuttle-50 mb-1">Stock status</span>
              <select
                value={stockStatus}
                onChange={(e) => setStockStatus(e.target.value as StockLevel)}
                disabled={state === 'saving'}
                className="focus-ring w-full rounded-lg border-2 border-court-900/10 dark:border-white/15 card-stock px-3 py-2 text-ink-900 dark:text-shuttle-50 disabled:opacity-60"
              >
                {STOCK_STATUS_OPTIONS.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </label>

            <label className="block text-sm">
              <span className="block font-semibold text-ink-900 dark:text-shuttle-50 mb-1">Package type</span>
              <select
                value={packageType}
                onChange={(e) => setPackageType(e.target.value as PackageType)}
                disabled={state === 'saving'}
                className="focus-ring w-full rounded-lg border-2 border-court-900/10 dark:border-white/15 card-stock px-3 py-2 text-ink-900 dark:text-shuttle-50 disabled:opacity-60"
              >
                {PACKAGE_TYPE_OPTIONS.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </label>

            {row.isHybrid ? (
              <>
                <ColorNameField
                  label="Main string color"
                  value={mainColorText}
                  onChange={setMainColorText}
                  disabled={state === 'saving'}
                  hint="The main string's currently-stocked color, e.g. White."
                />
                <ColorNameField
                  label="Cross string color"
                  value={crossColorText}
                  onChange={setCrossColorText}
                  disabled={state === 'saving'}
                  hint="The cross string's currently-stocked color, e.g. Red."
                />
              </>
            ) : (
              <label className="block text-sm">
                <span className="block font-semibold text-ink-900 dark:text-shuttle-50 mb-1">Color</span>
                <input
                  type="text"
                  value={color}
                  onChange={(e) => setColor(e.target.value)}
                  disabled={state === 'saving'}
                  placeholder="e.g. Yellow — optional"
                  className="focus-ring w-full rounded-lg border-2 border-court-900/10 dark:border-white/15 card-stock px-3 py-2 text-ink-900 dark:text-shuttle-50 disabled:opacity-60"
                />
                <span className="block text-xs text-ink-700/70 dark:text-shuttle-100/50 mt-1">
                  Enter one physical color for this inventory item, e.g. White or Sky Blue. To list more than one currently-available color, separate them with commas (e.g. "White, Red") — each shows as its own swatch.
                </span>
                {containsSlash(color) && (
                  <p className="text-xs font-semibold text-amber-700 dark:text-amber-400 mt-1">A "/" is ambiguous here — use a comma to list multiple colors instead (e.g. "White, Red").</p>
                )}
                {containsUnambiguousDelimiter(color) && splitColorList(color).length > 1 && (
                  <p className="text-xs text-ink-700/70 dark:text-shuttle-100/50 mt-1">Will be shown as {splitColorList(color).length} separate colors: {splitColorList(color).join(', ')}.</p>
                )}
              </label>
            )}
          </div>

          {saveError && (
            <p role="alert" className="text-sm font-semibold text-red-600 dark:text-red-400">
              Save failed: {saveError}
            </p>
          )}

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={save}
              disabled={state === 'saving'}
              className="focus-ring rounded-full bg-shuttle-500 hover:bg-shuttle-600 disabled:opacity-60 disabled:cursor-not-allowed text-court-900 font-bold text-sm px-5 py-2 transition-colors cursor-pointer"
            >
              {state === 'saving' ? 'Saving…' : 'Save'}
            </button>
            <button
              type="button"
              onClick={cancelEditing}
              disabled={state === 'saving'}
              className="focus-ring rounded-full border-2 border-court-900/15 dark:border-white/20 font-semibold text-sm px-5 py-2 hover:bg-court-900/5 dark:hover:bg-white/10 disabled:opacity-60 transition-colors cursor-pointer"
            >
              Cancel
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

/** A plain single-line color name entry — raw manufacturer text only, no public-rendering preview. */
function ColorNameField({ label, value, onChange, disabled, hint }: { label: string; value: string; onChange: (v: string) => void; disabled?: boolean; hint: string }) {
  return (
    <label className="block text-sm">
      <span className="block font-semibold text-ink-900 dark:text-shuttle-50 mb-1">{label}</span>
      <input
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        disabled={disabled}
        placeholder="optional"
        className="focus-ring w-full rounded-lg border-2 border-court-900/10 dark:border-white/15 card-stock px-3 py-2 text-ink-900 dark:text-shuttle-50 disabled:opacity-60"
      />
      <span className="block text-xs text-ink-700/70 dark:text-shuttle-100/50 mt-1">{hint}</span>
    </label>
  )
}

/** Plain raw color text for this row — public color rendering was removed in Phase 9; this stays so a stringer can see and edit the actual stocked color name. */
function InventoryColorPreview({ row }: { row: AdminInventoryRow }) {
  return <span>{row.color || '—'}</span>
}

function Field({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs font-semibold uppercase tracking-wide text-ink-700/70 dark:text-shuttle-100/50">{label}</dt>
      <dd className="text-ink-900 dark:text-shuttle-50">{value}</dd>
    </div>
  )
}
