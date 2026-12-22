import { useState } from 'react'
import { CATEGORY_OPTIONS, type CatalogFormErrors, type CatalogFormInput } from '../../services/catalogAdminService'
import { resolveImageUrl } from '../../services/catalogService'
import { RatingSlider, SelectField, TextArea, TextField } from './fields'

interface Props {
  input: CatalogFormInput
  errors: CatalogFormErrors
  disabled: boolean
  onChange: (change: Partial<CatalogFormInput>) => void
}

const CATEGORY_LABEL = { repulsion: 'Repulsion', control: 'Control', durability: 'Durability' }

/** The five ratings the maker prints on the packet. */
export function MakerRatingFields({ input, errors, disabled, onChange }: Props) {
  const slider = (key: 'repulsion' | 'control' | 'durability' | 'hittingSound' | 'shockAbsorption', label: string) => ({
    label,
    value: input[key],
    error: errors[key],
    disabled,
    onChange: (value: string) => onChange({ [key]: value }),
  })
  return (
    <>
      <RatingSlider {...slider('repulsion', 'Repulsion')} />
      <RatingSlider {...slider('control', 'Control')} />
      <RatingSlider {...slider('durability', 'Durability')} />
      <RatingSlider {...slider('hittingSound', 'Hitting sound')} />
      <RatingSlider {...slider('shockAbsorption', 'Softness')} nullable ends={['Hard', 'Soft']} />
    </>
  )
}

/** Name, description, picture, link and everything else that is rarely changed. */
export function DetailFields({ input, errors, disabled, onChange }: Props) {
  const text = (key: keyof CatalogFormInput, label: string) => ({
    label,
    value: input[key] as string,
    error: errors[key],
    disabled,
    onChange: (value: string) => onChange({ [key]: value }),
  })
  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField {...text('brand', 'Brand')} />
        <TextField {...text('name', 'Name')} />
        <SelectField {...text('category', 'Best at')} options={[['', 'Choose…'], ...CATEGORY_OPTIONS.map((c) => [c, CATEGORY_LABEL[c]] as const)]} />
        <TextField {...text('gauge', 'Thickness in mm')} numeric />
      </div>
      <TextArea {...text('description', 'Description')} />
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField {...text('stringCost', 'Price in €')} numeric />
        <TextField {...text('popularityRank', 'Place in the club favourites')} numeric hint="1 is the most popular. Empty means it isn't on the start page." />
        <TextField {...text('recommendedMin', 'Lowest tension in kg')} numeric />
        <TextField {...text('recommendedMax', 'Highest tension in kg')} numeric />
      </div>
      <TextField {...text('colors', 'Colours it is sold in')} placeholder="Yellow, Pink, White" />
      <TextField {...text('productUrl', "Link to the maker's page")} placeholder="https://…" />
      <div>
        <TextField {...text('imageUrl', 'Picture')} placeholder="https://…" />
        {input.imageUrl.trim() !== '' && <Picture key={input.imageUrl} url={resolveImageUrl(input.imageUrl.trim())} />}
      </div>
      <label className="flex min-h-10 cursor-pointer items-center gap-2 text-sm font-semibold">
        <input type="checkbox" checked={input.isHybrid} onChange={(e) => onChange({ isHybrid: e.target.checked })} disabled={disabled} className="focus-ring h-4 w-4" />
        Hybrid: different main and cross strings
      </label>
      {input.isHybrid && (
        <div className="grid gap-6 sm:grid-cols-2">
          {(['main', 'cross'] as const).map((side) => (
            <fieldset key={side} className="space-y-3">
              <legend className="mb-2 font-display font-bold">{side === 'main' ? 'Main string' : 'Cross string'}</legend>
              <TextField {...text(`${side}Gauge`, 'Thickness in mm')} numeric />
              <TextField {...text(`${side}Color`, 'Colour')} />
              <TextField {...text(`${side}Material`, 'Material')} />
              <TextField {...text(`${side}Construction`, 'Construction')} />
              <TextField {...text(`${side}Coating`, 'Coating')} />
            </fieldset>
          ))}
        </div>
      )}
    </>
  )
}

function Picture({ url }: { url: string }) {
  const [broken, setBroken] = useState(false)
  if (broken) return <p className="mt-2 text-xs text-ink-700/80 dark:text-shuttle-100/70">This picture can't be shown. A newly imported one appears after publishing.</p>
  return <img src={url} alt="" referrerPolicy="no-referrer" onError={() => setBroken(true)} className="mt-2 h-24 w-24 rounded-lg border-2 border-court-900/10 object-cover dark:border-white/10" />
}
