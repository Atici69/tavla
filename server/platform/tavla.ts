import { recordMatch } from './players'
import type { GameMeta, GameResult } from '../../src/shared/profile'

/** Tavla eli bitince sonuç ortak maç geçmişine de yazılır (Tavla'nın kendi profili aynen sürer). */
export async function tavlaMatch(db: D1Database, code: string, result: GameResult, meta: GameMeta) {
  if (result.winner.token === result.loser.token) return
  await recordMatch(db, {
    id: `tavla:${code || 'masa'}:${meta.at}`, game: 'tavla', code,
    seats: [
      { okeyToken: '', tavlaToken: result.winner.token, seat: 0, outcome: 'win', score: Math.max(0, result.points), name: result.winner.name },
      { okeyToken: '', tavlaToken: result.loser.token, seat: 1, outcome: 'loss', score: 0, name: result.loser.name },
    ],
    detail: { kind: meta.kind, mode: meta.mode, points: result.points },
  }, meta.at)
}
