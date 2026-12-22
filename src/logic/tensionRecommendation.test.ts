import { describe, expect, it } from 'vitest'
import { strings } from '../data/strings'
import { recommendTension } from './tensionRecommendation'
import type { QuizAnswers } from './types'

const byId = (id: string) => strings.find((s) => s.id === id)!
const bg80 = byId('yonex-bg80')
const levels = ['beginner', 'intermediate', 'advanced', 'tournament']
const playing = (level: string, kg: number, feel: string, maxKg?: number): QuizAnswers => ({
  level,
  currentTensionKnown: 'yes',
  currentTensionValue: kg,
  currentTensionFeel: feel,
  ...(maxKg == null ? {} : { maxTensionKnown: 'yes', maxTensionValue: maxKg }),
})

describe('a known tension', () => {
  it('moves the way the player asked, or says what stopped it', () => {
    for (const string of strings)
      for (const level of levels)
        for (const max of [undefined, 11, 12.5, 12.7, 14, 15])
          for (let kg = 9; kg <= 13.5; kg += 0.25)
            for (const extra of [{}, { powerGeneration: 'needsHelp' }, { powerGeneration: 'ownPower' }, { racketGoal: 'easyPower' }] as QuizAnswers[]) {
              const [power, same, control] = ['wantPower', 'aboutRight', 'wantControl'].map((feel) => recommendTension({ ...playing(level, kg, feel, max), ...extra }, string))
              if (!power.limit) expect(power.recommendedKg).toBeLessThan(Math.max(kg, 9.25))
              if (!same.limit) expect(Math.abs(same.recommendedKg - kg)).toBeLessThanOrEqual(0.25)
              if (!control.limit) expect(control.recommendedKg).toBeGreaterThan(kg)
            }
  })

  it('asks for the racket maximum when only our assumption is in the way', () => {
    const blocked = recommendTension(playing('advanced', 12.5, 'aboutRight'), bg80)
    expect(blocked).toMatchObject({ recommendedKg: 12, limit: { reason: 'assumedRacket', wantedKg: 12.5 } })
    expect(recommendTension(playing('advanced', 12.5, 'aboutRight', 14), bg80)).toMatchObject({ recommendedKg: 12.5, limit: null })
  })

  it('never promises that a racket maximum would help when it would not', () => {
    for (const string of strings)
      for (const level of levels)
        for (const goal of ['easyPower', 'balancedGoal', 'precision'])
          for (const base of [{ level, racketGoal: goal, powerGeneration: 'ownPower' }, ...['wantPower', 'aboutRight', 'wantControl', 'notSure'].flatMap((f) => [11, 12, 12.5, 13].map((kg) => ({ ...playing(level, kg, f), racketGoal: goal })))]) {
            const open = recommendTension(base, string)
            const checked = recommendTension({ ...base, maxTensionKnown: 'yes', maxTensionValue: 18 }, string)
            expect(open.limit?.reason === 'assumedRacket').toBe(checked.recommendedKg > open.recommendedKg)
          }
  })

  it('does not lower a club player who wants more control below what they play', () => {
    expect(recommendTension(playing('intermediate', 12.5, 'wantControl', 14), bg80)).toMatchObject({ recommendedKg: 12.5, limit: { reason: 'level' } })
  })
})

describe('limits', () => {
  it('names the racket or the string when that is what decides', () => {
    expect(recommendTension(playing('advanced', 12, 'wantControl', 12.5), bg80).limit).toMatchObject({ reason: 'racket', wantedKg: 12.5 })
    expect(recommendTension(playing('advanced', 12.5, 'aboutRight'), byId('yonex-exbolt-68')).limit?.reason).toBe('string')
    expect(recommendTension(playing('tournament', 12.5, 'aboutRight', 15), byId('yonex-exbolt-68')).limit?.reason).toBe('string')
  })

  it('never offers a firmer option above the limit for the level', () => {
    expect(recommendTension({ level: 'beginner', racketGoal: 'precision', powerGeneration: 'ownPower' }, byId('yonex-bg65'))).toMatchObject({ recommendedKg: 11, higherKg: null })
  })
})
