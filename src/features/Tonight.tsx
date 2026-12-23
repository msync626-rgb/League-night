import { useEffect, useMemo, useRef, useState, type ReactNode } from "react"
import { Award, ChevronDown, ChevronLeft, ChevronRight, Timer, UserRoundPlus } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { NativeSelect } from "@/components/ui/native-select"
import type { LeagueApi } from "@/hooks/useLeague"
import type { Game, LeagueData, Night, Side } from "@/lib/types"
import {
  fmtDate,
  gamesOf,
  ghostSides,
  lastGameNeeds,
  nightResult,
  nightSummary,
  playerName,
  playerOfWeek,
  points,
  shortName,
  sortedNights,
  teamName,
  timeoutsLeft,
  today,
  tos,
  type RoundResult,
  type WeekBest,
} from "@/lib/scoring"
import { callTimeout, setGamePlayer, setMvp, setNightStatus, setScorekeeper } from "@/lib/api"
import { cn } from "@/lib/utils"
import { GameDialog } from "./GameDialog"
import { InstallCard } from "./InstallCard"
import { SuggestionBox } from "./Suggestions"
import { RoundFive } from "./RoundFive"
import { SubDialog } from "./SubDialog"
import { TimeoutClock } from "./TimeoutClock"
import { Tutorial } from "./Tutorial"

export const fmt = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1))

/** Colors a match: mint for the team ahead, red for the other. While it's tied, the home team is mint. */
const ahead = (pts: readonly number[], i: 0 | 1) => (pts[0] === pts[1] ? i === 0 : pts[i] > pts[1 - i])

/** Remembers, on this phone, which name was picked to keep score for each match. */
const SCORER_KEY = "league-night-scorer"
const readScorer = (): Record<string, string> => {
  try {
    return JSON.parse(localStorage.getItem(SCORER_KEY) ?? "{}") as Record<string, string>
  } catch {
    return {}
  }
}

type Page = 1 | 2 | 3 | 4 | 5 | "summary"

type StartPrefill = { home: string; away: string; date: string }

export function Tonight({
  league,
  match,
  onMatch,
  onBack,
  onAdmin,
  onStart,
  onPractice,
  practice,
}: {
  league: LeagueApi
  /** The match that's open, or null for the list of matches. */
  match: string | null
  onMatch: (id: string) => void
  onBack: () => void
  onAdmin: () => void
  onStart?: (p: StartPrefill) => void
  /** Opens the Test Bar. */
  onPractice?: () => void
  /** This is the Test Bar's practice match. */
  practice?: boolean
}) {
  const d = league.data
  const nights = useMemo(() => sortedNights(d), [d])
  const [openGame, setOpenGame] = useState<string | null>(null)
  const [subRound, setSubRound] = useState<number | null>(null)
  // Which part of the match is on screen: a round (1 to 5) or the night's summary.
  const [view, setView] = useState<{ night: string; page: Page } | null>(null)

  const [mine, setMine] = useState(readScorer)
  // Picking a name makes that player the match's scorekeeper and lets this phone enter its scores.
  const pickScorer = async (n: Night, player: string | null) => {
    const r = await setScorekeeper(n.id, player)
    if (!r.ok || !r.data) return
    league.put("nights", r.data as unknown as { id: string })
    const next = { ...mine }
    if (player) next[n.id] = player
    else delete next[n.id]
    setMine(next)
    try {
      localStorage.setItem(SCORER_KEY, JSON.stringify(next))
    } catch {
      /* remembered until the page is closed */
    }
  }
  const [changing, setChanging] = useState(false)
  // Each time a match is opened, it starts on the round being played.
  useEffect(() => {
    setView(null)
    setChanging(false)
  }, [match])

  // A score or sub window counts as a step too, so the back button closes it instead of leaving the match.
  const windowOpen = useRef(false)
  useEffect(() => {
    const close = () => {
      windowOpen.current = false
      setOpenGame(null)
      setSubRound(null)
    }
    window.addEventListener("popstate", close)
    return () => window.removeEventListener("popstate", close)
  }, [])
  const openWindow = (show: () => void) => {
    if (!windowOpen.current) window.history.pushState({ inApp: true }, "")
    windowOpen.current = true
    show()
  }
  const closeWindow = () => {
    setOpenGame(null)
    setSubRound(null)
    if (windowOpen.current) window.history.back()
    windowOpen.current = false
  }

  const night: Night | undefined = (match && d.nights[match]) || undefined

  const hasSchedule = Object.values(d.schedule).some((r) => r.away_id)
  if (!night && (nights.length > 0 || hasSchedule || (practice && league.loaded))) {
    return (
      <Scoreboard
        d={d}
        onOpen={onMatch}
        onStart={onStart}
        onPick={pickScorer}
        onPractice={onPractice}
        practice={practice}
      />
    )
  }

  if (!night) {
    if (!league.loaded) return <p className="text-muted-foreground mx-auto max-w-5xl px-4 py-10">Loading the league…</p>
    return (
      <div className="mx-auto grid max-w-5xl justify-items-start gap-3 px-4 py-14">
        <h2 className="font-display text-3xl">No nights yet</h2>
        <p className="text-muted-foreground max-w-prose">
          Add your teams, players and the season schedule in Admin. Each week's matches can then be started from here, and everyone
          with the link sees scores the moment they're tapped in.
        </p>
        <div className="flex flex-wrap gap-2">
          <Button size="lg" variant="outline" onClick={onAdmin}>
            Go to Admin
          </Button>
        </div>
      </div>
    )
  }

  const games = gamesOf(d, night.id)
  const result = nightResult(d, night.id)
  const [toHome, toAway] = timeoutsLeft(d, night.id)
  const done = games.filter((g) => g.winner).length
  const final = night.status === "final"
  const home = teamName(d, night.home_id)
  const away = teamName(d, night.away_id)
  const roundOf = (r: number) => result.rounds.find((x) => x.round === r)
  // A match opens on the round being played, or on the summary once it's over. After that it only moves when a button is tapped.
  const playing = [1, 2, 3, 4, 5].find((r) => !roundOf(r)?.complete)
  const opening: Page = final || !playing ? "summary" : (playing as Page)
  if (view?.night !== night.id) setView({ night: night.id, page: opening })
  const page = view?.night === night.id ? view.page : opening
  // Scores can be entered only on the phone where the scorekeeper picked their name for this match.
  const scoring = !final && !!night.scorekeeper && mine[night.id] === night.scorekeeper
  const openScore = (id: string) => {
    if (scoring) return openWindow(() => setOpenGame(id))
    if (final) return void toast("This match is final. To fix a score, tap Reopen night on the Summary first.")
    toast("Pick who's keeping score first.")
    window.scrollTo({ top: 0, behavior: "smooth" })
  }
  const goTo = (p: Page) => {
    setView({ night: night.id, page: p })
    window.scrollTo({ top: 0 })
  }
  // A timeout called from the player's name on the sheet. Starts the 2-minute clock for every phone.
  const timeout = async (g: Game, side: Side) => {
    const r = await callTimeout(g.id, side, 1)
    if (r.ok && r.data) league.put("games", r.data as unknown as { id: string })
  }

  return (
    <main className="mx-auto grid max-w-5xl gap-3 px-4 py-3">
      <div className="flex items-center gap-2">
        <Button variant="ghost" className="-ml-2 px-2" onClick={onBack}>
          <ChevronLeft /> {final ? "All scores" : "Whoops, wrong match"}
        </Button>
        <NativeSelect aria-label="Pick a night" className="min-w-0 flex-1" value={night.id} onChange={(e) => onMatch(e.target.value)}>
          {nights.map((n) => (
            <option key={n.id} value={n.id}>
              {fmtDate(n.date)} · {teamName(d, n.away_id)} @ {teamName(d, n.home_id)}
              {n.status === "final" ? " · final" : ""}
            </option>
          ))}
        </NativeSelect>
      </div>

      {/* Score so far. Stays on screen for every round. */}
      <section className="bg-card match-table overflow-hidden rounded-2xl shadow-xs" aria-label="Score">
        <table className="num w-full text-sm">
          <thead>
            <tr className="text-muted-foreground border-b text-xs">
              <th className="px-3 py-1.5 text-left font-medium">
                <span
                  className={cn(
                    "rounded-full px-2 py-0.5 font-semibold whitespace-nowrap",
                    final ? "bg-muted text-muted-foreground" : "bg-win/15 text-win",
                  )}
                >
                  {final ? "Final" : `Live · ${done} of 20`}
                </span>
              </th>
              <th className="w-12 py-1.5 text-right font-medium">Pts</th>
              <th className="w-16 py-1.5 text-right font-medium">Balls</th>
              <th className="w-20 px-3 py-1.5 text-right font-medium">Timeouts</th>
            </tr>
          </thead>
          <tbody>
            {(
              [
                [home, 0, toHome],
                [away, 1, toAway],
              ] as const
            ).map(([name, i, to]) => (
              <tr key={i} className="border-b last:border-0">
                <td className="px-3 py-1.5 font-semibold">
                  {name}{" "}
                  {i === 0 && <span className="text-muted-foreground text-xs font-normal whitespace-nowrap">· home</span>}
                </td>
                <td className={cn("py-1.5 text-right text-2xl font-bold", ahead(result.roundPts, i) ? "text-win" : "text-loss")}>
                  {fmt(result.roundPts[i])}
                </td>
                <td className="py-1.5 text-right font-semibold">{fmt(result.balls[i])}</td>
                <td className="text-muted-foreground px-3 py-1.5 text-right whitespace-nowrap">{to} left</td>
              </tr>
            ))}
          </tbody>
        </table>
        {night.scorekeeper && (scoring || final) && (
          <div className="flex items-center justify-between gap-2 border-t px-3 py-1 text-xs">
            <span className="text-muted-foreground">
              Scorekeeper: <b className="text-foreground font-semibold">{playerName(d, night.scorekeeper)}</b>
            </span>
            {scoring && (
              <button type="button" className="min-h-8 px-1 font-semibold underline underline-offset-4" onClick={() => setChanging(!changing)}>
                {changing ? "Cancel" : "Change"}
              </button>
            )}
          </div>
        )}
      </section>

      {/* Picking the scorekeeper comes first: only the two teams' players are listed, so it also checks this is the right match. */}
      {!final && (!scoring || changing) && (
        <section className="bg-accent/15 border-accent/60 grid gap-2 rounded-2xl border p-3" aria-label="Scorekeeper">
          <h3 className="font-semibold">{changing && scoring ? "Who's taking over?" : "Who's keeping score?"}</h3>
          <p className="text-muted-foreground text-sm">
            {night.scorekeeper && !scoring ? (
              <>
                <b className="text-foreground">{playerName(d, night.scorekeeper)}</b> is keeping score. To enter scores on this phone, pick your name.
              </>
            ) : (
              `Pick your name to start scoring ${away} at ${home}. Not on the list? You're in the wrong match.`
            )}
          </p>
          <ScorerSelect
            d={d}
            night={night}
            value=""
            onPick={async (id) => {
              await pickScorer(night, id)
              setChanging(false)
            }}
          />
        </section>
      )}

      {/* One button for each round, then the summary */}
      <nav aria-label="Rounds" className="grid grid-cols-[repeat(5,minmax(0,1fr))_minmax(0,1.7fr)] gap-1.5">
        {([1, 2, 3, 4, 5] as const).map((r) => {
          const won = roundOf(r)?.winner ?? null
          const on = page === r
          return (
            <button
              key={r}
              type="button"
              onClick={() => goTo(r)}
              aria-current={on ? "page" : undefined}
              aria-label={`Round ${r}${won ? (won === "tie" ? ", tied" : `, won by ${won === "home" ? home : away}`) : r === playing && !final ? ", being played" : ""}`}
              className={cn(
                "grid h-14 place-content-center justify-items-center rounded-xl border leading-none transition-colors",
                on ? "bg-primary text-primary-foreground border-primary" : "bg-secondary hover:border-primary/60",
              )}
            >
              <span className={cn("text-[10px]", !on && "text-muted-foreground")}>Round</span>
              <span className="mt-0.5 text-lg font-bold">{r}</span>
              <span
                className={cn(
                  "mt-0.5 h-1 w-5 rounded-full",
                  on
                    ? won
                      ? "bg-primary-foreground"
                      : "bg-primary-foreground/25"
                    : !won
                      ? "bg-border"
                      : won === "tie"
                        ? "bg-muted-foreground"
                        : ahead(result.roundPts, won === "home" ? 0 : 1)
                          ? "bg-win"
                          : "bg-loss",
                )}
              />
            </button>
          )
        })}
        <button
          type="button"
          onClick={() => goTo("summary")}
          aria-current={page === "summary" ? "page" : undefined}
          className={cn(
            "h-14 rounded-xl border text-sm font-semibold transition-colors",
            page === "summary" ? "bg-primary text-primary-foreground border-primary" : "bg-secondary hover:border-primary/60",
          )}
        >
          Summary
        </button>
      </nav>

      {page !== "summary" && page < 5 && (
        <RoundCard
          title={`Round ${page}`}
          breaking={page % 2 === 1 ? "away" : "home"}
          d={d}
          night={night}
          games={games.filter((g) => g.round === page)}
          rr={roundOf(page)}
          onOpen={openScore}
          locked={!scoring}
          onTimeout={scoring ? timeout : undefined}
          toLeft={[toHome, toAway]}
          onSub={scoring && games.some((g) => g.round === page && !g.winner) ? () => openWindow(() => setSubRound(page)) : undefined}
        />
      )}

      {page === 5 && (
        <RoundFive
          d={d}
          night={night}
          games={games.filter((g) => g.round === 5)}
          card={(gs, children) => (
            <RoundCard
              title="Round 5"
              d={d}
              night={night}
              games={gs}
              rr={roundOf(5)}
              onOpen={openScore}
          locked={!scoring}
              onTimeout={scoring ? timeout : undefined}
              toLeft={[toHome, toAway]}
              onSub={scoring && gs.some((g) => !g.winner) ? () => openWindow(() => setSubRound(5)) : undefined}
            >
              {children}
            </RoundCard>
          )}
        />
      )}

      {/* Once a round is in, the next one is a tap away */}
      {page !== "summary" && !final && roundOf(page)?.complete && (
        <Button size="lg" onClick={() => goTo(page === 5 ? "summary" : ((page + 1) as Page))}>
          {page === 5 ? "Go to the summary" : `Go to round ${page + 1}`} <ChevronRight />
        </Button>
      )}

      {page === "summary" && (
        <>
          <RoundTable result={result} home={home} away={away} />
          <Summary d={d} night={night} onSaved={(n) => league.put("nights", n as unknown as { id: string })} />
          <div className="flex justify-end pb-6">
            <Button
              variant={final ? "outline" : "default"}
              size="lg"
              disabled={!final && !scoring}
              onClick={async () => {
                const r = await setNightStatus(night.id, final ? "live" : "final")
                if (r.ok && r.data) league.put("nights", r.data as unknown as { id: string })
              }}
            >
              {final ? "Reopen night" : "Finish night"}
            </Button>
          </div>
        </>
      )}

      <TimeoutClock d={d} night={night} />

      <SubDialog d={d} night={night} round={subRound} onClose={closeWindow} />

      <GameDialog
        d={d}
        game={openGame ? d.games[openGame] : undefined}
        onClose={closeWindow}
        onSaved={(g) => league.put("games", g as unknown as { id: string })}
      />
    </main>
  )
}

/* ---------- This week's live scores ---------- */

/** Monday of the week a yyyy-mm-dd date falls in, as yyyy-mm-dd. */
function weekStart(s: string): string {
  const [y, m, dd] = s.split("-").map(Number)
  const t = new Date(y, m - 1, dd)
  t.setDate(t.getDate() - ((t.getDay() + 6) % 7))
  return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, "0")}-${String(t.getDate()).padStart(2, "0")}`
}

function Scoreboard({
  d,
  onOpen,
  onStart,
  onPick,
  onPractice,
  practice,
}: {
  d: LeagueData
  onOpen: (nightId: string) => void
  onStart?: (p: StartPrefill) => void
  onPick: (n: Night, player: string | null) => Promise<void>
  onPractice?: () => void
  practice?: boolean
}) {
  const all = sortedNights(d)
  const thisWeek = weekStart(today())
  const hasThisWeek = all.some((n) => weekStart(n.date) === thisWeek)
  // This week's matches. If none have started this week, show the most recent week that has scores.
  const week = hasThisWeek ? thisWeek : weekStart(all[0]?.date ?? today())
  const upcomingAny = Object.values(d.schedule).some(
    (r) => r.away_id && r.season === (d.league?.season ?? r.season) && weekStart(r.date) === thisWeek,
  )
  const nights = all
    .filter((n) => weekStart(n.date) === week && (hasThisWeek || !upcomingAny))
    .sort((a, b) => Number(a.status === "final") - Number(b.status === "final") || a.date.localeCompare(b.date))
  const upcoming = Object.values(d.schedule)
    .filter((r) => r.away_id && r.season === (d.league?.season ?? r.season) && weekStart(r.date) === thisWeek)
    .filter((r) => !nights.some((n) => n.home_id === r.home_id && n.away_id === r.away_id))
    .sort((a, b) => a.date.localeCompare(b.date) || teamName(d, a.home_id).localeCompare(teamName(d, b.home_id)))
  const live = nights.filter((n) => n.status !== "final").length
  const best = playerOfWeek(d, nights.map((n) => n.id))

  return (
    <main className="mx-auto grid max-w-5xl gap-4 px-4 py-4">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 className="font-display text-3xl sm:text-4xl">{practice ? "Test match" : hasThisWeek || upcoming.length ? "This week" : "Last league night"}</h2>
          <p className="text-muted-foreground text-sm">
            {live ? `${live} match${live === 1 ? "" : "es"} live · ` : ""}{practice
              ? nights.length
                ? "Tap the match to open it and keep score."
                : "Pick any two teams and run a night, just like the real thing."
              : "Scores update on their own. Tap a match for the full score sheet."}
          </p>
        </div>
      </div>

      {!practice && <Tutorial />}

      {best.length > 0 && <PlayerOfWeek d={d} best={best} soFar={live > 0 || upcoming.length > 0} />}

      {practice && !nights.length && onStart && (
        <Button size="lg" className="justify-self-start" onClick={() => onStart({ home: "", away: "", date: today() })}>
          Start night
        </Button>
      )}

      <div className="grid items-start gap-3 sm:grid-cols-2">
        {nights.map((n) => (
          <MatchTile key={n.id} d={d} night={n} onOpen={() => onOpen(n.id)} onPick={onPick} />
        ))}
        {upcoming.map((r) => (
          <section key={r.id} className="bg-card grid gap-3 rounded-2xl border p-4 shadow-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="text-muted-foreground text-xs font-semibold">{fmtDate(r.date)}</span>
              <span className="bg-muted text-muted-foreground rounded-full px-2.5 py-0.5 text-xs font-semibold">Not started</span>
            </div>
            <p className="font-semibold">
              {teamName(d, r.away_id)} <span className="text-muted-foreground font-medium">@</span> {teamName(d, r.home_id)}
            </p>
            {onStart && (
              <div>
                <Button size="sm" variant="outline" onClick={() => onStart({ home: r.home_id, away: r.away_id!, date: r.date })}>
                  Start night
                </Button>
              </div>
            )}
          </section>
        ))}
      </div>
      {!practice && <SuggestionBox />}

      {!practice && <InstallCard />}

      {onPractice && (
        <section className="flex flex-wrap items-center gap-3 rounded-2xl border border-dashed p-4" aria-label="Test Bar">
          <div className="min-w-0 flex-1 basis-56">
            <h3 className="font-semibold">Test Bar</h3>
            <p className="text-muted-foreground text-sm">Learn how scoring works on a pretend match. Nothing you enter counts.</p>
          </div>
          <Button variant="outline" onClick={onPractice}>
            Try a test match
          </Button>
        </section>
      )}
    </main>
  )
}

/** The two teams' players, to pick who keeps score. */
function ScorerSelect({
  d,
  night,
  value,
  onPick,
}: {
  d: LeagueData
  night: Night
  value: string
  onPick: (player: string | null) => Promise<void>
}) {
  const [busy, setBusy] = useState(false)
  const teams = [night.away_id, night.home_id]
  const roster = (team: string) =>
    Object.values(d.players)
      .filter((p) => p.team_id === team)
      .sort((a, b) => a.name.localeCompare(b.name))
  // Someone who has since changed teams still shows as the scorekeeper.
  const other = value && !teams.includes(d.players[value]?.team_id ?? "")
  return (
    <NativeSelect
      aria-label="Keeping score? Pick your name"
      disabled={busy}
      value={value}
      onChange={async (e) => {
        const id = e.target.value || null
        setBusy(true)
        await onPick(id)
        setBusy(false)
      }}
    >
      <option value="">Keeping score? Pick your name</option>
      {teams.map((t) => (
        <optgroup key={t} label={teamName(d, t)}>
          {roster(t).map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </optgroup>
      ))}
      {other && <option value={value}>{playerName(d, value)}</option>}
    </NativeSelect>
  )
}

/** Above the week's matches: whoever had the best night. */
function PlayerOfWeek({ d, best, soFar }: { d: LeagueData; best: WeekBest[]; soFar: boolean }) {
  return (
    <section className="bg-card border-accent grid gap-3 rounded-2xl border p-4" aria-label="Player of the week">
      <p className="text-accent flex items-center gap-1.5 text-sm font-semibold">
        <Award className="size-4" /> {best.length > 1 ? "Players" : "Player"} of the week{soFar ? " so far" : ""}
      </p>
      {best.map((r) => {
        const extras = [
          [r.br, "break and run", "break and runs"],
          [r.tr, "table run", "table runs"],
          [r.eb, "8 on the break", "8s on the break"],
        ] as [number, string, string][]
        const team = d.players[r.id]?.team_id
        return (
          <div key={r.id} className="flex items-end justify-between gap-3">
            <div className="min-w-0">
              <p className="font-display text-2xl leading-tight">{playerName(d, r.id)}</p>
              <p className="text-muted-foreground text-sm">{team ? teamName(d, team) : "No team"}</p>
              <p className="num text-muted-foreground mt-1 text-xs">
                {r.pts} points, gave up {r.pa}
                {extras.filter(([n]) => n > 0).map(([n, one, many]) => ` · ${n} ${n === 1 ? one : many}`)}
              </p>
            </div>
            <span className="num text-win shrink-0 text-3xl leading-none font-bold">
              {r.w}–{r.l}
            </span>
          </div>
        )
      })}
    </section>
  )
}

/** Slides down on a match to show who is keeping score, and lets that player pick their own name. */
function Scorekeeper({
  d,
  night,
  onPick,
}: {
  d: LeagueData
  night: Night
  onPick: (n: Night, player: string | null) => Promise<void>
}) {
  const [open, setOpen] = useState(false)
  const current = night.scorekeeper ?? ""
  const final = night.status === "final"
  const panel = `scorekeeper-${night.id}`
  return (
    <div className="border-t">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={panel}
        onClick={() => setOpen(!open)}
        className="hover:bg-muted/60 focus-visible:bg-muted flex min-h-11 w-full items-center justify-between gap-2 px-4 text-left text-sm outline-none"
      >
        <span className="font-medium">Scorekeeper</span>
        <ChevronDown className={cn("text-muted-foreground size-4 transition-transform motion-reduce:transition-none", open && "rotate-180")} />
      </button>
      <div
        id={panel}
        inert={!open}
        className={cn(
          "grid transition-[grid-template-rows] duration-200 motion-reduce:transition-none",
          open ? "grid-rows-[1fr]" : "grid-rows-[0fr]",
        )}
      >
        <div className="overflow-hidden">
          <div className="grid gap-2 px-4 pt-1 pb-4">
            <p className="text-sm">
              {current ? (
                <>
                  <b>{playerName(d, current)}</b> {final ? "kept score." : "is keeping score."}
                </>
              ) : (
                <span className="text-muted-foreground">{final ? "No scorekeeper was picked." : "Nobody picked yet."}</span>
              )}
            </p>
            {!final && (
              <ScorerSelect d={d} night={night} value={current} onPick={(id) => onPick(night, id)} />
            )}
          </div>
        </div>
      </div>
    </div>
  )
}

/** One ball per round, in the color of the team that won it. Rounds still to come are empty. */
function RoundDots({ d, night, result }: { d: LeagueData; night: Night; result: ReturnType<typeof nightResult> }) {
  const won = [1, 2, 3, 4, 5].map((r) => result.rounds.find((x) => x.round === r)?.winner ?? null)
  const count = (s: Side) => won.filter((w) => w === s).length
  return (
    <span
      role="img"
      aria-label={`Rounds won: ${teamName(d, night.away_id)} ${count("away")}, ${teamName(d, night.home_id)} ${count("home")}`}
      className="flex gap-1.5"
    >
      {won.map((w, k) => (
        <span
          key={k}
          className={cn(
            "size-3.5 rounded-full",
            !w
              ? "border-muted-foreground/60 border"
              : w === "tie"
                ? "bg-muted-foreground"
                : ahead(result.roundPts, w === "home" ? 0 : 1)
                  ? "bg-win"
                  : "bg-loss",
          )}
        />
      ))}
    </span>
  )
}

function MatchTile({
  d,
  night,
  onOpen,
  onPick,
}: {
  d: LeagueData
  night: Night
  onOpen: () => void
  onPick: (n: Night, player: string | null) => Promise<void>
}) {
  const games = gamesOf(d, night.id)
  const result = nightResult(d, night.id)
  const done = games.filter((g) => g.winner).length
  const final = night.status === "final"
  const round = [1, 2, 3, 4, 5].find((r) => {
    const rg = games.filter((g) => g.round === r)
    return rg.length < 4 || rg.some((g) => !g.winner)
  })
  const rows = [
    { name: teamName(d, night.away_id), i: 1 as const },
    { name: teamName(d, night.home_id), i: 0 as const },
  ]
  return (
    <section className="bg-card match-table text-card-foreground overflow-hidden rounded-2xl shadow-xs">
      <button onClick={onOpen} className="focus-visible:bg-muted grid w-full gap-3 p-4 text-left outline-none">
        <div className="flex items-center justify-between gap-2">
          <span className="text-muted-foreground text-xs font-semibold">
            {fmtDate(night.date)}
            {!final && round ? ` · Round ${round}` : ""}
          </span>
          <span
            className={cn(
              "flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold",
              final ? "bg-muted text-muted-foreground" : "bg-win/15 text-win",
            )}
          >
            {!final && <span className="bg-win size-1.5 animate-pulse rounded-full" />}
            {final ? "Final" : `Live · ${done} of 20`}
          </span>
        </div>
        <div className="num grid gap-1.5">
          <div className="text-muted-foreground grid grid-cols-[minmax(0,1fr)_3rem_3.5rem] text-[11px]">
            <span />
            <span className="text-right">Pts</span>
            <span className="text-right">Balls</span>
          </div>
          {rows.map(({ name, i }) => (
            <div key={i} className="grid grid-cols-[minmax(0,1fr)_3rem_3.5rem] items-center">
              <span className="truncate font-semibold">
                {name}
                {i === 0 && <span className="text-muted-foreground text-xs font-normal"> · home</span>}
              </span>
              <span className={cn("text-right text-2xl font-bold", ahead(result.roundPts, i) ? "text-win" : "text-loss")}>
                {fmt(result.roundPts[i])}
              </span>
              <span className="text-muted-foreground text-right">{fmt(result.balls[i])}</span>
            </div>
          ))}
        </div>
        <RoundDots d={d} night={night} result={result} />
        <span className="text-muted-foreground flex items-center gap-1 text-xs">
          Score sheet <ChevronRight className="size-3.5" />
        </span>
      </button>
      <Scorekeeper d={d} night={night} onPick={onPick} />
    </section>
  )
}

/* ---------- Ghost: the other team picks who plays the ghost's game this round ---------- */

function GhostPicker({ d, night, games, g, side }: { d: LeagueData; night: Night; games: Game[]; g: Game; side: Side }) {
  const [busy, setBusy] = useState(false)
  const pid = (x: Game) => (side === "home" ? x.home_p : x.away_p)
  // The short team's players this round (subs included).
  const ids = [...new Set(games.map(pid))]
  const short = teamName(d, side === "home" ? night.home_id : night.away_id)
  const picker = teamName(d, side === "home" ? night.away_id : night.home_id)
  return (
    <div className="bg-accent/15 border-accent/60 m-3 grid gap-2 rounded-xl border p-3">
      <p className="text-sm">
        <b>{picker}</b>, pick who plays {short}'s ghost game this round.
      </p>
      <div className="flex flex-wrap gap-2">
        {ids.map((id) => (
          <Button
            key={id}
            size="sm"
            disabled={busy}
            variant={pid(g) === id ? "default" : "outline"}
            aria-pressed={pid(g) === id}
            onClick={async () => {
              if (pid(g) === id) return
              setBusy(true)
              await setGamePlayer(g.id, side, id)
              setBusy(false)
            }}
          >
            {playerName(d, id)} <span className="font-normal opacity-70">{Number(d.players[id]?.handicap ?? 0).toFixed(1)}</span>
          </Button>
        ))}
      </div>
    </div>
  )
}

/* ---------- One round, laid out like the paper sheet ---------- */

function RoundCard({
  title,
  breaking,
  d,
  night,
  games,
  rr,
  onOpen,
  onTimeout,
  toLeft,
  onSub,
  locked,
  children,
}: {
  title: string
  breaking?: Side
  d: LeagueData
  night: Night
  games: Game[]
  rr: RoundResult | undefined
  onOpen: (id: string) => void
  onTimeout?: (g: Game, side: Side) => void
  toLeft?: [number, number]
  onSub?: () => void
  /** Nobody on this phone is keeping score, so nothing can be entered. */
  locked?: boolean
  children?: ReactNode
}) {
  const home = teamName(d, night.home_id)
  const away = teamName(d, night.away_id)
  const scoreCls = (rr: RoundResult, i: 0 | 1) =>
    !rr.complete ? "" : rr.total[i] > rr.total[1 - i] ? "text-win" : rr.total[i] < rr.total[1 - i] ? "text-loss" : ""
  const breakTag = <span className="bg-win/15 text-win rounded px-1.5 py-0.5 text-[10px] font-semibold">Breaking</span>

  return (
    <section className="bg-card overflow-hidden rounded-2xl border shadow-xs">
      <div className="grid grid-cols-[minmax(0,1fr)_2.5rem_2.5rem_minmax(0,1fr)] sm:grid-cols-[minmax(0,1fr)_3.25rem_3.25rem_minmax(0,1fr)] items-center gap-x-1 border-b px-3 py-2.5">
        <h3 className="font-semibold">{title}</h3>
        <span className="flex justify-center">{breaking === "home" && breakTag}</span>
        <span className="flex justify-center">{breaking === "away" && breakTag}</span>
        <span className="flex justify-end">
          {onSub && (
            <Button variant="outline" size="sm" className="-my-1" onClick={onSub}>
              <UserRoundPlus /> Sub
            </Button>
          )}
        </span>
      </div>

      {games.map((g) => (
        <GameRow
          key={g.id}
          g={g}
          d={d}
          night={night}
          onOpen={() => onOpen(g.id)}
          onTimeout={onTimeout && !g.winner ? (side) => onTimeout(g, side) : undefined}
          toLeft={toLeft}
        />
      ))}

      <fieldset disabled={locked} className="contents">
        {games.flatMap((g) =>
          g.winner || night.status === "final"
            ? []
            : ghostSides(night, g).map((side) => <GhostPicker key={g.id + side} d={d} night={night} games={games} g={g} side={side} />),
        )}
      </fieldset>

      {rr && night.status !== "final" && <LastGame d={d} night={night} games={games} rr={rr} />}

      {rr && rr.games > 0 && (
        <div className="num text-sm">
          <Row muted left={fmt(rr.hcp[0])} right={fmt(rr.hcp[1])} label="Team handicap" />
          {rr.bonus.some(Boolean) && (
            <Row
              label={`${rr.bonus[0] ? away : home} giving up ${fmt(Math.max(...rr.bonus))} balls`}
              a={rr.bonus[0] ? `+${fmt(rr.bonus[0])}` : ""}
              b={rr.bonus[1] ? `+${fmt(rr.bonus[1])}` : ""}
            />
          )}
          {rr.ebBy.map((x, i) => (
            <Row
              key={i}
              label={`8 on the break (${shortName(d, x.player)})`}
              a={x.side === "home" ? `+${fmt(d.league?.eb_bonus ?? 3)}` : ""}
              b={x.side === "away" ? `+${fmt(d.league?.eb_bonus ?? 3)}` : ""}
            />
          ))}
          <div className="bg-muted/60 grid grid-cols-[minmax(0,1fr)_2.5rem_2.5rem_minmax(0,1fr)] sm:grid-cols-[minmax(0,1fr)_3.25rem_3.25rem_minmax(0,1fr)] items-center gap-x-1 px-3 py-2.5">
            <span className="text-muted-foreground text-xs">
              {rr.winner ? (rr.winner === "tie" ? "Tied round" : `${rr.winner === "home" ? home : away} win the round`) : "Round total"}
            </span>
            <span className={cn("text-center text-lg font-bold", scoreCls(rr, 0))}>{fmt(rr.total[0])}</span>
            <span className={cn("text-center text-lg font-bold", scoreCls(rr, 1))}>{fmt(rr.total[1])}</span>
            <span className="text-muted-foreground text-right text-xs">
              {rr.winner && rr.winner !== "tie" ? `+${fmt(Math.max(...rr.award))} pts` : ""}
            </span>
          </div>
        </div>
      )}
      <fieldset disabled={locked} className="contents">
        {children}
      </fieldset>
    </section>
  )
}

/** At the round's last game: what each player needs for their team to take the round. */
function LastGame({ d, night, games, rr }: { d: LeagueData; night: Night; games: Game[]; rr: RoundResult }) {
  const needs = lastGameNeeds(d, games, rr)
  if (!needs) return null
  return (
    <div className="bg-accent/15 border-accent/60 m-3 grid gap-2 rounded-xl border p-3">
      <p className="text-xs font-semibold tracking-wide uppercase">Last game · to win the round</p>
      {needs.map((n) => (
        <p key={n.side} className="text-sm">
          <b>{playerName(d, n.player)}</b>
          <span className="text-muted-foreground"> ({teamName(d, n.side === "home" ? night.home_id : night.away_id)})</span>
          {": "}
          <span className={cn(n.state === "locked" && "text-win font-semibold", n.state === "out" && "text-loss")}>{n.text}</span>
        </p>
      ))}
    </div>
  )
}

function Row({ label, left, right, a, b, muted }: { label: string; left?: string; right?: string; a?: string; b?: string; muted?: boolean }) {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_2.5rem_2.5rem_minmax(0,1fr)] sm:grid-cols-[minmax(0,1fr)_3.25rem_3.25rem_minmax(0,1fr)] items-center gap-x-1 border-b px-3 py-1.5">
      {left !== undefined ? (
        <>
          <span className="text-muted-foreground text-right text-xs">{left}</span>
          <span className="text-muted-foreground col-span-2 text-center text-[11px]">{label}</span>
          <span className="text-muted-foreground text-left text-xs">{right}</span>
        </>
      ) : (
        <>
          <span className={cn("truncate text-xs", muted ? "text-muted-foreground" : "")}>{label}</span>
          <span className="text-center font-semibold">{a}</span>
          <span className="text-center font-semibold">{b}</span>
          <span />
        </>
      )}
    </div>
  )
}

function GameRow({
  g,
  d,
  night,
  onOpen,
  onTimeout,
  toLeft,
}: {
  g: Game
  d: LeagueData
  night: Night
  onOpen: () => void
  onTimeout?: (side: Side) => void
  toLeft?: [number, number]
}) {
  const [h, a] = points(g)
  const [busy, setBusy] = useState<Side | null>(null)
  const ghosts = ghostSides(night, g)
  const sub = (pid: string, side: Side) => {
    const p = d.players[pid]
    return !!p && p.team_id !== (side === "home" ? night.home_id : night.away_id)
  }
  const cls = (side: Side) => (!g.winner ? "text-muted-foreground" : g.winner === side ? "text-win" : "text-loss")
  const mark = (side: Side) => {
    if (!g.winner) return null
    const won = g.winner === side
    const tags: string[] = []
    if (won && g.eb) tags.push("8B")
    if (won && g.br) tags.push("B&R")
    if (won && g.end_type === "tablerun") tags.push("TR")
    if (!won && g.end_type === "early8") tags.push("e8")
    if (!won && g.end_type === "scratch8") tags.push("s8")
    return tags.length ? <span className="block text-[9px] leading-none font-bold tracking-wide opacity-80">{tags.join(" ")}</span> : null
  }
  // Timeout button by each player while the game is being played. Shows how many they've used this game.
  const toButton = (side: Side, to: number) => {
    const left = toLeft ? toLeft[side === "home" ? 0 : 1] : 0
    if (!onTimeout) {
      return to > 0 ? (
        <span className="text-loss flex shrink-0 items-center text-[11px] font-semibold" aria-label={`${to} timeout${to === 1 ? "" : "s"} used`}>
          <Timer className="size-3.5" />
          {to > 1 ? to : ""}
        </span>
      ) : null
    }
    return (
      <button
        type="button"
        disabled={busy !== null || left <= 0}
        aria-label={`Timeout for ${playerName(d, side === "home" ? g.home_p : g.away_p)}${to ? `, ${to} used this game` : ""}`}
        title={left <= 0 ? "No timeouts left" : "Call a timeout"}
        onClick={async (e) => {
          e.stopPropagation()
          setBusy(side)
          await onTimeout(side)
          setBusy(null)
        }}
        className={cn(
          "flex h-8 min-w-8 shrink-0 items-center justify-center gap-0.5 rounded-full border px-1.5 text-[11px] sm:px-2 font-semibold transition-colors disabled:opacity-40",
          to > 0 ? "border-loss/50 bg-loss/10 text-loss" : "text-muted-foreground hover:text-foreground hover:border-foreground/40",
        )}
      >
        <Timer className="size-3.5" />
        {to > 0 ? to : <span className="hidden sm:inline">TO</span>}
      </button>
    )
  }
  const name = (pid: string, hcp: number, side: Side) => (
    <span className="min-w-0 leading-tight" title={playerName(d, pid)}>
      <span className="block break-words">{shortName(d, pid)}</span>
      <span className="text-muted-foreground block text-xs">
        {ghosts.includes(side) && "Ghost · "}
        {sub(pid, side) && "Sub · "}
        {Number(hcp).toFixed(1)}
      </span>
    </span>
  )
  return (
    <div
      role="button"
      tabIndex={0}
      onClick={onOpen}
      onKeyDown={(e) => {
        if (e.target === e.currentTarget && (e.key === "Enter" || e.key === " ")) {
          e.preventDefault()
          onOpen()
        }
      }}
      className="hover:bg-muted/60 focus-visible:bg-muted grid min-h-12 w-full cursor-pointer grid-cols-[minmax(0,1fr)_2.5rem_2.5rem_minmax(0,1fr)] sm:grid-cols-[minmax(0,1fr)_3.25rem_3.25rem_minmax(0,1fr)] items-center gap-x-1 border-b px-2 text-left text-[13px] outline-none sm:px-3 sm:text-sm"
    >
      <span className="flex min-w-0 items-center justify-end gap-1 text-right sm:gap-1.5">
        {toButton("home", tos(g, "home"))}
        {name(g.home_p, g.home_hcp, "home")}
      </span>
      <span className={cn("num text-center text-base font-semibold", cls("home"))}>
        {g.winner ? h : "–"}
        {mark("home")}
      </span>
      <span className={cn("num text-center text-base font-semibold", cls("away"))}>
        {g.winner ? a : "–"}
        {mark("away")}
      </span>
      <span className="flex min-w-0 items-center gap-1 sm:gap-1.5">
        {name(g.away_p, g.away_hcp, "away")}
        {toButton("away", tos(g, "away"))}
      </span>
    </div>
  )
}

/* ---------- The night, round by round ---------- */

function RoundTable({ result, home, away }: { result: ReturnType<typeof nightResult>; home: string; away: string }) {
  const rr = (r: number) => result.rounds.find((x) => x.round === r)
  return (
    <section className="grid gap-3">
      <h3 className="font-display text-xl">Round by round</h3>
      <div className="bg-card overflow-hidden rounded-2xl border shadow-xs">
        <table className="num w-full table-fixed text-sm">
          <thead>
            <tr className="text-muted-foreground border-b text-xs">
              <th className="w-[34%] px-3 py-2 text-left font-medium">Balls</th>
              {[1, 2, 3, 4, 5].map((r) => (
                <th key={r} className="py-2 text-center font-medium">
                  {r}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {(
              [
                [home, 0, "home"],
                [away, 1, "away"],
              ] as const
            ).map(([name, i, side]) => (
              <tr key={side} className="border-b last:border-0">
                <td className="px-3 py-2 font-medium">{name}</td>
                {[1, 2, 3, 4, 5].map((r) => {
                  const x = rr(r)
                  return (
                    <td key={r} className={cn("py-2 text-center", x?.winner === side && "text-win font-bold")}>
                      {x && x.scored > 0 ? fmt(x.total[i]) : "–"}
                    </td>
                  )
                })}
              </tr>
            ))}
          </tbody>
        </table>
        <p className="text-muted-foreground border-t px-3 py-2 text-xs">
          Handicap included. The round's winner is in green.
          {result.complete &&
            result.nightBonus.some(Boolean) &&
            ` The score includes ${fmt(Math.max(...result.nightBonus))} bonus points for most balls${
              result.nightBonus[0] === result.nightBonus[1] ? " (split, tied)" : `, to ${result.nightBonus[0] ? home : away}`
            }.`}
        </p>
      </div>
    </section>
  )
}

/* ---------- Player summary ---------- */

function Summary({ d, night, onSaved }: { d: LeagueData; night: Night; onSaved: (n: Night) => void }) {
  return (
    <section className="grid gap-3">
      <h3 className="font-display text-xl">Player summary</h3>
      {(["home", "away"] as Side[]).map((side) => {
        const rows = nightSummary(d, night.id, side)
        const picker = teamName(d, side === "home" ? night.away_id : night.home_id)
        const current = (side === "home" ? night.home_mvp : night.away_mvp) ?? ""
        return (
          <div key={side} className="bg-card overflow-hidden rounded-2xl border shadow-xs">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b px-3 py-2.5">
              <span className="text-sm font-medium">
                <Award className="text-accent fill-accent/30 mr-1 inline size-4 align-[-3px]" />
                MVP, picked by {picker}
              </span>
              <NativeSelect
                aria-label={`MVP for ${teamName(d, side === "home" ? night.home_id : night.away_id)}`}
                className="ml-auto w-auto min-w-44"
                value={current}
                onChange={async (e) => {
                  const r = await setMvp(night.id, side, e.target.value || null)
                  if (r.ok && r.data) onSaved(r.data)
                }}
              >
                <option value="">Not picked yet</option>
                {rows.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
              </NativeSelect>
            </div>
            <div className="overflow-x-auto">
            <table className="num w-full min-w-[30rem] text-sm">
              <thead>
                <tr className="text-muted-foreground border-b text-xs">
                  <th className="px-3 py-2 text-left font-semibold text-foreground">
                    {teamName(d, side === "home" ? night.home_id : night.away_id)}
                  </th>
                  <th className="px-1 py-2 text-right font-medium">Hcp</th>
                  {[1, 2, 3, 4, 5].map((r) => (
                    <th key={r} className="w-9 px-1 py-2 text-center font-medium">
                      {r}
                    </th>
                  ))}
                  <th className="px-2 py-2 text-right font-medium">Total</th>
                  <th className="px-3 py-2 text-right font-medium">Gave up</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id} className="border-b last:border-0">
                    <td className="px-3 py-2">
                      <span className="flex items-center gap-1.5 font-medium">
                        {r.sub && <span className="text-muted-foreground text-xs">Sub ·</span>}
                        {r.name}
                        {r.mvp && <Award className="text-accent size-4 fill-accent/30" aria-label="MVP" />}
                      </span>
                    </td>
                    <td className="text-muted-foreground px-1 py-2 text-right">{r.hcp.toFixed(1)}</td>
                    {r.rounds.map((v, i) => (
                      <td key={i} className={cn("px-1 py-2 text-center", v === null ? "" : v === 10 ? "text-win" : "text-loss")}>
                        {v ?? ""}
                        {r.marks[i].eb && <span className="block text-[9px] font-bold">8B</span>}
                        {r.marks[i].br && !r.marks[i].eb && <span className="block text-[9px] font-bold">B&amp;R</span>}
                        {r.marks[i].tr && !r.marks[i].br && !r.marks[i].eb && <span className="block text-[9px] font-bold">TR</span>}
                        {r.marks[i].e8 && <span className="block text-[9px] font-bold">e8</span>}
                      </td>
                    ))}
                    <td className="px-2 py-2 text-right font-semibold">{r.total}</td>
                    <td className="text-muted-foreground px-3 py-2 text-right">{r.gaveUp}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            </div>
          </div>
        )
      })}
      <p className="text-muted-foreground text-xs">
        8B is an 8 on the break, B&amp;R a break and run, TR a table run, e8 an 8 sunk early. The ribbon marks each team's MVP, picked by the other team.
      </p>
    </section>
  )
}
