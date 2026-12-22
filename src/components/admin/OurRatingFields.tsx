import { deriveDimensions } from '../../logic/mapPlacement'
import { CONFIDENCE_OPTIONS, DIMENSION_OPTIONS, EXPERIENCE_SOURCE_OPTIONS, FEEL_OPTIONS, type SpecialistFormErrors, type SpecialistFormInput } from '../../services/specialistAdminService'
import { FieldError, SelectField, TextArea, TextField } from './fields'
import { CONFIDENCE_LABEL, FEEL_LABEL, SOURCE_LABEL } from './labels'
import SpecialistMapPlacer from './SpecialistMapPlacer'

interface Props {
  stringId: string
  input: SpecialistFormInput
  errors: SpecialistFormErrors
  disabled: boolean
  onChange: (change: Partial<SpecialistFormInput>) => void
}

/** What we say about a string ourselves, apart from the maker's numbers. */
export default function OurRatingFields({ stringId, input, errors, disabled, onChange }: Props) {
  const text = (key: Exclude<keyof SpecialistFormInput, 'dimensions' | 'mapPlacement'>, label: string) => ({
    label,
    value: input[key],
    error: errors[key],
    disabled,
    onChange: (value: string) => onChange({ [key]: value }),
  })
  const fromMap = input.mapPlacement ? deriveDimensions(input.mapPlacement) : {}

  return (
    <>
      <SelectField {...text('feel', 'Feel')} options={[['', 'Not set'], ...FEEL_OPTIONS.map((f) => [f, FEEL_LABEL[f]] as const)]} />
      <TextArea {...text('strengths', 'Good at (one per line)')} />
      <TextArea {...text('weaknesses', 'Not so good at (one per line)')} />
      <TextArea {...text('subjectiveNotes', 'In your own words')} />
      <div className="grid gap-4 sm:grid-cols-2">
        <SelectField {...text('experienceSource', 'Where this comes from')} options={EXPERIENCE_SOURCE_OPTIONS.map((s) => [s, SOURCE_LABEL[s]] as const)} />
        <SelectField {...text('confidence', 'How sure it is')} options={CONFIDENCE_OPTIONS.map((c) => [c, CONFIDENCE_LABEL[c]] as const)} />
        <TextField {...text('reviewer', 'Rated by')} />
        <TextField {...text('specialistTags', 'Tags')} placeholder="hard-hitter, fast-doubles" />
      </div>
      <details>
        <summary className="focus-ring min-h-10 cursor-pointer py-2 text-sm font-semibold">Place on the feel map</summary>
        <div className="pt-2">
          <SpecialistMapPlacer stringId={stringId} value={input.mapPlacement} onChange={(mapPlacement) => onChange({ mapPlacement })} manualDimensions={input.dimensions} feel={input.feel} disabled={disabled} />
          <FieldError message={errors.mapPlacement} />
        </div>
      </details>
      <details open={errors.dimensions ? true : undefined}>
        <summary className="focus-ring min-h-10 cursor-pointer py-2 text-sm font-semibold">Single values, 1 to 5</summary>
        <p className="mb-3 text-xs text-ink-700/80 dark:text-shuttle-100/70">"Find my string" uses these. An empty field uses the feel map or the maker's data.</p>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {DIMENSION_OPTIONS.map(({ key, label }) => (
            <TextField
              key={key}
              label={label}
              value={input.dimensions[key] ?? ''}
              onChange={(value) => onChange({ dimensions: { ...input.dimensions, [key]: value } })}
              error={errors.dimensions?.[key]}
              disabled={disabled}
              placeholder={fromMap[key] != null ? `${fromMap[key]} from map` : '–'}
              numeric
            />
          ))}
        </div>
      </details>
    </>
  )
}
