// Stock editing in the admin area. Reads and saves through lib/githubStore.ts.
// Exact counts and internal notes are deliberately not stored: this repository is public.

import { changeContent, readContent } from '../lib/githubStore.js'
import type { StockLevel } from '../data/strings.js'
import { attempt, type AdminResult } from './adminResult.js'
import { PACKAGE_TYPE_OPTIONS, STOCK_STATUS_OPTIONS, type PackageType } from './inventoryService.js'

export { PACKAGE_TYPE_OPTIONS, STOCK_STATUS_OPTIONS }
export type { AdminResult, PackageType }

export interface AdminInventoryRow {
  stringId: string
  brand: string
  name: string
  stockStatus: StockLevel
  packageType: PackageType
  color: string | null
  updatedAt: string
  /** True for a hybrid catalog string (Yonex AeroBite, etc.): shows separate main/cross colors. */
  isHybrid: boolean
  mainColor?: string
  crossColor?: string
}

export interface InventoryUpdateInput {
  stockStatus: StockLevel
  packageType: PackageType
  color: string | null
}

/** Every stock row with its string's name, sorted by brand then name. */
export function fetchAdminInventory(): Promise<AdminResult<AdminInventoryRow[]>> {
  return attempt(async () => {
    const content = await readContent()
    const stringsById = new Map(content.strings.map((s) => [s.id, s]))
    return content.inventory
      .map((row): AdminInventoryRow => {
        const string = stringsById.get(row.string_id)
        return {
          stringId: row.string_id,
          brand: string?.brand ?? '(unknown brand)',
          name: string?.name ?? row.string_id,
          stockStatus: row.stock_status,
          packageType: row.package_type,
          color: row.color,
          updatedAt: row.updated_at,
          isHybrid: string?.is_hybrid ?? false,
          mainColor: string?.main_string_meta?.color,
          crossColor: string?.cross_string_meta?.color,
        }
      })
      .sort((a, b) => a.brand.localeCompare(b.brand) || a.name.localeCompare(b.name))
  })
}

export function updateInventoryRow(stringId: string, patch: InventoryUpdateInput): Promise<AdminResult<void>> {
  return attempt(() =>
    changeContent(`Stock: ${stringId}`, (content) => {
      const row = content.inventory.find((r) => r.string_id === stringId)
      if (!row) throw new Error(`"${stringId}" has no stock row.`)
      Object.assign(row, { stock_status: patch.stockStatus, package_type: patch.packageType, color: patch.color, updated_at: new Date().toISOString() })
    }),
  )
}

/** Trims free text and converts an empty result to null, so "optional text" fields store null rather than an empty string. */
export function normalizeOptionalText(raw: string): string | null {
  const trimmed = raw.trim()
  return trimmed === '' ? null : trimmed
}
