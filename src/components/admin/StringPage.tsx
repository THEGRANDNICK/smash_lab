import { useEffect, useState } from 'react'
import { catalogFormInputFromRow, deleteString, emptyCatalogFormInput, suggestCatalogId, validateCatalogInput, type CatalogFormErrors, type CatalogFormInput } from '../../services/catalogAdminService'
import { resolveImageUrl } from '../../services/catalogService'
import { deleteSpecialistProfile, emptySpecialistFormInput, specialistFormInputFromRow, validateSpecialistInput, type SpecialistFormErrors, type SpecialistFormInput } from '../../services/specialistAdminService'
import { EMPTY_STOCK, fetchAdminStrings, saveString, type AdminString, type StockFields, type StringEdit } from '../../services/stringAdminService'
import { DetailFields, MakerRatingFields } from './DetailsFields'
import { ChoiceField, ConfirmButton, Drawer, SelectField, TextField } from './fields'
import { FEEL_LABEL, PACKAGE_OPTIONS, SOURCE_LABEL, STOCK_OPTIONS } from './labels'
import OurRatingFields from './OurRatingFields'

interface Form {
  stock: StockFields
  details: CatalogFormInput
  ratings: SpecialistFormInput
}

function formFor(string: AdminString | undefined): Form {
  // Ratings can only be saved with a source and a confidence, so a string without any starts with these.
  const noRatings = { ...emptySpecialistFormInput(), experienceSource: 'personal', confidence: 'medium' }
  if (!string) return { stock: EMPTY_STOCK, details: emptyCatalogFormInput(), ratings: noRatings }
  return { stock: string.stock, details: catalogFormInputFromRow(string.catalog), ratings: string.ratings.hasProfile ? specialistFormInputFromRow(string.ratings) : noRatings }
}

const isMakerRating = (field: string) => ['repulsion', 'control', 'durability', 'hittingSound', 'shockAbsorption'].includes(field)
const differs = (a: unknown, b: unknown) => JSON.stringify(a) !== JSON.stringify(b)

interface Props {
  /** null: a new string. */
  id: string | null
  onDirty: (dirty: boolean) => void
}

/** Loads the string, then shows its form. */
export default function StringPage({ id, onDirty }: Props) {
  const [loaded, setLoaded] = useState<{ strings: AdminString[]; version: number } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [version, setVersion] = useState(0)

  useEffect(() => {
    let left = false
    void fetchAdminStrings().then((result) => {
      if (left) return
      if (result.ok) setLoaded({ strings: result.data, version })
      else setError(result.error)
    })
    return () => {
      left = true
    }
  }, [version])

  if (error) return <Notice text={error} />
  if (!loaded) return <p className="py-12 text-center">Loading…</p>
  const string = loaded.strings.find((s) => s.catalog.id === id)
  if (id && !string) return <Notice text="This string doesn't exist any more." />
  return <StringForm key={loaded.version} string={string} all={loaded.strings} onDirty={onDirty} reload={() => setVersion((v) => v + 1)} />
}

function Notice({ text }: { text: string }) {
  return (
    <div role="alert" className="py-12 text-center">
      <p className="mb-2 font-semibold">{text}</p>
      <BackLink />
    </div>
  )
}

function BackLink() {
  return (
    <a href="#admin" className="focus-ring btn-text underline underline-offset-4">
      ← All strings
    </a>
  )
}

function StringForm({ string, all, onDirty, reload }: { string: AdminString | undefined; all: AdminString[]; onDirty: (dirty: boolean) => void; reload: () => void }) {
  const [saved, setSaved] = useState(() => formFor(string))
  const [form, setForm] = useState(saved)
  const [detailErrors, setDetailErrors] = useState<CatalogFormErrors>({})
  const [ratingErrors, setRatingErrors] = useState<SpecialistFormErrors>({})
  const [attempts, setAttempts] = useState(0)
  const [hasRatings, setHasRatings] = useState(string?.ratings.hasProfile ?? false)
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState<{ text: string; bad?: boolean } | null>(null)

  const stockChanged = differs(form.stock, saved.stock)
  const detailsChanged = differs(form.details, saved.details)
  const ratingsChanged = differs(form.ratings, saved.ratings)
  const dirty = stockChanged || detailsChanged || ratingsChanged

  useEffect(() => onDirty(dirty), [dirty, onDirty])
  useEffect(() => () => onDirty(false), [onDirty])

  const { details, ratings, stock } = form
  const others = all.filter((s) => s !== string).map((s) => s.catalog)
  const nameOf = (s: { brand: string; name: string }) => `${s.brand} ${s.name}`.trim().toLowerCase()
  const duplicate = details.name.trim() !== '' && others.some((o) => nameOf(o) === nameOf(details))

  function change(part: Partial<Form>) {
    setMessage(null)
    setForm((f) => ({ ...f, ...part }))
  }
  const changeStock = (part: Partial<StockFields>) => change({ stock: { ...stock, ...part } })
  const changeDetails = (part: Partial<CatalogFormInput>) => change({ details: { ...details, ...part } })

  async function save() {
    const edit: StringEdit = {}
    let id = string?.catalog.id ?? ''
    let wrong = false
    setAttempts((n) => n + 1)
    setDetailErrors({})
    setRatingErrors({})

    if (!string || detailsChanged) {
      const input = string ? details : { ...details, id: suggestCatalogId(details.brand, details.name) }
      const checked = validateCatalogInput(input, { isNew: !string, existingIds: new Set(others.map((o) => o.id)), existingBrandNamePairs: new Set() })
      if (!checked.ok) {
        // The id is made from the name, so a problem with it is a problem with the name.
        const { id: idError, ...errors } = checked.errors
        setDetailErrors(idError && !errors.name && !errors.brand ? { ...errors, name: 'There is already a string with this name.' } : errors)
        wrong = true
      } else if (string) edit.update = checked.payload.update
      else {
        edit.insert = checked.payload.insert
        id = input.id
      }
    }
    if (stockChanged) edit.stock = stock
    if (ratingsChanged) {
      const checked = validateSpecialistInput(ratings)
      if (checked.ok) edit.ratings = checked.update
      else {
        setRatingErrors(checked.errors)
        wrong = true
      }
    }
    if (wrong) {
      setMessage({ text: 'Not saved yet. Please check the fields marked in red.', bad: true })
      window.setTimeout(() => document.querySelector('form [role="alert"]')?.scrollIntoView({ block: 'center' }), 50)
      return
    }

    setSaving(true)
    const result = await saveString(id, details.name.trim(), edit)
    setSaving(false)
    if (!result.ok) return setMessage({ text: `Not saved. ${result.error}`, bad: true })
    setSaved(form)
    if (edit.ratings) setHasRatings(true)
    if (string) setMessage({ text: 'Saved.' })
    else window.location.hash = `admin/string/${id}`
  }

  async function remove(work: Promise<{ ok: true } | { ok: false; error: string }>, then: () => void) {
    setSaving(true)
    const result = await work
    setSaving(false)
    if (result.ok) then()
    else setMessage({ text: `Not deleted. ${result.error}`, bad: true })
  }

  const title = string ? string.catalog.name : 'New string'
  const makerSummary = `Repulsion ${details.repulsion} · Control ${details.control} · Durability ${details.durability} · Sound ${details.hittingSound} · Softness ${details.shockAbsorption || 'not known'}`
  const scored = Object.values(ratings.dimensions).filter((v) => v?.trim()).length
  const ratingSummary = hasRatings
    ? [ratings.feel && `${FEEL_LABEL[ratings.feel as keyof typeof FEEL_LABEL]} feel`, `${scored} single values`, SOURCE_LABEL[ratings.experienceSource as keyof typeof SOURCE_LABEL]].filter(Boolean).join(' · ')
    : 'None yet'
  const missingDetails = [!details.imageUrl.trim() && 'picture', !details.description.trim() && 'description'].filter(Boolean)
  const makerError = Object.keys(detailErrors).some(isMakerRating)
  const detailError = Object.keys(detailErrors).some((k) => !isMakerRating(k))

  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault()
        if (!saving && dirty) void save()
      }}
    >
      {dirty ? (
        <ConfirmButton ask="Leave without saving?" onConfirm={() => (window.location.hash = 'admin')}>
          ← All strings
        </ConfirmButton>
      ) : (
        <BackLink />
      )}

      <div className="mb-4 mt-1 flex items-center gap-4">
        {string?.catalog.imageUrl && <img src={resolveImageUrl(string.catalog.imageUrl)} alt="" referrerPolicy="no-referrer" onError={(e) => (e.currentTarget.hidden = true)} className="h-16 w-16 rounded-xl object-cover" />}
        <div>
          {string && <p className="text-sm text-ink-700/80 dark:text-shuttle-100/70">{string.catalog.brand}</p>}
          <h2 className="font-display text-2xl font-bold">{title}</h2>
        </div>
      </div>

      <div className="space-y-4">
        {!string && (
          <Drawer title="Name and details" summary="" openAt={attempts + 1}>
            <DetailFields input={details} errors={detailErrors} disabled={saving} onChange={changeDetails} />
          </Drawer>
        )}

        <section aria-label="Stock" className="space-y-4 rounded-2xl border-2 border-court-900/15 card-stock p-4 dark:border-white/20 sm:p-5">
          <ChoiceField label="Stock" value={stock.status} options={STOCK_OPTIONS} onChange={(status) => changeStock({ status })} disabled={saving} />
          <div className="grid grid-cols-2 gap-4">
            <TextField label="Colour" value={stock.color} onChange={(color) => changeStock({ color })} disabled={saving} placeholder={details.isHybrid ? 'White/Red' : 'White'} />
            <SelectField label="Package" value={stock.packageType} onChange={(v) => changeStock({ packageType: v as StockFields['packageType'] })} disabled={saving} options={PACKAGE_OPTIONS} />
          </div>
        </section>

        <Drawer title="Maker's ratings" summary={makerSummary} openAt={string ? (makerError ? attempts : 0) : attempts + 1}>
          <MakerRatingFields input={details} errors={detailErrors} disabled={saving} onChange={changeDetails} />
        </Drawer>

        {string && (
          <Drawer title="Our ratings" summary={ratingSummary} openAt={Object.keys(ratingErrors).length > 0 ? attempts : 0}>
            <OurRatingFields stringId={string.catalog.id} input={ratings} errors={ratingErrors} disabled={saving} onChange={(part) => change({ ratings: { ...ratings, ...part } })} />
            {hasRatings && (
              <ConfirmButton ask="Really delete our ratings?" disabled={saving} onConfirm={() => void remove(deleteSpecialistProfile(string.catalog.id), reload)}>
                Delete our ratings
              </ConfirmButton>
            )}
          </Drawer>
        )}

        {string && (
          <Drawer
            title="Name and details"
            summary={missingDetails.length > 0 ? `Missing: ${missingDetails.join(', ')}` : 'Description, picture, price, link'}
            openAt={detailError ? attempts : 0}
          >
            <DetailFields input={details} errors={detailErrors} disabled={saving} onChange={changeDetails} />
          </Drawer>
        )}
      </div>

      {duplicate && <p className="mt-4 text-sm font-semibold text-shuttle-700 dark:text-shuttle-400">Another string already has this name.</p>}

      {(dirty || message) && (
        <div className="sticky bottom-0 z-30 -mx-3 mt-4 flex flex-wrap items-center gap-3 border-t-2 border-court-900/15 bg-[#efe6d3] px-3 py-3 dark:border-white/20 dark:bg-[#1e201f]">
          {dirty && (
            <>
              <button type="submit" disabled={saving} className="focus-ring btn btn-primary">
                {saving ? 'Saving…' : 'Save'}
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => {
                  setForm(saved)
                  setDetailErrors({})
                  setRatingErrors({})
                  setMessage(null)
                }}
                className="focus-ring btn btn-outline"
              >
                Undo changes
              </button>
            </>
          )}
          <p role="status" className={`text-sm font-semibold ${message?.bad ? 'text-red-700 dark:text-red-400' : 'text-emerald-800 dark:text-emerald-400'}`}>
            {message?.text}
          </p>
        </div>
      )}

      {string && (
        <p className="mt-6 text-center">
          <ConfirmButton ask="Really delete this string and its ratings?" disabled={saving} onConfirm={() => void remove(deleteString(string.catalog.id), () => (window.location.hash = 'admin'))}>
            Delete string
          </ConfirmButton>
        </p>
      )}
    </form>
  )
}
