// Turns catalog rows (content.json, table "strings") into the StringItem model the site and the
// recommendation engine use, and rejects anything invalid. Stock comes from inventoryService.ts.

import type { StringItem, StringCategory, StringTensionMeta, HybridStringMeta } from '../data/strings.js'
import type { StringRow } from '../types/content.js'

// Exported so services/catalogAdminService.ts (Phase 5's create/edit form
// validation) enforces exactly the same rules as this read-path validator —
// one source of truth for what counts as a valid catalog row.
export const VALID_CATEGORIES: readonly StringCategory[] = ['repulsion', 'control', 'durability']
export const RATING_MIN = 0
export const RATING_MAX = 11
/** Only http(s) accepted — rejects javascript:/data: schemes so a malformed row can never become a clickable script link. */
export const SAFE_URL_PATTERN = /^https?:\/\//i

/** Pictures stored with the site (public/string-images/, written by the admin image importer). */
export const LOCAL_IMAGE_PATTERN = /^string-images\/[a-z0-9-]+\/(front|back)-[0-9a-f]+\.(webp|jpg)$/

export function isImageAddress(v: unknown): v is string {
  return typeof v === 'string' && (SAFE_URL_PATTERN.test(v) || LOCAL_IMAGE_PATTERN.test(v))
}

/** The address the browser loads: local pictures sit under the site's base path. */
export function resolveImageUrl(address: string): string {
  return LOCAL_IMAGE_PATTERN.test(address) ? `${import.meta.env?.BASE_URL ?? '/'}${address}` : address
}

export function isFiniteNumber(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v)
}

export function inRange(v: number, min: number, max: number): boolean {
  return v >= min && v <= max
}

/** True if `v` has at most `maxDecimals` decimal places (e.g. 9.5 passes at maxDecimals=1, 9.55 does not) — rejects over-precise input rather than silently rounding it, so ratings keep one decimal place. */
export function hasDecimalPrecision(v: number, maxDecimals: number): boolean {
  return Math.round(v * 10 ** maxDecimals) / 10 ** maxDecimals === v
}

/** Validates one side (main/cross) of a hybrid string's sparse jsonb metadata. Display/admin detail only — never feeds the recommendation engine. */
function validateHybridSide(meta: unknown, side: 'main' | 'cross', id: string): { ok: true; value: HybridStringMeta | undefined } | { ok: false; reason: string } {
  if (meta == null) return { ok: true, value: undefined }
  if (typeof meta !== 'object') return { ok: false, reason: `${id}: ${side}_string_meta must be an object` }
  const m = meta as Record<string, unknown>

  if (m.gauge != null) {
    if (!isFiniteNumber(m.gauge) || m.gauge < 0) return { ok: false, reason: `${id}: ${side}_string_meta.gauge must be a non-negative number` }
  }
  for (const key of ['material', 'construction', 'coating', 'color'] as const) {
    if (m[key] != null && typeof m[key] !== 'string') {
      return { ok: false, reason: `${id}: ${side}_string_meta.${key} must be a string` }
    }
  }

  const value = {
    ...(m.gauge != null ? { gauge: m.gauge as number } : {}),
    ...(m.material != null ? { material: m.material as string } : {}),
    ...(m.construction != null ? { construction: m.construction as string } : {}),
    ...(m.coating != null ? { coating: m.coating as string } : {}),
    ...(m.color != null ? { color: m.color as string } : {}),
  }
  return { ok: true, value: Object.keys(value).length > 0 ? value : undefined }
}

export type CatalogRowValidation = { ok: true; item: StringItem } | { ok: false; reason: string }

/**
 * Maps + validates a single catalog row into the application's
 * StringItem model. Never throws — returns a typed failure instead. Numeric
 * fields are range-checked (not just type-checked) so a corrupt row (e.g. a
 * rating of 50) is rejected rather than silently reaching the recommendation
 * engine with a misleading value. Nullable columns map to StringItem's own
 * optional/nullable fields explicitly — a null is never turned into 0 or any
 * other default that could pass as a real rating.
 *
 * `stock` is intentionally NOT set from real data here: the catalog has no
 * stock field. Callers must merge inventory
 * afterward; the placeholder 'unavailable' here is only ever visible for a
 * catalog row with no matching inventory row at all, and is deliberately
 * the most conservative default (never overstates availability).
 */
export function mapCatalogRow(row: StringRow): CatalogRowValidation {
  const id = row.id?.trim()
  if (!id) return { ok: false, reason: 'empty or missing id' }

  const brand = row.brand?.trim()
  if (!brand) return { ok: false, reason: `${id}: empty or missing brand` }

  const name = row.name?.trim()
  if (!name) return { ok: false, reason: `${id}: empty or missing name` }

  if (!VALID_CATEGORIES.includes(row.category as StringCategory)) {
    return { ok: false, reason: `${id}: invalid category "${String(row.category)}"` }
  }
  const category = row.category as StringCategory

  for (const [field, value] of [
    ['repulsion', row.repulsion],
    ['durability', row.durability],
    ['hittingSound', row.hitting_sound],
    ['control', row.control],
  ] as const) {
    if (!isFiniteNumber(value) || !inRange(value, RATING_MIN, RATING_MAX)) {
      return { ok: false, reason: `${id}: ${field} rating "${String(value)}" is not a number within ${RATING_MIN}-${RATING_MAX}` }
    }
    if (!hasDecimalPrecision(value, 1)) {
      return { ok: false, reason: `${id}: ${field} rating "${String(value)}" has more than one decimal place` }
    }
  }

  let shockAbsorption: number | null = null
  if (row.shock_absorption != null) {
    if (!isFiniteNumber(row.shock_absorption) || !inRange(row.shock_absorption, RATING_MIN, RATING_MAX)) {
      return { ok: false, reason: `${id}: shockAbsorption "${String(row.shock_absorption)}" is not a number within ${RATING_MIN}-${RATING_MAX}` }
    }
    if (!hasDecimalPrecision(row.shock_absorption, 1)) {
      return { ok: false, reason: `${id}: shockAbsorption "${String(row.shock_absorption)}" has more than one decimal place` }
    }
    shockAbsorption = row.shock_absorption
  }

  let gauge: number | undefined
  if (row.gauge_mm != null) {
    if (!isFiniteNumber(row.gauge_mm) || row.gauge_mm < 0) {
      return { ok: false, reason: `${id}: gauge_mm "${String(row.gauge_mm)}" must be a non-negative number` }
    }
    gauge = row.gauge_mm
  }

  let stringCost: number | null = null
  if (row.string_cost_eur != null) {
    if (!isFiniteNumber(row.string_cost_eur) || row.string_cost_eur < 0) {
      return { ok: false, reason: `${id}: string_cost_eur "${String(row.string_cost_eur)}" must be a non-negative number` }
    }
    stringCost = row.string_cost_eur
  }

  let popularityRank: number | undefined
  if (row.popularity_rank != null) {
    if (!isFiniteNumber(row.popularity_rank) || !Number.isInteger(row.popularity_rank) || row.popularity_rank < 1) {
      return { ok: false, reason: `${id}: popularity_rank "${String(row.popularity_rank)}" must be a positive integer` }
    }
    popularityRank = row.popularity_rank
  }

  let colors: string[] | undefined
  if (row.colors != null) {
    if (!Array.isArray(row.colors) || row.colors.some((c) => typeof c !== 'string')) {
      return { ok: false, reason: `${id}: colors must be an array of strings` }
    }
    colors = row.colors.length > 0 ? row.colors : undefined
  }

  let productUrl: string | undefined
  if (row.product_url != null) {
    if (typeof row.product_url !== 'string' || row.product_url.trim() === '' || !SAFE_URL_PATTERN.test(row.product_url)) {
      return { ok: false, reason: `${id}: product_url must be a non-empty http(s) URL` }
    }
    productUrl = row.product_url
  }

  let imageUrl: string | undefined
  if (row.image_url != null) {
    if (!isImageAddress(row.image_url)) {
      return { ok: false, reason: `${id}: image_url must be an http(s) URL or a picture in string-images/` }
    }
    imageUrl = resolveImageUrl(row.image_url)
  }
  // The back image is optional and purely visual: an invalid value is ignored rather than dropping the whole string.
  const imageBackUrl = isImageAddress(row.image_back_url) ? resolveImageUrl(row.image_back_url) : undefined

  let tension: StringTensionMeta | undefined
  const meta = row.tension_meta
  if (meta != null && typeof meta !== 'object') {
    return { ok: false, reason: `${id}: tension_meta must be an object` }
  }
  if (gauge != null || meta != null) {
    const tensionAdjustment = meta?.tensionAdjustment
    const recommendedMin = meta?.recommendedMin
    const recommendedMax = meta?.recommendedMax
    const tensionNotes = meta?.tensionNotes

    if (tensionAdjustment != null && !isFiniteNumber(tensionAdjustment)) {
      return { ok: false, reason: `${id}: tension_meta.tensionAdjustment must be a number` }
    }
    if (recommendedMin != null && !isFiniteNumber(recommendedMin)) {
      return { ok: false, reason: `${id}: tension_meta.recommendedMin must be a number` }
    }
    if (recommendedMax != null && !isFiniteNumber(recommendedMax)) {
      return { ok: false, reason: `${id}: tension_meta.recommendedMax must be a number` }
    }
    if (recommendedMin != null && recommendedMax != null && recommendedMin > recommendedMax) {
      return { ok: false, reason: `${id}: tension_meta.recommendedMin (${recommendedMin}) exceeds recommendedMax (${recommendedMax})` }
    }
    if (tensionNotes != null && typeof tensionNotes !== 'string') {
      return { ok: false, reason: `${id}: tension_meta.tensionNotes must be a string` }
    }

    tension = {
      ...(gauge != null ? { gauge } : {}),
      ...(tensionAdjustment != null ? { tensionAdjustment } : {}),
      ...(recommendedMin != null ? { recommendedMin } : {}),
      ...(recommendedMax != null ? { recommendedMax } : {}),
      ...(tensionNotes != null ? { tensionNotes } : {}),
    }
  }

  const notes = row.description != null && row.description.trim() !== '' ? row.description : undefined

  const mainStringResult = validateHybridSide(row.main_string_meta, 'main', id)
  if (!mainStringResult.ok) return mainStringResult
  const crossStringResult = validateHybridSide(row.cross_string_meta, 'cross', id)
  if (!crossStringResult.ok) return crossStringResult

  const item: StringItem = {
    id,
    brand,
    name,
    category,
    repulsion: row.repulsion,
    durability: row.durability,
    hittingSound: row.hitting_sound,
    shockAbsorption,
    control: row.control,
    // Placeholder only — overwritten by the inventory merge step for every
    // string that has an inventory row. See the doc comment above.
    stock: 'unavailable',
    stringCost,
    ...(colors ? { colors } : {}),
    ...(notes ? { notes } : {}),
    ...(tension ? { tension } : {}),
    ...(popularityRank != null ? { popularityRank } : {}),
    ...(productUrl ? { productUrl } : {}),
    ...(imageUrl ? { imageUrl } : {}),
    ...(imageBackUrl ? { imageBackUrl } : {}),
    ...(row.is_hybrid ? { isHybrid: true } : {}),
    ...(mainStringResult.value ? { mainString: mainStringResult.value } : {}),
    ...(crossStringResult.value ? { crossString: crossStringResult.value } : {}),
  }

  return { ok: true, item }
}

/** Pure, independently testable: which ids appear more than once in a row set (kept in first-seen order). */
export function detectDuplicateIds(rows: { id: string }[]): string[] {
  const seen = new Set<string>()
  const duplicates: string[] = []
  for (const row of rows) {
    if (seen.has(row.id)) {
      if (!duplicates.includes(row.id)) duplicates.push(row.id)
    } else {
      seen.add(row.id)
    }
  }
  return duplicates
}

/** All valid rows as StringItem[], in file order (that is the display order), plus what was wrong with the rest. */
export function mapCatalogRows(rows: StringRow[]): { items: StringItem[]; problems: string[] } {
  const problems = detectDuplicateIds(rows).map((id) => `duplicate id "${id}"`)
  const items: StringItem[] = []
  const seen = new Set<string>()
  for (const row of rows) {
    if (seen.has(row.id)) continue
    seen.add(row.id)
    const result = mapCatalogRow(row)
    if (result.ok) items.push(result.item)
    else problems.push(result.reason)
  }
  return { items, problems }
}
