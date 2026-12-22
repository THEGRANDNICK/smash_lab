// The admin area's list of strings and the page of one string: everything about a string (stock,
// maker's data, our ratings) is loaded together and saved together, as one edit on GitHub.

import { changeContent, readContent } from '../lib/githubStore.js'
import type { StockLevel } from '../data/strings.js'
import type { Content, InventoryRow, PackageType, StringInsert, StringUpdate } from '../types/content.js'
import { attempt, type AdminResult } from './adminResult.js'
import { fromRow, insertString, type AdminCatalogRow } from './catalogAdminService.js'
import { mergeRow, upsertProfileRow, type AdminSpecialistRow, type SpecialistUpsertFields } from './specialistAdminService.js'

export interface StockFields {
  status: StockLevel
  packageType: PackageType
  color: string
}

export interface AdminString {
  catalog: AdminCatalogRow
  stock: StockFields
  ratings: AdminSpecialistRow
  /** What a visitor would miss on this string's page, in plain words. */
  missing: string[]
}

export interface StringEdit {
  /** Set only for a new string. */
  insert?: StringInsert
  update?: StringUpdate
  stock?: StockFields
  ratings?: SpecialistUpsertFields
}

export const EMPTY_STOCK: StockFields = { status: 'unavailable', packageType: 'unknown', color: '' }

function stockFrom(row: InventoryRow | undefined): StockFields {
  return row ? { status: row.stock_status, packageType: row.package_type, color: row.color ?? '' } : EMPTY_STOCK
}

function missingFrom(catalog: AdminCatalogRow, hasRatings: boolean): string[] {
  return [
    !catalog.imageUrl && 'picture',
    !catalog.description && 'description',
    catalog.shockAbsorption == null && 'softness',
    !hasRatings && 'our ratings',
  ].filter((m) => m !== false)
}

/** Every string with everything that belongs to it, sorted by brand, then name. */
export function fetchAdminStrings(): Promise<AdminResult<AdminString[]>> {
  return attempt(async () => {
    const content = await readContent()
    return content.strings
      .map((row) => {
        const catalog = fromRow(row)
        const ratings = mergeRow(row, content.specialist_profiles.find((p) => p.string_id === row.id))
        return { catalog, stock: stockFrom(content.inventory.find((i) => i.string_id === row.id)), ratings, missing: missingFrom(catalog, ratings.hasProfile) }
      })
      .sort((a, b) => a.catalog.brand.localeCompare(b.catalog.brand) || a.catalog.name.localeCompare(b.catalog.name, undefined, { numeric: true }))
  })
}

function writeStock(content: Content, id: string, stock: StockFields): void {
  const row: InventoryRow = {
    string_id: id,
    stock_status: stock.status,
    package_type: stock.packageType,
    color: stock.color.trim() || null,
    updated_at: new Date().toISOString(),
  }
  const at = content.inventory.findIndex((r) => r.string_id === id)
  if (at === -1) content.inventory.push(row)
  else content.inventory[at] = row
}

const STOCK_WORDS: Record<StockLevel, string> = { 'in-stock': 'in stock', 'low-stock': 'low', unavailable: 'not in stock' }

/** Changes only the stock level; package and colour stay. */
export function setStockLevel(id: string, label: string, status: StockLevel): Promise<AdminResult<void>> {
  return attempt(() =>
    changeContent(`${label}: ${STOCK_WORDS[status]}`, (content) => {
      if (!content.strings.some((s) => s.id === id)) throw new Error(`"${label}" was deleted.`)
      writeStock(content, id, { ...stockFrom(content.inventory.find((r) => r.string_id === id)), status })
    }),
  )
}

/** Saves the parts of a string that changed, all in one commit. The others are left alone. */
export function saveString(id: string, label: string, edit: StringEdit): Promise<AdminResult<void>> {
  const parts = [edit.update && 'details', edit.stock && 'stock', edit.ratings && 'our ratings'].filter(Boolean).join(', ')
  return attempt(() =>
    changeContent(edit.insert ? `New string: ${label}` : `${label}: ${parts}`, (content) => {
      if (edit.insert) insertString(content, edit.insert)
      const row = content.strings.find((s) => s.id === id)
      if (!row) throw new Error(`"${label}" was deleted.`)
      if (edit.update) Object.assign(row, edit.update, { updated_at: new Date().toISOString() })
      if (edit.stock) writeStock(content, id, edit.stock)
      if (edit.ratings) upsertProfileRow(content, id, edit.ratings)
    }),
  )
}
