import { useEffect, useState } from 'react'
import { readSavedSetup, clearSavedSetup, type SavedSetup } from '../logic/savedSetup'
import { buildEnquiryMailto, buildEnquiryWhatsAppUrl } from '../logic/contactMessage'
import { formatKg } from '../logic/units'
import Icon from './Icon'

/**
 * Product feedback: "Save my setup" — a return visitor with a
 * localStorage-saved recommendation gets a one-line shortcut straight
 * back to a stringing enquiry, instead of retaking the whole quiz. Reads
 * on mount only (useEffect, not useState's initializer) so this renders
 * identically on the server-less static build before hydration touches
 * localStorage — avoids a hydration mismatch, not a functional need.
 */
export default function SavedSetupBanner() {
  const [setup, setSetup] = useState<SavedSetup | null>(null)

  useEffect(() => {
    setSetup(readSavedSetup(typeof window === 'undefined' ? null : window.localStorage))
  }, [])

  if (!setup) return null

  const details = {
    stringName: `${setup.stringBrand} ${setup.stringName}`,
    tensionKg: setup.tensionKg,
    matchPercent: setup.matchPercent,
    dataSourceLabel: setup.dataSourceLabel,
    racketModel: setup.racketModel,
  }
  const whatsAppUrl = buildEnquiryWhatsAppUrl(details)
  const mailtoUrl = buildEnquiryMailto(details)

  function handleClear() {
    clearSavedSetup(typeof window === 'undefined' ? null : window.localStorage)
    setSetup(null)
  }

  return (
    <div className="bg-court-900 text-white border-b border-white/10 px-4 py-3">
      <div className="max-w-4xl mx-auto flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm min-w-0">
          <span className="font-semibold"><Icon name="save" className="mr-1 inline align-[-0.2em]" />
            Your saved setup:</span> {setup.stringBrand} {setup.stringName} · {formatKg(setup.tensionKg)}
          {setup.racketModel && <> · {setup.racketModel}</>}
        </p>
        <div className="flex items-center gap-3 shrink-0">
          <a
            href={whatsAppUrl ?? mailtoUrl}
            target={whatsAppUrl ? '_blank' : undefined}
            rel={whatsAppUrl ? 'noopener noreferrer' : undefined}
            className="btn btn-primary focus-ring"
          >
            Ask about it
          </a>
          <button type="button" onClick={handleClear} className="btn-text focus-ring px-2 text-white/80 hover:text-white">
            Clear
          </button>
        </div>
      </div>
    </div>
  )
}
