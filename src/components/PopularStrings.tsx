import type { StringItem } from '../data/strings'
import { openInWorkshop } from '../logic/workshopPreset'
import { sortStrings } from '../logic/sortStrings'
import StringTile from './StringTile'

const SHOWN = 4

/** The start page's taste of the lineup. Everything else is one tap away, so the page stays short. */
export default function PopularStrings({ strings, onBrowse }: { strings: StringItem[]; onBrowse: () => void }) {
  const popular = sortStrings(strings.filter((s) => s.popularityRank != null), 'popularity').slice(0, SHOWN)

  return (
    <section aria-labelledby="popular-heading" className="max-w-6xl mx-auto px-4 sm:px-6 pb-12 sm:pb-16">
      {popular.length > 0 && (
        <>
          <div className="text-center max-w-2xl mx-auto mb-5 sm:mb-8">
            <p className="tape">The lineup</p>
            <h2 id="popular-heading" className="mt-3 font-display text-2xl sm:text-4xl font-bold text-ink-900 dark:text-shuttle-50">
              Popular at my club
            </h2>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-4">
            {popular.map((item, index) => (
              <StringTile key={item.id} index={index} item={item} onTryInWorkshop={openInWorkshop} />
            ))}
          </div>
        </>
      )}
      <div className="mt-6 sm:mt-8 text-center">
        <button type="button" onClick={onBrowse} className="btn btn-outline press focus-ring">
          Browse all {strings.length} strings
        </button>
      </div>
    </section>
  )
}
