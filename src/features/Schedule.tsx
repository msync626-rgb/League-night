import { useEffect, useMemo, useRef, useState } from "react"
import { MapPin } from "lucide-react"
import { Button } from "@/components/ui/button"
import { NativeSelect } from "@/components/ui/native-select"
import type { LeagueData, Night, ScheduleRow } from "@/lib/types"
import { fmtDate, nightResult, sortedTeams, teamName, today } from "@/lib/scoring"
import { cn } from "@/lib/utils"

const fmt = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1))
const TEAM_KEY = "league-night-my-team"
const daysApart = (a: string, b: string) => Math.abs((Date.parse(a) - Date.parse(b)) / 86400000)

export function Schedule({
  data,
  onStart,
  onSetup,
}: {
  data: LeagueData
  onStart: (p: { home: string; away: string; date: string }) => void
  onSetup: () => void
}) {
  const current = data.league?.season ?? ""
  // Every season with a schedule, oldest first, with its last date.
  const seasons = useMemo(() => {
    const last = new Map<string, string>()
    for (const r of Object.values(data.schedule)) if (r.date > (last.get(r.season) ?? "")) last.set(r.season, r.date)
    return [...last.entries()].sort((a, b) => a[1].localeCompare(b[1]))
  }, [data.schedule])
  const [picked, setPicked] = useState<string | null>(null)
  // Opens on the current season. Once its last week has passed, opens on the next one that's posted.
  const currentEnd = seasons.find(([s]) => s === current)?.[1]
  const next = currentEnd && currentEnd < today() ? seasons.find(([, end]) => end >= today())?.[0] : undefined
  const season = picked ?? next ?? current
  const [team, setTeam] = useState(() => {
    try {
      return localStorage.getItem(TEAM_KEY) ?? ""
    } catch {
      return ""
    }
  })
  const pickTeam = (id: string) => {
    setTeam(id)
    try {
      localStorage.setItem(TEAM_KEY, id)
    } catch {
      /* not remembered on this phone */
    }
  }

  const rows = useMemo(
    () =>
      Object.values(data.schedule)
        .filter((r) => r.season === season)
        .sort((a, b) => a.week - b.week || teamName(data, a.home_id).localeCompare(teamName(data, b.home_id))),
    [data, season],
  )
  const weeks = useMemo(() => {
    const m = new Map<number, ScheduleRow[]>()
    for (const r of rows) m.set(r.week, [...(m.get(r.week) ?? []), r])
    return [...m.entries()]
  }, [rows])

  const now = today()
  const currentWeek = weeks.find(([, rs]) => rs[0].date >= now)?.[0] ?? weeks.at(-1)?.[0]
  const currentRef = useRef<HTMLElement | null>(null)
  useEffect(() => {
    currentRef.current?.scrollIntoView({ block: "start" })
  }, [currentWeek, weeks.length])

  // A scheduled match counts as played when a night between those two teams falls within 4 days of it.
  const nightFor = (r: ScheduleRow): Night | undefined =>
    r.away_id
      ? Object.values(data.nights).find(
          (n) =>
            ((n.home_id === r.home_id && n.away_id === r.away_id) || (n.home_id === r.away_id && n.away_id === r.home_id)) &&
            daysApart(n.date, r.date) <= 4,
        )
      : undefined

  if (!rows.length) {
    return (
      <main className="mx-auto grid max-w-5xl justify-items-start gap-3 px-4 py-10">
        <h2 className="font-display text-3xl">No schedule yet</h2>
        <p className="text-muted-foreground max-w-prose">
          Make one in Admin: pick the first league night and every team plays every other team twice, once at each home bar,
          with 2 bye weeks each.
        </p>
        <Button size="lg" onClick={onSetup}>
          Go to Admin
        </Button>
      </main>
    )
  }

  const teams = sortedTeams(data)
  const show = (r: ScheduleRow) => !team || r.home_id === team || r.away_id === team

  return (
    <main className="mx-auto grid max-w-5xl gap-4 px-4 py-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="font-display text-3xl sm:text-4xl">Schedule</h2>
          <p className="text-muted-foreground mt-1">
            {season ? `${season} · ` : ""}
            {weeks.length} weeks, from {fmtDate(weeks[0][1][0].date)} to {fmtDate(weeks.at(-1)![1][0].date)}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {seasons.length > 1 && (
            <NativeSelect aria-label="Season" className="w-auto min-w-40" value={season} onChange={(e) => setPicked(e.target.value)}>
              {seasons.map(([s]) => (
                <option key={s} value={s}>
                  {s || "This season"}
                </option>
              ))}
            </NativeSelect>
          )}
          <NativeSelect aria-label="Show one team" className="w-auto min-w-52" value={team} onChange={(e) => pickTeam(e.target.value)}>
            <option value="">All teams</option>
            {teams.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </NativeSelect>
        </div>
      </div>

      {weeks.map(([week, rs]) => {
        const visible = rs.filter(show)
        if (!visible.length) return null
        const isCurrent = week === currentWeek
        return (
          <section
            key={week}
            ref={isCurrent ? currentRef : undefined}
            className={cn("bg-card scroll-mt-20 overflow-hidden rounded-2xl border shadow-xs", isCurrent && "border-primary ring-primary/20 ring-2")}
          >
            <div className="flex items-baseline justify-between gap-2 border-b px-4 py-2.5">
              <h3 className="font-semibold">Week {week}</h3>
              <span className="text-muted-foreground text-sm">
                {fmtDate(rs[0].date)}
                {isCurrent && rs[0].date >= now && (
                  <span className="text-primary ml-2 font-semibold">{daysApart(rs[0].date, now) < 7 ? "This week" : "Next up"}</span>
                )}
              </span>
            </div>
            {visible.map((r) => {
              if (!r.away_id)
                return (
                  <div key={r.id} className="text-muted-foreground border-b px-4 py-3 text-sm last:border-0">
                    <b className="text-foreground font-medium">{teamName(data, r.home_id)}</b> has a bye
                  </div>
                )
              const n = nightFor(r)
              const res = n ? nightResult(data, n.id) : undefined
              const homeIdx = n && n.home_id === r.home_id ? 0 : 1
              const bar = data.teams[r.home_id]?.bar
              return (
                <div key={r.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b px-4 py-3 last:border-0">
                  <div className="min-w-0 flex-1">
                    <p className="font-medium">
                      {teamName(data, r.away_id)} <span className="text-muted-foreground">@</span> {teamName(data, r.home_id)}
                    </p>
                    <p className="text-muted-foreground flex items-center gap-1 text-xs">
                      <MapPin className="size-3.5" />
                      {bar || `${teamName(data, r.home_id)}'s home bar`}
                    </p>
                  </div>
                  {n && res ? (
                    <span className="num text-sm">
                      <b>{fmt(res.roundPts[1 - homeIdx])}</b> – <b>{fmt(res.roundPts[homeIdx])}</b>
                      <span className="text-muted-foreground ml-2">{n.status === "final" ? "Final" : "Live"}</span>
                    </span>
                  ) : r.date <= now && r.season === current ? (
                    <Button size="sm" variant="outline" onClick={() => onStart({ home: r.home_id, away: r.away_id!, date: now })}>
                      Start night
                    </Button>
                  ) : null}
                </div>
              )
            })}
          </section>
        )
      })}
    </main>
  )
}
