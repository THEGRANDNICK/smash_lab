// Shops (content.json, table "retailers"): checked and turned into the shape the site uses.
// Display only, never passed to the recommendation engine.

import type { RetailerRow } from '../types/content.js'
import { SAFE_URL_PATTERN } from './catalogService.js'

export interface Retailer {
  id: number
  name: string
  logoUrl: string | null
  websiteUrl: string | null
  country: string | null
  active: boolean
  updatedAt: string
}

/** ISO 3166-1 alpha-2, e.g. DE. */
const COUNTRY_PATTERN = /^[A-Z]{2}$/

export type RetailerRowValidation = { ok: true; retailer: Retailer } | { ok: false; reason: string }

/** Maps + validates a single retailer row. Never throws. */
export function mapRetailerRow(row: RetailerRow): RetailerRowValidation {
  const name = row.name?.trim()
  if (!name) return { ok: false, reason: `retailer id ${row.id}: empty or missing name` }
  if (row.logo_url != null && !SAFE_URL_PATTERN.test(row.logo_url)) return { ok: false, reason: `${name}: logo_url must be a valid http(s) URL` }
  if (row.website_url != null && !SAFE_URL_PATTERN.test(row.website_url)) return { ok: false, reason: `${name}: website_url must be a valid http(s) URL` }
  if (row.country != null && !COUNTRY_PATTERN.test(row.country)) return { ok: false, reason: `${name}: country must be a 2-letter code (e.g. "DE")` }

  return {
    ok: true,
    retailer: {
      id: row.id,
      name,
      logoUrl: row.logo_url,
      websiteUrl: row.website_url,
      country: row.country,
      active: row.active,
      updatedAt: row.updated_at,
    },
  }
}

/** Case-insensitive name collisions among already-valid retailers — the database's own unique index on lower(name) should make this structurally impossible, but checked anyway (mirrors retailerPriceService.ts's findDuplicateCandidates) as a defensive debug-page signal rather than an assumption. */
export function findDuplicateRetailerNameCandidates(retailersById: Record<number, Retailer>): string[] {
  const byLowerName = new Map<string, Retailer[]>()
  for (const retailer of Object.values(retailersById)) {
    const key = retailer.name.toLowerCase()
    const group = byLowerName.get(key)
    if (group) group.push(retailer)
    else byLowerName.set(key, [retailer])
  }
  const candidates: string[] = []
  for (const group of byLowerName.values()) {
    if (group.length > 1) candidates.push(`${group[0].name} (${group.length} retailers)`)
  }
  return candidates
}
