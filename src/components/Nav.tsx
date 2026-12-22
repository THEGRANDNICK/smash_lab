import { useEffect, useState } from 'react'
import Shuttlecock from './Shuttlecock'
import SoundToggle from './SoundToggle'
import ThemeToggle from './ThemeToggle'
import Icon from './Icon'

interface NavProps {
  /** The view on screen, marked in the menu. */
  current: string
  onOpenFinder: () => void
  onOpenCompare: () => void
  onHome: () => void
}

export default function Nav({ current, onOpenFinder, onOpenCompare, onHome }: NavProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  // The look of the current page hangs on aria-current, so sighted and screen-reader users get the same marker.
  const currentPage = (page: string) => (current === page ? ('page' as const) : undefined)
  // Any page change closes the phone menu — also when it happens through a button in the page itself.
  useEffect(() => {
    const close = () => setMobileMenuOpen(false)
    window.addEventListener('hashchange', close)
    window.addEventListener('popstate', close)
    return () => {
      window.removeEventListener('hashchange', close)
      window.removeEventListener('popstate', close)
    }
  }, [])

  return (
    <header className="sticky top-0 z-40 backdrop-blur-md bg-shuttle-50/80 dark:bg-charcoal/80 border-b border-court-900/10 dark:border-white/10">
      <div className="max-w-6xl mx-auto px-3 sm:px-6 h-16 flex items-center justify-between gap-2">
        <button type="button" onClick={onHome} className="focus-ring min-h-10 flex items-center gap-1.5 sm:gap-2 font-display font-bold text-base sm:text-lg text-court-800 dark:text-shuttle-50 cursor-pointer whitespace-nowrap shrink-0">
          <Shuttlecock className="w-6 h-6 sm:w-7 sm:h-7 text-shuttle-500" />
          Smash Lab
        </button>
        <nav aria-label="Main" className="hidden md:flex items-center gap-6 text-sm font-semibold text-ink-700/70 dark:text-shuttle-100/70">
          <button type="button" onClick={onOpenCompare} aria-current={currentPage('compare')} className="btn-text focus-ring hover:text-court-800 dark:hover:text-shuttle-50 cursor-pointer aria-[current=page]:text-court-800 dark:aria-[current=page]:text-shuttle-50 aria-[current=page]:underline decoration-shuttle-500 decoration-2 underline-offset-8">
            Strings
          </button>
          <a href={`${import.meta.env.BASE_URL}#workshop`} aria-current={currentPage('workshop')} className="btn-text focus-ring hover:text-court-800 dark:hover:text-shuttle-50 aria-[current=page]:text-court-800 dark:aria-[current=page]:text-shuttle-50 aria-[current=page]:underline decoration-shuttle-500 decoration-2 underline-offset-8">
            Workshop
          </a>
          <a href={`${import.meta.env.BASE_URL}#knowledge`} aria-current={currentPage('knowledge')} className="btn-text focus-ring hover:text-court-800 dark:hover:text-shuttle-50 aria-[current=page]:text-court-800 dark:aria-[current=page]:text-shuttle-50 aria-[current=page]:underline decoration-shuttle-500 decoration-2 underline-offset-8">
            Knowledge
          </a>
          <a href={`${import.meta.env.BASE_URL}#knowledge-contact`} className="btn-text focus-ring hover:text-court-800 dark:hover:text-shuttle-50">
            Contact
          </a>
        </nav>
        <div className="flex items-center gap-1.5 sm:gap-2">
          <span className="hidden md:contents">
            <ThemeToggle />
            <SoundToggle />
          </span>
          {/* The start page and the quiz have their own main button. */}
          {current !== 'home' && current !== 'finder' && (
            <button
              type="button"
              onClick={onOpenFinder}
              className="btn btn-outline focus-ring px-3 sm:px-4 text-sm whitespace-nowrap"
            >
              Find my string
            </button>
          )}
          <button
            type="button"
            onClick={() => setMobileMenuOpen((open) => !open)}
            aria-expanded={mobileMenuOpen}
            aria-controls="mobile-nav-menu"
            aria-label={mobileMenuOpen ? 'Close menu' : 'Open menu'}
            className="focus-ring md:hidden inline-flex items-center justify-center w-10 h-10 rounded-full border-2 border-court-900/15 dark:border-white/20 text-ink-900 dark:text-shuttle-50 cursor-pointer shrink-0"
          >
            <Icon name={mobileMenuOpen ? 'close' : 'menu'} size={20} />
          </button>
        </div>
      </div>

      {mobileMenuOpen && (
        <nav id="mobile-nav-menu" aria-label="Main mobile" className="md:hidden border-t border-court-900/10 dark:border-white/10 px-4 py-3 flex flex-col gap-1 text-sm font-semibold text-ink-700/80 dark:text-shuttle-100/80">
          <button
            type="button"
            onClick={() => {
              setMobileMenuOpen(false)
              onOpenCompare()
            }}
            aria-current={currentPage('compare')}
            className="focus-ring min-h-10 text-left py-2.5 px-2 rounded-lg hover:bg-court-900/5 dark:hover:bg-white/5 cursor-pointer aria-[current=page]:text-court-800 dark:aria-[current=page]:text-shuttle-50 aria-[current=page]:underline decoration-shuttle-500 decoration-2 underline-offset-8"
          >
            Strings
          </button>
          <a href={`${import.meta.env.BASE_URL}#workshop`} onClick={() => setMobileMenuOpen(false)} aria-current={currentPage('workshop')} className="focus-ring min-h-10 py-2.5 px-2 rounded-lg hover:bg-court-900/5 dark:hover:bg-white/5 aria-[current=page]:text-court-800 dark:aria-[current=page]:text-shuttle-50 aria-[current=page]:underline decoration-shuttle-500 decoration-2 underline-offset-8">
            Workshop
          </a>
          <a href={`${import.meta.env.BASE_URL}#knowledge`} onClick={() => setMobileMenuOpen(false)} aria-current={currentPage('knowledge')} className="focus-ring min-h-10 py-2.5 px-2 rounded-lg hover:bg-court-900/5 dark:hover:bg-white/5 aria-[current=page]:text-court-800 dark:aria-[current=page]:text-shuttle-50 aria-[current=page]:underline decoration-shuttle-500 decoration-2 underline-offset-8">
            Knowledge
          </a>
          <a href={`${import.meta.env.BASE_URL}#knowledge-contact`} onClick={() => setMobileMenuOpen(false)} className="focus-ring min-h-10 py-2.5 px-2 rounded-lg hover:bg-court-900/5 dark:hover:bg-white/5">
            Contact
          </a>
          {/* on phones the theme and sound switches live here, keeping the header to three items */}
          <div className="mt-2 flex gap-2 border-t border-court-900/10 dark:border-white/10 pt-3">
            <ThemeToggle />
            <SoundToggle />
          </div>
        </nav>
      )}
    </header>
  )
}
