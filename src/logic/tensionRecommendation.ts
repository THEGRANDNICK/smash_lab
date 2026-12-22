// Tension recommendation engine — separate from string selection so either
// can be tuned independently. Reasons like an experienced stringer: an
// existing tension the player is happy with outweighs generic level-based
// defaults, and nothing ever exceeds a stated racket maximum.

import {
  LEVEL_BASE_RANGES,
  BEGINNER_MAX_TENSION,
  GAUGE_TENSION_ADJUSTMENTS,
  MISHIT_TENSION_ADJUSTMENT,
  GOAL_ADJUSTMENTS,
  POWER_GENERATION_TENSION_ADJUSTMENTS,
  CURRENT_TENSION_FEEL_ADJUSTMENTS,
  UNSURE_BLEND_TOWARD_BASELINE,
  ABSOLUTE_MIN_TENSION,
  ABSOLUTE_MAX_TENSION,
  CROSS_OFFSET_KG,
  DEFAULT_RACKET_MAX_KG,
  TENSION_ROUNDING_INCREMENT,
  COMPARISON_STEP,
} from '../config/tensionRules.js'
import type { StringItem } from '../data/strings.js'
import type { QuizAnswers } from './types.js'

/** Why the number is lower than the answers alone would give. */
export interface TensionLimit {
  /** assumedRacket: we only assumed the racket's maximum, so entering the real one can allow more. */
  reason: 'racket' | 'assumedRacket' | 'level' | 'string' | 'ceiling'
  wantedKg: number
  message: string
}

export interface TensionRecommendation {
  recommendedKg: number
  lowerKg: number
  /** null when one step firmer would pass one of the limits. The UI then doesn't offer it. */
  higherKg: number | null
  /** Mains and crosses: the stated tension is their average (crosses CROSS_OFFSET_KG higher). */
  mainsKg: number
  crossKg: number
  wasCappedByRacketMax: boolean
  racketMaxKg?: number
  /** Set whenever a limit, not the player's answers, decided the number. */
  limit: TensionLimit | null
  explanation: string
}

function round(kg: number): number {
  return Math.round(kg / TENSION_ROUNDING_INCREMENT) * TENSION_ROUNDING_INCREMENT
}

/** Rounds DOWN to the tension increment — used whenever a value must never end up above a racket maximum. */
function roundDown(kg: number): number {
  return Math.floor(kg / TENSION_ROUNDING_INCREMENT + 1e-9) * TENSION_ROUNDING_INCREMENT
}

/** The string's gauge for tension purposes; for hybrids the thinner side. */
function stringGauge(string: StringItem | undefined): number | undefined {
  if (!string) return undefined
  if (string.isHybrid) {
    const sides = [string.mainString?.gauge, string.crossString?.gauge].filter((g): g is number => typeof g === 'number')
    return sides.length ? Math.min(...sides) : undefined
  }
  return string.tension?.gauge
}

/** True when the player told us their tension AND how it feels: then only that feel moves it, not our guesses. */
export function knowsTensionAndFeel(answers: QuizAnswers): boolean {
  return knowsTension(answers) && answers.currentTensionFeel != null && answers.currentTensionFeel !== 'notSure'
}

function knowsTension(answers: QuizAnswers): boolean {
  return answers.currentTensionKnown === 'yes' && typeof answers.currentTensionValue === 'number'
}

export function recommendTension(answers: QuizAnswers, string?: StringItem): TensionRecommendation {
  const level = answers.level != null && answers.level in LEVEL_BASE_RANGES ? answers.level : 'intermediate'
  const baseRange = LEVEL_BASE_RANGES[level]
  const levelBasedTarget = baseRange.target + (GOAL_ADJUSTMENTS[answers.racketGoal ?? 'balancedGoal'] ?? 0)
  const current = knowsTension(answers) ? (answers.currentTensionValue as number) : undefined
  const mishits = answers.restringReason === 'mishitBreakage'

  let target: number
  const reasons: string[] = []
  /** Applies a nudge, and mentions it only when it changes the rounded number the player sees. */
  function nudge(kg: number, why: string) {
    const before = target
    target += kg
    if (round(target) !== round(before)) reasons.push(why)
  }

  if (current != null && knowsTensionAndFeel(answers)) {
    // A tension the player knows and has judged beats every general rule. Their wish moves it by one
    // step; string gauge and power questions don't, or they could cancel out what was asked for.
    const feel = answers.currentTensionFeel as string
    target = current + (CURRENT_TENSION_FEEL_ADJUSTMENTS[feel] ?? 0)
    if (feel === 'wantPower') reasons.push(`You play at ${kgText(current)} and want easier power, which means a little lower.`)
    else if (feel === 'wantControl') {
      reasons.push(`You play at ${kgText(current)} and want more control, which means a little higher.`)
      if (mishits) reasons.push('Your strings break from mishits, though, and higher tension makes that more likely.')
    } else {
      reasons.push(`You are happy at ${kgText(current)}, so we stay close to it.`)
      if (mishits) nudge(MISHIT_TENSION_ADJUSTMENT, 'Because your strings often break from mishits, we went a little lower.')
    }
  } else {
    if (current != null) {
      target = current + (levelBasedTarget - current) * UNSURE_BLEND_TOWARD_BASELINE
      reasons.push(`You play at ${kgText(current)}. We don't know how that feels to you, so we stay close to it.`)
    } else {
      target = levelBasedTarget
      reasons.push(`This is our own starting point for ${LEVEL_LABELS[level]}. Manufacturers publish racket limits, not one tension per level.`)
    }
    nudge(
      POWER_GENERATION_TENSION_ADJUSTMENTS[answers.powerGeneration ?? 'balanced'] ?? 0,
      answers.powerGeneration === 'ownPower' ? 'You make your own power, so we went a little higher.' : 'You want help with power, so we went a little lower.',
    )
    const gauge = stringGauge(string)
    const gaugeRule = gauge == null ? undefined : GAUGE_TENSION_ADJUSTMENTS.find((rule) => gauge <= rule.maxGauge)
    if (gaugeRule) nudge(gaugeRule.adjustKg, `${string!.name} is a thin string (${gauge} mm), so we went a little lower to help it last.`)
    if (mishits) nudge(MISHIT_TENSION_ADJUSTMENT, 'Because your strings often break from mishits, we went a little lower.')
  }

  const stringMin = string?.tension?.recommendedMin
  target = Math.max(target, ABSOLUTE_MIN_TENSION)
  if (stringMin != null && target < stringMin) {
    target = stringMin
    reasons.push(`We don't go below ${kgText(stringMin)} with ${string!.name}.`)
  }

  // Every upper limit in one place, so whichever one decides the number can be named.
  const racketMaxKg = answers.maxTensionKnown === 'yes' ? answers.maxTensionValue : undefined
  const racketChecked = typeof racketMaxKg === 'number'
  // The crosses are strung CROSS_OFFSET_KG above the stated tension and must stay within the maximum.
  const racketCap = (racketChecked ? racketMaxKg : DEFAULT_RACKET_MAX_KG) - CROSS_OFFSET_KG
  const stringCap = string?.tension?.recommendedMax ?? Infinity
  const capForLevel = (checked: boolean) => {
    const usual = level === 'beginner' ? Math.min(baseRange.max, BEGINNER_MAX_TENSION) : baseRange.max
    // With a checked racket, a player who judges their own tension decides for themselves. Beginners
    // keep the limit unless they are happy as they are.
    const ownChoice = checked && knowsTensionAndFeel(answers) && (level !== 'beginner' || answers.currentTensionFeel === 'aboutRight')
    return ownChoice ? Infinity : usual
  }
  const levelCap = capForLevel(racketChecked)
  const cap = Math.min(racketCap, levelCap, stringCap, ABSOLUTE_MAX_TENSION)
  // The ceiling is exact; the other limits round down to a step.
  const firmest = cap === ABSOLUTE_MAX_TENSION ? cap : roundDown(cap)

  // Rounding alone never asks for more than the ceiling, e.g. 34 lb = 15.42 kg.
  const wantedKg = target < ABSOLUTE_MAX_TENSION + 0.05 ? Math.min(round(target), ABSOLUTE_MAX_TENSION) : round(target)
  const recommendedKg = wantedKg > cap ? firmest : wantedKg

  let limit: TensionLimit | null = null
  if (recommendedKg < wantedKg) {
    const withKnownRacket = Math.min(wantedKg, capForLevel(true), stringCap, ABSOLUTE_MAX_TENSION)
    const reason: TensionLimit['reason'] =
      !racketChecked && roundDown(withKnownRacket) > recommendedKg ? 'assumedRacket' : racketChecked && racketCap === cap ? 'racket' : cap === ABSOLUTE_MAX_TENSION ? 'ceiling' : stringCap < capForLevel(true) ? 'string' : 'level'
    const wanted = `Your answers point to ${kgText(wantedKg)}`
    const messages: Record<TensionLimit['reason'], string> = {
      racket: `${wanted}, but your racket allows ${kgText(racketMaxKg ?? 0)} at most. The cross strings are pulled ${CROSS_OFFSET_KG} kg tighter than the number we show, so we stop at ${kgText(recommendedKg)}.`,
      assumedRacket: `${wanted}, but we don't know your racket's maximum, so we stop at ${kgText(recommendedKg)}. Add the maximum and we can check if you can go higher.`,
      ceiling: `${wanted}, but ${kgText(recommendedKg)} is the highest tension we suggest to anyone.`,
      level: `${wanted}, but ${kgText(recommendedKg)} is the most we suggest for ${LEVEL_LABELS[level]}.`,
      string: `${wanted}, but ${kgText(recommendedKg)} is the most we suggest with ${string?.name ?? 'this string'}.`,
    }
    limit = { reason, wantedKg, message: messages[reason] }
  }

  // The "firmer" option obeys the same limits.
  const firmer = Math.min(recommendedKg + COMPARISON_STEP, firmest)

  return {
    recommendedKg,
    lowerKg: round(recommendedKg - COMPARISON_STEP),
    higherKg: firmer > recommendedKg ? firmer : null,
    mainsKg: recommendedKg - CROSS_OFFSET_KG,
    crossKg: recommendedKg + CROSS_OFFSET_KG,
    wasCappedByRacketMax: limit?.reason === 'racket',
    racketMaxKg,
    limit,
    explanation: reasons.join(' '),
  }
}

const LEVEL_LABELS: Record<string, string> = {
  beginner: 'beginners',
  intermediate: 'club players',
  advanced: 'advanced players',
  tournament: 'tournament players',
}

function kgText(kg: number): string {
  return `${kg.toFixed(1)} kg`
}
