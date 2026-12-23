import { useCallback, useEffect, useState } from "react"
import { supabase } from "@/lib/supabase"
import type { LeagueData } from "@/lib/types"

type Table = "teams" | "players" | "nights" | "games" | "schedule" | "dues"
type Row = { id: string } & Record<string, unknown>
export type Status = "connecting" | "live" | "offline"

const EMPTY: LeagueData = { history: [], teamHistory: [], league: null, teams: {}, players: {}, nights: {}, games: {}, schedule: {}, dues: {} }

/** Reads every row of a table, 1000 at a time (Supabase's page limit). */
/** Database table behind each part of the league data. */
const dbName = (t: Table) => (t === "dues" ? "dues_paid" : t)

async function fetchAllRows(table: Table): Promise<Row[]> {
  const out: Row[] = []
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabase!.from(dbName(table)).select("*").range(from, from + 999)
    if (error) throw error
    out.push(...((data ?? []) as Row[]))
    if (!data || data.length < 1000) return out
  }
}

const byId = <T,>(rows: Row[]) => Object.fromEntries(rows.map((r) => [r.id, r])) as Record<string, T>

/** Loads the whole league and keeps it live: every change anyone makes shows up here within a second or so. */
export function useLeague() {
  const [data, setData] = useState<LeagueData>(EMPTY)
  const [loaded, setLoaded] = useState(false)
  const [status, setStatus] = useState<Status>("connecting")

  const fetchAll = useCallback(async () => {
    try {
      const [teams, players, nights, games, league, history, teamHistory, schedule, dues] = await Promise.all([
        fetchAllRows("teams"),
        fetchAllRows("players"),
        fetchAllRows("nights"),
        fetchAllRows("games"),
        supabase!.from("league").select("*").eq("id", 1).maybeSingle(),
        supabase!.from("player_history").select("*").range(0, 9999),
        supabase!.from("team_history").select("*").range(0, 9999),
        fetchAllRows("schedule").catch(() => [] as Row[]),
        fetchAllRows("dues").catch(() => [] as Row[]),
      ])
      if (league.error) throw league.error
      setData({
        // Carried-in totals are optional: if the table isn't there, stats just start from the app's own games.
        history: history.error ? [] : ((history.data ?? []) as LeagueData["history"]),
        teamHistory: teamHistory.error ? [] : ((teamHistory.data ?? []) as LeagueData["teamHistory"]),
        league: (league.data as LeagueData["league"]) ?? { id: 1, season: "", hcp_to: "lower", round_points: 2, eb_bonus: 3, night_bonus: 3, timeouts: 10, min_pct: 40 },
        teams: byId(teams),
        players: byId(players),
        nights: byId(nights),
        games: byId(games),
        schedule: byId(schedule),
        dues: byId(dues),
      })
      setLoaded(true)
      setStatus("live")
    } catch {
      setStatus("offline")
    }
  }, [])

  /** Put a row into local state right away (used after a save, so the screen updates instantly). */
  const put = useCallback((table: Table, row: Row) => {
    setData((d) => ({ ...d, [table]: { ...d[table], [row.id]: row } }))
  }, [])

  useEffect(() => {
    const sb = supabase!
    const channel = sb.channel("league-live")
    for (const table of ["teams", "players", "nights", "games", "schedule", "dues"] as Table[]) {
      channel.on("postgres_changes", { event: "*", schema: "public", table: dbName(table) }, (payload) => {
        if (payload.eventType === "DELETE") {
          const id = (payload.old as Row).id
          setData((d) => {
            const next = { ...d[table] }
            delete next[id]
            return { ...d, [table]: next }
          })
        } else {
          const row = payload.new as Row
          setData((d) => ({ ...d, [table]: { ...d[table], [row.id]: row } }))
        }
      })
    }
    channel.on("postgres_changes", { event: "*", schema: "public", table: "league" }, (payload) => {
      if (payload.eventType !== "DELETE") setData((d) => ({ ...d, league: payload.new as LeagueData["league"] }))
    })
    channel.subscribe((s) => {
      // Load (or reload) everything whenever the live connection comes up, so nothing is missed.
      if (s === "SUBSCRIBED") fetchAll()
      else if (s === "CHANNEL_ERROR" || s === "TIMED_OUT" || s === "CLOSED") setStatus("offline")
    })

    // Phones sleep between games: catch up when the page comes back.
    const onVisible = () => {
      if (document.visibilityState === "visible") fetchAll()
    }
    document.addEventListener("visibilitychange", onVisible)
    const timer = setTimeout(() => setStatus((s) => (s === "connecting" ? "offline" : s)), 10000)

    return () => {
      clearTimeout(timer)
      document.removeEventListener("visibilitychange", onVisible)
      sb.removeChannel(channel)
    }
  }, [fetchAll])

  return { data, loaded, status, put, refresh: fetchAll }
}

export type LeagueApi = ReturnType<typeof useLeague>
