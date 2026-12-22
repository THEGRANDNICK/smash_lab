import { describe, expect, it } from 'vitest'
import { DIMENSIONS } from '../config/recommendationWeights'
import { strings } from '../../scripts/fixtures/catalog' // frozen, so editing a rating can't fail these tests
import { finderQuestion, makerRatingText, MAKERS, rankByMakerData, rankEachBrand, WISHES } from './makerFinder'
import { strings as live } from '../data/strings'
import type { QuizAnswers } from './types'

const wishes = Object.keys(WISHES)
const wishSets = [[], ...wishes.map((w) => [w]), ...wishes.flatMap((a, i) => wishes.slice(i + 1).map((b) => [a, b]))]
const everyAnswer: QuizAnswers[] = [undefined, 'beginner', 'intermediate', 'advanced', 'tournament'].flatMap((level) => wishSets.map((priorities) => ({ level, priorities })))
const ratingOf = (a: QuizAnswers, id: string, pool = strings) => rankByMakerData(a, pool)!.ranked.find((s) => s.string.id === id)?.matchPercent
const best = (a: QuizAnswers) => rankByMakerData(a, strings)!.best.string.id

describe('finder on manufacturer data', () => {
  it('offers only wishes a manufacturer rates', () => {
    expect(finderQuestion('priorities')!.options.map((o) => o.id).sort()).toEqual([...wishes].sort())
  })

  it('gives the string with the highest rating for a single wish', () => {
    expect(best({ level: 'advanced', priorities: ['durability'] })).toBe('yonex-exbolt-68')
    expect(best({ level: 'advanced', priorities: ['comfort'] })).toBe('yonex-skyarc')
    expect(best({ level: 'advanced', priorities: ['sound'] })).toBe('yonex-aerosonic')
    expect(best({ level: 'advanced', priorities: ['easyPower'] })).toBe('yonex-exbolt-63')
  })

  it('never lets a lower rating raise a string', () => {
    for (const a of everyAnswer)
      for (const s of strings.filter((x) => ratingOf({}, x.id) != null))
        for (const d of DIMENSIONS) {
          const lowered = strings.map((x) => (x.id === s.id ? { ...x, [d]: (x[d] as number) - 1 } : x))
          expect(ratingOf(a, s.id, lowered) ?? 0).toBeLessThanOrEqual(ratingOf(a, s.id) ?? 0)
        }
  })

  it('leaves out strings without comparable or complete ratings', () => {
    expect(rankEachBrand({}, strings).map((r) => r.brand)).toEqual(['Yonex', 'Li-Ning', 'Victor'])
    const incomplete = strings.map((s) => (s.id === 'yonex-skyarc' ? { ...s, shockAbsorption: null } : s))
    expect(ratingOf({}, 'yonex-skyarc', incomplete)).toBeUndefined()
    expect(rankByMakerData({}, [])).toBeNull()
  })

  it('only recommends beginners strings of at least 0.68 mm', () => {
    for (const a of everyAnswer.filter((x) => x.level === 'beginner')) for (const r of rankEachBrand(a, strings)) for (const s of r.ranked) expect(s.string.tension?.gauge).toBeGreaterThanOrEqual(0.68)
  })

  it("ranks each brand on its own, so a generous maker's scale never affects another brand", () => {
    const generous = strings.map((s) => (s.brand === 'Li-Ning' ? { ...s, ...Object.fromEntries(DIMENSIONS.map((d) => [d, 10])) } : s))
    for (const a of everyAnswer) {
      const [yonex, liNing] = rankEachBrand(a, strings)
      expect(yonex.ranked.every((s) => s.string.brand === 'Yonex')).toBe(true)
      expect(liNing.ranked.every((s) => s.string.brand === 'Li-Ning')).toBe(true)
      expect(rankEachBrand(a, generous)[0].ranked).toEqual(yonex.ranked)
    }
  })

  it('gives the Li-Ning string with the highest rating for a wish', () => {
    const liNing = (wish: string) => rankByMakerData({ level: 'advanced', priorities: [wish] }, strings, 'Li-Ning')!.best.string.id
    expect(liNing('durability')).toBe('lining-no7')
    expect(liNing('sound')).toBe('lining-no1-boost')
  })

  it('ignores what a maker does not rate, and says so', () => {
    const victor = strings.find((s) => s.brand === 'Victor')!
    const ashaway = { ...victor, id: 'ashaway', brand: 'Ashaway', repulsion: 10, control: 9.5, durability: 10, hittingSound: 9, shockAbsorption: null }
    const score = (priorities: string[], sound: number) => rankByMakerData({ level: 'advanced', priorities }, [{ ...ashaway, hittingSound: sound }], 'Ashaway')!.best
    expect(score(['sound', 'control'], 1)).toMatchObject({ matchPercent: score(['control'], 11).matchPercent, topDimensions: ['control'] })
    expect(makerRatingText(ashaway, ['control', 'hittingSound'])).toBe('Ashaway rates control 9.5 out of 10. Ashaway gives no rating for sound.')
    expect(makerRatingText(ashaway, ['shockAbsorption', 'hittingSound'])).toBe('Ashaway gives no rating for comfort or sound.')
    expect(makerRatingText(ashaway, [])).toBe('')
  })

  it("never gives a string more than its maker's highest rating", () => {
    for (const s of live.filter((x) => x.brand in MAKERS)) for (const d of MAKERS[s.brand].rates) expect(s[d], `${s.id} ${d}`).toBeLessThanOrEqual(MAKERS[s.brand].outOf)
  })

  it('ignores wishes from old links that no rating can answer', () => {
    expect(rankByMakerData({ priorities: ['netTechnical', 'durability'] }, strings)!.ranked).toEqual(rankByMakerData({ priorities: ['durability'] }, strings)!.ranked)
  })
})
