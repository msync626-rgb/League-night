import { useEffect, useState, type FormEvent, type ReactNode } from "react"
import { ChevronDown, ChevronLeft } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { NativeSelect } from "@/components/ui/native-select"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import type { LeagueApi } from "@/hooks/useLeague"
import type { LeagueData, Player, Team } from "@/lib/types"
import { makeSchedule } from "@/lib/schedule"
import { fmtDate, roster, sortedNights, sortedTeams, teamName, today } from "@/lib/scoring"
import * as api from "@/lib/api"
import { ContactsAdmin } from "./Contacts"
import { SuggestionsAdmin } from "./Suggestions"
import { HCP_RULES, handicapSuggestions } from "@/lib/handicap"
import { Dues } from "./Dues"

const PIN_KEY = "league-night-pin"
/** A lineup slot for a missing player. The other team picks who plays the ghost's games. */
const GHOST = "__ghost__"
const readPin = () => {
  try {
    return localStorage.getItem(PIN_KEY) ?? ""
  } catch {
    return ""
  }
}

type Prefill = { home: string; away: string; date: string } | null

/** Starting a night is open to everyone, but only for a match on the schedule: the teams come from the schedule and can't be changed.
 * In the Test Bar, any two teams can play. */
export function StartPage({
  league,
  onStarted,
  onBack,
  prefill,
  practice,
}: {
  league: LeagueApi
  onStarted: () => void
  onBack: () => void
  prefill?: Prefill
  practice?: boolean
}) {
  return (
    <main className="mx-auto grid max-w-5xl gap-4 px-4 py-6">
      <Button variant="ghost" className="-ml-2 justify-self-start px-2" onClick={onBack}>
        <ChevronLeft /> {prefill ? "Whoops, wrong match" : "Back"}
      </Button>
      <h2 className="font-display text-3xl sm:text-4xl">Start a night</h2>
      {practice && !league.loaded ? (
        <p className="text-muted-foreground">Loading the teams…</p>
      ) : prefill || practice ? (
        <StartNight d={league.data} onStarted={onStarted} refresh={league.refresh} prefill={prefill ?? null} />
      ) : (
        <p className="text-muted-foreground max-w-prose">
          Nights are started from the schedule. Open Tonight or Schedule and tap Start night on this week's match.
        </p>
      )}
    </main>
  )
}

/** One bar on the Admin page. Tapping it slides the section open and closes whichever one was open. */
function Section({ title, note, alert, children }: { title: string; note?: string; alert?: boolean; children: ReactNode }) {
  return (
    <details
      name="admin"
      className="admin-section group/section bg-card scroll-mt-16 rounded-2xl border shadow-xs"
      onToggle={(e) => {
        const el = e.currentTarget
        // Closing a long section above can push this one off screen, so bring its top back into view.
        if (el.open && el.getBoundingClientRect().top < 56) el.scrollIntoView({ block: "start" })
      }}
    >
      <summary className="flex min-h-14 cursor-pointer list-none items-center gap-2 px-4 font-semibold [&::-webkit-details-marker]:hidden">
        <span className="min-w-0 flex-1">{title}</span>
        {note && (
          <span className={alert ? "bg-accent text-accent-foreground rounded-full px-2 py-0.5 text-xs" : "text-muted-foreground text-xs font-normal"}>
            {note}
          </span>
        )}
        <ChevronDown className="text-muted-foreground size-5 shrink-0 transition-transform group-open/section:rotate-180" />
      </summary>
      <div className="border-t">{children}</div>
    </details>
  )
}

/** League admin: rosters, handicaps, teams, home bars, rules, schedule and nights. Needs the league PIN. */
export function Admin({ league }: { league: LeagueApi }) {
  const [pin, setPin] = useState(readPin)
  const d = league.data
  const [fresh, setFresh] = useState(0)
  const changes = [...handicapSuggestions(d).values()].filter((x) => x.change !== 0 && d.players[x.id]?.team_id).length
  return (
    <main className="mx-auto grid max-w-5xl gap-4 px-4 py-6">
      <h2 className="font-display text-3xl sm:text-4xl">Admin</h2>
      {pin ? (
        <>
          <div className="grid gap-2">
            <Section title="Comments and suggestions" note={fresh ? `${fresh} new` : ""} alert={fresh > 0}>
              <SuggestionsAdmin pin={pin} onCount={setFresh} />
            </Section>
            <Section title="Teams and players" note={`${Object.keys(d.teams).length} teams`}>
              <TeamsAndPlayers d={d} pin={pin} />
            </Section>
            <Section title="Handicap review" note={changes ? `${changes} to check` : ""} alert={changes > 0}>
              <HandicapReview d={d} pin={pin} />
            </Section>
            <Section title="Dues payments">
              <Dues data={d} pin={pin} />
            </Section>
            <Section title="Contacts">
              <ContactsAdmin d={d} pin={pin} />
            </Section>
            <Section title="Season and scoring" note={d.league?.season}>
              <Rules d={d} pin={pin} />
            </Section>
            <Section title="Season schedule">
              <ScheduleMaker d={d} pin={pin} />
            </Section>
            <Section title="Nights">
              <Nights d={d} pin={pin} />
            </Section>
          </div>
          <div>
            <Button
              variant="ghost"
              onClick={() => {
                try {
                  localStorage.removeItem(PIN_KEY)
                } catch {
                  /* ignore */
                }
                setPin("")
              }}
            >
              Lock admin on this device
            </Button>
          </div>
        </>
      ) : (
        <Unlock onUnlock={setPin} />
      )}
    </main>
  )
}

function StartNight({
  d,
  onStarted,
  refresh,
  prefill,
}: {
  d: LeagueData
  onStarted: () => void
  refresh: () => void
  prefill: Prefill
}) {
  const teams = sortedTeams(d)
  const [date, setDate] = useState(() => prefill?.date ?? today())
  const [home, setHome] = useState(prefill?.home ?? "")
  const [away, setAway] = useState(prefill?.away ?? "")

  // Coming from the schedule's "Start night": fill in that match.
  useEffect(() => {
    if (!prefill) return
    setHome(prefill.home)
    setAway(prefill.away)
    setDate(prefill.date)
  }, [prefill])
  const [hl, setHl] = useState<string[]>(["", "", "", ""])
  const [al, setAl] = useState<string[]>(["", "", "", ""])
  const [hg, setHg] = useState("")
  const [ag, setAg] = useState("")
  const [err, setErr] = useState("")
  const [busy, setBusy] = useState(false)

  // Pick the first two teams once they load.
  useEffect(() => {
    if (!home && teams[0]) setHome(teams[0].id)
    if (!away && teams[1]) setAway(teams[1].id)
  }, [teams, home, away])

  // Lineups start blank. When a team changes, clear any picks that aren't on the new team.
  const homeRoster = roster(d, home)
  const awayRoster = roster(d, away)
  useEffect(() => {
    setHl((cur) => cur.map((x) => (x === GHOST || homeRoster.some((p) => p.id === x) ? x : "")))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [home, homeRoster.length])
  useEffect(() => {
    setAl((cur) => cur.map((x) => (x === GHOST || awayRoster.some((p) => p.id === x) ? x : "")))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [away, awayRoster.length])

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!home || !away) return setErr("Pick both teams.")
    if (home === away) return setErr("Pick two different teams.")
    if (hl.some((x) => !x) || al.some((x) => !x)) return setErr("Each lineup needs 4 players, or a ghost.")
    if (new Set(hl).size < 4 || new Set(al).size < 4) return setErr("A player is listed twice in one lineup.")
    const homeGhost = hl.includes(GHOST) ? (hl.includes(hg) ? hg : "") : null
    const awayGhost = al.includes(GHOST) ? (al.includes(ag) ? ag : "") : null
    if (homeGhost === "" || awayGhost === "") return setErr("Pick which player plays the ghost.")
    setErr("")
    setBusy(true)
    const r = await api.startNight({
      date,
      home,
      away,
      homeLineup: hl.map((x) => (x === GHOST ? homeGhost! : x)),
      awayLineup: al.map((x) => (x === GHOST ? awayGhost! : x)),
      homeGhost,
      awayGhost,
      homeGhostSlot: hl.indexOf(GHOST),
      awayGhostSlot: al.indexOf(GHOST),
    })
    setBusy(false)
    if (r.ok) {
      toast.success(`Night started: ${teamName(d, home)} vs ${teamName(d, away)}`)
      refresh()
      onStarted()
    }
  }

  const lineup = (side: "home" | "away") => {
    const list = side === "home" ? homeRoster : awayRoster
    const value = side === "home" ? hl : al
    const setter = side === "home" ? setHl : setAl
    const ghostBy = side === "home" ? hg : ag
    const setGhostBy = side === "home" ? setHg : setAg
    const hasGhost = value.includes(GHOST)
    const others = value.filter((x) => x && x !== GHOST)
    const total = value.reduce((t, id) => t + Number(d.players[id === GHOST ? ghostBy : id]?.handicap ?? 0), 0)
    const otherTeam = teamName(d, side === "home" ? away : home)
    return (
      <div className="grid gap-2">
        <p className="font-semibold">
          {side === "home" ? "Home" : "Away"} lineup{" "}
          <span className="text-muted-foreground text-sm font-normal">· team handicap {total.toFixed(1)}</span>
        </p>
        {[0, 1, 2, 3].map((i) => (
          <NativeSelect
            key={i}
            aria-label={`${side} player ${i + 1}`}
            value={value[i]}
            onChange={(e) => setter((cur) => cur.map((x, j) => (j === i ? e.target.value : x)))}
          >
            <option value="">Pick player {i + 1}</option>
            {list.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} ({Number(p.handicap).toFixed(1)})
              </option>
            ))}
            {(!hasGhost || value[i] === GHOST) && <option value={GHOST}>Ghost (short a player)</option>}
          </NativeSelect>
        ))}
        {hasGhost && (
          <div className="bg-accent/15 border-accent/60 grid gap-1.5 rounded-xl border p-3">
            <Label htmlFor={`${side}-ghost`}>{otherTeam} picks who plays the ghost in round 1</Label>
            <NativeSelect id={`${side}-ghost`} value={others.includes(ghostBy) ? ghostBy : ""} onChange={(e) => setGhostBy(e.target.value)}>
              <option value="">Pick a player</option>
              {others.map((id) => (
                <option key={id} value={id}>
                  {d.players[id]?.name} ({Number(d.players[id]?.handicap ?? 0).toFixed(1)})
                </option>
              ))}
            </NativeSelect>
            <small className="text-muted-foreground">
              {otherTeam} can pick a different player for the ghost each round, on the Tonight screen. Ghost games use that
              player's handicap and count in their stats and dues.
            </small>
          </div>
        )}
      </div>
    )
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Start a night</CardTitle>
        <CardDescription>
          Rounds 1 to 4: each player in a lineup plays every player in the other lineup once, and the app sets the order.
          Round 5 is the coin flip and put-ups, on the Tonight screen.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
          <div className="grid gap-1.5">
            <Label htmlFor="n-date">Date</Label>
            <Input id="n-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </div>
          <span className="hidden sm:block" />
          <div className="grid gap-1.5">
            <Label htmlFor="n-home">Home team</Label>
            <NativeSelect id="n-home" value={home} disabled={!!prefill} onChange={(e) => setHome(e.target.value)}>
              <option value="">Pick a team</option>
              {teams.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </NativeSelect>
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="n-away">Away team</Label>
            <NativeSelect id="n-away" value={away} disabled={!!prefill} onChange={(e) => setAway(e.target.value)}>
              <option value="">Pick a team</option>
              {teams.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </NativeSelect>
          </div>
          {lineup("home")}
          {lineup("away")}
          {err && <p className="text-destructive font-semibold sm:col-span-2">{err}</p>}
          <div className="sm:col-span-2">
            <Button type="submit" size="lg" disabled={busy}>
              {busy ? "Starting…" : "Start night"}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  )
}

/* ---------- PIN ---------- */

function Unlock({ onUnlock }: { onUnlock: (pin: string) => void }) {
  const [value, setValue] = useState("")
  async function submit(e: FormEvent) {
    e.preventDefault()
    const r = await api.checkPin(value)
    if (!r.ok) return
    if (!r.data) return void toast.error("That PIN isn't right.")
    try {
      localStorage.setItem(PIN_KEY, value)
    } catch {
      /* this phone won't remember it */
    }
    onUnlock(value)
  }
  return (
    <Card>
      <CardHeader>
        <CardTitle>Enter the admin PIN</CardTitle>
        <CardDescription>Team names, home bars, rosters, handicaps, rules and the schedule are locked with the league PIN.</CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={submit} className="flex flex-wrap gap-2">
          <Input
            type="password"
            inputMode="numeric"
            autoComplete="off"
            placeholder="League PIN"
            aria-label="League PIN"
            className="min-w-0 flex-1 basis-48"
            value={value}
            onChange={(e) => setValue(e.target.value)}
          />
          <Button type="submit">
            Unlock
          </Button>
        </form>
      </CardContent>
    </Card>
  )
}

/* ---------- Teams and players (PIN) ---------- */

const validHcp = (s: string) => {
  const n = Number(s)
  return s.trim() !== "" && Number.isFinite(n) && n >= 3 && n <= 8 && Math.round(n * 10) === n * 10
}

function HcpInput({ id, value, onChange }: { id: string; value: string; onChange: (v: string) => void }) {
  return (
    <Input
      id={id}
      type="number"
      inputMode="decimal"
      step="0.1"
      min="3"
      max="8"
      placeholder="Handicap"
      aria-label="Handicap, 3.0 to 8.0"
      value={value}
      onChange={(e) => onChange(e.target.value)}
    />
  )
}

/* ---------- Weekly handicap review ---------- */

function HandicapReview({ d, pin }: { d: LeagueData; pin: string }) {
  const [busy, setBusy] = useState<string | null>(null)
  const sugg = handicapSuggestions(d)
  const list = [...sugg.values()]
    .filter((x) => x.change !== 0 && d.players[x.id]?.team_id)
    .sort((a, b) => Math.abs(b.change) - Math.abs(a.change) || (d.players[a.id]?.name ?? "").localeCompare(d.players[b.id]?.name ?? ""))

  async function approve(ids: string[]) {
    setBusy(ids.length === 1 ? ids[0] : "all")
    let done = 0
    for (const id of ids) {
      const p = d.players[id]
      const x = sugg.get(id)
      if (!p || !x) continue
      const r = await api.approveHandicap(pin, p.id, x.suggested)
      if (!r.ok) break
      done++
    }
    setBusy(null)
    if (done) toast.success(done === 1 ? "Handicap updated" : `${done} handicaps updated`)
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Handicap review</CardTitle>
        <CardDescription>
          Suggestions from each player's last {HCP_RULES.window} games. Each game compares the real ball margin with the gap
          between the two players' handicaps that night, plus a little extra for break and runs, table runs and 8 on the break.
          Players need {HCP_RULES.minGames} games first, and a handicap moves at most {HCP_RULES.maxStep.toFixed(1)} at a time. Nothing
          changes until you approve it. Each player can be changed once for every new match they finish, so a makeup match counts too. Old nights keep the handicaps they were played with.
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-3">
        {list.length === 0 ? (
          <p className="text-muted-foreground text-sm">Nothing to change right now. New suggestions show up as matches finish.</p>
        ) : (
          <>
            <ul className="divide-y rounded-xl border">
              {list.map((x) => {
                const p = d.players[x.id]!
                return (
                  <li key={x.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2.5">
                    <div className="min-w-0 flex-1 basis-56">
                      <p className="font-semibold">
                        {p.name} <span className="text-muted-foreground text-sm font-normal">· {teamName(d, p.team_id)}</span>
                      </p>
                      <p className="text-muted-foreground text-xs">{x.why}</p>
                    </div>
                    <span className="num font-semibold whitespace-nowrap">
                      {x.current.toFixed(1)} →{" "}
                      <span className={x.change > 0 ? "text-win" : "text-loss"}>
                        {x.suggested.toFixed(1)} ({x.change > 0 ? "+" : "−"}
                        {Math.abs(x.change).toFixed(1)})
                      </span>
                    </span>
                    <Button size="sm" variant="outline" disabled={busy !== null} onClick={() => approve([x.id])}>
                      {busy === x.id ? "Saving…" : "Approve"}
                    </Button>
                  </li>
                )
              })}
            </ul>
            <div>
              <Button disabled={busy !== null} onClick={() => approve(list.map((x) => x.id))}>
                {busy === "all" ? "Saving…" : `Approve all ${list.length}`}
              </Button>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  )
}

function TeamsAndPlayers({ d, pin }: { d: LeagueData; pin: string }) {
  const teams = sortedTeams(d)
  const [teamName_, setTeamName] = useState("")
  const [pName, setPName] = useState("")
  const [pTeam, setPTeam] = useState("")
  const [pHcp, setPHcp] = useState("5.0")
  // The team on screen. "none" is players without a team.
  const [picked, setPicked] = useState("")
  const [edit, setEdit] = useState<{ kind: "team"; t: Team } | { kind: "player"; p: Player } | null>(null)

  const loose = Object.values(d.players).filter((p) => !p.team_id || !d.teams[p.team_id])
  const groups = [
    ...teams.map((t) => ({ team: t as Team | null, name: t.name, players: roster(d, t.id) })),
    ...(loose.length ? [{ team: null, name: "No team", players: loose }] : []),
  ]

  return (
    <Card>
      <CardHeader>
        <CardTitle>Teams and players</CardTitle>
        <CardDescription>Handicaps go from 3.0 to 8.0. A team's handicap is its players' handicaps added up.</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-4">
        {groups.length === 0 && <p className="text-muted-foreground">No teams yet. Add the first one below.</p>}
        {groups.length > 0 && (
          <NativeSelect
            aria-label="Team to show"
            value={picked}
            onChange={(e) => {
              setPicked(e.target.value)
              setPTeam(e.target.value === "none" ? "" : e.target.value)
            }}
          >
            <option value="">Pick a team to see its players</option>
            {groups.map((g) => (
              <option key={g.team?.id ?? "none"} value={g.team?.id ?? "none"}>
                {g.name} ({g.players.length})
              </option>
            ))}
          </NativeSelect>
        )}
        {groups.filter((g) => (g.team?.id ?? "none") === picked).map((g) => {
          const total = g.players.reduce((t, p) => t + Number(p.handicap), 0)
          return (
            <div key={g.team?.id ?? "none"} className="grid gap-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <b className="text-lg font-semibold">
                  {g.name} <span className="text-muted-foreground text-sm font-normal">{g.players.length} players</span>
                </b>
                {g.team && (
                  <Button variant="outline" size="sm" onClick={() => setEdit({ kind: "team", t: g.team! })}>
                    Edit team
                  </Button>
                )}
              </div>
              <div className="flex flex-wrap gap-2">
                {g.players.length === 0 && <span className="text-muted-foreground">No players yet.</span>}
                {g.players.map((p) => (
                  <Button key={p.id} variant="secondary" onClick={() => setEdit({ kind: "player", p })}>
                    {p.name} <span className="text-muted-foreground font-normal">{Number(p.handicap).toFixed(1)}</span>
                  </Button>
                ))}
              </div>
              {g.team && g.players.length > 0 && (
                <small className="text-muted-foreground">All players' handicaps added up: {total.toFixed(1)}</small>
              )}
            </div>
          )
        })}

        <details className="group rounded-xl border">
          <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 px-3 text-sm font-medium [&::-webkit-details-marker]:hidden">
            Add a team or player
            <ChevronDown className="text-muted-foreground size-4 transition-transform group-open:rotate-180" />
          </summary>
          <div className="grid gap-4 px-3 pt-1 pb-3">
            <form
              className="flex flex-wrap gap-2"
              onSubmit={async (e) => {
                e.preventDefault()
                const name = teamName_.trim()
                if (!name) return
                const r = await api.saveTeam(pin, null, name)
                if (r.ok) {
                  setTeamName("")
                  toast.success(`Added ${name}`)
                }
              }}
            >
              <Input
                placeholder="New team name"
                aria-label="New team name"
                className="min-w-0 flex-1 basis-56"
                value={teamName_}
                onChange={(e) => setTeamName(e.target.value)}
              />
              <Button type="submit">
                Add team
              </Button>
            </form>

            <form
              className="grid gap-2 sm:grid-cols-[minmax(0,2fr)_minmax(0,2fr)_minmax(0,1fr)_auto]"
              onSubmit={async (e) => {
                e.preventDefault()
                const name = pName.trim()
                if (!name) return
                if (!validHcp(pHcp)) return void toast.error("Handicaps go from 3.0 to 8.0, one decimal.")
                const r = await api.savePlayer(pin, null, name, pTeam || null, Number(pHcp))
                if (r.ok) {
                  setPName("")
                  toast.success(`Added ${name}`)
                }
              }}
            >
              <Input placeholder="New player name" aria-label="New player name" value={pName} onChange={(e) => setPName(e.target.value)} />
              <NativeSelect aria-label="Team for the new player" value={pTeam} onChange={(e) => setPTeam(e.target.value)}>
                <option value="">No team yet</option>
                {teams.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </NativeSelect>
              <HcpInput id="p-hcp" value={pHcp} onChange={setPHcp} />
              <Button type="submit">
                Add player
              </Button>
            </form>
          </div>
        </details>
      </CardContent>
      <EditDialog d={d} pin={pin} edit={edit} onClose={() => setEdit(null)} />
    </Card>
  )
}

function EditDialog({
  d,
  pin,
  edit,
  onClose,
}: {
  d: LeagueData
  pin: string
  edit: { kind: "team"; t: Team } | { kind: "player"; p: Player } | null
  onClose: () => void
}) {
  const [name, setName] = useState("")
  const [team, setTeam] = useState("")
  const [hcp, setHcp] = useState("")
  const [bar, setBar] = useState("")
  const key = edit ? (edit.kind === "team" ? edit.t.id : edit.p.id) : ""

  useEffect(() => {
    if (!edit) return
    if (edit.kind === "team") {
      setName(edit.t.name)
      setBar(edit.t.bar ?? "")
    } else {
      setName(edit.p.name)
      setTeam(edit.p.team_id ?? "")
      setHcp(Number(edit.p.handicap).toFixed(1))
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])

  if (!edit) return null

  async function save() {
    if (!name.trim() || !edit) return
    if (edit.kind === "team") {
      const r = await api.saveTeam(pin, edit.t.id, name)
      const b = r.ok && bar.trim() !== (edit.t.bar ?? "") ? await api.setTeamBar(pin, edit.t.id, bar) : { ok: true }
      if (r.ok && b.ok) onClose()
    } else {
      if (!validHcp(hcp)) return void toast.error("Handicaps go from 3.0 to 8.0, one decimal.")
      const r = await api.savePlayer(pin, edit.p.id, name, team || null, Number(hcp))
      if (r.ok) {
        toast.success("Saved. New nights use the new handicap.")
        onClose()
      }
    }
  }

  async function remove() {
    if (!edit) return
    const r = edit.kind === "team" ? await api.removeTeam(pin, edit.t.id) : await api.removePlayer(pin, edit.p.id)
    if (r.ok) {
      toast.success("Removed")
      onClose()
    }
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{edit.kind === "team" ? "Edit team" : "Edit player"}</DialogTitle>
          <DialogDescription>
            {edit.kind === "team"
              ? "Removing a team keeps its players and their stats. A team that has played nights can only be renamed."
              : "Moving a player keeps their career stats. A handicap change applies to new games, not ones already set up."}
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-1.5">
          <Label htmlFor="e-name">Name</Label>
          <Input id="e-name" value={name} onChange={(e) => setName(e.target.value)} />
        </div>
        {edit.kind === "team" && (
          <div className="grid gap-1.5">
            <Label htmlFor="e-bar">Home bar</Label>
            <Input id="e-bar" placeholder="Where this team hosts" value={bar} onChange={(e) => setBar(e.target.value)} />
          </div>
        )}
        {edit.kind === "player" && (
          <>
            <div className="grid gap-1.5">
              <Label htmlFor="e-team">Team</Label>
              <NativeSelect id="e-team" value={team} onChange={(e) => setTeam(e.target.value)}>
                <option value="">No team</option>
                {sortedTeams(d).map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </NativeSelect>
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="e-hcp">Handicap (3.0 to 8.0)</Label>
              <HcpInput id="e-hcp" value={hcp} onChange={setHcp} />
            </div>
          </>
        )}
        <DialogFooter>
          <Button variant="ghost" className="sm:mr-auto" onClick={remove}>
            {edit.kind === "team" ? "Remove team" : "Remove player"}
          </Button>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={save}>
            Save
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

/* ---------- Season and scoring rules (PIN) ---------- */

function Rules({ d, pin }: { d: LeagueData; pin: string }) {
  const L = d.league
  const [season, setSeasonName] = useState("")
  const [hcpTo, setHcpTo] = useState<"lower" | "higher">("lower")
  const [rp, setRp] = useState("2")
  const [eb, setEb] = useState("3")
  const [nb, setNb] = useState("3")
  const [to, setTo] = useState("10")
  const [minPct, setMinPctVal] = useState("40")
  const [filled, setFilled] = useState(false)

  useEffect(() => {
    if (L && !filled) {
      setSeasonName(L.season ?? "")
      setHcpTo(L.hcp_to ?? "lower")
      setRp(String(L.round_points ?? 2))
      setEb(String(L.eb_bonus ?? 3))
      setNb(String(L.night_bonus ?? 3))
      setTo(String(L.timeouts ?? 10))
      setMinPctVal(String(L.min_pct ?? 40))
      setFilled(true)
    }
  }, [L, filled])

  const whole = (v: string) => Number.isInteger(Number(v)) && Number(v) >= 0 && v.trim() !== ""

  return (
    <Card>
      <CardHeader>
        <CardTitle>Season and scoring</CardTitle>
        <CardDescription>
          Each round, a team's score is its ball points, plus the handicap difference for the team with the lower total,
          plus any 8-on-the-break bonus. Standings add up points for rounds won and for most balls on the night. Start a new
          season by typing a new name.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form
          className="grid gap-4 sm:grid-cols-3"
          onSubmit={async (e) => {
            e.preventDefault()
            if (![rp, nb, to].every(whole)) return void toast.error("Points and timeouts should be whole numbers.")
            if (!(Number(eb) >= 0) || eb.trim() === "") return void toast.error("The 8-on-the-break bonus should be a number.")
            const a = await api.setSeason(pin, season)
            const b =
              a.ok &&
              (await api.setRules(pin, {
                hcpTo,
                roundPoints: Number(rp),
                ebBonus: Number(eb),
                nightBonus: Number(nb),
                timeouts: Number(to),
              }))
            const mp = Number(minPct)
            if (!(mp >= 0 && mp <= 100) || minPct.trim() === "") return void toast.error("Minimum games should be 0 to 100 percent.")
            const c = a.ok && b && b.ok && (await api.setMinPct(pin, mp))
            if (c && c.ok) toast.success("Saved")
          }}
        >
          <div className="grid gap-1.5">
            <Label htmlFor="r-season">Season name</Label>
            <Input id="r-season" placeholder="Like Winter 2027" value={season} onChange={(e) => setSeasonName(e.target.value)} />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="r-hcp">Handicap difference goes to</Label>
            <NativeSelect id="r-hcp" value={hcpTo} onChange={(e) => setHcpTo(e.target.value as "lower" | "higher")}>
              <option value="lower">The team with the lower total</option>
              <option value="higher">The team with the higher total</option>
            </NativeSelect>
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="r-rp">Points for winning a round</Label>
            <Input id="r-rp" type="number" inputMode="numeric" min="0" step="1" value={rp} onChange={(e) => setRp(e.target.value)} />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="r-nb">Points for most balls on the night</Label>
            <Input id="r-nb" type="number" inputMode="numeric" min="0" step="1" value={nb} onChange={(e) => setNb(e.target.value)} />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="r-eb">Extra balls for an 8 on the break</Label>
            <Input id="r-eb" type="number" inputMode="decimal" min="0" step="0.5" value={eb} onChange={(e) => setEb(e.target.value)} />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="r-to">Timeouts per team, per night</Label>
            <Input id="r-to" type="number" inputMode="numeric" min="0" step="1" value={to} onChange={(e) => setTo(e.target.value)} />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="r-min">Games needed to rank ahead (% of the season)</Label>
            <Input id="r-min" type="number" inputMode="decimal" min="0" max="100" step="1" value={minPct} onChange={(e) => setMinPctVal(e.target.value)} />
          </div>
          <div className="sm:col-span-3">
            <Button type="submit">
              Save
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  )
}

/* ---------- Season schedule (PIN) ---------- */

function ScheduleMaker({ d, pin }: { d: LeagueData; pin: string }) {
  const season = d.league?.season ?? ""
  const teams = sortedTeams(d)
  const existing = Object.values(d.schedule).filter((r) => r.season === season)
  const [start, setStart] = useState(today)
  const [confirm, setConfirm] = useState(false)
  const [busy, setBusy] = useState(false)
  const weeks = teams.length < 2 ? 0 : 2 * (teams.length % 2 ? teams.length : teams.length - 1)
  const byes = teams.length % 2 ? 2 : 0

  async function make() {
    setConfirm(false)
    setBusy(true)
    const rows = makeSchedule(teams.map((t) => t.id), start)
    const r = await api.saveSchedule(pin, season, rows)
    setBusy(false)
    if (r.ok) toast.success(`Schedule made: ${weeks} weeks`)
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Season schedule</CardTitle>
        <CardDescription>
          Every team plays every other team twice, once at each team's home bar.{" "}
          {teams.length >= 2 &&
            `With ${teams.length} teams that's ${weeks} weeks, one week apart${byes ? `, and each team gets ${byes} bye weeks` : ""}.`}{" "}
          Set each team's home bar under Edit team.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <div className="flex flex-wrap items-end gap-2">
          <div className="grid gap-1.5">
            <Label htmlFor="s-start">First league night</Label>
            <Input id="s-start" type="date" value={start} onChange={(e) => setStart(e.target.value)} />
          </div>
          <Button disabled={busy || teams.length < 2 || !start} onClick={() => (existing.length ? setConfirm(true) : make())}>
            {busy ? "Making…" : existing.length ? "Make a new schedule" : "Make the schedule"}
          </Button>
        </div>
        {existing.length > 0 && (
          <p className="text-muted-foreground mt-2 text-sm">
            {season || "This season"} already has a schedule. Making a new one replaces it.
          </p>
        )}
      </CardContent>
      <Dialog open={confirm} onOpenChange={setConfirm}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Replace the schedule?</DialogTitle>
            <DialogDescription>
              The current {season ? `${season} ` : ""}schedule is deleted and a new {weeks}-week one starts {fmtDate(start)}. Nights
              already played stay as they are.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirm(false)}>
              Keep the current one
            </Button>
            <Button onClick={make}>Replace it</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  )
}

/* ---------- Nights (PIN) ---------- */

function Nights({ d, pin }: { d: LeagueData; pin: string }) {
  const nights = sortedNights(d)
  const [confirm, setConfirm] = useState<string | null>(null)
  const n = confirm ? d.nights[confirm] : undefined
  return (
    <Card>
      <CardHeader>
        <CardTitle>Nights</CardTitle>
        <CardDescription>Delete a night that was started by mistake. Its games and stats go with it.</CardDescription>
      </CardHeader>
      <CardContent className="grid">
        {nights.length === 0 && <p className="text-muted-foreground">No nights yet.</p>}
        {nights.map((x) => (
          <div key={x.id} className="flex flex-wrap items-center justify-between gap-2 border-b py-2">
            <span>
              <b>{fmtDate(x.date)}</b> · {teamName(d, x.home_id)} vs {teamName(d, x.away_id)}
              <span className="text-muted-foreground"> · {x.status === "final" ? "final" : "live"}</span>
            </span>
            <Button variant="ghost" size="sm" onClick={() => setConfirm(x.id)}>
              Delete
            </Button>
          </div>
        ))}
      </CardContent>
      <Dialog open={!!n} onOpenChange={(o) => !o && setConfirm(null)}>
        {n && (
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Delete this night?</DialogTitle>
              <DialogDescription>
                {fmtDate(n.date)}, {teamName(d, n.home_id)} vs {teamName(d, n.away_id)}. Every game from that night is deleted
                too, and it can't be undone.
              </DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <Button variant="outline" onClick={() => setConfirm(null)}>
                Keep it
              </Button>
              <Button
                variant="destructive"
                onClick={async () => {
                  const r = await api.deleteNight(pin, n.id)
                  if (r.ok) {
                    toast.success("Night deleted")
                    setConfirm(null)
                  }
                }}
              >
                Delete night
              </Button>
            </DialogFooter>
          </DialogContent>
        )}
      </Dialog>
    </Card>
  )
}
