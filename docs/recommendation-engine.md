# Recommendation engine

## What the site uses now: manufacturer data only

Since December 2026, Find my string uses `src/logic/makerFinder.ts`. It asks two questions (level
and up to two wishes) and ranks Yonex and Li-Ning strings, each brand in its own list, on the maker's
published ratings. Wishes count for 80%
and the average of all five ratings for 20%. Beginners only get strings of 0.68 mm or
thicker.

Hands-on ratings, web research, the detailed quiz, the feel map, the answer tree and the engine
described below are kept in the code but don't decide the result. They can come back one at a time.

Known limits of the manufacturer data:

- BG80 and BG65 can never come first, because Exbolt 68 has equal or higher ratings on all five points.
- It has no rating for mishits, tension loss, shuttle grip, net play or suitability for beginners.
- Brands can't be ranked against each other. Read as a share of the maximum (10 for Li-Ning, 11 for
  Yonex), Li-Ning wins 11 of 16 wish combinations. Read as plain numbers, Yonex wins 15 and one is a tie.
- Only No.1 Boost and No.7 can come first for Li-Ning, because they are rated equal or higher than
  No.1 and No.5 on every point.

Sources checked in December 2026:

- Li-Ning: the ratings in the catalogue match li-ning-europe.eu (No.1, No.5, No.7) and
  sg.lining.studio (No.1 Boost). The Singapore page gives No.7 only 6 for power, the European page 8.
  The catalogue uses the European one.
- Ashaway: ashawayusa.com rates power, control and durability, but not comfort or sound. The sound rating
  in the catalogue has no maker source. Not ranked.
- Victor: no ratings found on the Victor pages that could be read. The numbers in the catalogue match a
  shop page (yumo.ca). Not ranked.

## Tension

`src/logic/tensionRecommendation.ts` is separate from string scoring and is still in use. The numbers
are in `src/config/tensionRules.ts`. They are our own guideline, not manufacturer data: no
manufacturer source with a tension per level was found (checked December 2026).

- If the player knows their tension and how it feels, that is the starting point. "More power" goes
  0.5 kg down, "more control" 0.5 kg up, "about right" stays. Frequent mishits lower it only when the
  player is happy with it. Level, goal, power and string gauge don't move it.
- Otherwise it starts from the level and adjusts for goal, power, gauge and mishits.
- Upper limits come from the racket (12.5 kg assumed when unknown; the crosses are strung 0.5 kg above
  the stated number), the level and, if one is set, the string's own maximum in the catalogue. 15.4 kg
  is the ceiling for everyone.
- With a checked racket, the level limit doesn't apply to players who enter their tension and how it
  feels: it is their own choice. Beginners keep it unless they are happy as they are.
- When a limit changes the number, `limit` says which one, and the page shows its message. It asks for
  the racket's maximum only when entering it can really change the result.

# The earlier engine (paused)

`src/logic/recommendationEngine.ts`'s `recommendStrings(answers, pool?,
specialistProfiles?)` is a pure function — same inputs always produce the
same output, no network calls, no side effects. This is what makes
shareable result links (`src/logic/resultShareState.ts`) and browser
regression tests (`scripts/testCalibration.ts` and others) possible: a
result can be reproduced exactly from its inputs alone.

## Scoring

Every quiz answer nudges a weighted profile across five manufacturer
rating dimensions (repulsion, control, durability, comfort/shock
absorption, hitting sound) — see `src/config/recommendationWeights.ts`
for the exact per-answer weights. Each catalog string is scored against
that profile; strings that specifically excel at what the player
prioritized are favored over strings that are just generally decent
across every dimension. The result is `topThree` (the top 3 by match
percent, in ranked order — `topThree[0]` is always the same object as
`best`), plus a cross-brand alternative and a specialist-choice pick when
one is genuinely differentiated.

Availability (in-stock/low-stock/unavailable) is never part of the score
itself — it's surfaced separately (`bestAvailable`) so an out-of-stock
string can still be the honest best match, with the best available
alternative shown alongside it rather than silently substituted in.

## Data-source toggle (manufacturer vs. specialist)

`src/logic/dataSourcePreference.ts`'s `resolveSpecialistProfiles()` is
the entire implementation: manufacturer-only mode passes `{}` as the
`specialistProfiles` argument, manufacturer+specialist mode passes the
real map through unchanged. `recommendStrings()` itself was never
modified for this — it already produced manufacturer-only scoring
whenever given an empty specialist-profile map, so the toggle is purely
a display/input-selection choice at the call site, not a second scoring
path. The chosen mode's human-readable label
(`DATA_SOURCE_NOTE`) is shown near the result so it's always clear which
data the ranking is based on.

## String Map ("feel map")

`src/logic/stringMapPosition.ts`'s `computeStringMapPosition()` derives a
string's 2D position from real data fields — never a hardcoded per-string
coordinate. Horizontal axis (Maximum Hold ↔ Quick Repulsion) comes
directly from the manufacturer `repulsion` rating, optionally nudged by a
capped amount from a specialist's `shuttleGripHold` assessment. Vertical
axis (Soft Feel ↔ Hard Feel) uses the most specific signal available, in
order: specialist `softness`/`directness` dimensions, then `comfort`,
then the specialist's coarser `feel` label, then manufacturer
`shockAbsorption` as a last resort, and only a documented neutral
midpoint when nothing at all is known. Every position is honestly
"directional," never presented as a precise measurement.

## Match percentage — human labels

`src/logic/matchLabel.ts`'s `getMatchLabel()` buckets the exact match
percentage into Excellent/Great/Good/Fair Match. The precise percentage
is still always shown — never hidden — but the human label is given more
visual weight, since a 94%-vs-93% comparison implies more measurement
precision than the underlying scoring actually has.

## Explanations

`src/logic/recommendationExplanation.ts` builds every human-readable
reason shown to a player — headline, strengths/trade-offs, and the
one-sentence podium reasons (`buildPodiumBestReason`/
`buildPodiumAlternativeReason`) — entirely from the engine's own already-
computed output (top dimensions, specialist profile). It never
introduces a second, independent judgment about why a string was
recommended.

## What's deliberately never touched by this phase's UI work

Per the project's own scope discipline, no phase since the engine's
initial build has changed its actual scoring math, weights, or tension
rules as a side effect of a UI/presentation change — every UI-facing
addition (podium, String Map, data-source toggle, shareable results)
consumes the engine's existing output or adds a purely optional
parameter with a default that reproduces prior behavior exactly. See
`docs/CHANGELOG.md` for the phase-by-phase detail of when and why each
optional parameter was added.
