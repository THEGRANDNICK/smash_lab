// Find my string, simple version (Dec 2026): strings are ranked ONLY on what the manufacturer
// publishes. Hands-on ratings and web research stay in the data but don't decide anything here.
//
// The rule is short enough to explain to a player:
//   - they pick up to two wishes, each one a rating printed by the manufacturer;
//   - a string's score is the average of those ratings, plus a small share for the average of all
//     its ratings, so that equal strings are separated by how good they are overall;
//   - beginners: only strings of 0.68 mm or thicker (the only rule that isn't a rating).
//
// Each brand is ranked on its own: makers rate their own strings on their own scale, and nobody has
// measured how the scales relate. A joint list would be decided by the scale, not by the string: read
// as "share of the maximum" Li-Ning wins 11 of the 16 wish combinations, read as plain numbers Yonex
// wins 15 (Dec 2026, players who aren't beginners).
//
// Not every maker rates everything: Victor prints no comfort rating, Ashaway none for comfort or
// sound. A wish they don't rate is ignored for them and the page says so; it is never filled in.

import { DIMENSIONS, type Dimension } from '../config/recommendationWeights'
import { getQuestion, type QuizQuestionDef } from '../data/quizQuestions'
import { strings as builtInStrings, type StringItem } from '../data/strings'
import { BEGINNER_MIN_GAUGE, type ScoredString } from './recommendationEngine'
import type { QuizAnswers } from './types'

export interface Maker {
  /** The highest rating this maker gives. */
  outOf: number
  /** What this maker rates. Anything else in the catalogue is not the maker's number. */
  rates: readonly Dimension[]
}

/** The first brand is shown first: it has the widest choice. Sources: docs/recommendation-engine.md. */
export const MAKERS: Record<string, Maker> = {
  Yonex: { outOf: 11, rates: DIMENSIONS },
  'Li-Ning': { outOf: 10, rates: DIMENSIONS },
  Victor: { outOf: 10, rates: ['repulsion', 'control', 'durability', 'hittingSound'] },
  Ashaway: { outOf: 10, rates: ['repulsion', 'control', 'durability'] },
}
export const RANKED_BRANDS = Object.keys(MAKERS)

export const RATING_LABEL: Record<Dimension, string> = {
  repulsion: 'Power',
  control: 'Control',
  durability: 'Durability',
  shockAbsorption: 'Comfort',
  hittingSound: 'Sound',
}

/** How much the average of all ratings counts next to the player's wishes. */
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

/** Ranked only with every rating its maker gives: a missing one must never help or hurt a string. */
export function canBeRanked(item: StringItem): boolean {
  return item.brand in MAKERS && MAKERS[item.brand].rates.every((d) => typeof item[d] === 'number')
}

/** Hybrids count by their thinner side; an unknown thickness is not recommended to beginners. */
function thickEnoughForBeginners(item: StringItem): boolean {
  const gauges = item.isHybrid ? [item.mainString?.gauge, item.crossString?.gauge] : [item.tension?.gauge]
  return gauges.every((g) => typeof g === 'number' && g >= BEGINNER_MIN_GAUGE)
}

const average = (item: StringItem, dims: readonly Dimension[]) => dims.reduce((sum, d) => sum + (item[d] as number), 0) / dims.length

export interface MakerRanking {
  brand: string
  best: ScoredString
  topThree: ScoredString[]
  ranked: ScoredString[]
  /** Set only when the best string is unavailable. */
  bestAvailable?: ScoredString
}

/** One brand's strings, best first. Null when the pool holds no string of that brand that can be ranked. */
export function rankByMakerData(answers: QuizAnswers, pool: readonly StringItem[] = builtInStrings, brand = RANKED_BRANDS[0]): MakerRanking | null {
  const maker = MAKERS[brand]
  if (!maker) return null
  const wishes = wishedRatings(answers).filter((d) => maker.rates.includes(d))
  const ranked = pool
    .filter((item) => item.brand === brand && canBeRanked(item) && (answers.level !== 'beginner' || thickEnoughForBeginners(item)))
    .map((item) => {
      const overall = average(item, maker.rates)
      const rating = wishes.length ? average(item, wishes) * (1 - OVERALL_SHARE) + overall * OVERALL_SHARE : overall
      const string: ScoredString = { string: item, matchPercent: Math.round((rating / maker.outOf) * 100), topDimensions: wishes, topSpecialistDims: [], specialistInfluence: 0 }
      return { string, rating }
    })
    .sort((a, b) => b.rating - a.rating || a.string.string.name.localeCompare(b.string.string.name))
    .map((r) => r.string)
  if (ranked.length === 0) return null
  const best = ranked[0]
  return {
    brand,
    best,
    topThree: ranked.slice(0, 3),
    ranked,
    bestAvailable: best.string.stock === 'unavailable' ? ranked.find((s) => s.string.stock !== 'unavailable') : undefined,
  }
}

/** Every ranked brand's own list. Their scores can't be compared with each other. */
export function rankEachBrand(answers: QuizAnswers, pool?: readonly StringItem[]): MakerRanking[] {
  return RANKED_BRANDS.map((brand) => rankByMakerData(answers, pool, brand)).filter((r) => r !== null)
}

/** What the maker says about the player's wishes, for a brand with nothing to compare against. */
export function makerRatingText(item: StringItem, wishes: readonly Dimension[]): string {
  const { outOf, rates } = MAKERS[item.brand]
  const name = (d: Dimension) => RATING_LABEL[d].toLowerCase()
  const rated = wishes.filter((d) => rates.includes(d))
  const unrated = wishes.filter((d) => !rates.includes(d))
  return [
    rated.length > 0 && `${item.brand} rates ${rated.map((d) => `${name(d)} ${item[d]}`).join(' and ')} out of ${outOf}.`,
    unrated.length > 0 && `${item.brand} gives no rating for ${unrated.map(name).join(' or ')}.`,
  ].filter(Boolean).join(' ')
}
