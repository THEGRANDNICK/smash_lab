// Find my string, simple version (Dec 2026): strings are ranked ONLY on what the manufacturer
// publishes. Hands-on ratings and web research stay in the data but don't decide anything here.
//
// The rule is short enough to explain to a player:
//   - they pick up to two wishes, each one a rating printed by the manufacturer;
//   - a string's score is the average of those ratings, plus a small share for the average of all
//     five, so that equal strings are separated by how good they are overall;
//   - beginners: only strings of 0.68 mm or thicker (the only rule that isn't a rating).
//
// Only brands whose ratings can be compared are ranked. Makers use their own scales (Yonex goes up
// to 11, Li-Ning and Ashaway up to 10, Victor publishes no numbers), so ranking them against each
// other would be guesswork. The other strings stay in the lineup.

import { DIMENSIONS, type Dimension } from '../config/recommendationWeights'
import { getQuestion, type QuizQuestionDef } from '../data/quizQuestions'
import { strings as builtInStrings, type StringItem } from '../data/strings'
import { BEGINNER_MIN_GAUGE, type ScoredString } from './recommendationEngine'
import type { QuizAnswers } from './types'

export const RANKED_BRAND = 'Yonex'
const MAX_RATING = 11
/** How much the average of all five ratings counts next to the player's wishes. */
const OVERALL_SHARE = 0.2

/** The wishes a manufacturer's ratings can answer, and the rating each one reads. */
export const WISHES: Record<string, Dimension> = {
  easyPower: 'repulsion',
  control: 'control',
  durability: 'durability',
  comfort: 'shockAbsorption',
  sound: 'hittingSound',
}
export const MAX_WISHES = 2

export const FINDER_STEPS = ['level', 'priorities'] as const

/** The quiz question as the simple finder asks it: only wishes the ratings can answer. */
export function finderQuestion(id: string): QuizQuestionDef | undefined {
  const question = getQuestion(id)
  if (!question || id !== 'priorities') return question
  return { ...question, subtitle: `Choose up to ${MAX_WISHES}.`, maxSelect: MAX_WISHES, options: question.options.filter((o) => o.id in WISHES) }
}

/** The player's wishes as ratings. Wishes from older links that no rating can answer are ignored. */
export function wishedRatings(answers: QuizAnswers): Dimension[] {
  return (answers.priorities ?? []).filter((id) => id in WISHES).slice(0, MAX_WISHES).map((id) => WISHES[id])
}

/** Ranked only with all five ratings: a missing one must never help or hurt a string. */
export function canBeRanked(item: StringItem): boolean {
  return item.brand === RANKED_BRAND && DIMENSIONS.every((d) => typeof item[d] === 'number')
}

/** Hybrids count by their thinner side; an unknown thickness is not recommended to beginners. */
function thickEnoughForBeginners(item: StringItem): boolean {
  const gauges = item.isHybrid ? [item.mainString?.gauge, item.crossString?.gauge] : [item.tension?.gauge]
  return gauges.every((g) => typeof g === 'number' && g >= BEGINNER_MIN_GAUGE)
}

const average = (item: StringItem, dims: readonly Dimension[]) => dims.reduce((sum, d) => sum + (item[d] as number), 0) / dims.length

export interface MakerRanking {
  best: ScoredString
  topThree: ScoredString[]
  ranked: ScoredString[]
  /** Set only when the best string is unavailable. */
  bestAvailable?: ScoredString
}

/** Null when the pool holds no string that can be ranked. */
export function rankByMakerData(answers: QuizAnswers, pool: readonly StringItem[] = builtInStrings): MakerRanking | null {
  const wishes = wishedRatings(answers)
  const ranked = pool
    .filter((item) => canBeRanked(item) && (answers.level !== 'beginner' || thickEnoughForBeginners(item)))
    .map((item) => {
      const overall = average(item, DIMENSIONS)
      const rating = wishes.length ? average(item, wishes) * (1 - OVERALL_SHARE) + overall * OVERALL_SHARE : overall
      const string: ScoredString = { string: item, matchPercent: Math.round((rating / MAX_RATING) * 100), topDimensions: wishes, topSpecialistDims: [], specialistInfluence: 0 }
      return { string, rating }
    })
    .sort((a, b) => b.rating - a.rating || a.string.string.name.localeCompare(b.string.string.name))
    .map((r) => r.string)
  if (ranked.length === 0) return null
  const best = ranked[0]
  return {
    best,
    topThree: ranked.slice(0, 3),
    ranked,
    bestAvailable: best.string.stock === 'unavailable' ? ranked.find((s) => s.string.stock !== 'unavailable') : undefined,
  }
}
