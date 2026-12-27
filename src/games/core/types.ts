/**
 * Ortak oyun modülü kalıbı. Her yeni oyun yalnızca bu arayüzü uygulayan saf fonksiyonlar yazar;
 * masa (sıra, süre, yeniden bağlanma, izleyici, bot, sohbet, maç kaydı) ortak altyapıdan gelir.
 */
export type GameId = 'domino' | 'kizma' | 'emlak' | 'satranc' | 'dama' | 'dorttas' | 'reversi'
export type Level = 'kolay' | 'orta' | 'zor'
export type Random = () => number

export interface Result {
  /** Kazanan koltuklar (berabere ise boş). */
  winners: number[]
  /** Koltuk başına puan (oyuna göre: kalan taş, para, taş farkı…). */
  scores: number[]
  /** Kısa açıklama: "Şah mat", "Kapandı", "İflas"… */
  reason: string
}

export interface GameModule<S, A> {
  id: GameId
  /** Oyuncu sayısı seçenekleri (ör. [2, 3, 4]). */
  players: number[]
  create(players: number, random: Random): S
  /** Sırası gelen koltuk; oyun bittiyse -1. */
  turn(state: S): number
  /** Hamleyi uygular; kurala aykırıysa Error fırlatır. Zar gibi rastgelelik random ile gelir. */
  apply(state: S, seat: number, action: A, random: Random): S
  /** Koltuğa (ya da izleyiciye: null) gösterilecek durum: gizli bilgi (el, deste) saklanır. */
  view(state: S, seat: number | null): unknown
  result(state: S): Result | null
  /** Bilgisayar hamlesi; süre dolunca oyuncunun yerine de bu oynar. */
  bot(state: S, seat: number, level: Level, random: Random): A
  /** İstemciden gelen hamlenin biçim denetimi (sunucu, apply'dan önce çağırır). */
  parse(raw: unknown): A
}

export class RuleError extends Error {}
export function rule(ok: unknown, message: string): asserts ok { if (!ok) throw new RuleError(message) }

/** Testler ve tekrarlanabilir bulmacalar için tohumlu rastgele sayı (mulberry32). */
export function seeded(seed: number): Random {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export const pick = <T>(list: readonly T[], random: Random): T => list[Math.floor(random() * list.length)]
export function shuffle<T>(list: readonly T[], random: Random): T[] {
  const out = [...list]
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1))
    ;[out[i], out[j]] = [out[j], out[i]]
  }
  return out
}

/**
 * Bir botu sonuna kadar oynatır (testlerde ve oyun kuralı denetiminde kullanılır).
 * Sonsuz döngüye karşı en fazla `limit` hamle.
 */
export function playOut<S, A>(game: GameModule<S, A>, state: S, levels: Level[], random: Random, limit = 5000): { state: S; moves: number } {
  let moves = 0
  while (game.turn(state) >= 0 && moves < limit) {
    const seat = game.turn(state)
    state = game.apply(state, seat, game.bot(state, seat, levels[seat % levels.length], random), random)
    moves += 1
  }
  return { state, moves }
}
