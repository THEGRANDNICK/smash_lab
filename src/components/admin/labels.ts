import type { Confidence, ExperienceSource, SpecialistFeel } from '../../data/stringSpecialistProfiles'
import type { StockLevel } from '../../data/strings'
import type { PackageType } from '../../types/content'

export const STOCK_OPTIONS: readonly (readonly [StockLevel, string])[] = [
  ['in-stock', 'In stock'],
  ['low-stock', 'Low'],
  ['unavailable', 'Not in stock'],
]

export const PACKAGE_OPTIONS: readonly (readonly [PackageType, string])[] = [
  ['unknown', 'Not set'],
  ['reel', 'Reel'],
  ['set', 'Single set'],
  ['mixed', 'Reel and sets'],
]

export const FEEL_LABEL: Record<SpecialistFeel, string> = { hard: 'Hard', medium: 'Medium', soft: 'Soft' }

export const SOURCE_LABEL: Record<ExperienceSource, string> = {
  personal: 'Own experience',
  club: 'Club players',
  'stringing-observation': 'Seen while stringing',
  manufacturer: 'Maker',
  community: 'Research online',
  mixed: 'Mixed',
}

export const CONFIDENCE_LABEL: Record<Confidence, string> = { 'very-high': 'Very sure', high: 'Sure', medium: 'Fairly sure', low: 'Not very sure', unknown: "Don't know" }
