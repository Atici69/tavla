// Testlerde Cloudflare D1 yerine Node'un yerleşik SQLite'ı (aynı SQL lehçesi).
import { DatabaseSync } from 'node:sqlite'

class Statement {
  constructor(private db: DatabaseSync, private sql: string, private args: unknown[] = []) {}
  bind(...args: unknown[]) { return new Statement(this.db, this.sql, args) }
  private stmt() { return this.db.prepare(this.sql) }
  async first<T>() { return (this.stmt().get(...(this.args as never[])) as T | undefined) ?? null }
  async all<T>() { return { results: this.stmt().all(...(this.args as never[])) as T[], success: true, meta: {} } }
  async run() { const r = this.stmt().run(...(this.args as never[])); return { success: true, meta: { changes: Number(r.changes) } } }
}

/** D1 arayüzünün testte kullanılan kısmı: prepare/bind/first/all/run ve batch. */
export function memoryD1(): D1Database {
  const db = new DatabaseSync(':memory:')
  return {
    prepare: (sql: string) => new Statement(db, sql),
    batch: async (statements: Statement[]) => {
      db.exec('BEGIN')
      try { const out = []; for (const s of statements) out.push(await s.run()); db.exec('COMMIT'); return out } catch (e) { db.exec('ROLLBACK'); throw e }
    },
  } as unknown as D1Database
}
