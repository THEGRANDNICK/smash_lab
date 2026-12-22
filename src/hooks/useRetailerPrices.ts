import { content } from '../lib/content.js'
import { publicListings, type RetailerListing } from '../services/retailerPriceService.js'

const listings = publicListings(content)

/** Where to buy, by string id. Part of the build, so there is nothing to wait for. */
export function useRetailerPrices(): Record<string, RetailerListing[]> {
  return listings
}
