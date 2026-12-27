/** Platform veritabanı (Cloudflare D1): oyuncular, oturumlar, maç geçmişi, oyun istatistikleri, rozetler. */
const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS players (
    id TEXT PRIMARY KEY, name TEXT NOT NULL, avatar TEXT NOT NULL DEFAULT '',
    okey_token TEXT UNIQUE, tavla_token TEXT UNIQUE, provider TEXT, provider_sub TEXT,
    locale TEXT NOT NULL DEFAULT 'tr', created_at INTEGER NOT NULL, seen_at INTEGER NOT NULL)`,
  `CREATE UNIQUE INDEX IF NOT EXISTS players_provider ON players(provider, provider_sub)`,
  `CREATE TABLE IF NOT EXISTS sessions (id TEXT PRIMARY KEY, player_id TEXT NOT NULL, until INTEGER NOT NULL)`,
  `CREATE INDEX IF NOT EXISTS sessions_player ON sessions(player_id)`,
  `CREATE TABLE IF NOT EXISTS matches (id TEXT PRIMARY KEY, game TEXT NOT NULL, table_code TEXT, ended_at INTEGER NOT NULL, detail TEXT NOT NULL DEFAULT '{}')`,
  `CREATE TABLE IF NOT EXISTS match_players (
    match_id TEXT NOT NULL, player_id TEXT NOT NULL, seat INTEGER NOT NULL, outcome TEXT NOT NULL, score INTEGER NOT NULL DEFAULT 0, ended_at INTEGER NOT NULL,
    PRIMARY KEY (match_id, player_id))`,
  `CREATE INDEX IF NOT EXISTS match_players_player ON match_players(player_id, ended_at)`,
  `CREATE TABLE IF NOT EXISTS game_stats (player_id TEXT NOT NULL, game TEXT NOT NULL, played INTEGER NOT NULL DEFAULT 0, wins INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (player_id, game))`,
  `CREATE TABLE IF NOT EXISTS badges (player_id TEXT NOT NULL, badge TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (player_id, badge))`,
]

const ready = new WeakMap<D1Database, Promise<void>>()

/** Tabloları ilk kullanımda kurar (her çalışma ortamında bir kez). Var olan veriye dokunmaz. */
export function ensureSchema(db: D1Database): Promise<void> {
  let done = ready.get(db)
  if (!done) {
    done = db.batch(SCHEMA.map((sql) => db.prepare(sql))).then(() => undefined)
    done.catch(() => ready.delete(db))
    ready.set(db, done)
  }
  return done
}
