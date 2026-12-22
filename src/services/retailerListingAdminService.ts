// Shop listings in the admin area: one row per shop selling one string in one package.
// Reads and saves through lib/githubStore.ts. A listing always points at an existing shop.

import { changeContent, readContent } from '../lib/githubStore.js'
import type { Content, RetailerAvailabilityStatus, RetailerCurrency, RetailerPackageType, RetailerPriceInsert, RetailerPriceRow, RetailerPriceUpdate } from '../types/content.js'
import { attempt, type AdminResult } from './adminResult.js'
import { nextId } from './retailerAdminService.js'
import { isFiniteNumber, hasDecimalPrecision } from './catalogService.js'
import { parseNullableUrl, value } from './catalogAdminService.js'
import { RETAILER_CURRENCIES, RETAILER_AVAILABILITY_STATUSES, RETAILER_PACKAGE_TYPES } from './retailerPriceService.js'
import { normalizeDecimalInput } from '../logic/decimalInput.js'

export type { AdminResult }

export const CURRENCY_OPTIONS: RetailerCurrency[] = [...RETAILER_CURRENCIES]
export const AVAILABILITY_OPTIONS: RetailerAvailabilityStatus[] = [...RETAILER_AVAILABILITY_STATUSES]
export const PACKAGE_TYPE_OPTIONS: RetailerPackageType[] = [...RETAILER_PACKAGE_TYPES]

/** A retailer entity as seen from the listing picker — just enough to render and validate the select, not the full admin retailer-entity shape. */
export interface RetailerOption {
  id: number
  name: string
  active: boolean
}

/** One retailer listing row in the admin list, with catalog + retailer identity attached for display/search. */
export interface AdminRetailerListingRow {
  id: number
  stringId: string
  brand: string
  name: string
  retailerId: number
  retailerName: string
  retailerLogoUrl: string | null
  retailerActive: boolean
  productUrl: string | null
  price: number | null
  currency: RetailerCurrency
  availabilityStatus: RetailerAvailabilityStatus
  packageType: RetailerPackageType
  packageLengthM: number | null
  isPreferred: boolean
  notes: string | null
  lastCheckedAt: string | null
  updatedAt: string
}

function fromRow(
  row: RetailerPriceRow,
  catalogRow: { brand: string; name: string },
  retailer: { name: string; logo_url: string | null; active: boolean },
): AdminRetailerListingRow {
  return {
    id: row.id,
    stringId: row.string_id,
    brand: catalogRow.brand,
    name: catalogRow.name,
    retailerId: row.retailer_id,
    retailerName: retailer.name,
    retailerLogoUrl: retailer.logo_url,
    retailerActive: retailer.active,
    productUrl: row.product_url,
    price: row.price,
    currency: row.currency,
    availabilityStatus: row.availability_status,
    packageType: row.package_type,
    packageLengthM: row.package_length_m,
    isPreferred: row.is_preferred,
    notes: row.notes,
    lastCheckedAt: row.last_checked_at,
    updatedAt: row.updated_at,
  }
}

/** Every listing with its string and shop, plus all strings and shops (inactive ones too) for the form's pickers. */
export function fetchAdminRetailerListings(): Promise<
  AdminResult<{ rows: AdminRetailerListingRow[]; catalog: { id: string; brand: string; name: string }[]; retailers: RetailerOption[] }>
> {
  return attempt(async () => {
    const content = await readContent()
    return {
      rows: content.retailer_prices
        .map((row) => joined(content, row))
        .sort((a, b) => a.brand.localeCompare(b.brand) || a.name.localeCompare(b.name) || a.retailerName.localeCompare(b.retailerName)),
      catalog: content.strings.map(({ id, brand, name }) => ({ id, brand, name })),
      retailers: content.retailers.map(({ id, name, active }) => ({ id, name, active })).sort((a, b) => a.name.localeCompare(b.name)),
    }
  })
}

function joined(content: Content, row: RetailerPriceRow): AdminRetailerListingRow {
  const string = content.strings.find((s) => s.id === row.string_id)
  const retailer = content.retailers.find((r) => r.id === row.retailer_id)
  if (!string || !retailer) throw new Error(`Listing ${row.id} points at a string or shop that doesn't exist.`)
  return fromRow(row, string, retailer)
}

// ---------------------------------------------------------------------------
// Form input + validation
// ---------------------------------------------------------------------------

export interface RetailerListingFormInput {
  stringId: string
  /** The retailer's id as a string (select value), or '' if none chosen. */
  retailerId: string
  productUrl: string
  price: string
  currency: string
  availabilityStatus: string
  packageType: string
  packageLengthM: string
  isPreferred: boolean
  notes: string
  /** yyyy-mm-dd, or blank for "not recorded". */
  lastCheckedAt: string
}

export function emptyRetailerListingFormInput(stringId = ''): RetailerListingFormInput {
  return {
    stringId,
    retailerId: '',
    productUrl: '',
    price: '',
    currency: 'EUR',
    availabilityStatus: 'unknown',
    packageType: 'set',
    packageLengthM: '',
    isPreferred: false,
    notes: '',
    lastCheckedAt: '',
  }
}

export function retailerListingFormInputFromRow(row: AdminRetailerListingRow): RetailerListingFormInput {
  return {
    stringId: row.stringId,
    retailerId: String(row.retailerId),
    productUrl: row.productUrl ?? '',
    price: row.price != null ? String(row.price) : '',
    currency: row.currency,
    availabilityStatus: row.availabilityStatus,
    packageType: row.packageType,
    packageLengthM: row.packageLengthM != null ? String(row.packageLengthM) : '',
    isPreferred: row.isPreferred,
    notes: row.notes ?? '',
    lastCheckedAt: row.lastCheckedAt ? row.lastCheckedAt.slice(0, 10) : '',
  }
}

export interface RetailerListingFormErrors {
  stringId?: string
  retailerId?: string
  productUrl?: string
  price?: string
  currency?: string
  availabilityStatus?: string
  packageType?: string
  packageLengthM?: string
  lastCheckedAt?: string
}

export interface RetailerListingValidationContext {
  /** Every real catalog string id — a listing must point at one of these. */
  validStringIds: ReadonlySet<string>
  /** Every retailer known to the admin (active or not) — a listing must point at one of these. */
  retailers: RetailerOption[]
  /** Every OTHER existing listing (the one being edited, if any, excluded) — used for duplicate and preferred-conflict checks. */
  otherRows: AdminRetailerListingRow[]
  /** When editing, the listing's retailer_id BEFORE this edit — lets an already-inactive-retailer listing be saved unchanged without re-selecting a different (active) retailer. */
  originalRetailerId?: number
}

export interface ValidatedRetailerListingPayload {
  insert?: RetailerPriceInsert
  update: RetailerPriceUpdate
}

export type RetailerListingValidationResult =
  | { ok: true; payload: ValidatedRetailerListingPayload; warnings: string[] }
  | { ok: false; errors: RetailerListingFormErrors }

/** A "," decimal separator (common on mobile keyboards) is normalized to "." before parsing — see logic/decimalInput.ts. */
function parseNonNegativePrice(raw: string): { ok: true; value: number | null } | { ok: false; error: string } {
  const trimmed = raw.trim()
  if (trimmed === '') return { ok: true, value: null }
  const num = Number(normalizeDecimalInput(trimmed))
  if (!isFiniteNumber(num)) return { ok: false, error: 'Price must be a number.' }
  if (num < 0) return { ok: false, error: 'Price cannot be negative.' }
  if (!hasDecimalPrecision(num, 2)) return { ok: false, error: 'Price allows at most 2 decimal places (e.g. 12.99).' }
  return { ok: true, value: num }
}

function parsePositiveLength(raw: string): { ok: true; value: number | null } | { ok: false; error: string } {
  const trimmed = raw.trim()
  if (trimmed === '') return { ok: true, value: null }
  const num = Number(normalizeDecimalInput(trimmed))
  if (!isFiniteNumber(num)) return { ok: false, error: 'Package length must be a number.' }
  if (num <= 0) return { ok: false, error: 'Package length must be greater than 0.' }
  return { ok: true, value: num }
}

function parseLastCheckedAt(raw: string): { ok: true; value: string | null } | { ok: false; error: string } {
  const trimmed = raw.trim()
  if (trimmed === '') return { ok: true, value: null }
  const date = new Date(trimmed)
  if (Number.isNaN(date.getTime())) return { ok: false, error: 'Last-checked date is not valid.' }
  return { ok: true, value: date.toISOString() }
}

/** The natural-key duplicate rule this feature enforces (mirrors the database's own unique index, so a mistake is caught with a friendly message instead of a raw constraint-violation error): the same string + retailer + package type + package length is one listing. Package type and length are compared exactly, since those genuinely distinguish separate listings (a set vs. a reel, or two different reel lengths, from the same retailer are legitimate, distinct rows). */
function duplicateKey(stringId: string, retailerId: number, packageType: string, packageLengthM: number | null): string {
  return `${stringId}|${retailerId}|${packageType}|${packageLengthM ?? 'null'}`
}

export function validateRetailerListingInput(
  input: RetailerListingFormInput,
  context: RetailerListingValidationContext,
  editingId?: number,
): RetailerListingValidationResult {
  const errors: RetailerListingFormErrors = {}

  const stringId = input.stringId.trim()
  if (stringId === '') errors.stringId = 'Choose a string.'
  else if (!context.validStringIds.has(stringId)) errors.stringId = 'That string id no longer exists in the catalog.'

  const retailerIdTrimmed = input.retailerId.trim()
  const retailerId = retailerIdTrimmed === '' ? null : Number(retailerIdTrimmed)
  const retailer = retailerId != null ? context.retailers.find((r) => r.id === retailerId) : undefined
  if (retailerIdTrimmed === '' || retailerId == null || !Number.isFinite(retailerId)) {
    errors.retailerId = 'Choose a retailer.'
  } else if (!retailer) {
    errors.retailerId = 'That retailer no longer exists.'
  } else if (!retailer.active && retailerId !== context.originalRetailerId) {
    errors.retailerId = 'That retailer is inactive — reactivate it first, or choose a different retailer.'
  }

  if (!CURRENCY_OPTIONS.includes(input.currency as RetailerCurrency)) errors.currency = 'Choose a valid currency.'
  if (!AVAILABILITY_OPTIONS.includes(input.availabilityStatus as RetailerAvailabilityStatus)) errors.availabilityStatus = 'Choose a valid availability.'
  if (!PACKAGE_TYPE_OPTIONS.includes(input.packageType as RetailerPackageType)) errors.packageType = 'Choose a valid package type.'

  const urlResult = parseNullableUrl(input.productUrl, 'Product URL')
  if (!urlResult.ok) errors.productUrl = urlResult.error

  const priceResult = parseNonNegativePrice(input.price)
  if (!priceResult.ok) errors.price = priceResult.error

  const lengthResult = parsePositiveLength(input.packageLengthM)
  if (!lengthResult.ok) errors.packageLengthM = lengthResult.error

  const lastCheckedResult = parseLastCheckedAt(input.lastCheckedAt)
  if (!lastCheckedResult.ok) errors.lastCheckedAt = lastCheckedResult.error

  if (Object.keys(errors).length > 0) return { ok: false, errors }

  const packageLengthM = value(lengthResult)
  const resolvedRetailerId = retailerId as number

  // Duplicate check only makes sense once the fields it's keyed on are themselves valid.
  const others = context.otherRows.filter((r) => r.id !== editingId)
  const candidateKey = duplicateKey(stringId, resolvedRetailerId, input.packageType, packageLengthM)
  const isDuplicate = others.some((r) => duplicateKey(r.stringId, r.retailerId, r.packageType, r.packageLengthM) === candidateKey)
  if (isDuplicate) {
    return {
      ok: false,
      errors: { retailerId: 'This retailer already has a listing for this string with the same package type and length.' },
    }
  }

  const warnings: string[] = []
  if (input.isPreferred) {
    const otherPreferred = others.some((r) => r.stringId === stringId && r.isPreferred)
    if (otherPreferred) warnings.push('Another listing for this string is already marked preferred — saving this one as preferred too will create a conflict shown on the debug page.')
  }

  const shared: RetailerPriceUpdate = {
    string_id: stringId,
    retailer_id: resolvedRetailerId,
    product_url: value(urlResult),
    price: value(priceResult),
    currency: input.currency as RetailerCurrency,
    availability_status: input.availabilityStatus as RetailerAvailabilityStatus,
    package_type: input.packageType as RetailerPackageType,
    package_length_m: packageLengthM,
    is_preferred: input.isPreferred,
    notes: input.notes.trim() === '' ? null : input.notes.trim(),
    last_checked_at: value(lastCheckedResult),
  }

  return {
    ok: true,
    payload: { insert: { ...shared, string_id: stringId, retailer_id: resolvedRetailerId } as RetailerPriceInsert, update: shared },
    warnings,
  }
}

// ---------------------------------------------------------------------------
// Writes
// ---------------------------------------------------------------------------

export function createRetailerListing(insert: RetailerPriceInsert): Promise<AdminResult<AdminRetailerListingRow>> {
  return attempt(() =>
    changeContent(`Add shop price: ${insert.string_id}`, (content) => {
      const row: RetailerPriceRow = {
        product_url: null,
        price: null,
        currency: 'EUR',
        availability_status: 'unknown',
        package_type: 'set',
        package_length_m: null,
        is_preferred: false,
        notes: null,
        last_checked_at: null,
        ...insert,
        id: nextId(content.retailer_prices),
        updated_at: new Date().toISOString(),
      }
      content.retailer_prices.push(row)
      return joined(content, row)
    }),
  )
}

export function updateRetailerListing(id: number, update: RetailerPriceUpdate): Promise<AdminResult<AdminRetailerListingRow>> {
  return attempt(() =>
    changeContent(`Edit shop price: ${id}`, (content) => {
      const row = content.retailer_prices.find((r) => r.id === id)
      if (!row) throw new Error('This listing no longer exists.')
      Object.assign(row, update, { updated_at: new Date().toISOString() })
      return joined(content, row)
    }),
  )
}

/** Deletes only this one listing, never the string or the shop. */
export function deleteRetailerListing(id: number): Promise<AdminResult<void>> {
  return attempt(() =>
    changeContent(`Delete shop price: ${id}`, (content) => {
      content.retailer_prices = content.retailer_prices.filter((r) => r.id !== id)
    }),
  )
}
