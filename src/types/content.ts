// Shape of src/data/content.json: everything that is edited in the admin area and shown on the
// site. One table per key, rows keyed by string id (strings, inventory, specialist_profiles) or
// by number (retailers, retailer_prices). lib/content.ts reads and checks it.

export type StockStatus = 'in-stock' | 'low-stock' | 'unavailable'
export type PackageType = 'reel' | 'set' | 'mixed' | 'unknown'
export type StringCategory = 'repulsion' | 'control' | 'durability'
export type SpecialistFeel = 'hard' | 'medium' | 'soft'
export type ExperienceSource = 'personal' | 'club' | 'stringing-observation' | 'manufacturer' | 'community' | 'mixed'
export type Confidence = 'very-high' | 'high' | 'medium' | 'low' | 'unknown'

/** retailer_prices.currency — EUR only for now (no conversion is ever performed); widen this when another currency is genuinely needed, matching the DB's own CHECK constraint. */
export type RetailerCurrency = 'EUR'
export type RetailerAvailabilityStatus = 'in_stock' | 'low_stock' | 'out_of_stock' | 'preorder' | 'discontinued' | 'unknown'
/** retailer_prices.package_type — describes what the RETAILER is selling (distinct from inventory's own PackageType, and from a string's technical gauge/hybrid metadata on public.strings). */
export type RetailerPackageType = 'set' | 'reel' | 'hybrid' | 'other'

/** Shape of the `tension_meta` jsonb column — mirrors StringTensionMeta in data/strings.ts. */
export interface TensionMetaJson {
  tensionAdjustment?: number
  recommendedMin?: number
  recommendedMax?: number
  tensionNotes?: string
}

/** Shape of the `main_string_meta` / `cross_string_meta` jsonb columns — mirrors HybridStringMeta in data/strings.ts. Display/admin metadata only, never a recommendation input. */
export interface HybridStringMetaJson {
  gauge?: number
  material?: string
  construction?: string
  coating?: string
  color?: string
}

/** Shape of the `dimensions` / `dimension_confidence` jsonb columns — mirrors SpecialistDimensions in data/stringSpecialistProfiles.ts. Sparse by design. */
export interface SpecialistDimensionsJson {
  hardHitterFit?: number
  easyPower?: number
  attackSmash?: number
  fastDoubles?: number
  flatDriveGame?: number
  controlPrecision?: number
  shuttleGripHold?: number
  netTechnical?: number
  comfort?: number
  directness?: number
  softness?: number
  tensionRetention?: number
  normalWearDurability?: number
  mishitTolerance?: number
  beginnerFriendliness?: number
  value?: number
  allRoundSuitability?: number
}

/** Per-dimension confidence overrides — same sparse key space as SpecialistDimensionsJson, values are Confidence instead of a number. */
export type SpecialistDimensionConfidenceJson = Partial<Record<keyof SpecialistDimensionsJson, Confidence>>

/** Provenance of imported packet images (see the image importer). */
export interface StringImageMetaJson {
  packId?: string
  importedAt?: string
  front?: { sha256: string; source?: string; note?: string }
  back?: { sha256: string; source?: string; note?: string }
}

/** Which specialist fields came from an imported external research pack. */
export interface ResearchImportJson {
  datasetId: string
  importedAt: string
  fields: string[]
}

/** Feel-map placement of a string (see src/logic/mapPlacement.ts). holdRepulsion/softHard are 0–1, durability 1–5. */
export interface MapPlacementJson {
  holdRepulsion: number
  softHard: number
  durability?: number
  mishit?: 'robust' | 'good' | 'normal' | 'sensitive'
}

export interface StringRow {
  id: string
  brand: string
  name: string
  category: StringCategory
  gauge_mm: number | null
  repulsion: number
  durability: number
  hitting_sound: number
  shock_absorption: number | null
  control: number
  string_cost_eur: number | null
  description: string | null
  tension_meta: TensionMetaJson | null
  popularity_rank: number | null
  product_url: string | null
  image_url: string | null
  image_back_url?: string | null
  image_meta?: StringImageMetaJson | null
  colors: string[] | null
  is_hybrid: boolean
  main_string_meta: HybridStringMetaJson | null
  cross_string_meta: HybridStringMetaJson | null
  updated_at: string
}

export interface InventoryRow {
  string_id: string
  stock_status: StockStatus
  package_type: PackageType
  color: string | null
  updated_at: string
}

export interface SpecialistProfileRow {
  string_id: string
  feel: SpecialistFeel | null
  personal_tension_min_kg: number | null
  personal_tension_max_kg: number | null
  experience_source: ExperienceSource
  confidence: Confidence
  dimensions: SpecialistDimensionsJson
  dimension_confidence: SpecialistDimensionConfidenceJson | null
  strengths: string[] | null
  weaknesses: string[] | null
  specialist_tags: string[] | null
  subjective_notes: string | null
  reviewer: string | null
  map_placement?: MapPlacementJson | null
  research_import?: ResearchImportJson | null
  updated_at: string
}

export interface RetailerRow {
  id: number
  name: string
  logo_url: string | null
  website_url: string | null
  country: string | null
  active: boolean
  updated_at: string
}

export interface RetailerPriceRow {
  id: number
  string_id: string
  retailer_id: number
  product_url: string | null
  price: number | null
  currency: RetailerCurrency
  availability_status: RetailerAvailabilityStatus
  package_type: RetailerPackageType
  package_length_m: number | null
  is_preferred: boolean
  notes: string | null
  last_checked_at: string | null
  updated_at: string
}

/** Fields a new row must bring; everything else is optional (updated_at is set on save). */
type NewRow<Row, Required extends keyof Row> = Pick<Row, Required> & Partial<Row>

export type StringInsert = NewRow<StringRow, 'id' | 'brand' | 'name' | 'category' | 'repulsion' | 'durability' | 'hitting_sound' | 'control'>
export type StringUpdate = Partial<StringRow>
export type SpecialistProfileInsert = NewRow<SpecialistProfileRow, 'string_id' | 'experience_source' | 'confidence'>
export type RetailerInsert = NewRow<RetailerRow, 'name'>
export type RetailerUpdate = Partial<RetailerRow>
export type RetailerPriceInsert = NewRow<RetailerPriceRow, 'string_id' | 'retailer_id'>
export type RetailerPriceUpdate = Partial<RetailerPriceRow>

export interface Content {
  version: 1
  strings: StringRow[]
  inventory: InventoryRow[]
  specialist_profiles: SpecialistProfileRow[]
  retailers: RetailerRow[]
  retailer_prices: RetailerPriceRow[]
}
