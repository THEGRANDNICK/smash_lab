export type AdminResult<T> = { ok: true; data: T } | { ok: false; error: string }

/** Admin pages show errors instead of crashing: a thrown error becomes a result they can display. */
export async function attempt<T>(work: () => Promise<T>): Promise<AdminResult<T>> {
  try {
    return { ok: true, data: await work() }
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) }
  }
}
