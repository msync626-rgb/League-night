export type Side = "home" | "away"
export type EndType = "normal" | "early8" | "scratch8"

export interface League {
  id: number
  season: string
  hcp_to: "lower" | "higher"
  round_points: number
  eb_bonus: number
  night_bonus: number
  timeouts: number
}

export interface Team {
  id: string
  name: string
  created_at: string
}

export interface Player {
  id: string
  name: string
  team_id: string | null
  handicap: number
  created_at: string
}

export interface Night {
  id: string
  season: string
  date: string
  home_id: string
  away_id: string
  home_lineup: string[]
  away_lineup: string[]
  r5_first: Side | null
  r5_pending: { side: Side; pid: string } | null
  status: "live" | "final"
  /** Each team's MVP, picked by the other team. */
  home_mvp: string | null
  away_mvp: string | null
  created_at: string
}

export interface Game {
  id: string
  night_id: string
  round: number
  slot: number
  home_p: string
  away_p: string
  home_hcp: number
  away_hcp: number
  winner: Side | null
  loser_balls: number
  end_type: EndType
  br: boolean
  eb: boolean
  home_to: boolean
  away_to: boolean
  updated_at: string
}

export type GameResult = Pick<Game, "winner" | "loser_balls" | "end_type" | "br" | "eb" | "home_to" | "away_to">

/** Totals carried in from before the app (for example, the league's stats sheet). */
export interface PlayerHistory {
  player_id: string
  season: string
  label: string
  nights: number
  gp: number
  w: number
  l: number
  pts: number
  pa: number
  shut: number
  br: number
  eb: number
  mvp: number
}

export interface LeagueData {
  history: PlayerHistory[]
  league: League | null
  teams: Record<string, Team>
  players: Record<string, Player>
  nights: Record<string, Night>
  games: Record<string, Game>
}
