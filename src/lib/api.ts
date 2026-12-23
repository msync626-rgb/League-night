import { toast } from "sonner"
import { supabase } from "./supabase"
import { done, isPractice, practice } from "./practice"
import type { Contact, Game, GameResult, Night, Side, Suggestion } from "./types"

type Res<T> = { data: T | null; error: { message: string } | null }

/** Runs a Supabase call and shows a plain error if it fails. */
async function run<T>(p: PromiseLike<Res<T>>): Promise<{ ok: boolean; data: T | null }> {
  try {
    const { data, error } = await p
    if (error) {
      toast.error(clean(error.message))
      return { ok: false, data: null }
    }
    return { ok: true, data }
  } catch {
    toast.error("Couldn't reach the league. Check your connection and try again.")
    return { ok: false, data: null }
  }
}

function clean(msg: string) {
  if (/permission denied|row-level security/i.test(msg)) return "That change isn't allowed."
  if (/duplicate key/i.test(msg)) return "Someone else just did that. The screen will catch up in a second."
  if (/failed to fetch|network/i.test(msg)) return "Couldn't reach the league. Check your connection and try again."
  return msg
}

const sb = () => supabase!

/* ---------- Open to everyone ---------- */
/* The Test Bar's practice match never reaches the database: its taps are handled on the phone (see practice.ts). */

export const saveGame = (id: string, r: GameResult) =>
  run<Game>(
    isPractice(id)
      ? practice.saveGame(id, r)
      : sb()
      .from("games")
      .update({ ...r, updated_at: new Date().toISOString() })
      .eq("id", id)
      .select()
      .single(),
  )

export const setNightStatus = (id: string, status: Night["status"]) =>
  run<Night>(isPractice(id) ? practice.night(id, { status }) : sb().from("nights").update({ status }).eq("id", id).select().single())

export const setMvp = (night: string, side: Side, player: string | null) =>
  run<Night>(
    isPractice(night)
      ? practice.night(night, side === "home" ? { home_mvp: player } : { away_mvp: player })
      : sb()
      .from("nights")
      .update(side === "home" ? { home_mvp: player } : { away_mvp: player })
      .eq("id", night)
      .select()
      .single(),
  )

export const setScorekeeper = (night: string, player: string | null) =>
  run<Night>(
    isPractice(night)
      ? practice.night(night, { scorekeeper: player })
      : sb().from("nights").update({ scorekeeper: player }).eq("id", night).select().single(),
  )

export const startNight = (p: {
  date: string
  home: string
  away: string
  homeLineup: string[]
  awayLineup: string[]
  homeGhost?: string | null
  awayGhost?: string | null
  homeGhostSlot?: number | null
  awayGhostSlot?: number | null
}) =>
  isPractice(p.home)
    ? run<string>(practice.start(p))
    : p.homeGhost || p.awayGhost
    ? run<string>(
        sb().rpc("start_night_ghost", {
          p_date: p.date,
          p_home: p.home,
          p_away: p.away,
          p_home_lineup: p.homeLineup,
          p_away_lineup: p.awayLineup,
          p_home_ghost: p.homeGhost ?? null,
          p_away_ghost: p.awayGhost ?? null,
          p_home_ghost_slot: p.homeGhost ? p.homeGhostSlot : null,
          p_away_ghost_slot: p.awayGhost ? p.awayGhostSlot : null,
        }),
      )
    : run<string>(
        sb().rpc("start_night", {
          p_date: p.date,
          p_home: p.home,
          p_away: p.away,
          p_home_lineup: p.homeLineup,
          p_away_lineup: p.awayLineup,
        }),
      )

export const r5Flip = (night: string) => run<Side>(sb().rpc("r5_flip", { p_night: night }))
export const r5CoinFlip = (night: string, call: "heads" | "tails") =>
  run<"heads" | "tails">(isPractice(night) ? practice.coin(night, call) : sb().rpc("r5_coin_flip", { p_night: night, p_call: call }))
export const r5Choose = (night: string, first: Side) => run<null>(isPractice(night) ? done(practice.night(night, { r5_first: first })) : sb().rpc("r5_choose", { p_night: night, p_first: first }))
export const r5Put = (night: string, player: string) => run<null>(isPractice(night) ? practice.put(night, player) : sb().rpc("r5_put", { p_night: night, p_player: player }))
export const r5Answer = (night: string, player: string) =>
  run<null>(isPractice(night) ? practice.answer(night, player) : sb().rpc("r5_answer", { p_night: night, p_player: player }))
export const setGamePlayer = (game: string, side: Side, player: string) =>
  run<null>(isPractice(game) ? practice.swap(game, side, player) : sb().rpc("set_game_player", { p_game: game, p_side: side, p_player: player }))
export const callTimeout = (game: string, side: Side, delta: 1 | -1) =>
  run<Game>(isPractice(game) ? practice.timeout(game, side, delta) : sb().rpc("call_timeout", { p_game: game, p_side: side, p_delta: delta }).single())
export const endTimeout = (night: string) => run<null>(isPractice(night) ? done(practice.night(night, { to_started_at: null, to_side: null, to_player: null })) : sb().rpc("end_timeout", { p_night: night }))
export const r5Cancel = (night: string) => run<null>(isPractice(night) ? done(practice.night(night, { r5_pending: null })) : sb().rpc("r5_cancel", { p_night: night }))

/* ---------- Need the league PIN ---------- */

export const checkPin = (pin: string) => run<boolean>(sb().rpc("check_pin", { p_pin: pin }))
export const saveTeam = (pin: string, id: string | null, name: string) =>
  run<string>(sb().rpc("admin_save_team", { p_pin: pin, p_id: id, p_name: name }))
export const removeTeam = (pin: string, id: string) => run<null>(sb().rpc("admin_remove_team", { p_pin: pin, p_id: id }))
export const savePlayer = (pin: string, id: string | null, name: string, team: string | null, handicap: number) =>
  run<string>(sb().rpc("admin_save_player", { p_pin: pin, p_id: id, p_name: name, p_team: team, p_handicap: handicap }))
/** Handicap review: one change per player for each new match they finish. The database turns down anything extra. */
export const approveHandicap = (pin: string, id: string, handicap: number) =>
  run<null>(sb().rpc("admin_approve_handicap", { p_pin: pin, p_id: id, p_handicap: handicap }))
export const setRules = (
  pin: string,
  r: { hcpTo: "lower" | "higher"; roundPoints: number; ebBonus: number; nightBonus: number; timeouts: number },
) =>
  run<null>(
    sb().rpc("admin_set_rules", {
      p_pin: pin,
      p_hcp_to: r.hcpTo,
      p_round_points: r.roundPoints,
      p_eb_bonus: r.ebBonus,
      p_night_bonus: r.nightBonus,
      p_timeouts: r.timeouts,
    }),
  )
export const saveSchedule = (pin: string, season: string, rows: { week: number; date: string; home_id: string; away_id: string | null }[]) =>
  run<number>(sb().rpc("admin_save_schedule", { p_pin: pin, p_season: season, p_rows: rows }))
export const setTeamBar = (pin: string, id: string, bar: string) =>
  run<null>(sb().rpc("admin_set_team_bar", { p_pin: pin, p_id: id, p_bar: bar }))
export const setMinPct = (pin: string, pct: number) =>
  run<null>(sb().rpc("admin_set_min_pct", { p_pin: pin, p_min_pct: pct }))
export const setGameHcp = (pin: string, id: string, home: number, away: number) =>
  run<null>(sb().rpc("admin_set_game_hcp", { p_pin: pin, p_id: id, p_home: home, p_away: away }))
export const removePlayer = (pin: string, id: string) =>
  run<null>(sb().rpc("admin_remove_player", { p_pin: pin, p_id: id }))
export const setSeason = (pin: string, season: string) =>
  run<null>(sb().rpc("admin_set_season", { p_pin: pin, p_season: season }))
export const setPaid = (pin: string, night: string, kind: "team", ref: string, amount: number, paid: boolean) =>
  run<null>(
    sb().rpc("admin_set_paid", { p_pin: pin, p_night: night, p_kind: kind, p_ref: ref, p_amount: amount, p_paid: paid }),
  )
/** Marks a whole team's season fee paid or not paid. */
export const setTeamSeasonFee = (pin: string, season: string, team: string, amount: number, paid: boolean) =>
  run<null>(sb().rpc("admin_set_season_fee", { p_pin: pin, p_season: season, p_player: team, p_amount: amount, p_paid: paid }))
export const deleteNight = (pin: string, id: string) => run<null>(sb().rpc("admin_delete_night", { p_pin: pin, p_id: id }))

/* ---------- Comments and suggestions: anyone can send, reading needs the PIN ---------- */

export const sendSuggestion = (name: string, message: string) =>
  run<null>(sb().rpc("send_suggestion", { p_name: name, p_message: message }))
export const getSuggestions = (pin: string) => run<Suggestion[]>(sb().rpc("admin_suggestions", { p_pin: pin }))
export const readSuggestion = (pin: string, id: string, read: boolean) =>
  run<null>(sb().rpc("admin_read_suggestion", { p_pin: pin, p_id: id, p_read: read }))
export const removeSuggestion = (pin: string, id: string) => run<null>(sb().rpc("admin_remove_suggestion", { p_pin: pin, p_id: id }))

/* ---------- Contacts ---------- */

export const getContacts = () => run<Contact[]>(sb().from("contacts").select("*").order("sort"))
export const saveContact = (pin: string, c: Omit<Contact, "id" | "sort"> & { id: string | null }) =>
  run<string>(
    sb().rpc("admin_save_contact", {
      p_pin: pin,
      p_id: c.id,
      p_kind: c.kind,
      p_name: c.name,
      p_role: c.kind === "league" ? c.role : "",
      p_team: c.kind === "captain" ? c.team_id : null,
      p_bar: c.kind === "bar" ? c.bar : "",
      p_address: c.kind === "bar" ? c.address : "",
      p_phone: c.phone,
      p_email: c.email,
    }),
  )
export const removeContact = (pin: string, id: string) => run<null>(sb().rpc("admin_remove_contact", { p_pin: pin, p_id: id }))

/* ---------- Last chance qualifier ---------- */

export interface LcqRow {
  season: string
  seeds: string[]
  winners: Record<string, string>
  updated_at: string
}

export const getLcq = (season: string) => run<LcqRow | null>(sb().from("lcq").select("*").eq("season", season).maybeSingle())

/** Lock the seeds and save winners. Pass null seeds to clear the bracket. Needs the league PIN. */
export const setLcq = (pin: string, season: string, seeds: string[] | null, winners: Record<string, string>) =>
  run<LcqRow | null>(sb().rpc("admin_set_lcq", { p_pin: pin, p_season: season, p_seeds: seeds, p_winners: winners }))
