/** El sonu ödemeleri: hangi koltuğa ne kadar çip gider. Saf fonksiyon, sunucu ve testler kullanır. */
export interface Payout { seat: number; amount: number; win: boolean }

/**
 * winner: eli bitiren koltuk, null ise el berabere bitti (herkes ödediği ücreti geri alır).
 * paid: bu el için masa ücreti ödemiş koltuklar (bot koltuğunu el ortasında devralan ödemez, kazanç da almaz).
 * Eşli 101'de bitiren takımın iki oyuncusu potu paylaşır.
 */
export function payouts(winner: number | null, paid: boolean[], stake: number, partners: boolean): Payout[] {
  const out: Payout[] = []
  for (let seat = 0; seat < 4; seat += 1) {
    if (!paid[seat]) continue
    if (winner === null) out.push({ seat, amount: stake, win: false })
    else if (winner === seat) out.push({ seat, amount: partners ? stake * 2 : stake * 4, win: true })
    else if (partners && (winner + 2) % 4 === seat) out.push({ seat, amount: stake * 2, win: true })
  }
  return out
}

/** Çip defterine yazılan her işlemin tekil kimliği: aynı işlem tekrar gelirse ikinci kez uygulanmaz. */
export const opId = (table: string, hand: number, seat: number, kind: 'charge' | 'pay') => `${table}:${hand}:${seat}:${kind}`
