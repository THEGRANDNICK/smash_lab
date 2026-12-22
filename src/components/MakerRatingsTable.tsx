import { DIMENSIONS, type Dimension } from '../config/recommendationWeights'
import { RATING_LABEL, type Maker } from '../logic/makerFinder'
import type { ScoredString } from '../logic/recommendationEngine'

/** The manufacturer's own numbers behind the ranking, with the player's wishes marked. */
export default function MakerRatingsTable({ strings, wishes, maker }: { strings: ScoredString[]; wishes: Dimension[]; maker: Maker }) {
  const rows = [...DIMENSIONS].sort((a, b) => Number(wishes.includes(b)) - Number(wishes.includes(a)))
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm text-ink-900 dark:text-shuttle-50">
        <caption className="sr-only">Manufacturer ratings out of {maker.outOf} for your top strings</caption>
        <thead>
          <tr>
            <th scope="col" className="py-2 pr-2 text-left font-semibold">Out of {maker.outOf}</th>
            {strings.map((s) => (
              <th key={s.string.id} scope="col" className="px-2 py-2 text-right font-semibold">{s.string.name}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((d) => {
            const wished = wishes.includes(d)
            return (
              <tr key={d} className={`border-t border-court-900/10 dark:border-white/10 ${wished ? 'font-bold' : ''}`}>
                <th scope="row" className={`py-2 pr-2 text-left ${wished ? 'font-bold' : 'font-normal'}`}>
                  {RATING_LABEL[d]}
                  {wished && <span className="ml-1 text-xs text-shuttle-700 dark:text-shuttle-400">your wish</span>}
                </th>
                {strings.map((s) => (
                  <td key={s.string.id} className="px-2 py-2 text-right tabular-nums">{maker.rates.includes(d) ? s.string[d] : 'not rated'}</td>
                ))}
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
