import { useMemo, useSyncExternalStore } from "react"
import type { LeagueApi } from "@/hooks/useLeague"
import type { Game, GameResult, League, LeagueData, Night, Player, ScheduleRow, Side, Team } from "./types"
import { today } from "./scoring"

/**
 * The Test Bar: a made-up match for showing people how scoring works.
 * It lives only on this phone. Nothing here is ever sent to the league's database, so it can't touch real scores or stats.
 * Every id starts with "practice", which is how api.ts knows to send a tap here instead.
 */
type Res<T> = { data: T | null; error: { message: string } | null }
type Store = { nights: Record<string, Night>; games: Record<string, Game> }

const KEY = "league-night-practice"
export const isPractice = (id: string) => id.startsWith("practice")

const team = (id: string, name: string): Team => ({ id, name, bar: "Test Bar", created_at: "" })
const TEAMS = [team("practice-home", "Test Team 1"), team("practice-away", "Test Team 2")]
const player = (id: string, name: string, team_id: string, handicap: number): Player => ({ id, name, team_id, handicap, created_at: "" })
const PLAYERS: Player[] = [
  player("practice-h1", "Ace", "practice-home", 6.2),
  player("practice-h2", "Banks", "practice-home", 5.1),
  player("practice-h3", "Chalky", "practice-home", 4.4),
  player("practice-h4", "Dice", "practice-home", 3.6),
  player("practice-h5", "Eddie", "practice-home", 5.0),
  player("practice-a1", "Frankie", "practice-away", 5.8),
  player("practice-a2", "Gus", "practice-away", 5.5),
  player("practice-a3", "Hustle", "practice-away", 4.0),
  player("practice-a4", "Iggy", "practice-away", 3.2),
  player("practice-a5", "Jinx", "practice-away", 4.7),
]
const byId = <T extends { id: string }>(rows: T[]) => Object.fromEntries(rows.map((r) => [r.id, r])) as Record<string, T>

const EMPTY: Store = { nights: {}, games: {} }
function load(): Store {
  try {
    return (JSON.parse(localStorage.getItem(KEY) ?? "null") as Store | null) ?? EMPTY
  } catch {
    return EMPTY
  }
}
let store = load()
let maxTimeouts = 10
const listeners = new Set<() => void>()
function set(next: Store) {
  store = next
  try {
    localStorage.setItem(KEY, JSON.stringify(next))
  } catch {
    /* kept until the page is closed */
  }
  listeners.forEach((f) => f())
}
const subscribe = (f: () => void) => {
  listeners.add(f)
  return () => {
    listeners.delete(f)
  }
}

/** Deletes the practice match. */
export const resetPractice = () => {
  if (Object.keys(store.nights).length) set(EMPTY)
}

/** The practice match in the same shape as the real league, so the same screens can show it. Uses the league's own rules. */
export function usePractice(rules: League | null): LeagueApi {
  const s = useSyncExternalStore(subscribe, () => store)
  maxTimeouts = rules?.timeouts ?? 10
  return useMemo(() => {
    const row: ScheduleRow = {
      id: "practice-week",
      season: "Practice",
      week: 1,
      date: today(),
      home_id: "practice-home",
      away_id: "practice-away",
    }
    const base = { id: 1, hcp_to: "lower" as const, round_points: 2, eb_bonus: 3, night_bonus: 3, timeouts: 10, min_pct: 40 }
    const data: LeagueData = {
      history: [],
      teamHistory: [],
      league: { ...base, ...rules, season: "Practice" },
      teams: byId(TEAMS),
      players: byId(PLAYERS),
      nights: s.nights,
      games: s.games,
      schedule: { [row.id]: row },
      dues: {},
    }
    // Saves already land in the store, so there's nothing to add or reload.
    return { data, loaded: true, status: "live", put: () => {}, refresh: async () => {} }
  }, [s, rules])
}

/* ---------- The same actions a real match has, following the same rules ---------- */

const ok = <T,>(data: T): Promise<Res<T>> => Promise.resolve({ data, error: null })
const no = <T,>(message: string): Promise<Res<T>> => Promise.resolve({ data: null, error: { message } })
const now = () => new Date().toISOString()
const hcp = (id: string) => PLAYERS.find((p) => p.id === id)?.handicap ?? 0
const flip = (s: Side): Side => (s === "home" ? "away" : "home")

function patchNight(id: string, change: Partial<Night>): Promise<Res<Night>> {
  const n = store.nights[id]
  if (!n) return no("That night was not found.")
  const next = { ...n, ...change }
  set({ ...store, nights: { ...store.nights, [id]: next } })
  return ok(next)
}
function patchGame(id: string, change: Partial<Game>): Promise<Res<Game>> {
  const g = store.games[id]
  if (!g) return no("That game was not found.")
  const next = { ...g, ...change, updated_at: now() }
  set({ ...store, games: { ...store.games, [id]: next } })
  return ok(next)
}
const newGame = (night: string, round: number, slot: number, home_p: string, away_p: string): Game => ({
  id: `${night}-${round}-${slot}`,
  night_id: night,
  round,
  slot,
  home_p,
  away_p,
  home_hcp: hcp(home_p),
  away_hcp: hcp(away_p),
  winner: null,
  loser_balls: 0,
  end_type: "normal",
  br: false,
  eb: false,
  home_to: false,
  away_to: false,
  home_tos: 0,
  away_tos: 0,
  updated_at: now(),
})
const round5 = (night: string) => Object.values(store.games).filter((g) => g.night_id === night && g.round === 5)
const pid = (g: Game, s: Side) => (s === "home" ? g.home_p : g.away_p)

/** Each player plays once in round 5. A team with a ghost may have one player play twice. */
function canPlay(n: Night, s: Side, id: string) {
  const times = (x: string) => round5(n.id).filter((g) => pid(g, s) === x).length
  if (times(id) === 0) return true
  if (times(id) >= 2 || !(s === "home" ? n.home_ghost : n.away_ghost)) return false
  return !round5(n.id).some((g) => times(pid(g, s)) >= 2)
}

export const practice = {
  saveGame: (id: string, r: GameResult) => patchGame(id, r),
  night: patchNight,
  start(p: {
    date: string
    home: string
    away: string
    homeLineup: string[]
    awayLineup: string[]
    homeGhost?: string | null
    awayGhost?: string | null
    homeGhostSlot?: number | null
    awayGhostSlot?: number | null
  }): Promise<Res<string>> {
    const id = `practice-${Date.now()}`
    const night: Night = {
      id,
      season: "Practice",
      date: p.date,
      home_id: p.home,
      away_id: p.away,
      home_lineup: p.homeLineup,
      away_lineup: p.awayLineup,
      home_ghost: p.homeGhost ?? null,
      away_ghost: p.awayGhost ?? null,
      home_ghost_slot: p.homeGhost ? (p.homeGhostSlot ?? null) : null,
      away_ghost_slot: p.awayGhost ? (p.awayGhostSlot ?? null) : null,
      r5_first: null,
      r5_pending: null,
      r5_call: null,
      r5_coin: null,
      r5_winner: null,
      status: "live",
      home_mvp: null,
      away_mvp: null,
      scorekeeper: null,
      to_started_at: null,
      to_side: null,
      to_player: null,
      created_at: now(),
    }
    const games = [1, 2, 3, 4].flatMap((r) =>
      [0, 1, 2, 3].map((i) => newGame(id, r, i, p.homeLineup[i], p.awayLineup[(i + r - 1) % 4])),
    )
    // One practice match at a time.
    set({ nights: { [id]: night }, games: byId(games) })
    return ok(id)
  },
  coin(id: string, call: "heads" | "tails"): Promise<Res<"heads" | "tails">> {
    const n = store.nights[id]
    if (!n) return no("That night was not found.")
    if (n.r5_coin && (n.r5_winner || n.r5_first)) return ok(n.r5_coin)
    const coin = Math.random() < 0.5 ? "heads" : "tails"
    patchNight(id, { r5_call: call, r5_coin: coin, r5_winner: coin === call ? "away" : "home" })
    return ok(coin)
  },
  put(id: string, player: string): Promise<Res<null>> {
    const n = store.nights[id]
    if (!n?.r5_first) return no("Flip the coin first.")
    const k = round5(id).length
    if (k >= 4) return no("Round 5 is already full.")
    const side = k % 2 === 0 ? n.r5_first : flip(n.r5_first)
    if (!canPlay(n, side, player)) return no("That player already played in round 5.")
    patchNight(id, { r5_pending: { side, pid: player } })
    return ok(null)
  },
  answer(id: string, player: string): Promise<Res<null>> {
    const n = store.nights[id]
    if (!n?.r5_pending) return no("Nobody has been put up yet.")
    const { side, pid: up } = n.r5_pending
    if (!canPlay(n, flip(side), player)) return no("That player already played in round 5.")
    const g = newGame(id, 5, round5(id).length, side === "home" ? up : player, side === "home" ? player : up)
    set({ nights: { ...store.nights, [id]: { ...n, r5_pending: null } }, games: { ...store.games, [g.id]: g } })
    return ok(null)
  },
  async swap(id: string, side: Side, player: string): Promise<Res<null>> {
    if (store.games[id]?.winner) return no("Clear the result before changing the player.")
    const r = await patchGame(id, side === "home" ? { home_p: player, home_hcp: hcp(player) } : { away_p: player, away_hcp: hcp(player) })
    return { data: null, error: r.error }
  },
  timeout(id: string, side: Side, delta: 1 | -1): Promise<Res<Game>> {
    const g = store.games[id]
    if (!g) return no("That game was not found.")
    const count = (x: Game) => (side === "home" ? x.home_tos : x.away_tos) ?? 0
    const used = Object.values(store.games).reduce((t, x) => t + (x.night_id === g.night_id ? count(x) : 0), 0)
    if (delta > 0 && used >= maxTimeouts) return no(`That team has used all ${maxTimeouts} timeouts.`)
    const n = store.nights[g.night_id]
    const who = pid(g, side)
    if (delta > 0) patchNight(n.id, { to_started_at: now(), to_side: side, to_player: who })
    else if (n.to_player === who && n.to_side === side) patchNight(n.id, { to_started_at: null, to_side: null, to_player: null })
    const c = Math.max(0, count(g) + delta)
    return patchGame(id, side === "home" ? { home_tos: c, home_to: c > 0 } : { away_tos: c, away_to: c > 0 })
  },
}
/** For actions that don't hand anything back. */
export const done = async (p: Promise<Res<unknown>>): Promise<Res<null>> => ({ data: null, error: (await p).error })
