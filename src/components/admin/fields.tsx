import { useEffect, useState, type ReactNode } from 'react'

/** The building blocks every admin form uses, so all of them look and behave the same. */

const INPUT = 'focus-ring w-full min-h-11 rounded-lg border-2 border-court-900/20 dark:border-white/25 card-stock px-3 py-2 text-base sm:text-sm text-ink-900 dark:text-shuttle-50 disabled:opacity-60'
const LABEL = 'block text-sm font-semibold text-ink-900 dark:text-shuttle-50 mb-1'
const HINT = 'text-xs text-ink-700/80 dark:text-shuttle-100/70'

export function FieldError({ message }: { message?: string }) {
  if (!message) return null
  return (
    <p role="alert" className="text-xs font-semibold text-red-700 dark:text-red-400 mt-1">
      {message}
    </p>
  )
}

interface FieldProps {
  label: string
  value: string
  onChange: (value: string) => void
  error?: string
  disabled?: boolean
  placeholder?: string
  hint?: string
  /** Shows the number pad on phones. Both "." and "," work as decimal sign. */
  numeric?: boolean
}

export function TextField({ label, value, onChange, error, disabled, placeholder, hint, numeric }: FieldProps) {
  return (
    <label className="block">
      <span className={LABEL}>{label}</span>
      <input type="text" inputMode={numeric ? 'decimal' : undefined} value={value} onChange={(e) => onChange(e.target.value)} disabled={disabled} placeholder={placeholder} className={INPUT} />
      {hint && !error && <span className={`block mt-1 ${HINT}`}>{hint}</span>}
      <FieldError message={error} />
    </label>
  )
}

export function TextArea({ label, value, onChange, disabled, placeholder }: FieldProps) {
  return (
    <label className="block">
      <span className={LABEL}>{label}</span>
      <textarea rows={3} value={value} onChange={(e) => onChange(e.target.value)} disabled={disabled} placeholder={placeholder} className={INPUT} />
    </label>
  )
}

export function SelectField({ label, value, onChange, error, disabled, options }: FieldProps & { options: readonly (readonly [value: string, label: string])[] }) {
  return (
    <label className="block">
      <span className={LABEL}>{label}</span>
      <select value={value} onChange={(e) => onChange(e.target.value)} disabled={disabled} className={INPUT}>
        {options.map(([v, text]) => (
          <option key={v} value={v}>
            {text}
          </option>
        ))}
      </select>
      <FieldError message={error} />
    </label>
  )
}

/** One question with a few fixed answers, as chips. */
export function ChoiceField<T extends string | number>({ label, value, options, onChange, disabled }: { label: string; value: T | undefined; options: readonly (readonly [value: T, label: string])[]; onChange: (value: T) => void; disabled?: boolean }) {
  return (
    <fieldset>
      <legend className={LABEL}>{label}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map(([v, text]) => (
          <button key={v} type="button" disabled={disabled} aria-pressed={value === v} onClick={() => onChange(v)} className="chip focus-ring">
            {text}
          </button>
        ))}
      </div>
    </fieldset>
  )
}

interface RatingSliderProps {
  label: string
  value: string
  onChange: (value: string) => void
  error?: string
  disabled?: boolean
  /** The maker doesn't publish it for every string: adds a "Not known" box. */
  nullable?: boolean
  ends?: readonly [low: string, high: string]
}

/** A maker's rating from 0 to 11: a slider for speed, a small field for exact values like 9.5. */
export function RatingSlider({ label, value, onChange, error, disabled, nullable, ends }: RatingSliderProps) {
  const unknown = nullable && value.trim() === ''
  return (
    <div>
      <div className="flex items-center justify-between gap-3">
        <span className="text-sm font-semibold text-ink-900 dark:text-shuttle-50">{label}</span>
        <div className="flex items-center gap-3">
          {nullable && (
            <label className={`flex min-h-10 items-center gap-1.5 cursor-pointer ${HINT}`}>
              <input type="checkbox" checked={unknown} onChange={(e) => onChange(e.target.checked ? '' : '5.5')} disabled={disabled} className="focus-ring h-4 w-4" />
              Not known
            </label>
          )}
          <input type="text" inputMode="decimal" value={value} onChange={(e) => onChange(e.target.value)} disabled={disabled} placeholder="–" aria-label={`${label}, exact value`} className={`${INPUT} w-16! text-center`} />
        </div>
      </div>
      <input
        type="range"
        min={0}
        max={11}
        step={0.5}
        value={unknown ? 5.5 : Number(value.replace(',', '.')) || 0}
        onChange={(e) => onChange(e.target.value)}
        disabled={disabled || unknown}
        aria-label={label}
        className="focus-ring h-10 w-full accent-court-700 dark:accent-shuttle-500 disabled:opacity-40"
      />
      {ends && (
        <div className={`flex justify-between -mt-1 ${HINT}`} aria-hidden="true">
          <span>{ends[0]}</span>
          <span>{ends[1]}</span>
        </div>
      )}
      <FieldError message={error} />
    </div>
  )
}

/**
 * A closed drawer: its title and the most important values, everything else on tap.
 * `openAt` opens it: 0 leaves it alone, every new number opens it again (to show a field with an error).
 */
export function Drawer({ title, summary, openAt = 0, children }: { title: string; summary: string; openAt?: number; children: ReactNode }) {
  const [open, setOpen] = useState(openAt > 0)
  const [seen, setSeen] = useState(openAt)
  if (openAt !== seen) {
    setSeen(openAt)
    if (openAt > 0) setOpen(true)
  }
  return (
    <details open={open} onToggle={(e) => setOpen(e.currentTarget.open)} className="group rounded-2xl border-2 border-court-900/15 dark:border-white/20 card-stock">
      <summary className="focus-ring flex min-h-16 cursor-pointer list-none items-center gap-3 px-4 py-3 sm:px-5 [&::-webkit-details-marker]:hidden">
        <span className="min-w-0 flex-1">
          <span className="block font-display text-lg font-bold text-ink-900 dark:text-shuttle-50">{title}</span>
          <span className="block text-sm text-ink-700/80 dark:text-shuttle-100/70 group-open:hidden">{summary}</span>
        </span>
        <span className="text-sm font-semibold text-shuttle-700 dark:text-shuttle-400" aria-hidden="true">
          <span className="group-open:hidden">Open</span>
          <span className="hidden group-open:inline">Close</span>
        </span>
      </summary>
      <div className="space-y-4 px-4 pb-5 sm:px-5">{children}</div>
    </details>
  )
}

/** A button that asks again before it does something that can't be taken back. */
export function ConfirmButton({ children, ask, onConfirm, disabled, className = '' }: { children: ReactNode; ask: string; onConfirm: () => void; disabled?: boolean; className?: string }) {
  const [asking, setAsking] = useState(false)
  useEffect(() => {
    if (!asking) return
    const timer = window.setTimeout(() => setAsking(false), 4000)
    return () => window.clearTimeout(timer)
  }, [asking])
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={() => {
        if (asking) onConfirm()
        setAsking(!asking)
      }}
      className={`btn-text focus-ring underline underline-offset-4 disabled:opacity-40 ${className} ${asking ? 'text-red-700 dark:text-red-400' : ''}`}
    >
      {asking ? ask : children}
    </button>
  )
}
