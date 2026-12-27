/** Durable Object deposunun testler için bellek içi taklidi (get, put, list, delete, alarm). */
export function fakeState() {
  const data = new Map<string, unknown>()
  let alarm: number | null = null
  const storage = {
    async get<T>(key: string): Promise<T | undefined> { return structuredClone(data.get(key)) as T | undefined },
    async put(key: string | Record<string, unknown>, value?: unknown) {
      if (typeof key === 'string') data.set(key, structuredClone(value))
      else for (const [k, v] of Object.entries(key)) data.set(k, structuredClone(v))
    },
    async delete(keys: string | string[]) { for (const k of Array.isArray(keys) ? keys : [keys]) data.delete(k) },
    async list<T>(options: { prefix?: string; limit?: number } = {}): Promise<Map<string, T>> {
      const rows = [...data.keys()].filter((k) => k.startsWith(options.prefix ?? '')).sort().slice(0, options.limit ?? Infinity)
      return new Map(rows.map((k) => [k, structuredClone(data.get(k)) as T]))
    },
    async getAlarm() { return alarm },
    async setAlarm(at: number) { alarm = at },
    async deleteAlarm() { alarm = null },
  }
  return { data, storage, state: { storage } }
}
