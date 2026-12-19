/** One week's line of the schedule: a match (home hosts at their bar) or a bye. */
export interface ScheduleSlot {
  week: number
  date: string
  home_id: string
  away_id: string | null
}

const addDays = (iso: string, days: number) => {
  const [y, m, d] = iso.split("-").map(Number)
  const t = new Date(y, m - 1, d + days)
  return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, "0")}-${String(t.getDate()).padStart(2, "0")}`
}

/**
 * Double round robin: every team plays every other team twice, once at each team's home bar.
 * With an odd number of teams, one team has a bye each week, so every team gets 2 byes.
 * (13 teams = 26 weeks: 24 matches and 2 byes each.) Weeks are 7 days apart from the start date.
 */
export function makeSchedule(teamIds: string[], startDate: string): ScheduleSlot[] {
  const teams: (string | null)[] = [...teamIds]
  if (teams.length < 2) return []
  if (teams.length % 2 === 1) teams.push(null) // null = bye
  const n = teams.length
  const rounds = n - 1
  const firstHalf: [string | null, string | null][][] = []

  // Circle method: the first team stays put, the rest rotate one place each week.
  let ring = teams.slice(1)
  for (let r = 0; r < rounds; r++) {
    const order = [teams[0], ...ring]
    const pairs: [string | null, string | null][] = []
    for (let i = 0; i < n / 2; i++) {
      let a = order[i]
      let b = order[n - 1 - i]
      // Berger tables: the fixed team alternates every week, and in the other pairs the team
      // that has rotated into the top half hosts. That keeps home and away alternating closely.
      if (i === 0 ? r % 2 === 1 : i % 2 === 1) [a, b] = [b, a]
      pairs.push([a, b])
    }
    firstHalf.push(pairs)
    ring = [ring[ring.length - 1], ...ring.slice(0, -1)]
  }

  // Second half: the same weeks again with the hosts swapped.
  const all = [...firstHalf, ...firstHalf.map((w) => w.map(([a, b]) => [b, a] as [string | null, string | null]))]
  const out: ScheduleSlot[] = []
  all.forEach((pairs, i) => {
    const week = i + 1
    const date = addDays(startDate, 7 * i)
    for (const [home, away] of pairs) {
      if (home === null && away === null) continue
      if (home === null || away === null) out.push({ week, date, home_id: (home ?? away)!, away_id: null })
      else out.push({ week, date, home_id: home, away_id: away })
    }
  })
  return out
}
