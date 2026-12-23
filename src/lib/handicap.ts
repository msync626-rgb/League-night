import type { Game, LeagueData, Side } from "./types"
import { points } from "./scoring"

/**
 * Handicap suggestions, one per player for each new match they finish.
 *
 * The idea: two players' handicap gap is how many balls apart they should finish in a game. A 6.0 against a 4.5 should
 * win by about 1.5 balls. For each recent game we compare the real margin with that expected margin, using both players'
 * handicaps on the night. If a player keeps beating the expected margin, their handicap goes up; if they keep falling
 * short, it comes down. Run-outs add a little on top.
 */
export const HCP_RULES = {
  /** How many of a player's most recent games count. */
  window: 20,
  /** Games needed before any suggestion is made. */
  minGames: 6,
  /** Most a handicap moves in one review. */
  maxStep: 0.3,
  /** Smaller moves than this are left alone, so handicaps don't wobble after every match. */
  deadband: 0.1,
  /** Shrinks the estimate when there are few games: with N games, N / (N + shrink) of the gap is used. */
  shrink: 15,
  /** Extra credit added to a game's result for run-outs. */
  bonus: { br: 0.5, tr: 0.3, eb: 0.2 },
  min: 3.0,
  max: 8.0,
}

export interface HcpSuggestion {
  id: string
  current: number
  /** The handicap the numbers point to (before the cap). */
  target: number
  /** What to change it to now (within the cap). Equal to current when no change is needed. */
  suggested: number
  change: number
  games: number
  avgPts: number
  winPct: number
  /** The handicap their recent games play like: their handicap on each night plus how far they beat or missed it. */
  playsLike: number
  runOuts: number
  /** Plain-language reason for the suggestion. */
  why: string
}

const round1 = (n: number) => Math.round(n * 10) / 10
const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n))

export function handicapSuggestions(d: LeagueData): Map<string, HcpSuggestion> {
  const R = HCP_RULES
  const byPlayer = new Map<string, { g: Game; side: Side; when: string }[]>()
  for (const g of Object.values(d.games)) {
    if (!g.winner) continue
    const when = `${d.nights[g.night_id]?.date ?? ""} ${g.round} ${g.updated_at}`
    for (const side of ["home", "away"] as Side[]) {
      const pid = side === "home" ? g.home_p : g.away_p
      if (!byPlayer.has(pid)) byPlayer.set(pid, [])
      byPlayer.get(pid)!.push({ g, side, when })
    }
  }

  const out = new Map<string, HcpSuggestion>()
  for (const [pid, list] of byPlayer) {
    const p = d.players[pid]
    if (!p) continue
    const current = Number(p.handicap)
    const recent = list.sort((a, b) => b.when.localeCompare(a.when)).slice(0, R.window)
    const n = recent.length

    let wSum = 0
    let perf = 0
    let pts = 0
    let wins = 0
    let runOuts = 0
    recent.forEach(({ g, side }, i) => {
      const [h, a] = points(g)
      const my = side === "home" ? h : a
      const op = side === "home" ? a : h
      const myH = Number(side === "home" ? g.home_hcp : g.away_hcp) || current
      const opH = Number(side === "home" ? g.away_hcp : g.home_hcp) || myH
      const won = g.winner === side
      let r = my - op - (myH - opH)
      if (won && g.br) r += R.bonus.br
      if (won && g.end_type === "tablerun") r += R.bonus.tr
      if (won && g.eb) r += R.bonus.eb
      if (won && (g.br || g.end_type === "tablerun" || g.eb)) runOuts++
      // Newer games count more: the newest counts fully, the oldest in the window about half.
      const w = 1 - (0.5 * i) / Math.max(1, R.window - 1)
      perf += (myH + r) * w
      wSum += w
      pts += my
      if (won) wins++
    })

    // Each game is judged against the handicap the player had that night, so a change approved earlier isn't counted twice.
    const playsLike = wSum ? perf / wSum : current
    const target = clamp(round1(current + (playsLike - current) * (n / (n + R.shrink))), R.min, R.max)
    let change = round1(clamp(target - current, -R.maxStep, R.maxStep))
    // One change for each new match: the last change used up every match finished by then.
    const used = new Set(p.hcp_reviewed_nights ?? [])
    const newMatch = list.some(({ g }) => d.nights[g.night_id]?.status === "final" && !used.has(g.night_id))
    if (!newMatch || n < R.minGames || Math.abs(target - current) < R.deadband) change = 0
    const suggested = clamp(round1(current + change), R.min, R.max)
    change = round1(suggested - current)

    const why =
      !newMatch && used.size > 0
        ? "Already changed since their last match. The next check comes after they finish another one."
        : n < R.minGames
          ? `Needs ${R.minGames - n} more game${R.minGames - n === 1 ? "" : "s"} before a suggestion.`
          : !newMatch
            ? "The check comes once their match is finished."
            : change === 0
              ? `Playing about at their handicap over the last ${n} games.`
              : `Playing like a ${clamp(playsLike, R.min, R.max).toFixed(1)} over the last ${n} games${
                  runOuts ? `, with ${runOuts} run-out${runOuts === 1 ? "" : "s"}` : ""
                }.`

    out.set(pid, {
      id: pid,
      current,
      target,
      suggested,
      change,
      games: n,
      avgPts: n ? pts / n : 0,
      winPct: n ? wins / n : 0,
      playsLike,
      runOuts,
      why,
    })
  }
  return out
}
