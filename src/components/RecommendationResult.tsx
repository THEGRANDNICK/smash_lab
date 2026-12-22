import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { buildEnquiryWhatsAppUrl } from '../logic/contactMessage'
import { encodeResultShareState } from '../logic/resultShareState'
import { play } from '../logic/sound'
import { makerRatingText, MAKERS, RANKED_BRANDS, rankEachBrand, wishedRatings, type MakerRanking } from '../logic/makerFinder'
import { knowsTensionAndFeel, recommendTension, type TensionRecommendation } from '../logic/tensionRecommendation'
import { formatKg, formatLbs } from '../logic/units'
import { formatGauge } from '../logic/formatGauge'
import { buildPodiumAlternativeReason, buildPodiumBestReason } from '../logic/recommendationExplanation'
import { DATA_SOURCE_NOTE } from '../logic/dataSourcePreference'
import ImageSwiper from './ImageSwiper'
import RacketMaxInput from './RacketMaxInput'
import { writeWorkshopPreset } from '../logic/workshopPreset'
import { CONTACT } from '../data/contact'
import { getQuestion } from '../data/quizQuestions'
import { TensionFields } from './TensionTuner'
import type { QuizAnswers } from '../logic/types'
import type { StringItem } from '../data/strings'
import DisclaimerBox from './DisclaimerBox'
import MakerRatingsTable from './MakerRatingsTable'
import StringingEnquiry from './StringingEnquiry'
import StringBasics from './StringBasics'
import Icon from './Icon'

interface RecommendationResultProps {
  answers: QuizAnswers
  /** Lets the optional tension panel update racket details; omitted → the panel isn't shown (e.g. opened from a share link). */
  onChangeAnswers?: (next: QuizAnswers) => void
  /** From a shared link: the string the sender had chosen to show. */
  initialFeaturedId?: string
  onRetake: () => void
  onCompare: () => void
  /** The catalog with current stock; the built-in one when omitted. */
  pool?: StringItem[]
}

const DATA_SOURCE = 'manufacturer-only'

export default function RecommendationResult(props: RecommendationResultProps) {
  const { answers, pool, onCompare } = props
  const rankings = useMemo(() => rankEachBrand(answers, pool), [answers, pool])
  if (rankings.length > 0) return <Result {...props} rankings={rankings} />
  return (
    <div className="max-w-2xl mx-auto text-center py-16">
      <p className="text-lg font-semibold text-ink-900 dark:text-shuttle-50">No recommendations available right now.</p>
      <p className="mt-2 text-ink-700/70 dark:text-shuttle-100/70">Please try again in a moment, or browse the full lineup directly.</p>
      <button type="button" onClick={onCompare} className="focus-ring mt-6 rounded-full bg-shuttle-500 hover:bg-shuttle-600 text-court-900 font-bold px-6 py-3 transition-colors cursor-pointer">
        Browse strings
      </button>
    </div>
  )
}

function Result({ answers, onChangeAnswers, initialFeaturedId, onRetake, rankings }: RecommendationResultProps & { rankings: MakerRanking[] }) {
  const wishes = wishedRatings(answers)
  // The string shown at the top. Defaults to the recommendation; tapping another match "features" it instead — its tension, reasoning and the WhatsApp/email message all
  // follow — until "Back to recommended". Scored against the player's OWN answers via rec.ranked.
  const [featuredId, setFeaturedId] = useState<string | null>(initialFeaturedId ?? null)
  // The shown string also decides the brand: choosing one from another brand shows that brand's list.
  const rec = rankings.find((r) => r.ranked.some((s) => s.string.id === featuredId)) ?? rankings[0]
  const otherBrands = rankings.filter((r) => r !== rec)
  const isDefault = (id: string) => id === rankings[0].best.string.id
  const featured = (featuredId ? rec.ranked.find((s) => s.string.id === featuredId) : undefined) ?? rec.best
  const isRecommended = featured.string.id === rec.best.string.id
  const featuredRank = rec.ranked.findIndex((s) => s.string.id === featured.string.id) + 1
  const tension = useMemo(() => recommendTension(answers, featured.string), [answers, featured.string])

  const featuredGauge = formatGauge(featured.string)
  // A brand with one string has no ranking: say what its maker claims, not that it won.
  const onlyOne = rec.ranked.length === 1
  const matchPercent = onlyOne ? undefined : featured.matchPercent
  const heroReason = onlyOne ? makerRatingText(featured.string, wishes) : isRecommended ? buildPodiumBestReason(rec.best) : buildPodiumAlternativeReason(featured, rec.best, undefined, undefined)

  function feature(id: string) {
    setFeaturedId(isDefault(id) ? null : id)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }
  // A short two-note pluck when a result is revealed.
  const encodedResult = useMemo(
    () => encodeResultShareState(answers, DATA_SOURCE, featured.string.id !== rankings[0].best.string.id ? featured.string.id : undefined),
    [answers, featured.string.id, rankings],
  )
  useEffect(() => {
    play('reveal')
  }, [rec.best.string.id])

  const [shareState, setShareState] = useState<'idle' | 'copied'>('idle')
  async function shareResult() {
    const url = `${window.location.origin}${window.location.pathname}#result/${encodedResult}`
    const text = `My Smash Lab string: ${featured.string.brand} ${featured.string.name} at ${formatKg(tension.recommendedKg)}`
    try {
      if (navigator.share) await navigator.share({ title: 'Smash Lab', text, url })
      else {
        await navigator.clipboard.writeText(url)
        setShareState('copied')
        window.setTimeout(() => setShareState('idle'), 2000)
      }
    } catch {
      // Share sheet dismissed or clipboard blocked — nothing to do.
    }
  }


  /** Comparing happens in the Setup Workshop now: racket A with the shown string, racket B with the next best one. */
  function handleCompareClick() {
    const a = featured.string.id
    const b = rec.topThree.map((s) => s.string.id).find((id) => id !== a)
    writeWorkshopPreset(typeof window === 'undefined' ? null : window.sessionStorage, { stringId: a, compareStringId: b, tensionKg: tension.recommendedKg, racketMaxKg })
    window.location.hash = 'workshop'
  }

  const racketMaxKg = answers.maxTensionKnown === 'yes' && typeof answers.maxTensionValue === 'number' ? answers.maxTensionValue : undefined
  const tensionIsProvisional = racketMaxKg == null
  const whatsAppUrl = buildEnquiryWhatsAppUrl({
    stringName: `${featured.string.brand} ${featured.string.name}`,
    tensionKg: tension.recommendedKg,
    racketMaxKg,
    matchPercent,
    dataSourceLabel: DATA_SOURCE_NOTE[DATA_SOURCE],
    rank: onlyOne ? undefined : featuredRank,
  })

  // Honest ranking language: an exact tie is called a tie, never settled silently.
  const lead = rec.ranked.length > 1 ? rec.ranked[0].matchPercent - rec.ranked[1].matchPercent : 99
  const rankingLabel = onlyOne
    ? `Our only ${rec.brand} string`
    : wishes.length === 0
    ? 'A general starting point'
    : lead === 0
      ? `Tied for best ${rec.brand} match`
      : lead <= 2
        ? `Best ${rec.brand} match, very close`
        : `Best ${rec.brand} match`

  const missingBrands = RANKED_BRANDS.filter((b) => !rankings.some((r) => r.brand === b))
  const others = rec.topThree.filter((s) => s.string.id !== featured.string.id)

  return (
    <div className="max-w-2xl mx-auto pb-16">
      {/* 1 — the result itself: string + tension, nothing else */}
      <section className="paper deal relative overflow-hidden rounded-3xl px-5 py-6 sm:px-8 sm:py-8">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            {isRecommended ? (
              <span
                className="stamp rounded-md border-2 border-shuttle-700 dark:border-shuttle-400 px-2 py-0.5 text-xs font-bold uppercase tracking-widest text-shuttle-700 dark:text-shuttle-400"
                title={onlyOne ? undefined : `Model score ${featured.matchPercent} — a ranking score, not a probability`}
              >
                {rankingLabel}
              </span>
            ) : (
              <div className="flex flex-wrap items-center gap-2">
                <span className="pop-in rounded-md border-2 border-court-800/40 dark:border-white/30 px-2 py-0.5 text-xs font-bold uppercase tracking-widest text-ink-700 dark:text-shuttle-100">
                  Your #{featuredRank} pick
                </span>
                <button type="button" onClick={() => feature(rec.best.string.id)} className="btn-text focus-ring text-court-800 dark:text-shuttle-400 underline underline-offset-4">
                  ↩ Back to recommended
                </button>
              </div>
            )}
            <p className="mt-4 text-xs font-semibold uppercase tracking-wide text-ink-700/70 dark:text-shuttle-100/70">{featured.string.brand}</p>
            <h1 className="font-display text-4xl sm:text-5xl font-bold leading-none text-ink-900 dark:text-shuttle-50">
              {featured.string.name}
              {featuredGauge != null && <span className="ml-2 align-middle text-base font-normal text-ink-700/70 dark:text-shuttle-100/70">{featuredGauge}</span>}
            </h1>
          </div>
          <div className="w-24 sm:w-28 shrink-0 rotate-3">
            <ImageSwiper front={featured.string.imageUrl} back={featured.string.imageBackUrl} label={`${featured.string.brand} ${featured.string.name}`} placeholderText={featured.string.name} />
          </div>
        </div>
        {heroReason && <p className="mt-3 text-ink-700/90 dark:text-shuttle-100/90">{heroReason}</p>}
        <p className="mt-2 text-xs text-ink-700/80 dark:text-shuttle-100/80">
          {onlyOne
            ? `We have no other ${rec.brand} string to compare it with. The numbers are ${rec.brand}'s own, not our testing.`
            : `Ranked among ${rec.brand} strings on ${rec.brand}'s own published ratings, not on our testing.`}
        </p>

        <div className="mt-5 flex flex-wrap items-baseline gap-x-3 border-t border-dashed border-court-900/20 dark:border-white/20 pt-4">
          <span className="text-xs font-semibold uppercase tracking-wide text-ink-700/70 dark:text-shuttle-100/70">Tension{tensionIsProvisional ? ' · check your racket first' : ''}</span>
          <span className="font-display text-3xl font-bold text-ink-900 dark:text-shuttle-50">{formatKg(tension.recommendedKg)}</span>
          <span className="text-ink-700/70 dark:text-shuttle-100/70">≈ {formatLbs(tension.recommendedKg)}</span>
        </div>
        <p className="text-xs text-ink-700/70 dark:text-shuttle-100/70">How tightly the strings are pulled — tell this number to whoever strings your racket.</p>
        <TensionReason tension={tension} className="mt-2" />
        {!answers.level && !knowsTensionAndFeel(answers) && <p className="mt-2 text-xs text-ink-700/80 dark:text-shuttle-100/80">You skipped your level, so this is the tension for a typical club player.</p>}

        {/* Racket maximum: checked right here, not hidden in a fold — the default is only an assumption. */}
        {answers.maxTensionKnown === 'yes' && typeof answers.maxTensionValue === 'number' ? (
          <p className="mt-3 text-sm font-semibold text-court-700 dark:text-shuttle-400">
            ✓ Within your racket's maximum of {answers.maxTensionValue.toFixed(1)} kg ({Math.round(answers.maxTensionValue / 0.45359237)} lbs).
          </p>
        ) : (
          <div role="note" className="mt-3 rounded-xl border-2 border-amber-500/70 bg-amber-500/10 p-3 text-sm">
            <p className="font-semibold text-ink-900 dark:text-shuttle-50">Check your racket's maximum before stringing.</p>
            <p className="mt-0.5 text-ink-700/90 dark:text-shuttle-100/90">
              It's printed on the shaft or near the T-joint, e.g. “20–28 lbs” — enter the higher number, in kg or lbs. We assumed 12.5 kg (common for Yonex); some beginner rackets allow only 9–10 kg.
            </p>
            {onChangeAnswers && <RacketMaxInput className="mt-2" onChange={(kg) => onChangeAnswers({ ...answers, maxTensionKnown: 'yes', maxTensionValue: kg })} />}
          </div>
        )}
        <p className="mt-1 text-sm text-ink-700/80 dark:text-shuttle-100/80">
          {formatKg(tension.lowerKg)} for easier power{tension.higherKg != null ? ` · ${formatKg(tension.higherKg)} for more control` : ''}
        </p>
        {isRecommended && rec.bestAvailable && (
          <p className="mt-3 text-xs font-semibold text-shuttle-700 dark:text-shuttle-400">Not in stock right now — best available: {rec.bestAvailable.string.name} ({rec.bestAvailable.matchPercent}%)</p>
        )}

        {/* The action that matters sits in the card itself — visible as soon as the result appears, no scrolling. */}
        <div className="mt-5 flex gap-2">
          {whatsAppUrl && (
            <a href={whatsAppUrl} target="_blank" rel="noopener noreferrer" data-sound="pluck" className="btn btn-primary press focus-ring flex-1 px-3">
              <Icon name="chat" /> Ask {CONTACT.name} · WhatsApp
            </a>
          )}
          <button
            type="button"
            onClick={shareResult}
            className="btn btn-outline press focus-ring"
          >
            {shareState === 'copied' ? '✓ Link copied' : '↗ Share'}
          </button>
        </div>
      </section>

      {/* into the Setup Workshop with this exact build, to play around with racket, string and tension */}
      <button
        type="button"
        onClick={() => {
          writeWorkshopPreset(typeof window === 'undefined' ? null : window.sessionStorage, { stringId: featured.string.id, tensionKg: tension.recommendedKg, racketMaxKg })
          window.location.hash = 'workshop'
        }}
        className="paper press focus-ring mt-4 w-full px-4 py-3 text-left flex items-center justify-between gap-3 cursor-pointer"
      >
        <span>
          <span className="block font-semibold text-ink-900 dark:text-shuttle-50">Tweak this setup in the Workshop</span>
          <span className="block text-sm text-ink-700/80 dark:text-shuttle-100/80">Try another racket balance, string or tension and see what changes.</span>
        </span>
        <span aria-hidden="true" className="text-xl text-shuttle-700 dark:text-shuttle-400">→</span>
      </button>

      {/* 2 — the alternatives, one line each, one tap to show them at the top */}
      {others.length > 0 && <section aria-labelledby="alternatives-heading" className="mt-6">
        <h2 id="alternatives-heading" className="px-1 text-xs font-semibold uppercase tracking-wide text-ink-700/70 dark:text-shuttle-100/70">
          {isRecommended ? 'Also a good fit' : 'Your other matches'}
        </h2>
        <ul className="mt-2 space-y-2.5">
          {others.map((s, i) => {
            const isBest = s.string.id === rec.best.string.id
            const why = isBest ? `Your best ${rec.brand} match.` : buildPodiumAlternativeReason(s, rec.best, undefined, undefined)
            return (
              <MatchRow key={s.string.id} string={s.string} why={why} index={i} onSelect={() => feature(s.string.id)}>
                {s.matchPercent === rec.best.matchPercent ? 'tied · ' : rec.best.matchPercent - s.matchPercent <= 2 ? 'close · ' : ''}score {s.matchPercent}
              </MatchRow>
            )
          })}
        </ul>
      </section>}

      {/* Other brands: each maker's own best match, without a score, because the scales can't be compared */}
      <section aria-labelledby="other-brands-heading" className="mt-6">
        <h2 id="other-brands-heading" className="px-1 text-xs font-semibold uppercase tracking-wide text-ink-700/70 dark:text-shuttle-100/70">
          From other brands
        </h2>
        <ul className="mt-2 space-y-2.5">
          {otherBrands.map((r, i) => (
            <MatchRow key={r.brand} string={r.best.string} why={r.ranked.length > 1 ? `The best ${r.brand} match for your answers.` : makerRatingText(r.best.string, wishes) || `Our only ${r.brand} string.`} index={others.length + i} onSelect={() => feature(r.best.string.id)}>
              {r.brand}
            </MatchRow>
          ))}
        </ul>
        <p className="mt-2 px-1 text-xs text-ink-700/80 dark:text-shuttle-100/80">
          Each maker rates only its own strings, so we don't rank brands against each other.{missingBrands.length > 0 && answers.level === 'beginner' && ` ${missingBrands.join(' and ')} ${missingBrands.length > 1 ? 'are' : 'is'} missing because we only have thinner strings from them, and beginners get 0.68 mm or thicker.`}
        </p>
      </section>

      {/* 3 — everything else, closed until asked for */}
      <div className="mt-6 space-y-2.5">
        {onChangeAnswers && (
          <Fold title="Fine-tune your tension">
            <FineTune answers={answers} onChange={onChangeAnswers} tension={tension} />
          </Fold>
        )}
        <Fold title={isRecommended ? `Why ${featured.string.name}?` : 'Details and comparison'}>
          <MakerRatingsTable strings={rec.topThree} wishes={wishes} maker={MAKERS[rec.brand]} />
          <div className="mt-4 text-center">
            <button type="button" onClick={handleCompareClick} className="btn btn-outline focus-ring">
              Compare in the Workshop
            </button>
          </div>
        </Fold>
        <Fold title={`Ask ${CONTACT.name} · how this works`}>
          <StringingEnquiry
            racketMaxKg={racketMaxKg}
            stringBrand={featured.string.brand}
            stringName={featured.string.name}
            tensionKg={tension.recommendedKg}
            matchPercent={matchPercent}
            rank={onlyOne ? undefined : featuredRank}
            dataSourceLabel={DATA_SOURCE_NOTE[DATA_SOURCE]}
            answers={answers}
            dataSource={DATA_SOURCE}
          />
          <h3 className="mt-6 font-display font-bold text-ink-900 dark:text-shuttle-50">How this result is made</h3>
          <p className="text-sm">{DATA_SOURCE_NOTE[DATA_SOURCE]}</p>
          <StringBasics className="mt-4" />
          <DisclaimerBox className="mt-4" />
        </Fold>
      </div>

      <div className="mt-8 text-center">
        <button type="button" onClick={onRetake} className="btn-text focus-ring text-court-800 dark:text-shuttle-400 underline underline-offset-4">
          Retake the quiz
        </button>
      </div>

    </div>
  )
}

/** One other string to choose, with a short note (its score or its brand) on the right. */
function MatchRow({ string, why, index, onSelect, children }: { string: StringItem; why: string; index: number; onSelect: () => void; children: ReactNode }) {
  return (
    <li className="deal" style={{ ['--deal-i' as string]: index + 2 }}>
      <button type="button" onClick={onSelect} data-sound="flick" className="paper press focus-ring w-full rounded-2xl px-4 py-3 text-left flex items-center gap-3 cursor-pointer">
        <span className="reel block h-12 w-12 shrink-0 !p-[10px]" aria-hidden="true">
          <span className="reel-core grid place-items-center overflow-hidden">
            {string.imageUrl ? <img src={string.imageUrl} alt="" className="h-full w-full object-contain p-[12%]" loading="lazy" /> : <span className="font-display text-[11px] font-bold text-ink-900 whitespace-nowrap">{string.name.split(' ')[0]}</span>}
          </span>
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex items-baseline justify-between gap-2">
            <span className="font-display font-bold text-ink-900 dark:text-shuttle-50">{string.name}</span>
            <span className="text-xs tabular-nums text-ink-700/70 dark:text-shuttle-100/70">{children}</span>
          </span>
          <span className="block text-sm text-ink-700/80 dark:text-shuttle-100/80">{why}</span>
        </span>
      </button>
    </li>
  )
}

/** Where the number comes from, and what stopped it from following the answers. */
function TensionReason({ tension, className = '' }: { tension: TensionRecommendation; className?: string }) {
  return (
    <div className={`text-sm text-ink-700/90 dark:text-shuttle-100/90 ${className}`}>
      <p>{tension.explanation}</p>
      {tension.limit && <p className="mt-1 font-semibold text-ink-900 dark:text-shuttle-50">{tension.limit.message}</p>}
    </div>
  )
}

/** Optional details that change the tension, never the string. */
function FineTune({ answers, onChange, tension }: { answers: QuizAnswers; onChange: (next: QuizAnswers) => void; tension: TensionRecommendation }) {
  // Once the player has judged their own tension, how much power they make no longer changes it.
  const power = knowsTensionAndFeel(answers) ? undefined : getQuestion('powerGeneration')
  return (
    <div className="space-y-5">
      {power && (
        <fieldset>
          <legend className="text-sm font-semibold text-ink-900 dark:text-shuttle-50">{power.title}</legend>
          <div className="mt-2 flex flex-wrap gap-2">
            {power.options.map((o) => (
              <button
                key={o.id}
                type="button"
                aria-pressed={answers.powerGeneration === o.id}
                onClick={() => onChange({ ...answers, powerGeneration: answers.powerGeneration === o.id ? undefined : o.id })}
                className="chip focus-ring"
              >
                {o.label}
              </button>
            ))}
          </div>
        </fieldset>
      )}
      <label className="min-h-10 flex items-center gap-2 text-sm font-semibold text-ink-900 dark:text-shuttle-50 cursor-pointer">
        <input
          type="checkbox"
          checked={answers.restringReason === 'mishitBreakage'}
          onChange={(e) => onChange({ ...answers, restringReason: e.target.checked ? 'mishitBreakage' : undefined })}
          className="h-4 w-4 accent-shuttle-500"
        />
        My strings often break from mishits
      </label>
      <TensionFields answers={answers} onChange={onChange} showRacketMax={false} />
      {/* The result card is off screen here, so the new number is repeated next to the answers. */}
      <div role="status" className="border-t border-dashed border-court-900/20 dark:border-white/20 pt-4">
        <p className="font-display text-lg font-bold text-ink-900 dark:text-shuttle-50">
          Your tension: {formatKg(tension.recommendedKg)} <span className="text-sm font-normal">≈ {formatLbs(tension.recommendedKg)}</span>
        </p>
        <TensionReason tension={tension} className="mt-1" />
      </div>
      {tension.limit?.reason === 'assumedRacket' && <RacketMaxInput onChange={(kg) => onChange({ ...answers, maxTensionKnown: 'yes', maxTensionValue: kg })} />}
    </div>
  )
}

/** A closed-by-default paper fold for everything that isn't the result itself. */
function Fold({ title, children }: { title: string; children: ReactNode }) {
  return (
    <details className="paper group rounded-2xl">
      <summary className="focus-ring flex cursor-pointer list-none items-center justify-between gap-3 rounded-2xl px-4 py-3.5 font-semibold text-ink-900 dark:text-shuttle-50 [&::-webkit-details-marker]:hidden">
        {title}
        <span aria-hidden="true" className="text-shuttle-700 dark:text-shuttle-400 transition-transform duration-200 group-open:rotate-180">
          ▾
        </span>
      </summary>
      <div className="px-4 pb-4">{children}</div>
    </details>
  )
}
