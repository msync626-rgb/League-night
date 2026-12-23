import type { LeagueData, Side } from "./types"
import { gamesOf, playerName, sortedNights, sortedTeams, teamName } from "./scoring"

/** Dues for each game a player plays. A full night is 5 games: $15 a player, $60 a team. */
export const FEE = 3

/** Paid once a season for each player on a team. The team pays it all together. */
export const SEASON_FEE = 10
export const seasonFeeId = (season: string, team: string) => `season:${season}:${team}`

export const money = (n: number) => `$${Number.isInteger(n) ? n : n.toFixed(2)}`
export const duesId = (night: string, kind: "player" | "team", ref: string) => `${night}:${kind}:${ref}`

export interface DuesLine {
  id: string
  name: string
  games: number
  owed: number
  paid: boolean
}

/** Matches that count for dues: every one started since dues were last cleared, newest first. */
export function duesNights(d: LeagueData) {
  const from = d.league?.dues_cleared_at ? Date.parse(d.league.dues_cleared_at) : null
  return sortedNights(d).filter((n) => from === null || Date.parse(n.created_at) > from)
}

/** What each player owes for one night on one side, from the games they've played (scored) so far. */
export function nightDues(d: LeagueData, nightId: string, side: Side) {
  const night = d.nights[nightId]
  const teamId = side === "home" ? night?.home_id : night?.away_id
  const count = new Map<string, number>()
  for (const g of gamesOf(d, nightId)) {
    if (!g.winner) continue
    const pid = side === "home" ? g.home_p : g.away_p
    count.set(pid, (count.get(pid) ?? 0) + 1)
  }
  const players: DuesLine[] = [...count]
    .map(([id, games]) => ({
      id,
      name: playerName(d, id),
      games,
      owed: games * FEE,
      paid: !!d.dues[duesId(nightId, "player", id)],
    }))
    .sort((a, b) => a.name.localeCompare(b.name))
  const total = players.reduce((t, p) => t + p.owed, 0)
  return {
    teamId: teamId ?? "",
    teamName: teamName(d, teamId),
    players,
    total,
    collected: players.filter((p) => p.paid).reduce((t, p) => t + p.owed, 0),
    teamPaid: !!(teamId && d.dues[duesId(nightId, "team", teamId)]),
  }
}

export interface Balance {
  id: string
  name: string
  team: string
  owed: number
  paid: number
  due: number
}

/** Each team's season fee: $10 for every player on it now. If players join after it's paid, the rest shows as owed. */
export function teamSeasonFees(d: LeagueData) {
  const season = d.league?.season ?? ""
  if (d.league?.dues_cleared_season === season) return []
  return sortedTeams(d)
    .map((t) => {
      const players = Object.values(d.players).filter((p) => p.team_id === t.id).length
      const owed = players * SEASON_FEE
      const got = Number(d.dues[seasonFeeId(season, t.id)]?.amount ?? 0)
      return { id: t.id, name: t.name, players, owed, got, paid: got > 0 && got >= owed }
    })
    .filter((t) => t.players > 0)
}

/** Season totals: what each team owes the league and what each player owes their team. */
export function seasonDues(d: LeagueData) {
  const season = d.league?.season ?? ""
  const nights = duesNights(d).filter((n) => !season || n.season === season)
  const teams = new Map<string, Balance>()
  const players = new Map<string, Balance>()
  const add = (m: Map<string, Balance>, id: string, name: string, team: string, owed: number, paid: boolean) => {
    const b = m.get(id) ?? { id, name, team, owed: 0, paid: 0, due: 0 }
    b.owed += owed
    if (paid) b.paid += owed
    b.due = b.owed - b.paid
    m.set(id, b)
  }
  for (const n of nights) {
    for (const side of ["home", "away"] as Side[]) {
      const nd = nightDues(d, n.id, side)
      if (nd.total > 0) add(teams, nd.teamId, nd.teamName, "", nd.total, nd.teamPaid)
      for (const p of nd.players) {
        const tid = d.players[p.id]?.team_id
        add(players, p.id, p.name, tid ? teamName(d, tid) : "No team", p.owed, p.paid)
      }
    }
  }
  const byDue = (a: Balance, b: Balance) => b.due - a.due || a.name.localeCompare(b.name)
  return { season, nights, teams: [...teams.values()].sort(byDue), players: [...players.values()].sort(byDue) }
}
