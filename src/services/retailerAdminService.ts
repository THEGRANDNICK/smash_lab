// Shop editing in the admin area (name, logo, website, country, active). Reads and saves through
// lib/githubStore.ts. Which strings a shop sells is retailerListingAdminService.ts.
// A shop that still has listings can't be deleted, only deactivated.

import { changeContent, readContent } from '../lib/githubStore.js'
import type { RetailerInsert, RetailerRow, RetailerUpdate } from '../types/content.js'
import { attempt, type AdminResult } from './adminResult.js'
import { SAFE_URL_PATTERN } from './catalogService.js'

export type { AdminResult }

/** One retailer entity in the admin list, with its listing count attached (needed both for display and for the "can this be deleted?" check). */
export interface AdminRetailerRow {
  id: number
  name: string
  logoUrl: string | null
  websiteUrl: string | null
  country: string | null
  active: boolean
  listingCount: number
  updatedAt: string
}

function fromRow(row: RetailerRow, listingCount: number): AdminRetailerRow {
  return {
    id: row.id,
    name: row.name,
    logoUrl: row.logo_url,
    websiteUrl: row.website_url,
    country: row.country,
    active: row.active,
    listingCount,
    updatedAt: row.updated_at,
  }
}

/** Every shop with its number of listings, sorted by name. */
export function fetchAdminRetailers(): Promise<AdminResult<AdminRetailerRow[]>> {
  return attempt(async () => {
    const content = await readContent()
    return content.retailers.map((r) => fromRow(r, content.retailer_prices.filter((p) => p.retailer_id === r.id).length)).sort((a, b) => a.name.localeCompare(b.name))
  })
}

// ---------------------------------------------------------------------------
// Form input + validation
// ---------------------------------------------------------------------------

export interface RetailerFormInput {
  name: string
  logoUrl: string
  websiteUrl: string
  country: string
  active: boolean
}

export function emptyRetailerFormInput(): RetailerFormInput {
  return { name: '', logoUrl: '', websiteUrl: '', country: '', active: true }
}

export function retailerFormInputFromRow(row: AdminRetailerRow): RetailerFormInput {
  return {
    name: row.name,
    logoUrl: row.logoUrl ?? '',
    websiteUrl: row.websiteUrl ?? '',
    country: row.country ?? '',
    active: row.active,
  }
}

export interface RetailerFormErrors {
  name?: string
  logoUrl?: string
  websiteUrl?: string
  country?: string
}

export interface RetailerValidationContext {
  /** Every OTHER existing retailer (the one being edited, if any, excluded) — used for the case-insensitive duplicate-name check. */
  otherRetailers: AdminRetailerRow[]
}

export type ValidatedRetailerPayload = { insert?: RetailerInsert; update: RetailerUpdate }
export type RetailerValidationResult = { ok: true; payload: ValidatedRetailerPayload } | { ok: false; errors: RetailerFormErrors }

function parseNullableUrl(raw: string, label: string): { ok: true; value: string | null } | { ok: false; error: string } {
  const trimmed = raw.trim()
  if (trimmed === '') return { ok: true, value: null }
  if (!SAFE_URL_PATTERN.test(trimmed)) return { ok: false, error: `${label} must be a valid http(s) URL.` }
  return { ok: true, value: trimmed }
}

const COUNTRY_PATTERN = /^[A-Z]{2}$/

function parseCountry(raw: string): { ok: true; value: string | null } | { ok: false; error: string } {
  const trimmed = raw.trim().toUpperCase()
  if (trimmed === '') return { ok: true, value: null }
  if (!COUNTRY_PATTERN.test(trimmed)) return { ok: false, error: 'Country must be a 2-letter code (e.g. "DE", "IE").' }
  return { ok: true, value: trimmed }
}

/** Extracts `.value` from a parse result already known to be `ok: true`. */
function value<T>(result: { ok: true; value: T } | { ok: false; error: string }): T {
  if (!result.ok) throw new Error('unreachable: value() called after a failed parse result')
  return result.value
}

export function validateRetailerInput(input: RetailerFormInput, context: RetailerValidationContext, editingId?: number): RetailerValidationResult {
  const errors: RetailerFormErrors = {}

  const name = input.name.trim()
  if (name === '') errors.name = 'Name is required.'

  const logoResult = parseNullableUrl(input.logoUrl, 'Logo URL')
  if (!logoResult.ok) errors.logoUrl = logoResult.error

  const websiteResult = parseNullableUrl(input.websiteUrl, 'Website URL')
  if (!websiteResult.ok) errors.websiteUrl = websiteResult.error

  const countryResult = parseCountry(input.country)
  if (!countryResult.ok) errors.country = countryResult.error

  if (Object.keys(errors).length > 0) return { ok: false, errors }

  const others = context.otherRetailers.filter((r) => r.id !== editingId)
  const isDuplicate = others.some((r) => r.name.trim().toLowerCase() === name.toLowerCase())
  if (isDuplicate) {
    return { ok: false, errors: { name: 'A retailer with this name already exists.' } }
  }

  const shared: RetailerUpdate = {
    name,
    logo_url: value(logoResult),
    website_url: value(websiteResult),
    country: value(countryResult),
    active: input.active,
  }

  return { ok: true, payload: { insert: { ...shared, name } as RetailerInsert, update: shared } }
}

// ---------------------------------------------------------------------------
// Writes
// ---------------------------------------------------------------------------

export function createRetailer(insert: RetailerInsert): Promise<AdminResult<AdminRetailerRow>> {
  return attempt(() =>
    changeContent(`Add shop: ${insert.name}`, (content) => {
      const row: RetailerRow = {
        logo_url: null,
        website_url: null,
        country: null,
        active: true,
        ...insert,
        id: nextId(content.retailers),
        updated_at: new Date().toISOString(),
      }
      content.retailers.push(row)
      return fromRow(row, 0)
    }),
  )
}

/** Also used for deactivate/reactivate: both only change `active`. */
export function updateRetailer(id: number, update: RetailerUpdate, listingCount: number): Promise<AdminResult<AdminRetailerRow>> {
  return attempt(() =>
    changeContent(`Edit shop: ${update.name ?? id}`, (content) => {
      const row = content.retailers.find((r) => r.id === id)
      if (!row) throw new Error('This shop no longer exists.')
      Object.assign(row, update, { updated_at: new Date().toISOString() })
      return fromRow(row, listingCount)
    }),
  )
}

export function deleteRetailer(id: number, listingCount: number): Promise<AdminResult<void>> {
  return attempt(async () => {
    if (listingCount > 0) throw new Error(inUse(listingCount))
    await changeContent(`Delete shop: ${id}`, (content) => {
      const current = content.retailer_prices.filter((p) => p.retailer_id === id).length
      if (current > 0) throw new Error(inUse(current))
      content.retailers = content.retailers.filter((r) => r.id !== id)
    })
  })
}

function inUse(count: number): string {
  return `This retailer has ${count} listing${count === 1 ? '' : 's'} — delete or reassign ${count === 1 ? 'it' : 'them'} first, or deactivate this retailer instead of deleting it.`
}

export function nextId(rows: { id: number }[]): number {
  return Math.max(0, ...rows.map((r) => r.id)) + 1
}
