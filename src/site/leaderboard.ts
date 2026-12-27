/** Çip sıralaması önbelleği: her istekte bütün profilleri taramak yerine en iyi 50 oyuncu ayrı tutulur. */
export interface TopRow { token: string; name: string; chips: number }
export const TOP_KEEP = 50
export const TOP_SHOW = 10

/** Bir oyuncunun yeni çip değerini önbelleğe işler; listeyi sıralı ve en fazla TOP_KEEP satır tutar. */
export function updateTop(top: TopRow[], row: TopRow): TopRow[] {
  const rest = top.filter((r) => r.token !== row.token)
  const lowest = rest.length >= TOP_KEEP ? rest[rest.length - 1].chips : -Infinity
  if (rest.length >= TOP_KEEP && row.chips <= lowest) return rest
  return [...rest, row].sort((a, b) => b.chips - a.chips).slice(0, TOP_KEEP)
}

/** Dışarıya gösterilen satırlar: anahtar gizlenir. */
export const publicTop = (top: TopRow[]) => top.slice(0, TOP_SHOW).map(({ name, chips }) => ({ name, chips }))
