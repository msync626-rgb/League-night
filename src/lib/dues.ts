import type { LeagueData, Side } from "./types"
import { sortedNights, sortedTeams, teamName } from "./scoring"

/** What each team owes the league for a match ($3 a game for its 20 games). */
export const MATCH_DUES = 60

/** Paid once a season for each player on a team. The team pays it all together. */
export const SEASON_FEE = 10
export const seasonFeeId = (season: string, team: string) => `season:${season}:${team}`

export const money = (n: number) => `$${Number.isInteger(n) ? n : n.toFixed(2)}`
export const duesId = (night: string, kind: "team", ref: string) => `${night}:${kind}:${ref}`

/** Matches that count for dues: every one started since dues were last cleared, newest first. */
export function duesNights(d: LeagueData) {
  const from = d.league?.dues_cleared_at ? Date.parse(d.league.dues_cleared_at) : null
  return sortedNights(d).filter((n) => from === null || Date.parse(n.created_at) > from)
}

/** What one side's team owes for a match, and whether it's been paid. */
export function nightDues(d: LeagueData, nightId: string, side: Side) {
  const night = d.nights[nightId]
  const teamId = (side === "home" ? night?.home_id : night?.away_id) ?? ""
  return { teamId, teamName: teamName(d, teamId), total: MATCH_DUES, paid: !!d.dues[duesId(nightId, "team", teamId)] }
}

export interface Balance {
  id: string
  name: string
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

/** Season totals: what each team owes the league. */
export function seasonDues(d: LeagueData) {
  const season = d.league?.season ?? ""
  const nights = duesNights(d).filter((n) => !season || n.season === season)
  const teams = new Map<string, Balance>()
  for (const n of nights) {
    for (const side of ["home", "away"] as Side[]) {
      const nd = nightDues(d, n.id, side)
      const b = teams.get(nd.teamId) ?? { id: nd.teamId, name: nd.teamName, owed: 0, paid: 0, due: 0 }
      b.owed += nd.total
      if (nd.paid) b.paid += nd.total
      b.due = b.owed - b.paid
      teams.set(nd.teamId, b)
    }
  }
  return { season, nights, teams: [...teams.values()].sort((a, b) => b.due - a.due || a.name.localeCompare(b.name)) }
}
