import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Content } from '../types/content.js'
import { content as live } from './content.js'
import { FakeGithub } from './fakeGithub.testing.js'
import { DRAFT, changeContent, connect, discardEdits, forgetToken, getToken, publish, readContent, unpublishedEdits } from './githubStore.js'
import { createString, deleteString } from '../services/catalogAdminService.js'
import { createRetailer, deleteRetailer, updateRetailer } from '../services/retailerAdminService.js'
import { createRetailerListing } from '../services/retailerListingAdminService.js'
import { deleteSpecialistProfile, upsertSpecialistProfile } from '../services/specialistAdminService.js'

let github: FakeGithub
const parse = (text: string | undefined) => JSON.parse(text!) as Content
const rename = (index: number, name: string) => (c: Content) => {
  c.strings[index].name = name
}

beforeEach(async () => {
  github = new FakeGithub(JSON.stringify(live))
  const kept = new Map<string, string>()
  vi.stubGlobal('localStorage', { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => kept.set(k, v), removeItem: (k: string) => kept.delete(k) })
  vi.stubGlobal('fetch', async (url: string, init: { method: string; headers: Record<string, string>; body?: string }) => {
    const { status, json } = github.handle(init.method, url, init.headers.Authorization, init.body ? JSON.parse(init.body) : undefined)
    return new Response(status === 204 ? null : JSON.stringify(json), { status })
  })
  await connect('good-token')
})

describe('token', () => {
  it('is kept only when GitHub accepts it', async () => {
    forgetToken()
    await expect(connect('wrong')).rejects.toThrow(/does not accept this token/)
    expect(getToken()).toBeNull()
    await connect('good-token')
    expect(getToken()).toBe('good-token')
  })

  it('sends nothing at all without a token', async () => {
    forgetToken()
    github.log = []
    await expect(readContent()).rejects.toThrow('Not connected')
    expect(github.log).toEqual([])
  })
})

describe('saving', () => {
  it('commits to the draft branch and leaves main alone', async () => {
    const before = github.refs.main
    await changeContent('Rename', rename(0, 'Ünïcode ⚡'))
    expect(github.refs.main).toBe(before)
    expect(parse(github.file(DRAFT)).strings[0].name).toBe('Ünïcode ⚡')
    expect((await readContent()).strings[0].name).toBe('Ünïcode ⚡')
    expect(await unpublishedEdits()).toEqual(['Rename'])
  })

  it('stores a picture in the same commit', async () => {
    await changeContent('Picture', () => {}, [{ path: 'public/string-images/x/front-1.webp', blob: new Blob([new Uint8Array([0, 200, 255])]) }])
    expect(github.file(DRAFT, 'public/string-images/x/front-1.webp')).toBe(btoa('\u0000\u00c8\u00ff'))
    expect(await unpublishedEdits()).toHaveLength(1)
  })

  it('refuses data that would break the site', async () => {
    await expect(changeContent('Bad', (c) => void (c.strings[0].repulsion = 50))).rejects.toThrow(/repulsion/)
    await expect(changeContent('Bad', (c) => void c.strings.push(c.strings[0]))).rejects.toThrow(/duplicate/)
    await expect(changeContent('Bad', (c) => void (c.strings = c.strings.filter((s) => s.id !== c.inventory[0].string_id)))).rejects.toThrow(/not in the catalog/)
    expect(github.refs[DRAFT]).toBeUndefined()
  })

  it.each(['first edit', 'later edit'])('keeps both edits when two people save at once (%s)', async (when) => {
    if (when === 'later edit') await changeContent('Earlier', rename(2, 'Earlier'))
    github.beforeRefUpdate = () => {
      const parent = github.refs[DRAFT] ?? github.refs.main
      const other = parse(github.commits[parent].files['src/data/content.json'])
      other.strings[1].name = 'Theirs'
      github.refs[DRAFT] = github.commit({ 'src/data/content.json': JSON.stringify(other) }, 'Theirs', [parent])
    }
    await changeContent('Mine', rename(0, 'Mine'))
    const saved = parse(github.file(DRAFT))
    expect([saved.strings[0].name, saved.strings[1].name]).toEqual(['Mine', 'Theirs'])
  })

  it('works through an admin service and reports errors as text', async () => {
    const { id, name } = live.retailers[0]
    const ok = await updateRetailer(id, { name, country: 'DE' }, 0)
    expect(ok.ok).toBe(true)
    expect((await readContent()).retailers[0].country).toBe('DE')
    github.token = 'revoked'
    const bad = await updateRetailer(id, { name }, 0)
    expect(bad).toEqual({ ok: false, error: expect.stringContaining('does not accept this token') })
  })
})

describe('admin services', () => {
  const base = { brand: 'Test', name: 'One', category: 'control', repulsion: 5, durability: 5, hitting_sound: 5, control: 5 } as const

  it('adds a string with ratings and a price, then deletes all of it', async () => {
    expect((await createString({ id: 'test-one', ...base })).ok).toBe(true)
    expect(await createString({ id: 'test-one', ...base })).toMatchObject({ ok: false, error: expect.stringContaining('already exists') })
    expect((await upsertSpecialistProfile('test-one', { experience_source: 'club', confidence: 'low', dimensions: { comfort: 3 } } as Parameters<typeof upsertSpecialistProfile>[1])).ok).toBe(true)
    expect((await createRetailerListing({ string_id: 'test-one', retailer_id: live.retailers[0].id, price: 9.5 })).ok).toBe(true)
    const added = await readContent()
    expect(added.strings.find((r) => r.id === 'test-one')).toMatchObject({ name: 'One', shock_absorption: null })

    expect((await deleteString('test-one')).ok).toBe(true)
    expect(JSON.stringify(await readContent())).not.toContain('test-one')
    expect((await readContent()).strings).toEqual(live.strings)
  })

  it('removes only the ratings of one string', async () => {
    const id = live.specialist_profiles[0].string_id
    expect((await deleteSpecialistProfile(id)).ok).toBe(true)
    expect((await readContent()).specialist_profiles).toEqual(live.specialist_profiles.slice(1))
  })

  it('gives a new shop its own number and keeps a shop that still has prices', async () => {
    const made = await createRetailer({ name: 'New shop' })
    expect(made.ok && live.retailers.every((r) => r.id !== made.data.id)).toBe(true)
    const used = live.retailer_prices[0].retailer_id
    expect((await deleteRetailer(used, 1)).ok).toBe(false)
    expect((await readContent()).retailers.some((r) => r.id === used)).toBe(true)
  })
})

describe('publishing', () => {
  it('merges every edit into main as one pull request and removes the draft', async () => {
    await changeContent('One', rename(0, 'One'))
    await changeContent('Two', rename(1, 'Two'))
    await publish()
    expect(github.pulls).toMatchObject([{ title: 'Admin: 2 edits', open: false }])
    expect(parse(github.file('main')).strings.slice(0, 2).map((s) => s.name)).toEqual(['One', 'Two'])
    expect(github.refs[DRAFT]).toBeUndefined()
    expect(await unpublishedEdits()).toEqual([])
  })

  it('waits while GitHub checks whether it can merge', async () => {
    vi.useFakeTimers()
    try {
      await changeContent('One', rename(0, 'One'))
      github.mergeRefusals = 2
      const done = publish()
      await vi.runAllTimersAsync()
      await done
      expect(parse(github.file('main')).strings[0].name).toBe('One')
    } finally {
      vi.useRealTimers()
    }
  })

  it('keeps the edits and links the pull request when GitHub refuses to merge', async () => {
    vi.useFakeTimers()
    try {
      await changeContent('One', rename(0, 'One'))
      github.mergeRefusals = 99
      const failed = expect(publish()).rejects.toThrow(/Your edits are safe.*pull\/1/)
      await vi.runAllTimersAsync()
      await failed
      expect(await unpublishedEdits()).toEqual(['One'])
      github.mergeRefusals = 0
      await publish()
      expect(github.pulls).toHaveLength(1)
    } finally {
      vi.useRealTimers()
    }
  })

  it('does nothing when there is nothing to publish', async () => {
    await publish()
    expect(github.pulls).toEqual([])
  })

  it('discards edits', async () => {
    await changeContent('One', rename(0, 'One'))
    await discardEdits()
    expect((await readContent()).strings[0].name).toBe(live.strings[0].name)
  })
})
