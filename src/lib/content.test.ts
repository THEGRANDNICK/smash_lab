import { describe, expect, it } from 'vitest'
import { content } from './content.js'
import { checkContent } from './contentCheck.js'
import { strings } from '../data/strings.js'
import { buildColorPreview } from '../logic/stringColor.js'
import { buildComparisonRows } from '../logic/comparisonMetrics.js'
import { recommendStrings } from '../logic/recommendationEngine.js'
import { mapSpecialistProfiles } from '../services/specialistProfileService.js'

describe('content.json', () => {
  it('is valid', () => {
    expect(checkContent(content)).toEqual([])
  })

  it('shows every string it contains', () => {
    expect(strings.map((s) => s.id)).toEqual(content.strings.map((s) => s.id))
  })

  it('works in the finder, the comparison and the color swatches', () => {
    const { best } = recommendStrings({ level: 'advanced', priorities: ['comfort'] }, strings, mapSpecialistProfiles(content.specialist_profiles))
    expect(strings).toContain(best.string)
    expect(best.matchPercent).toBeGreaterThan(0)
    for (const s of strings) expect(buildComparisonRows(s, undefined, undefined).length).toBeGreaterThan(0)
    for (const s of strings) expect(['none', 'solid', 'hybrid']).toContain(buildColorPreview(s).kind)
  })

  it('has a file for every local picture', () => {
    const local = content.strings.flatMap((s) => [s.image_url, s.image_back_url]).filter((a) => a?.startsWith('string-images/'))
    const files = Object.keys(import.meta.glob('/public/string-images/**/*')).map((f) => f.replace('/public/', ''))
    expect(local.length).toBeGreaterThan(0)
    expect(local.filter((a) => !files.includes(a!))).toEqual([])
  })

  it('holds no exact stock counts or internal stock notes: this repository is public', () => {
    const allowed = ['string_id', 'stock_status', 'package_type', 'color', 'updated_at']
    expect(content.inventory.flatMap((r) => Object.keys(r)).filter((k) => !allowed.includes(k))).toEqual([])
  })
})
