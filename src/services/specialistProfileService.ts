// Hands-on ratings per string (content.json, table "specialist_profiles"): checked and turned into
// the shape the site uses. Sparse on purpose: a string without a row has no ratings, and nothing
// stands in for them. Deleting a row really removes the ratings from the site.

import type { StringSpecialistProfile, SpecialistFeel, ExperienceSource, Confidence, SpecialistDimensionKey } from '../data/stringSpecialistProfiles.js'
import { applyMapPlacement, isValidPlacement } from '../logic/mapPlacement.js'
import type { SpecialistProfileRow } from '../types/content.js'

const VALID_FEEL: readonly SpecialistFeel[] = ['hard', 'medium', 'soft']
const VALID_EXPERIENCE_SOURCE: readonly ExperienceSource[] = ['personal', 'club', 'stringing-observation', 'manufacturer', 'community', 'mixed']
const VALID_CONFIDENCE: readonly Confidence[] = ['very-high', 'high', 'medium', 'low', 'unknown']
const DIMENSION_KEYS: readonly SpecialistDimensionKey[] = [
  'hardHitterFit',
  'easyPower',
  'attackSmash',
  'fastDoubles',
  'flatDriveGame',
  'controlPrecision',
  'shuttleGripHold',
  'netTechnical',
  'comfort',
  'directness',
  'softness',
  'tensionRetention',
  'normalWearDurability',
  'mishitTolerance',
  'beginnerFriendliness',
  'value',
  'allRoundSuitability',
]
/** Dimensions are documented (see data/stringSpecialistProfiles.ts) as "scored 1–5". */
const DIMENSION_MIN = 1
const DIMENSION_MAX = 5

export type SpecialistRowValidation = { ok: true; stringId: string; profile: StringSpecialistProfile } | { ok: false; reason: string }

/** Maps + validates a single public.specialist_profiles row. Never throws. Sparse dimension/tag/text fields stay sparse — nothing is defaulted to a misleading value. */
export function mapSpecialistProfileRow(row: SpecialistProfileRow): SpecialistRowValidation {
  const stringId = row.string_id?.trim()
  if (!stringId) return { ok: false, reason: 'empty or missing string_id' }

  if (!VALID_EXPERIENCE_SOURCE.includes(row.experience_source)) {
    return { ok: false, reason: `${stringId}: invalid experience_source "${String(row.experience_source)}"` }
  }
  if (!VALID_CONFIDENCE.includes(row.confidence)) {
    return { ok: false, reason: `${stringId}: invalid confidence "${String(row.confidence)}"` }
  }
  if (row.feel != null && !VALID_FEEL.includes(row.feel)) {
    return { ok: false, reason: `${stringId}: invalid feel "${String(row.feel)}"` }
  }

  const dims = row.dimensions ?? {}
  if (typeof dims !== 'object') return { ok: false, reason: `${stringId}: dimensions must be an object` }
  for (const key of DIMENSION_KEYS) {
    const v = dims[key]
    if (v == null) continue
    if (typeof v !== 'number' || !Number.isFinite(v) || v < DIMENSION_MIN || v > DIMENSION_MAX) {
      return { ok: false, reason: `${stringId}: dimensions.${key} must be a number between ${DIMENSION_MIN} and ${DIMENSION_MAX}` }
    }
  }

  const dimensionConfidence = row.dimension_confidence ?? undefined
  if (dimensionConfidence != null) {
    if (typeof dimensionConfidence !== 'object') return { ok: false, reason: `${stringId}: dimension_confidence must be an object` }
    for (const [key, value] of Object.entries(dimensionConfidence)) {
      if (value != null && !VALID_CONFIDENCE.includes(value)) {
        return { ok: false, reason: `${stringId}: dimension_confidence.${key} has an invalid confidence value "${String(value)}"` }
      }
    }
  }

  let personalTensionKg: { min: number; max: number } | undefined
  if (row.personal_tension_min_kg != null || row.personal_tension_max_kg != null) {
    const min = row.personal_tension_min_kg
    const max = row.personal_tension_max_kg
    if (min == null || max == null) {
      return { ok: false, reason: `${stringId}: personal_tension_min_kg and personal_tension_max_kg must both be set together` }
    }
    if (typeof min !== 'number' || typeof max !== 'number' || !Number.isFinite(min) || !Number.isFinite(max)) {
      return { ok: false, reason: `${stringId}: personal tension range must be numbers` }
    }
    if (min > max) return { ok: false, reason: `${stringId}: personal_tension_min_kg (${min}) exceeds personal_tension_max_kg (${max})` }
    personalTensionKg = { min, max }
  }

  for (const [field, value] of [
    ['strengths', row.strengths],
    ['weaknesses', row.weaknesses],
    ['specialist_tags', row.specialist_tags],
  ] as const) {
    if (value != null && (!Array.isArray(value) || value.some((v) => typeof v !== 'string'))) {
      return { ok: false, reason: `${stringId}: ${field} must be an array of strings` }
    }
  }

  if (row.subjective_notes != null && typeof row.subjective_notes !== 'string') {
    return { ok: false, reason: `${stringId}: subjective_notes must be a string` }
  }
  if (row.reviewer != null && typeof row.reviewer !== 'string') {
    return { ok: false, reason: `${stringId}: reviewer must be a string` }
  }

  const mapPlacement = row.map_placement ?? undefined
  if (mapPlacement != null && !isValidPlacement(mapPlacement)) {
    return { ok: false, reason: `${stringId}: map_placement is invalid` }
  }

  const profile: StringSpecialistProfile = {
    experienceSource: row.experience_source,
    confidence: row.confidence,
    dimensions: dims,
    ...(row.feel != null ? { feel: row.feel } : {}),
    ...(personalTensionKg ? { personalTensionKg } : {}),
    ...(dimensionConfidence ? { dimensionConfidence } : {}),
    ...(row.strengths && row.strengths.length > 0 ? { strengths: row.strengths } : {}),
    ...(row.weaknesses && row.weaknesses.length > 0 ? { weaknesses: row.weaknesses } : {}),
    ...(row.specialist_tags && row.specialist_tags.length > 0 ? { specialistTags: row.specialist_tags } : {}),
    ...(row.subjective_notes ? { subjectiveNotes: row.subjective_notes } : {}),
    ...(row.reviewer ? { reviewer: row.reviewer } : {}),
    ...(mapPlacement ? { mapPlacement } : {}),
  }

  // Fill any blank dimension from the map placement (hand-typed values always win).
  return { ok: true, stringId, profile: applyMapPlacement(profile) }
}

export function mapSpecialistProfiles(rows: SpecialistProfileRow[]): Record<string, StringSpecialistProfile> {
  const profiles: Record<string, StringSpecialistProfile> = {}
  for (const row of rows) {
    const result = mapSpecialistProfileRow(row)
    if (result.ok) profiles[result.stringId] = result.profile
  }
  return profiles
}
