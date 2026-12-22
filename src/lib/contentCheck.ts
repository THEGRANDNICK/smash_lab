// Everything the database used to guarantee: valid rows, unique ids, no rows pointing nowhere.
// Runs before every save in the admin area and as a test, so broken data never goes live.
import type { Content } from '../types/content.js'
import { mapCatalogRows } from '../services/catalogService.js'
import { PACKAGE_TYPE_OPTIONS, STOCK_STATUS_OPTIONS } from '../services/inventoryService.js'
import { mapSpecialistProfileRow } from '../services/specialistProfileService.js'
import { mapRetailerRow, type Retailer } from '../services/retailerService.js'
import { mapRetailerPriceRow } from '../services/retailerPriceService.js'

/** Every problem in plain words; empty when the data is fine. */
export function checkContent(content: Content): string[] {
  const problems = [...mapCatalogRows(content.strings).problems]
  const stringIds = new Set(content.strings.map((s) => s.id))

  const unique = (table: string, keys: (string | number)[]) => {
    const seen = new Set<string | number>()
    for (const key of keys) {
      if (seen.has(key)) problems.push(`${table}: "${key}" appears twice`)
      seen.add(key)
    }
  }
  const knownString = (table: string, id: string) => {
    if (!stringIds.has(id)) problems.push(`${table}: "${id}" is not in the catalog`)
  }

  unique('inventory', content.inventory.map((r) => r.string_id))
  for (const row of content.inventory) {
    knownString('inventory', row.string_id)
    if (!STOCK_STATUS_OPTIONS.includes(row.stock_status)) problems.push(`inventory: ${row.string_id} has an unknown stock status "${row.stock_status}"`)
    if (!PACKAGE_TYPE_OPTIONS.includes(row.package_type)) problems.push(`inventory: ${row.string_id} has an unknown package type "${row.package_type}"`)
  }

  unique('specialist_profiles', content.specialist_profiles.map((r) => r.string_id))
  for (const row of content.specialist_profiles) {
    knownString('specialist_profiles', row.string_id)
    const result = mapSpecialistProfileRow(row)
    if (!result.ok) problems.push(`specialist_profiles: ${result.reason}`)
  }

  unique('retailers', content.retailers.map((r) => r.id))
  unique('retailers', content.retailers.map((r) => r.name.trim().toLowerCase()))
  const retailers = new Map<number, Retailer>()
  for (const row of content.retailers) {
    const result = mapRetailerRow(row)
    if (result.ok) retailers.set(row.id, result.retailer)
    else problems.push(`retailers: ${result.reason}`)
  }

  unique('retailer_prices', content.retailer_prices.map((r) => r.id))
  for (const row of content.retailer_prices) {
    knownString('retailer_prices', row.string_id)
    const result = mapRetailerPriceRow(row, retailers.get(row.retailer_id))
    if (!result.ok) problems.push(`retailer_prices: ${result.reason}`)
  }
  return problems
}
