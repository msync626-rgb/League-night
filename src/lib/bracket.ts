/**
 * Last chance qualifier: a seeded single elimination bracket for the last 2 playoff spots.
 * The bracket is filled out to a power of two with byes for the top seeds (1 plays the lowest seed, and so on).
 * It stops when 2 teams are left: the winner of the top half and the winner of the bottom half both make the playoffs.
 */

export interface Slot {
  /** Team id, or null for a bye or a winner not decided yet. */
  team: string | null
  seed: number | null
  bye: boolean
}

export interface Match {
  key: string
  round: number
  index: number
  a: Slot
  b: Slot
  winner: string | null
  /** Decided by a bye, not played. */
  auto: boolean
}

export interface Bracket {
  size: number
  rounds: Match[][]
  /** Teams through to the playoffs (up to 2, top half first). */
  qualifiers: (string | null)[]
}

/** Standard bracket order of seeds for a bracket of n (a power of two): 1 v n, and the top 2 seeds in opposite halves. */
export function seedOrder(n: number): number[] {
  let order = [1, 2]
  while (order.length < n) {
    const m = order.length * 2
    order = order.flatMap((s) => [s, m + 1 - s])
  }
  return order.slice(0, n)
}

export function buildBracket(seeds: string[], winners: Record<string, string>): Bracket {
  const n = seeds.length
  if (n <= 2) return { size: n, rounds: [], qualifiers: [seeds[0] ?? null, seeds[1] ?? null] }
  let size = 2
  while (size < n) size *= 2
  const seedOf = new Map(seeds.map((t, i) => [t, i + 1]))
  const slot = (team: string | null, bye = false): Slot => ({ team, seed: team ? (seedOf.get(team) ?? null) : null, bye })
  const decide = (key: string, round: number, index: number, a: Slot, b: Slot): Match => {
    if (a.bye || b.bye) {
      const w = a.bye ? b.team : a.team
      return { key, round, index, a, b, winner: w, auto: true }
    }
    const w = winners[key]
    return { key, round, index, a, b, winner: w && a.team && b.team && (w === a.team || w === b.team) ? w : null, auto: false }
  }

  const rounds: Match[][] = []
  const order = seedOrder(size)
  const first: Match[] = []
  for (let i = 0; i < size / 2; i++) {
    const [sa, sb] = [order[2 * i], order[2 * i + 1]]
    const a = sa <= n ? slot(seeds[sa - 1]) : slot(null, true)
    const b = sb <= n ? slot(seeds[sb - 1]) : slot(null, true)
    first.push(decide(`0-${i}`, 0, i, a, b))
  }
  rounds.push(first)
  // Keep playing rounds until two matches are left; their winners qualify.
  while (rounds[rounds.length - 1].length > 2) {
    const prev = rounds[rounds.length - 1]
    const r = rounds.length
    const next: Match[] = []
    for (let i = 0; i < prev.length / 2; i++) {
      next.push(decide(`${r}-${i}`, r, i, slot(prev[2 * i].winner), slot(prev[2 * i + 1].winner)))
    }
    rounds.push(next)
  }
  const last = rounds[rounds.length - 1]
  return { size, rounds, qualifiers: last.map((m) => m.winner) }
}

/** Winners that still fit the bracket (drops ones made stale by changing an earlier result). */
export function validWinners(b: Bracket): Record<string, string> {
  const out: Record<string, string> = {}
  for (const r of b.rounds) for (const m of r) if (!m.auto && m.winner) out[m.key] = m.winner
  return out
}
