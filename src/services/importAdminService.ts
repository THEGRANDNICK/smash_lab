// I/O for the two admin importers (Admin → Imports). All decisions (what is valid, what changes,
// what gets merged) live in the pure modules logic/imagePack.ts and logic/researchPack.ts; this
// file only reads zips, hashes and resizes images, and saves through lib/githubStore.ts.

import { unzip } from 'fflate'
import { changeContent, readContent, type NewFile } from '../lib/githubStore.js'
import { attempt, type AdminResult } from './adminResult.js'
import { upsertProfileRow, type SpecialistUpsertFields } from './specialistAdminService.js'
import type { Confidence, ExperienceSource, SpecialistDimensionKey, SpecialistFeel } from '../data/stringSpecialistProfiles.js'
import type { StringImageMetaJson } from '../types/content.js'
import { fitWithin, sniffImageType, storagePath, type ImageSide } from '../logic/imagePack.js'
import type { ExistingProfile } from '../logic/researchPack.js'

export type { AdminResult }

const MAX_ZIP_BYTES = 80 * 1024 * 1024
const MAX_ENTRY_BYTES = 15 * 1024 * 1024
/** Long side of stored images. Plenty for a card or a detail page, a fraction of the original size. */
export const IMAGE_MAX_SIDE = 900

/**
 * Reads a zip in the browser. Only flat entries (no folders) are returned; anything with a path,
 * and anything too large, is skipped — so a malicious zip can't smuggle in nested or huge files.
 */
export async function readZip(file: File): Promise<Record<string, Uint8Array>> {
  if (file.size > MAX_ZIP_BYTES) throw new Error(`The zip is ${(file.size / 1024 / 1024).toFixed(0)} MB — the limit is ${MAX_ZIP_BYTES / 1024 / 1024} MB.`)
  const bytes = new Uint8Array(await file.arrayBuffer())
  const entries = await new Promise<Record<string, Uint8Array>>((resolve, reject) =>
    unzip(
      bytes,
      { filter: (f) => !f.name.includes('/') && !f.name.includes('\\') && !f.name.includes('..') && f.originalSize <= MAX_ENTRY_BYTES },
      (err, data) => (err ? reject(err) : resolve(data)),
    ),
  )
  // Some zips wrap everything in one folder: if nothing is at the root, read that folder's files instead.
  if (Object.keys(entries).length > 0) return entries
  const nested = await new Promise<Record<string, Uint8Array>>((resolve, reject) =>
    unzip(bytes, { filter: (f) => f.name.split('/').length === 2 && !f.name.includes('..') && f.originalSize <= MAX_ENTRY_BYTES }, (err, data) => (err ? reject(err) : resolve(data))),
  )
  return Object.fromEntries(Object.entries(nested).map(([name, data]) => [name.split('/')[1], data]).filter(([name]) => name !== ''))
}

export function readJson(bytes: Uint8Array): unknown {
  return JSON.parse(new TextDecoder().decode(bytes))
}

export async function sha256Hex(bytes: Uint8Array): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', bytes.slice().buffer)
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

/**
 * Decodes the real image (never trusting the extension), scales it down to IMAGE_MAX_SIDE and
 * re-encodes it as WebP (JPEG on browsers that can't encode WebP). Transparency is kept for WebP,
 * and filled white for the JPEG fallback so packets don't end up on black.
 */
export async function prepareImage(bytes: Uint8Array): Promise<{ blob: Blob; extension: string; width: number; height: number }> {
  const type = sniffImageType(bytes)
  if (!type) throw new Error('Not a real JPEG or PNG file.')
  const bitmap = await createImageBitmap(new Blob([bytes.slice().buffer], { type }))
  const { width, height } = fitWithin(bitmap.width, bitmap.height, IMAGE_MAX_SIDE)
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('This browser cannot process images.')
  const toBlob = (mime: string, quality: number) => new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, mime, quality))

  ctx.drawImage(bitmap, 0, 0, width, height)
  const webp = await toBlob('image/webp', 0.85)
  if (webp && webp.type === 'image/webp') return { blob: webp, extension: 'webp', width, height }

  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, width, height)
  ctx.drawImage(bitmap, 0, 0, width, height)
  const jpeg = await toBlob('image/jpeg', 0.88)
  if (!jpeg) throw new Error('Could not encode the image.')
  return { blob: jpeg, extension: 'jpg', width, height }
}

export interface CatalogImageState {
  id: string
  imageUrl: string | null
  imageBackUrl: string | null
  meta: StringImageMetaJson | null
}

/** Every catalog string with its current images — the importer only ever writes to these ids. */
export function fetchCatalogImageState(): Promise<AdminResult<CatalogImageState[]>> {
  return attempt(async () =>
    (await readContent()).strings.map((row) => ({ id: row.id, imageUrl: row.image_url, imageBackUrl: row.image_back_url ?? null, meta: row.image_meta ?? null })),
  )
}

/** The file one prepared picture is saved as. Its address in the data is the path without "public/". */
export function imageFile(stringId: string, side: ImageSide, sha256: string, image: { blob: Blob; extension: string }): { address: string; file: NewFile } {
  const address = `string-images/${storagePath(stringId, side, sha256, image.extension)}`
  return { address, file: { path: `public/${address}`, blob: image.blob } }
}

/** Saves a string's new pictures and points the string at them, in one commit. */
export function saveStringImages(stringId: string, update: { image_url?: string; image_back_url?: string; image_meta: StringImageMetaJson }, files: NewFile[]): Promise<AdminResult<void>> {
  return attempt(() =>
    changeContent(
      `Pictures: ${stringId}`,
      (content) => {
        const row = content.strings.find((s) => s.id === stringId)
        if (!row) throw new Error(`"${stringId}" is not in the catalog (add it in Catalog first).`)
        Object.assign(row, update, { updated_at: new Date().toISOString() })
      },
      files,
    ),
  )
}

/** Current ratings, in the shape the research merge needs. */
export function fetchExistingProfiles(): Promise<AdminResult<Record<string, ExistingProfile>>> {
  return attempt(async () => {
    const out: Record<string, ExistingProfile> = {}
    for (const row of (await readContent()).specialist_profiles) {
      out[row.string_id] = {
        experienceSource: row.experience_source as ExperienceSource,
        confidence: row.confidence as Confidence,
        feel: (row.feel as SpecialistFeel | null) ?? null,
        dimensions: row.dimensions as Partial<Record<SpecialistDimensionKey, number>>,
        dimensionConfidence: (row.dimension_confidence ?? {}) as Partial<Record<SpecialistDimensionKey, Confidence>>,
        strengths: row.strengths ?? [],
        weaknesses: row.weaknesses ?? [],
        specialistTags: row.specialist_tags ?? [],
        researchImport: (row.research_import as ExistingProfile['researchImport'] | null | undefined) ?? null,
      }
    }
    return out
  })
}

/** Writes merged ratings: a new row for strings without ratings, only the given fields otherwise. */
export function writeProfileRow(row: Record<string, unknown>): Promise<AdminResult<void>> {
  const { string_id: stringId, ...fields } = row
  return attempt(() =>
    changeContent(`Research ratings: ${String(stringId)}`, (content) => {
      upsertProfileRow(content, String(stringId), fields as Partial<SpecialistUpsertFields>)
    }),
  )
}
