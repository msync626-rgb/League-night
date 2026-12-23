export type Side = "home" | "away"
export type EndType = "normal" | "tablerun" | "early8" | "scratch8"

export interface League {
  id: number
  season: string
  hcp_to: "lower" | "higher"
  round_points: number
  eb_bonus: number
  night_bonus: number
  timeouts: number
  /** Matches started before this owe no dues, and this season's fee is cleared. */
  dues_cleared_at?: string | null
  dues_cleared_season?: string | null
  /** Percent of the season's possible games a player needs to rank ahead of players with fewer. */
  min_pct: number
}

export interface Team {
  id: string
  name: string
  /** The team's home bar, where it hosts. */
  bar: string
  created_at: string
}

/** One line of the season schedule: home hosts away at the home team's bar. No away team = a bye. */
export interface ScheduleRow {
  id: string
  season: string
  week: number
  date: string
  home_id: string
  away_id: string | null
}

export interface Player {
  id: string
  name: string
  team_id: string | null
  handicap: number
  /** Finished matches already used for their last handicap change. */
  hcp_reviewed_nights?: string[]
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
  /** Round 5 coin flip: the away team's call, how the coin landed, and who won the flip. */
  /** A team short a player: who plays its ghost's games (picked by the other team). */
  home_ghost?: string | null
  away_ghost?: string | null
  /** The ghost's place in each lineup (0 to 3), so each round's ghost game can be found. */
  home_ghost_slot?: number | null
  away_ghost_slot?: number | null
  r5_call?: "heads" | "tails" | null
  r5_coin?: "heads" | "tails" | null
  r5_winner?: Side | null
  status: "live" | "final"
  /** Each team's MVP, picked by the other team. */
  home_mvp: string | null
  away_mvp: string | null
  /** Who is keeping score for this match. Players pick their own name. */
  scorekeeper?: string | null
  /** The timeout running right now, shared by every phone. */
  to_started_at?: string | null
  to_side?: Side | null
  to_player?: string | null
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
  /** Timeouts each player called in this game. */
  home_tos?: number
  away_tos?: number
  updated_at: string
}

export type GameResult = Pick<Game, "winner" | "loser_balls" | "end_type" | "br" | "eb">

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

/** Team totals carried in from before the app (the league's team standings sheet). */
export interface TeamHistory {
  team_id: string
  season: string
  label: string
  matches: number
  /** Match points for and against. */
  pf: number
  pa: number
  /** Earned game points (balls) for and against. */
  bf: number
  ba: number
  /** Handicap points received and given. */
  hr: number
  hg: number
  shut: number
  eb: number
  br: number
  /** 13-0 nights. */
  sweep: number
}

/** A payment marked paid: a player's or team's dues for a night, or a team's season fee. */
export interface DuesPaid {
  id: string
  night_id: string | null
  kind: "player" | "team" | "season"
  /** Set for season fees. */
  season?: string | null
  ref_id: string
  amount: number
  paid_at: string
}

/** A comment sent from the box on the Tonight page. Only read with the PIN. */
export interface Suggestion {
  id: string
  name: string
  message: string
  read: boolean
  created_at: string
}

/** Someone or somewhere on the Contacts page. */
export interface Contact {
  id: string
  kind: "league" | "bar" | "captain"
  name: string
  role: string
  team_id: string | null
  bar: string
  address: string
  phone: string
  email: string
  sort: number
}

export interface LeagueData {
  history: PlayerHistory[]
  teamHistory: TeamHistory[]
  league: League | null
  teams: Record<string, Team>
  players: Record<string, Player>
  nights: Record<string, Night>
  games: Record<string, Game>
  schedule: Record<string, ScheduleRow>
  dues: Record<string, DuesPaid>
}
