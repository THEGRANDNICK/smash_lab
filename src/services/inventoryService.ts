// Stock per string (content.json, table "inventory"), merged onto the catalog for display only:
// badges, filters and the "best available" alternative. Never a scoring input.

import type { StringItem, StockLevel } from '../data/strings.js'
import type { InventoryRow, PackageType } from '../types/content.js'

export type { PackageType }

export const STOCK_STATUS_OPTIONS: StockLevel[] = ['in-stock', 'low-stock', 'unavailable']
export const PACKAGE_TYPE_OPTIONS: PackageType[] = ['reel', 'set', 'mixed', 'unknown']

export interface InventorySnapshot {
  stockStatus: StockLevel
  packageType: PackageType
  color?: string
}

export type InventoryMap = Record<string, InventorySnapshot>

export function mapInventoryRows(rows: InventoryRow[]): InventoryMap {
  return Object.fromEntries(rows.map((r) => [r.string_id, { stockStatus: r.stock_status, packageType: r.package_type, color: r.color ?? undefined }]))
}

/** Never removes a string: one without an inventory row keeps the stock value it came with. */
export function mergeInventoryIntoCatalog(catalogItems: StringItem[], inventory: InventoryMap): StringItem[] {
  return catalogItems.map((item) => {
    const entry = inventory[item.id]
    return entry ? { ...item, stock: entry.stockStatus, inventoryColor: entry.color } : item
  })
}
