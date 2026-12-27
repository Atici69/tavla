import { ensureSchema } from './db'
import { schema as competitionSchema } from './competition'
import type { PlayerRow } from './players'

/**
 * KVKK: oyuncunun kendi verilerini görmesi (erişim hakkı) ve silmesi (silme hakkı).
 * Silinen: oyuncu kaydı, oturumlar, arkadaşlıklar, davet kodu, bildirimler, engeller, gönderdiği şikâyetler,
 * maç satırları, istatistik, rozet, görev ödülleri. Başlamış turnuva tablosunda adı "Silinmiş oyuncu" olur.
 * Oyun kayıtlarının kendisi (kim kazandı bilgisi olmadan) kalır; kimseyle ilişkilendirilemez.
 */
export async function exportPlayerData(db: D1Database, player: PlayerRow) {
  await ensureSchema(db); await competitionSchema(db)
  const all = (sql: string, ...args: unknown[]) => db.prepare(sql).bind(...args).all().then((r) => r.results)
  const id = player.id
  return {
    olusturuldu: new Date().toISOString(),
    oyuncu: { id, ad: player.name, avatar: player.avatar, bagli_hesap: player.provider ?? null, dil: player.locale, kayit: new Date(player.created_at).toISOString(), son_gorulme: new Date(player.seen_at).toISOString() },
    istatistik: await all('SELECT game, played, wins FROM game_stats WHERE player_id = ?', id),
    rozetler: await all('SELECT badge, at FROM badges WHERE player_id = ?', id),
    maclar: await all('SELECT mp.match_id, m.game, mp.outcome, mp.score, mp.ended_at FROM match_players mp JOIN matches m ON m.id = mp.match_id WHERE mp.player_id = ? ORDER BY mp.ended_at DESC', id),
    arkadasliklar: await all('SELECT CASE WHEN a = ? THEN b ELSE a END AS oyuncu, status, at FROM friendships WHERE a = ? OR b = ?', id, id, id),
    engellediklerin: await all('SELECT blocked_id, at FROM blocks WHERE player_id = ?', id),
    bildirimler: await all('SELECT kind, data, at, seen FROM notifications WHERE player_id = ?', id),
    sikayetlerin: await all('SELECT target, reason, context, text, at, status FROM reports WHERE reporter = ?', id),
    gorevler: await all('SELECT period_key, quest, xp, at FROM quest_claims WHERE player_id = ?', id),
    turnuvalar: await all('SELECT tid, name, at FROM tournament_players WHERE player_id = ?', id),
  }
}

export async function deletePlayerData(db: D1Database, id: string) {
  await ensureSchema(db); await competitionSchema(db)
  const q = (sql: string, ...args: unknown[]) => db.prepare(sql).bind(...args)
  await db.batch([
    q('DELETE FROM sessions WHERE player_id = ?', id),
    q('DELETE FROM tickets WHERE player_id = ?', id),
    q('DELETE FROM friendships WHERE a = ? OR b = ?', id, id),
    q('DELETE FROM invites WHERE player_id = ?', id),
    q('DELETE FROM notifications WHERE player_id = ?', id),
    q('DELETE FROM blocks WHERE player_id = ? OR blocked_id = ?', id, id),
    q('DELETE FROM reports WHERE reporter = ?', id),
    q('DELETE FROM match_players WHERE player_id = ?', id),
    q('DELETE FROM game_stats WHERE player_id = ?', id),
    q('DELETE FROM badges WHERE player_id = ?', id),
    q('DELETE FROM quest_claims WHERE player_id = ?', id),
    q("DELETE FROM tournament_players WHERE player_id = ? AND tid IN (SELECT id FROM tournaments WHERE status = 'kayit')", id),
    q("UPDATE tournament_players SET name = 'Silinmiş oyuncu' WHERE player_id = ?", id),
    q('DELETE FROM players WHERE id = ?', id),
  ])
}

/** Oyunların kendi kayıtları: Okey çip profili ve Tavla profili de silinir. Bağlantılar yoksa (yerel test) atlanır. */
export interface PrivacyEnv {
  DB?: D1Database
  OKEY_PROFILES?: { idFromName(name: string): DurableObjectId; get(id: DurableObjectId): { fetch(input: string, init?: RequestInit): Promise<Response> } }
  PROFILES?: { idFromName(name: string): DurableObjectId; get(id: DurableObjectId): unknown }
}

export async function forgetPlayer(env: PrivacyEnv, player: PlayerRow) {
  if (player.okey_token && env.OKEY_PROFILES) {
    await env.OKEY_PROFILES.get(env.OKEY_PROFILES.idFromName('all')).fetch('https://profiles/internal/sil', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token: player.okey_token }),
    })
  }
  if (player.tavla_token && env.PROFILES) {
    await (env.PROFILES.get(env.PROFILES.idFromName('oyuncular')) as { forget(token: string): Promise<void> }).forget(player.tavla_token)
  }
  if (env.DB) await deletePlayerData(env.DB, player.id)
}
