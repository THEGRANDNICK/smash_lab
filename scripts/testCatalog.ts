// Automated tests for Phase 4's catalog-loading architecture. Plain
// assertions via node:assert/strict, run directly with tsx — matching this
// project's existing script style (no test framework dependency added).
//
// Run: npm run test:catalog
//
// No network calls. They verify:
//   1. Catalog row -> StringItem mapping is lossless for real catalog data
//   2. Invalid rows are rejected with a clear reason, not silently accepted
//   3. Duplicate ids are detected
//   4. The table keeps its file order and reports what is wrong
//   5. Inventory merge behavior (present/missing entries, no mutation of input)
//   6. Recommendation + tension outputs are IDENTICAL whether the pool comes
//      from strings.ts directly or from mapping synthetic rows built from
//      the exact same data — the actual regression guarantee this phase requires

import assert from 'node:assert/strict'
import type { StringItem } from '../src/data/strings.js'
import { strings as localCatalog } from './fixtures/catalog.js'
import type { SpecialistProfileRow, StringRow } from '../src/types/content.js'
import { mapCatalogRow, detectDuplicateIds, mapCatalogRows } from '../src/services/catalogService.js'
import { mergeInventoryIntoCatalog, type InventoryMap } from '../src/services/inventoryService.js'
import { recommendStrings } from '../src/logic/recommendationEngine.js'
import { recommendTension } from '../src/logic/tensionRecommendation.js'
import type { QuizAnswers } from '../src/logic/types.js'
import { STRING_SPECIALIST_PROFILES, type StringSpecialistProfile } from '../src/data/stringSpecialistProfiles.js'
import { mapSpecialistProfileRow } from '../src/services/specialistProfileService.js'

let passed = 0
let failed = 0

function test(name: string, fn: () => void) {
  try {
    fn()
    passed++
    console.log(`  ✓ ${name}`)
  } catch (err) {
    failed++
    console.error(`  ✗ ${name}`)
    console.error(`    ${err instanceof Error ? err.message : String(err)}`)
  }
}

function toFullRow(item: StringItem): StringRow {
  const { gauge, ...tensionMeta } = item.tension ?? {}
  return {
    id: item.id,
    brand: item.brand,
    name: item.name,
    category: item.category,
    gauge_mm: gauge ?? null,
    repulsion: item.repulsion,
    durability: item.durability,
    hitting_sound: item.hittingSound,
    shock_absorption: item.shockAbsorption,
    control: item.control,
    string_cost_eur: item.stringCost,
    description: item.notes ?? null,
    tension_meta: Object.keys(tensionMeta).length > 0 ? tensionMeta : null,
    popularity_rank: item.popularityRank ?? null,
    product_url: item.productUrl ?? null,
    image_url: item.imageUrl?.replace(/^\//, '') ?? null, // the mapper puts the site's base path in front
    image_back_url: item.imageBackUrl?.replace(/^\//, '') ?? null,
    colors: item.colors ?? null,
    is_hybrid: item.isHybrid ?? false,
    main_string_meta: item.mainString ?? null,
    cross_string_meta: item.crossString ?? null,
    updated_at: '2026-01-01T00:00:00Z',
  }
}

/** The subset of StringItem that catalog rows actually determine — excludes stock and its color, which only ever come from the separate inventory merge step. */
function catalogRelevant(item: StringItem) {
  const { stock: _stock, inventoryColor: _color, ...rest } = item
  return rest
}

console.log('=== 1. Row-to-application-model mapping (round-trip over all real catalog entries) ===')
test('every strings.ts entry round-trips through a catalog row unchanged', () => {
  for (const item of localCatalog) {
    const row = toFullRow(item)
    const result = mapCatalogRow(row)
    assert.equal(result.ok, true, `mapping failed for ${item.id}: ${!result.ok ? result.reason : ''}`)
    if (result.ok) {
      assert.deepStrictEqual(catalogRelevant(result.item), catalogRelevant(item), `round-trip mismatch for ${item.id}`)
    }
  }
})

console.log('\n=== 2. Invalid row rejection ===')
const validRow = toFullRow(localCatalog[0])

test('rejects empty id', () => {
  const result = mapCatalogRow({ ...validRow, id: '' })
  assert.equal(result.ok, false)
})
test('rejects invalid category', () => {
  const result = mapCatalogRow({ ...validRow, category: 'nonsense' as never })
  assert.equal(result.ok, false)
})
test('rejects out-of-range rating (repulsion=50)', () => {
  const result = mapCatalogRow({ ...validRow, repulsion: 50 })
  assert.equal(result.ok, false)
})
test('rejects negative rating', () => {
  const result = mapCatalogRow({ ...validRow, control: -1 })
  assert.equal(result.ok, false)
})
test('rejects out-of-range nullable shock_absorption', () => {
  const result = mapCatalogRow({ ...validRow, shock_absorption: 99 })
  assert.equal(result.ok, false)
})
test('accepts null shock_absorption as unknown', () => {
  const result = mapCatalogRow({ ...validRow, shock_absorption: null })
  assert.equal(result.ok, true)
  if (result.ok) assert.equal(result.item.shockAbsorption, null)
})
test('rejects negative gauge_mm', () => {
  const result = mapCatalogRow({ ...validRow, gauge_mm: -0.1 })
  assert.equal(result.ok, false)
})
test('rejects negative string_cost_eur', () => {
  const result = mapCatalogRow({ ...validRow, string_cost_eur: -5 })
  assert.equal(result.ok, false)
})
test('rejects non-positive popularity_rank', () => {
  const result = mapCatalogRow({ ...validRow, popularity_rank: 0 })
  assert.equal(result.ok, false)
})
test('rejects non-string entries in colors', () => {
  const result = mapCatalogRow({ ...validRow, colors: [123 as unknown as string] })
  assert.equal(result.ok, false)
})
test('rejects javascript: scheme in product_url (XSS guard)', () => {
  const result = mapCatalogRow({ ...validRow, product_url: 'javascript:alert(1)' })
  assert.equal(result.ok, false)
})
test('rejects tension_meta.recommendedMin > recommendedMax', () => {
  const result = mapCatalogRow({ ...validRow, tension_meta: { recommendedMin: 12, recommendedMax: 9 } })
  assert.equal(result.ok, false)
})
test('does not silently coerce bad values — never accepts a corrupt row', () => {
  const result = mapCatalogRow({ ...validRow, repulsion: Number.NaN })
  assert.equal(result.ok, false)
})

console.log('\n=== 3. Duplicate ID detection ===')
test('detects a single duplicate id', () => {
  const dupes = detectDuplicateIds([{ id: 'a' }, { id: 'b' }, { id: 'a' }])
  assert.deepStrictEqual(dupes, ['a'])
})
test('reports each duplicate id once even with 3+ occurrences', () => {
  const dupes = detectDuplicateIds([{ id: 'a' }, { id: 'a' }, { id: 'a' }])
  assert.deepStrictEqual(dupes, ['a'])
})
test('no duplicates in a clean list', () => {
  const dupes = detectDuplicateIds([{ id: 'a' }, { id: 'b' }])
  assert.deepStrictEqual(dupes, [])
})

console.log('\n=== 4. Whole table ===')
test('keeps the file order, skips a broken row and says why', () => {
  const [a, b, c] = localCatalog.slice(0, 3).map(toFullRow)
  const { items, problems } = mapCatalogRows([c, { ...a, repulsion: 50 }, b])
  assert.deepStrictEqual(items.map((i) => i.id), [c.id, b.id])
  assert.equal(problems.length, 1)
  assert.match(problems[0], /repulsion/)
})
test('a duplicate id is shown once and reported', () => {
  const row = toFullRow(localCatalog[0])
  const { items, problems } = mapCatalogRows([row, row])
  assert.equal(items.length, 1)
  assert.match(problems[0], /duplicate/)
})
test('accepts a picture from string-images/ and rejects any other relative path', () => {
  assert.equal(mapCatalogRow({ ...validRow, image_url: 'string-images/x/front-0a1b.webp' }).ok, true)
  assert.equal(mapCatalogRow({ ...validRow, image_url: '../secret.webp' }).ok, false)
})

console.log('\n=== 5. Inventory merge behavior ===')
test('present inventory entry overrides stock and color', () => {
  const catalog: StringItem[] = [{ ...localCatalog[0], stock: 'unavailable' }]
  const inventory: InventoryMap = { [catalog[0].id]: { stockStatus: 'in-stock', packageType: 'reel', color: 'Red' } }
  const merged = mergeInventoryIntoCatalog(catalog, inventory)
  assert.equal(merged[0].stock, 'in-stock')
  assert.equal(merged[0].inventoryColor, 'Red')
})
test('missing inventory entry keeps the catalog item\'s own existing stock', () => {
  const catalog: StringItem[] = [{ ...localCatalog[0], stock: 'low-stock' }]
  const merged = mergeInventoryIntoCatalog(catalog, {})
  assert.equal(merged[0].stock, 'low-stock')
})
test('merge never changes the number of items or introduces duplicates', () => {
  const inventory: InventoryMap = {}
  const merged = mergeInventoryIntoCatalog(localCatalog, inventory)
  assert.equal(merged.length, localCatalog.length)
  assert.equal(new Set(merged.map((i) => i.id)).size, localCatalog.length)
})
console.log('\n=== 6. Recommendation equivalence: local strings.ts pool vs. mapped-from-DB-row pool ===')
const mappedPool: StringItem[] = localCatalog.map((item) => {
  const result = mapCatalogRow(toFullRow(item))
  assert.equal(result.ok, true)
  // Real stock must be present for a meaningful comparison — mapCatalogRow's
  // placeholder is intentionally not real stock, so reattach it exactly as
  // the real merge step would (mergeInventoryIntoCatalog would do the same
  // by string_id, but reattaching directly here keeps this test dependency-free).
  return result.ok ? { ...result.item, stock: item.stock } : item
})

const SAMPLE_ANSWERS: QuizAnswers[] = [
  { level: 'advanced', priorities: ['hardAttack', 'easyPower'], playStyles: ['aggressive'], powerGeneration: 'ownPower' },
  { level: 'beginner', priorities: ['comfort'], playStyles: ['balanced'], hittingFeel: 'softComfortable' },
  { level: 'tournament', priorities: ['netTechnical', 'directPrecision'], playStyles: ['control'] },
  {},
]

for (const [i, answers] of SAMPLE_ANSWERS.entries()) {
  test(`quiz input #${i + 1}: identical Best Match / Best Available / Cross-Brand / Specialist Choice`, () => {
    const fromLocal = recommendStrings(answers, localCatalog)
    const fromMapped = recommendStrings(answers, mappedPool)

    assert.equal(fromMapped.best.string.id, fromLocal.best.string.id, 'Best Match id differs')
    assert.equal(fromMapped.best.matchPercent, fromLocal.best.matchPercent, 'Best Match percent differs')
    assert.equal(fromMapped.bestAvailable?.string.id, fromLocal.bestAvailable?.string.id, 'Best Available Alternative differs')
    assert.equal(fromMapped.crossBrandAlternative?.string.id, fromLocal.crossBrandAlternative?.string.id, 'Cross-Brand Alternative differs')
    assert.equal(fromMapped.specialistChoice?.string.id, fromLocal.specialistChoice?.string.id, 'Specialist Choice differs')
    assert.equal(fromMapped.explanations.best, fromLocal.explanations.best, 'Best Match explanation text differs')

    const tensionLocal = recommendTension(answers, fromLocal.best.string)
    const tensionMapped = recommendTension(answers, fromMapped.best.string)
    assert.deepStrictEqual(tensionMapped, tensionLocal, 'Tension recommendation differs')
  })
}

console.log('\n=== 7. Recommendation equivalence: local specialist profiles vs. mapped-from-DB-row specialist profiles ===')

function toSpecialistRow(stringId: string, profile: StringSpecialistProfile): SpecialistProfileRow {
  return {
    string_id: stringId,
    feel: profile.feel ?? null,
    personal_tension_min_kg: profile.personalTensionKg?.min ?? null,
    personal_tension_max_kg: profile.personalTensionKg?.max ?? null,
    experience_source: profile.experienceSource,
    confidence: profile.confidence,
    dimensions: profile.dimensions,
    dimension_confidence: profile.dimensionConfidence ?? null,
    strengths: profile.strengths ?? null,
    weaknesses: profile.weaknesses ?? null,
    specialist_tags: profile.specialistTags ?? null,
    subjective_notes: profile.subjectiveNotes ?? null,
    reviewer: profile.reviewer ?? null,
    updated_at: '2026-01-01T00:00:00Z',
  }
}

const mappedSpecialistProfiles: Record<string, StringSpecialistProfile> = {}
for (const [stringId, profile] of Object.entries(STRING_SPECIALIST_PROFILES)) {
  const result = mapSpecialistProfileRow(toSpecialistRow(stringId, profile))
  assert.equal(result.ok, true, `expected ${stringId}'s round-tripped specialist row to be accepted`)
  if (result.ok) mappedSpecialistProfiles[result.stringId] = result.profile
}

for (const [i, answers] of SAMPLE_ANSWERS.entries()) {
  test(`quiz input #${i + 1}: identical recommendation with DB-row-mapped specialist profiles`, () => {
    const fromLocal = recommendStrings(answers, localCatalog, STRING_SPECIALIST_PROFILES)
    const fromMapped = recommendStrings(answers, localCatalog, mappedSpecialistProfiles)

    assert.equal(fromMapped.best.string.id, fromLocal.best.string.id, 'Best Match id differs')
    assert.equal(fromMapped.best.matchPercent, fromLocal.best.matchPercent, 'Best Match percent differs')
    assert.equal(fromMapped.bestAvailable?.string.id, fromLocal.bestAvailable?.string.id, 'Best Available Alternative differs')
    assert.equal(fromMapped.crossBrandAlternative?.string.id, fromLocal.crossBrandAlternative?.string.id, 'Cross-Brand Alternative differs')
    assert.equal(fromMapped.specialistChoice?.string.id, fromLocal.specialistChoice?.string.id, 'Specialist Choice differs')
    assert.equal(fromMapped.explanations.best, fromLocal.explanations.best, 'Best Match explanation text differs')
  })
}

test('omitting the specialistProfiles parameter entirely still matches the explicit local-profiles call (default-parameter equivalence)', () => {
  const answers: QuizAnswers = { level: 'advanced', priorities: ['hardAttack', 'easyPower'], playStyles: ['aggressive'], powerGeneration: 'ownPower' }
  const withDefault = recommendStrings(answers, localCatalog)
  const withExplicitLocal = recommendStrings(answers, localCatalog, STRING_SPECIALIST_PROFILES)
  assert.equal(withDefault.best.string.id, withExplicitLocal.best.string.id)
  assert.equal(withDefault.explanations.best, withExplicitLocal.explanations.best)
})

console.log(`\n${passed} passed, ${failed} failed.`)
if (failed > 0) process.exit(1)
