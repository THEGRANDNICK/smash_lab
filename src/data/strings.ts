// The string catalog as the app uses it. The data itself lives in content.json (edited in the
// admin area, or by hand); this file has the types and turns the rows into StringItem[].
// Nothing else in the app should hard-code string data.

import { content } from '../lib/content.js'
import { mapCatalogRows } from '../services/catalogService.js'
import { mapInventoryRows, mergeInventoryIntoCatalog } from '../services/inventoryService.js'

export type StockLevel = 'in-stock' | 'low-stock' | 'unavailable'

export type StringCategory = 'repulsion' | 'control' | 'durability'

export interface StringTensionMeta {
  /** Gauge in mm, if known (thinner strings tend to feel livelier). For a hybrid string (see isHybrid below), this is left unset — use mainString.gauge / crossString.gauge instead, since a hybrid has no single overall gauge. */
  gauge?: number
  /** Small kg nudge applied on top of the base tension recommendation (-0.5 to +0.5 typical). */
  tensionAdjustment?: number
  /** Recommended tension window in kg for this string specifically. */
  recommendedMin?: number
  recommendedMax?: number
  tensionNotes?: string
}

/**
 * Sparse metadata for one side (main or cross) of a hybrid string —
 * display/admin detail only, never a recommendation input. The manufacturer
 * ratings on StringItem itself (repulsion/durability/control/etc.) already
 * describe the hybrid as a whole exactly as a normal string's ratings do;
 * this is purely "what is this side actually made of" detail.
 */
export interface HybridStringMeta {
  /** Gauge in mm. */
  gauge?: number
  material?: string
  construction?: string
  coating?: string
  color?: string
}

export interface StringItem {
  id: string
  brand: string
  name: string
  category: StringCategory
  /** 0-11 relative ratings as supplied by the stringer — decimals allowed (e.g. 9.5), one decimal place. */
  repulsion: number
  durability: number
  hittingSound: number
  shockAbsorption: number | null // null = unknown
  control: number
  stock: StockLevel
  /** Cost of the string itself in EUR. Kept separate from the service fee. */
  stringCost: number | null // null = price not set yet
  colors?: string[]
  /**
   * The specific physical color of the stock currently on hand — set only
   * by mergeInventoryIntoCatalog() from the inventory row's color
   * (see services/inventoryService.ts). Display-only, like `stock` above:
   * never a recommendation input. Takes priority over `colors` for
   * display purposes when both are present, since it names the one
   * color actually in stock rather than the full range of options the
   * string ships in.
   */
  inventoryColor?: string
  /** True for a dual-string (main+cross) construction, e.g. Yonex AeroBite. Display/admin metadata only — the recommendation engine scores the hybrid as a whole via the ratings above, exactly like any other string; it never special-cases isHybrid. */
  isHybrid?: boolean
  /** Only meaningful when isHybrid is true. */
  mainString?: HybridStringMeta
  /** Only meaningful when isHybrid is true. */
  crossString?: HybridStringMeta
  /**
   * Real-world playing character — feel, shuttle hold, smash response,
   * durability behavior, trade-offs, etc. Kept deliberately separate from
   * the numeric ratings above: those are manufacturer-derived, this is
   * descriptive nuance (manufacturer positioning, community consensus, or
   * this stringer's own observations, worded accordingly).
   */
  notes?: string
  tension?: StringTensionMeta
  /**
   * Lower number = more popular. Reflects what's actually common among
   * players at this stringer's own club — not global sales data. Leave
   * unset for strings with no particular popularity signal.
   */
  popularityRank?: number
  /**
   * Official manufacturer product page, if confidently known and stable.
   * Rendered as a small "View on Yonex"-style external link — never
   * required, and never guessed when uncertain.
   */
  productUrl?: string
  /** Front of the retail packet, stored with the site in public/string-images/. */
  imageUrl?: string
  /** Back of the retail packet (front is imageUrl). Set by the admin image importer. */
  imageBackUrl?: string
}

export const strings: StringItem[] = mergeInventoryIntoCatalog(mapCatalogRows(content.strings).items, mapInventoryRows(content.inventory))

export function getString(id: string): StringItem | undefined {
  return strings.find((s) => s.id === id)
}
