// The catalog as it was in December 2026, frozen. Tests that pin exact results use it, so they
// check the code and not the data: editing a rating in the admin area must never fail them.
// The real data has its own checks in src/lib/content.test.ts.
import type { StringItem } from '../../src/data/strings.js'
import json from './catalog.json' with { type: 'json' }

export const strings = json as StringItem[]
