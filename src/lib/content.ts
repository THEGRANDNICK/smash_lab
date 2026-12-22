// The site's data, built into the bundle: no request, no loading state, no second fallback copy.
// Edited through the admin area (lib/githubStore.ts) or by hand; checked by lib/contentCheck.ts.
import json from '../data/content.json' with { type: 'json' }
import type { Content } from '../types/content.js'

export const content = json as unknown as Content
