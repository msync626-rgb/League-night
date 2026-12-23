import type { Game, GameResult, League, LeagueData, Night, Player, Side } from "./types"

/** Points for [home, away]. The winner always gets 10 (7 balls + 3 for the 8). The loser keeps the balls they made. */
export function points(g: Pick<GameResult, "winner" | "loser_balls">): [number, number] {
  if (!g.winner) return [0, 0]
  return g.winner === "home" ? [10, g.loser_balls] : [g.loser_balls, 10]
}

export const other = (s: Side): Side => (s === "home" ? "away" : "home")

export function gamesOf(d: LeagueData, nightId: string): Game[] {
  return Object.values(d.games)
    .filter((g) => g.night_id === nightId)
    .sort((a, b) => a.round - b.round || a.slot - b.slot)
}

export function totals(games: Game[]): [number, number] {
  return games.reduce<[number, number]>(
    (t, g) => {
      const p = points(g)
      return [t[0] + p[0], t[1] + p[1]]
    },
    [0, 0],
  )
}

export function roster(d: LeagueData, teamId: string | null | undefined): Player[] {
  if (!teamId) return []
  return Object.values(d.players)
    .filter((p) => p.team_id === teamId)
    .sort((a, b) => a.name.localeCompare(b.name))
}

export function sortedTeams(d: LeagueData) {
  return Object.values(d.teams).sort((a, b) => a.name.localeCompare(b.name))
}

export function sortedNights(d: LeagueData): Night[] {
  return Object.values(d.nights).sort(
    (a, b) => b.date.localeCompare(a.date) || b.created_at.localeCompare(a.created_at),
  )
}

export const teamName = (d: LeagueData, id: string | null | undefined) => (id && d.teams[id]?.name) || "Team"
export const playerName = (d: LeagueData, id: string | null | undefined) => (id && d.players[id]?.name) || "Player"

/** Players who go by one name on the score sheet. */
const ONE_NAME: Record<string, string> = { "Caleb Henry": "Caleb" }

/** First name and last initial ("Brandon M."), so names fit the score sheet on a phone. */
export const shortName = (d: LeagueData, id: string | null | undefined) => {
  const full = playerName(d, id).trim()
  const parts = full.split(/\s+/)
  return ONE_NAME[full] ?? (parts.length > 1 ? `${parts[0]} ${parts[parts.length - 1][0]}.` : full)
}

export interface RoundResult {
  round: number
  games: number
  scored: number
  complete: boolean
  /** Ball points per team [home, away]. */
  pts: [number, number]
  /** Team total handicap: the four players' handicaps added up. */
  hcp: [number, number]
  /** Handicap difference, added to one team. */
  bonus: [number, number]
  /** Extra balls for an 8 on the break, by team. */
  eb: [number, number]
  /** Who broke the 8 in, for the sheet's "8 on break (name)" line. */
  ebBy: { side: Side; player: string }[]
  /** Ball points plus handicap plus 8-on-the-break bonus. This decides the round. */
  total: [number, number]
  winner: Side | "tie" | null
  /** Standings points earned for this round. */
  award: [number, number]
}

const num = (v: unknown) => Number(v) || 0

/**
 * A round is won by the team with more ball points plus the handicap difference.
 * Each team's handicap is its players' handicaps added up; the difference goes to the team
 * the league setting names (lower or higher total). The round is only decided once all 4 games are in.
 */
export function roundResult(games: Game[], league: League | null, round: number): RoundResult {
  const rg = games.filter((g) => g.round === round)
  const pts = totals(rg)
  // Round to one decimal so sums like 3.3 + 4.1 don't drift.
  const r1 = (x: number) => Math.round(x * 10) / 10
  const hcp: [number, number] = [
    r1(rg.reduce((t, g) => t + num(g.home_hcp), 0)),
    r1(rg.reduce((t, g) => t + num(g.away_hcp), 0)),
  ]
  const diff = r1(Math.abs(hcp[0] - hcp[1]))
  const to = league?.hcp_to ?? "lower"
  const homeGets = to === "lower" ? hcp[0] < hcp[1] : hcp[0] > hcp[1]
  const bonus: [number, number] = diff === 0 ? [0, 0] : homeGets ? [diff, 0] : [0, diff]
  const ebBonus = num(league?.eb_bonus ?? 3)
  const ebBy = rg.filter((g) => g.eb && g.winner).map((g) => ({ side: g.winner as Side, player: g.winner === "home" ? g.home_p : g.away_p }))
  const eb: [number, number] = [
    ebBy.filter((x) => x.side === "home").length * ebBonus,
    ebBy.filter((x) => x.side === "away").length * ebBonus,
  ]
  const total: [number, number] = [r1(pts[0] + bonus[0] + eb[0]), r1(pts[1] + bonus[1] + eb[1])]
  const scored = rg.filter((g) => g.winner).length
  const complete = rg.length === 4 && scored === 4
  const winner: RoundResult["winner"] = !complete
    ? null
    : total[0] > total[1] ? "home" : total[1] > total[0] ? "away" : "tie"
  const rp = num(league?.round_points ?? 2)
  const award: [number, number] =
    winner === "home" ? [rp, 0] : winner === "away" ? [0, rp] : winner === "tie" ? [rp / 2, rp / 2] : [0, 0]
  return { round, games: rg.length, scored, complete, pts, hcp, bonus, eb, ebBy, total, winner, award }
}

export interface NightResult {
  rounds: RoundResult[]
  /** Standings points for the night [home, away]: rounds won plus the most-balls bonus. */
  roundPts: [number, number]
  /** Total balls [home, away] so far: ball points + handicap + 8-on-the-break bonus of each round that's been started. */
  balls: [number, number]
  /** Most-balls bonus [home, away], once all 5 rounds are in. */
  nightBonus: [number, number]
  /** Plain ball points from the games [home, away]. */
  gamePts: [number, number]
  complete: boolean
}

export function nightResult(d: LeagueData, nightId: string): NightResult {
  const gs = gamesOf(d, nightId)
  const rounds = [1, 2, 3, 4, 5].map((r) => roundResult(gs, d.league, r)).filter((r) => r.games > 0)
  const r1 = (x: number) => Math.round(x * 10) / 10
  // A round's handicap difference joins the night's count once that round has a score, not before.
  const balls = rounds
    .filter((r) => r.scored > 0)
    .reduce<[number, number]>((t, r) => [r1(t[0] + r.total[0]), r1(t[1] + r.total[1])], [0, 0])
  const complete = rounds.length === 5 && rounds.every((r) => r.complete)
  const nb = num(d.league?.night_bonus ?? 3)
  const nightBonus: [number, number] = !complete
    ? [0, 0]
    : balls[0] > balls[1] ? [nb, 0] : balls[1] > balls[0] ? [0, nb] : [nb / 2, nb / 2]
  const fromRounds = rounds.reduce<[number, number]>((t, r) => [t[0] + r.award[0], t[1] + r.award[1]], [0, 0])
  return {
    rounds,
    roundPts: [fromRounds[0] + nightBonus[0], fromRounds[1] + nightBonus[1]],
    balls,
    nightBonus,
    gamePts: totals(gs),
    complete,
  }
}

export interface SummaryRow {
  id: string
  name: string
  hcp: number
  sub: boolean
  /** Points per round 1-5; null if they didn't play that round. */
  rounds: (number | null)[]
  /** Marks per round, for the 8-on-break and break-and-run icons. */
  marks: { eb: boolean; br: boolean; tr: boolean; e8: boolean; s8: boolean }[]
  total: number
  gaveUp: number
  /** Picked as MVP by the other team. */
  mvp: boolean
}

/** The sheet's player summary for one side of a night. */
export function nightSummary(d: LeagueData, nightId: string, side: Side): SummaryRow[] {
  const night = d.nights[nightId]
  const teamId = side === "home" ? night?.home_id : night?.away_id
  const m = new Map<string, SummaryRow>()
  for (const g of gamesOf(d, nightId)) {
    const pid = side === "home" ? g.home_p : g.away_p
    let r = m.get(pid)
    if (!r) {
      const p = d.players[pid]
      r = {
        id: pid,
        name: playerName(d, pid),
        hcp: num(side === "home" ? g.home_hcp : g.away_hcp),
        sub: !!p && p.team_id !== teamId,
        rounds: [null, null, null, null, null],
        marks: Array.from({ length: 5 }, () => ({ eb: false, br: false, tr: false, e8: false, s8: false })),
        total: 0,
        gaveUp: 0,
        mvp: false,
      }
      m.set(pid, r)
    }
    if (!g.winner) continue
    const p = points(g)
    const my = side === "home" ? p[0] : p[1]
    const op = side === "home" ? p[1] : p[0]
    const won = g.winner === side
    r.rounds[g.round - 1] = my
    r.marks[g.round - 1] = {
      eb: won && g.eb,
      br: won && g.br,
      tr: won && g.end_type === "tablerun",
      e8: !won && g.end_type === "early8",
      s8: !won && g.end_type === "scratch8",
    }
    r.total += my
    r.gaveUp += op
  }
  const rows = [...m.values()]
  const mvp = side === "home" ? night?.home_mvp : night?.away_mvp
  rows.forEach((r) => (r.mvp = r.id === mvp))
  return rows
}

/** Timeouts a player called in one game. Falls back to the old one-per-game mark. */
export const tos = (g: Game, side: Side) => {
  const n = side === "home" ? g.home_tos : g.away_tos
  return n ?? ((side === "home" ? g.home_to : g.away_to) ? 1 : 0)
}

/** Timeouts each team has left tonight [home, away]. */
export function timeoutsLeft(d: LeagueData, nightId: string): [number, number] {
  const allowed = num(d.league?.timeouts ?? 10)
  const gs = gamesOf(d, nightId)
  const used = (s: Side) => gs.reduce((t, g) => t + tos(g, s), 0)
  return [allowed - used("home"), allowed - used("away")]
}

export interface TeamRow {
  id: string
  name: string
  matches: number
  /** Match points for and against: 2 per round won, plus the most-balls bonus. Standings rank by points for. */
  pf: number
  pa: number
  pct: number
  /** Earned game points (balls from games, plus 8-on-the-break bonuses), for and against. */
  bf: number
  ba: number
  /** Handicap points received and given. */
  hr: number
  hg: number
  /** Game points total: earned plus handicap received. Breaks ties. */
  tot: number
  shut: number
  eb: number
  br: number
  /** Nights where the team took every match point. */
  sweep: number
}

/** Season standings, laid out like the league's team standings sheet. */
export function standings(d: LeagueData): TeamRow[] {
  const season = d.league?.season ?? ""
  const r1 = (x: number) => Math.round(x * 10) / 10
  const rows = new Map<string, TeamRow>(
    Object.values(d.teams).map((t) => [
      t.id,
      { id: t.id, name: t.name, matches: 0, pf: 0, pa: 0, pct: 0, bf: 0, ba: 0, hr: 0, hg: 0, tot: 0, shut: 0, eb: 0, br: 0, sweep: 0 },
    ]),
  )
  for (const h of d.teamHistory ?? []) {
    if (season && h.season !== season) continue
    const r = rows.get(h.team_id)
    if (!r) continue
    r.matches += num(h.matches)
    r.pf += num(h.pf)
    r.pa += num(h.pa)
    r.bf += num(h.bf)
    r.ba += num(h.ba)
    r.hr += num(h.hr)
    r.hg += num(h.hg)
    r.shut += num(h.shut)
    r.eb += num(h.eb)
    r.br += num(h.br)
    r.sweep += num(h.sweep)
  }
  for (const n of Object.values(d.nights)) {
    if (season && n.season !== season) continue
    const res = nightResult(d, n.id)
    const games = gamesOf(d, n.id)
    ;(["home", "away"] as Side[]).forEach((side, i) => {
      const r = rows.get(side === "home" ? n.home_id : n.away_id)
      if (!r) return
      const o = 1 - i
      r.matches++
      r.pf += res.roundPts[i]
      r.pa += res.roundPts[o]
      r.bf += res.gamePts[i] + res.rounds.reduce((t, x) => t + x.eb[i], 0)
      r.ba += res.gamePts[o] + res.rounds.reduce((t, x) => t + x.eb[o], 0)
      r.hr += res.rounds.reduce((t, x) => t + x.bonus[i], 0)
      r.hg += res.rounds.reduce((t, x) => t + x.bonus[o], 0)
      for (const g of games) {
        if (g.winner !== side) continue
        if (g.loser_balls === 0) r.shut++
        if (g.eb) r.eb++
        if (g.br) r.br++
      }
      if (res.complete && res.roundPts[o] === 0 && res.roundPts[i] > 0) r.sweep++
    })
  }
  for (const r of rows.values()) {
    for (const k of ["pf", "pa", "bf", "ba", "hr", "hg"] as const) r[k] = r1(r[k])
    r.tot = r1(r.bf + r.hr)
    r.pct = r.pf + r.pa ? r.pf / (r.pf + r.pa) : 0
  }
  return [...rows.values()].sort((x, y) => y.pf - x.pf || y.tot - x.tot || x.name.localeCompare(y.name))
}

export interface PlayerGame {
  date: string
  updated: string
  round: number
  my: number
  op: number
  opp: string
  won: boolean
}

export interface PlayerRow {
  id: string
  name: string
  team: string
  /** Nights played (weeks). */
  nights: number
  gp: number
  w: number
  l: number
  pct: number
  /** Points for and against. */
  pts: number
  pa: number
  /** Points for as a share of all points in their games. */
  gmPct: number
  avg: number
  /** 10-0 wins. */
  shut: number
  br: number
  /** Table runs: the winner ran out the rest of the table. */
  tr: number
  eb: number
  e8: number
  s8: number
  /** Nights picked as MVP by the other team. */
  mvp: number
  games: PlayerGame[]
}

export interface HeadToHeadResult {
  /** Each of these is [first player, second player]. */
  wins: [number, number]
  points: [number, number]
  shutouts: [number, number]
  runOuts: [number, number]
  /** Newest first. */
  games: { id: string; date: string; season: string; round: number; score: [number, number]; note: string }[]
}

/** Every scored game between two players, over all seasons. */
export function headToHead(d: LeagueData, a: string, b: string): HeadToHeadResult {
  const out: HeadToHeadResult = { wins: [0, 0], points: [0, 0], shutouts: [0, 0], runOuts: [0, 0], games: [] }
  for (const g of Object.values(d.games)) {
    if (!g.winner) continue
    const aHome = g.home_p === a && g.away_p === b
    if (!aHome && !(g.home_p === b && g.away_p === a)) continue
    const [h, w] = points(g)
    const score: [number, number] = aHome ? [h, w] : [w, h]
    const i = (g.winner === "home") === aHome ? 0 : 1
    out.wins[i]++
    out.points[0] += score[0]
    out.points[1] += score[1]
    if (score[1 - i] === 0) out.shutouts[i]++
    if (g.br || g.eb || g.end_type === "tablerun") out.runOuts[i]++
    const notes = [
      g.br && "break and run",
      g.eb && "8 on the break",
      g.end_type === "tablerun" && "table run",
      g.end_type === "early8" && "8 sunk early",
      g.end_type === "scratch8" && "scratched on the 8",
    ].filter(Boolean)
    const n = d.nights[g.night_id]
    out.games.push({ id: g.id, date: n?.date ?? "", season: n?.season ?? "", round: g.round, score, note: notes.join(", ") })
  }
  out.games.sort((x, y) => y.date.localeCompare(x.date) || y.round - x.round)
  return out
}

/** Everyone a player has played in the app, with that player's wins and losses against them. */
export function opponents(d: LeagueData, id: string): { id: string; w: number; l: number }[] {
  const m = new Map<string, { id: string; w: number; l: number }>()
  for (const g of Object.values(d.games)) {
    if (!g.winner || (g.home_p !== id && g.away_p !== id)) continue
    const home = g.home_p === id
    const opp = home ? g.away_p : g.home_p
    const r = m.get(opp) ?? { id: opp, w: 0, l: 0 }
    if ((g.winner === "home") === home) r.w++
    else r.l++
    m.set(opp, r)
  }
  return [...m.values()]
}

export interface WeekBest {
  id: string
  gp: number
  w: number
  l: number
  /** Points for and against. */
  pts: number
  pa: number
  br: number
  tr: number
  eb: number
}

/**
 * Player of the week from a week's matches: best win percentage among players with a full night (5 games) or more.
 * Ties go to the bigger points margin per game, then more run-outs. Players still level share it.
 */
export function playerOfWeek(d: LeagueData, nightIds: string[]): WeekBest[] {
  const ids = new Set(nightIds)
  const m = new Map<string, WeekBest>()
  for (const g of Object.values(d.games)) {
    if (!g.winner || !ids.has(g.night_id)) continue
    const p = points(g)
    for (const s of ["home", "away"] as Side[]) {
      const id = s === "home" ? g.home_p : g.away_p
      const r = m.get(id) ?? { id, gp: 0, w: 0, l: 0, pts: 0, pa: 0, br: 0, tr: 0, eb: 0 }
      const won = g.winner === s
      r.gp++
      if (won) r.w++
      else r.l++
      r.pts += s === "home" ? p[0] : p[1]
      r.pa += s === "home" ? p[1] : p[0]
      if (won && g.br) r.br++
      if (won && g.end_type === "tablerun") r.tr++
      if (won && g.eb) r.eb++
      m.set(id, r)
    }
  }
  const rank = (a: WeekBest, b: WeekBest) =>
    b.w / b.gp - a.w / a.gp || (b.pts - b.pa) / b.gp - (a.pts - a.pa) / a.gp || b.br + b.tr + b.eb - (a.br + a.tr + a.eb)
  const list = [...m.values()].filter((r) => r.gp >= 5 && r.w > 0).sort(rank)
  return list.filter((r) => rank(list[0], r) === 0)
}

/** Every season with games in it, newest first. With posted, also seasons that only have a schedule so far. */
export function statSeasons(d: LeagueData, posted = false): string[] {
  const last = new Map<string, string>()
  const see = (s: string, date: string) => {
    if (date >= (last.get(s) ?? "")) last.set(s, date)
  }
  for (const h of d.history ?? []) if (num(h.gp) > 0) see(h.season, "")
  for (const g of Object.values(d.games)) {
    const n = g.winner ? d.nights[g.night_id] : undefined
    if (n) see(n.season, n.date)
  }
  // The schedule gives a date to seasons that only have carried-in totals.
  for (const r of Object.values(d.schedule)) if (posted || last.has(r.season)) see(r.season, r.date)
  return [...last.entries()].sort((a, b) => b[1].localeCompare(a[1]) || b[0].localeCompare(a[0])).map(([s]) => s)
}

/** Player stats. scope "career" counts every game ever; "season" only one season (the current one unless named). */
export function playerStats(d: LeagueData, scope: "career" | "season", season = d.league?.season ?? ""): PlayerRow[] {
  const m = new Map<string, PlayerRow & { nightSet: Set<string> }>()
  const get = (pid: string) => {
    let r = m.get(pid)
    if (!r) {
      const p = d.players[pid]
      r = {
        id: pid,
        name: playerName(d, pid),
        team: p?.team_id ? teamName(d, p.team_id) : "No team",
        nights: 0, gp: 0, w: 0, l: 0, pct: 0, pts: 0, pa: 0, gmPct: 0, avg: 0,
        shut: 0, br: 0, tr: 0, eb: 0, e8: 0, s8: 0, mvp: 0,
        games: [],
        nightSet: new Set(),
      }
      m.set(pid, r)
    }
    return r
  }
  const inScope = (nightId: string) => {
    const n = d.nights[nightId]
    return !(scope === "season" && season && n?.season !== season)
  }
  for (const g of Object.values(d.games)) {
    if (!g.winner || !inScope(g.night_id)) continue
    const n = d.nights[g.night_id]
    const p = points(g)
    for (const s of ["home", "away"] as Side[]) {
      const pid = s === "home" ? g.home_p : g.away_p
      const r = get(pid)
      const won = g.winner === s
      const my = s === "home" ? p[0] : p[1]
      const op = s === "home" ? p[1] : p[0]
      r.nightSet.add(g.night_id)
      r.gp++
      if (won) r.w++
      else r.l++
      r.pts += my
      r.pa += op
      if (won && op === 0) r.shut++
      if (won && g.br) r.br++
      if (won && g.end_type === "tablerun") r.tr++
      if (won && g.eb) r.eb++
      if (!won && g.end_type === "early8") r.e8++
      if (!won && g.end_type === "scratch8") r.s8++
      r.games.push({ date: n?.date ?? "", updated: g.updated_at, round: g.round, my, op, opp: s === "home" ? g.away_p : g.home_p, won })
    }
  }
  // MVP: picked each night by the other team.
  for (const n of Object.values(d.nights)) {
    if (!inScope(n.id)) continue
    if (n.home_mvp && d.players[n.home_mvp]) get(n.home_mvp).mvp++
    if (n.away_mvp && d.players[n.away_mvp]) get(n.away_mvp).mvp++
  }
  // Totals carried in from before the app (the league's stats sheet).
  const carried = new Map<string, number>()
  for (const h of d.history ?? []) {
    if (!d.players[h.player_id]) continue
    if (scope === "season" && season && h.season !== season) continue
    const r = get(h.player_id)
    r.gp += num(h.gp)
    r.w += num(h.w)
    r.l += num(h.l)
    r.pts += num(h.pts)
    r.pa += num(h.pa)
    r.shut += num(h.shut)
    r.br += num(h.br)
    r.eb += num(h.eb)
    r.mvp += num(h.mvp)
    carried.set(h.player_id, (carried.get(h.player_id) ?? 0) + num(h.nights))
  }
  for (const p of Object.values(d.players)) if (p.team_id) get(p.id)
  for (const r of m.values()) {
    r.nights = r.nightSet.size + (carried.get(r.id) ?? 0)
    r.pct = r.gp ? r.w / r.gp : 0
    r.avg = r.gp ? r.pts / r.gp : 0
    r.gmPct = r.pts + r.pa ? r.pts / (r.pts + r.pa) : 0
    r.games.sort((a, b) => b.date.localeCompare(a.date) || b.updated.localeCompare(a.updated))
  }
  return [...m.values()].map(({ nightSet: _ns, ...r }) => r)
}

/** Games a player could have played: 5 a night, times the most matches any team has played. */
export function rankingMinimum(
  d: LeagueData,
  scope: "career" | "season",
  season = d.league?.season ?? "",
): { possible: number; min: number; pct: number } {
  const matches = new Map<string, number>()
  const add = (id: string, n: number) => matches.set(id, (matches.get(id) ?? 0) + n)
  for (const h of d.teamHistory ?? []) {
    if (scope === "season" && season && h.season !== season) continue
    add(h.team_id, num(h.matches))
  }
  for (const n of Object.values(d.nights)) {
    if (scope === "season" && season && n.season !== season) continue
    add(n.home_id, 1)
    add(n.away_id, 1)
  }
  const possible = 5 * Math.max(0, ...matches.values())
  const pct = num(d.league?.min_pct ?? 40)
  return { possible, min: Math.ceil((possible * pct) / 100), pct }
}

export function today(): string {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`
}

export function fmtDate(s: string): string {
  if (!s) return ""
  const [y, m, d] = s.split("-").map(Number)
  const t = new Date(y, (m || 1) - 1, d || 1)
  return Number.isNaN(t.getTime())
    ? s
    : t.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" })
}

/** Which sides play a ghost in this game. Rounds 1 to 4 only; in round 5 the ghost's game is put up like any other. */
export function ghostSides(night: Night, g: Game): Side[] {
  const out: Side[] = []
  if (g.round < 1 || g.round > 4) return out
  if (night.home_ghost && night.home_ghost_slot != null && g.slot === night.home_ghost_slot) out.push("home")
  if (night.away_ghost && night.away_ghost_slot != null && g.slot === (((night.away_ghost_slot - g.round + 1) % 4) + 4) % 4)
    out.push("away")
  return out
}

export interface LastGameNeed {
  side: Side
  /** The player in the last game for this side. */
  player: string
  /** Plain words: what this player needs to take the round. */
  text: string
  /** The round is already won (locked) or can't be won by this side. */
  state: "locked" | "open" | "out"
}

/**
 * At the last game of a round (3 of 4 scored), what each player in that game needs for their team to win the round.
 * Uses the round total so far (balls + handicap + 8-on-break bonuses). The winner of a game gets 10, the loser 0 to 7,
 * and an 8 on the break adds the league's bonus to the winner.
 */
export function lastGameNeeds(d: LeagueData, games: Game[], rr: RoundResult): LastGameNeed[] | null {
  if (rr.games !== 4 || rr.scored !== 3) return null
  const g = games.find((x) => x.round === rr.round && !x.winner)
  if (!g) return null
  const eb = num(d.league?.eb_bonus ?? 3)
  const r1 = (x: number) => Math.round(x * 10) / 10
  const balls = (n: number) => `${n} ball${n === 1 ? "" : "s"}`
  return (["home", "away"] as Side[]).map((side) => {
    const i = side === "home" ? 0 : 1
    const me = rr.total[i]
    const op = rr.total[1 - i]
    const player = side === "home" ? g.home_p : g.away_p
    const opp = playerName(d, side === "home" ? g.away_p : g.home_p).split(" ")[0]
    // Ahead by more than the other side can make up, even with an 8 on the break.
    if (me > op + 10 + eb) return { side, player, text: "Round's locked up, win or lose.", state: "locked" as const }

    // If this player wins, the other one keeps k balls (0 to 7). Round is won while op + k < me + 10.
    const w = r1(me + 10 - op)
    // If this player loses with k balls, the round is won while me + k > op + 10.
    const l = r1(op + 10 - me)
    const parts: string[] = []
    let state: LastGameNeed["state"] = "open"
    if (w > 7) parts.push("A win takes the round")
    else if (w > 0) {
      const maxK = Math.ceil(w) - 1
      parts.push(maxK === 0 ? `Needs to win 10–0` : `Needs a win holding ${opp} to ${balls(maxK)} or fewer`)
      if (Number.isInteger(w)) parts[0] += ` (${w} ties it)`
    } else if (me + 10 + eb > op) parts.push("Only an 8 on the break wins the round")
    else {
      state = "out"
      parts.push(w === 0 ? "Best they can do is a win to tie the round" : "Can't win the round")
    }
    if (l < 0) parts.push(me > op + 10 ? "losing still wins it unless it's an 8 on the break" : "losing still wins it")
    else {
      const minK = Math.floor(l) + 1
      if (minK <= 7) parts.push(`or lose with ${balls(minK)} or more`)
      else if (l === 7 && state !== "out") parts.push("or lose with 7 balls to tie")
    }
    return { side, player, text: parts.join(", ") + ".", state }
  })
}
