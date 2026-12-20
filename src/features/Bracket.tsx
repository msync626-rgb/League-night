import { useEffect, useMemo, useState } from "react"
import { toast } from "sonner"
import { Trophy } from "lucide-react"
import { Button } from "@/components/ui/button"
import { supabase } from "@/lib/supabase"
import type { LeagueData } from "@/lib/types"
import { standings, teamName } from "@/lib/scoring"
import { buildBracket, validWinners, type Match, type Slot } from "@/lib/bracket"
import { getLcq, setLcq, type LcqRow } from "@/lib/api"
import { cn } from "@/lib/utils"

/** Teams that go straight to the playoffs; everyone below plays the last chance qualifier. */
const PLAYOFF_TEAMS = 4

const readPin = () => {
  try {
    return localStorage.getItem("league-night-pin") ?? ""
  } catch {
    return ""
  }
}

export function Bracket({ data }: { data: LeagueData }) {
  const season = data.league?.season ?? ""
  const [row, setRow] = useState<LcqRow | null>(null)
  const [loaded, setLoaded] = useState(false)
  const [busy, setBusy] = useState(false)
  const pin = readPin()

  // Load this season's bracket and keep it live for every phone.
  useEffect(() => {
    let alive = true
    getLcq(season).then((r) => {
      if (!alive) return
      setRow(r.data ?? null)
      setLoaded(true)
    })
    const ch = supabase!
      .channel("lcq-live")
      .on("postgres_changes", { event: "*", schema: "public", table: "lcq" }, (p) => {
        if (p.eventType === "DELETE") setRow((r) => (r && (p.old as LcqRow).season === r.season ? null : r))
        else if ((p.new as LcqRow).season === season) setRow(p.new as LcqRow)
      })
      .subscribe()
    return () => {
      alive = false
      supabase!.removeChannel(ch)
    }
  }, [season])

  // Until the seeds are locked, the bracket follows the standings: everyone from 5th place down, in order.
  const projected = useMemo(() => standings(data).slice(PLAYOFF_TEAMS).map((t) => t.id), [data])
  const locked = !!row
  const seeds = row ? row.seeds.filter((id) => data.teams[id]) : projected
  const winners = row?.winners ?? {}
  const b = useMemo(() => buildBracket(seeds, winners), [seeds, winners])
  const canEdit = locked && !!pin

  const save = async (next: string[] | null, w: Record<string, string>) => {
    setBusy(true)
    const r = await setLcq(pin, season, next, w)
    setBusy(false)
    if (r.ok) setRow(r.data ?? null)
    return r.ok
  }

  const pick = (m: Match, team: string) => {
    if (!canEdit || busy || m.auto || !m.a.team || !m.b.team) return
    const w = { ...winners }
    if (w[m.key] === team) delete w[m.key]
    else w[m.key] = team
    // Drop results further on that no longer fit after this change.
    save(row ? row.seeds : seeds, validWinners(buildBracket(seeds, w)))
  }

  const name = (id: string | null) => (id ? teamName(data, id) : "")
  const roundTitle = (r: number) => {
    const left = b.rounds.length - r
    return left === 1 ? "For a playoff spot" : left === 2 ? "Quarterfinals" : `Round ${r + 1}`
  }

  return (
    <main className="mx-auto grid max-w-5xl gap-4 px-4 py-6">
      <div>
        <h2 className="font-display text-3xl sm:text-4xl">Last chance qualifier</h2>
        <p className="text-muted-foreground mt-1 max-w-prose">
          {season ? `${season} · ` : ""}Seeded single elimination for the last 2 playoff spots. Everyone from {PLAYOFF_TEAMS + 1}th
          place down plays, seeded by the standings. Top seeds get byes. The winner of each half makes the playoffs.
        </p>
      </div>

      {/* Status and admin controls */}
      <div className="bg-card flex flex-wrap items-center gap-3 rounded-2xl border p-3 shadow-xs">
        <span className="text-sm">
          {!loaded
            ? "Loading the bracket…"
            : locked
              ? "Seeds are locked."
              : "Seeds follow the standings until they're locked at the end of the season."}
        </span>
        {pin ? (
          <div className="ml-auto flex gap-2">
            {!locked ? (
              <Button
                size="sm"
                disabled={busy || !loaded || seeds.length < 2}
                onClick={async () => {
                  if (await save(projected, {})) toast.success("Seeds locked.")
                }}
              >
                Lock seeds
              </Button>
            ) : (
              <Button
                size="sm"
                variant="outline"
                disabled={busy}
                onClick={async () => {
                  if (!window.confirm("Clear the bracket and every result in it? Seeds go back to following the standings.")) return
                  if (await save(null, {})) toast.success("Bracket cleared.")
                }}
              >
                Reset bracket
              </Button>
            )}
          </div>
        ) : (
          <span className="text-muted-foreground ml-auto text-xs">Unlock Admin to lock seeds and enter results.</span>
        )}
      </div>

      {/* Who's through */}
      {b.qualifiers.some(Boolean) && (
        <div className="bg-win/10 border-win/40 flex flex-wrap items-center gap-x-4 gap-y-1 rounded-2xl border p-3">
          <Trophy className="text-win size-5" />
          <span className="text-sm font-semibold">To the playoffs:</span>
          {b.qualifiers.filter(Boolean).map((id) => (
            <span key={id} className="text-win font-semibold">
              {name(id)}
            </span>
          ))}
        </div>
      )}

      {seeds.length < 2 ? (
        <p className="text-muted-foreground">
          Not enough teams yet. The bracket needs at least 2 teams below {PLAYOFF_TEAMS}th place.
        </p>
      ) : b.rounds.length === 0 ? (
        <p className="text-muted-foreground">With only {seeds.length} teams in the qualifier, both go straight to the playoffs.</p>
      ) : (
        <>
          {/* Seed list */}
          <section className="bg-card rounded-2xl border p-3 shadow-xs">
            <h3 className="mb-2 font-semibold">Seeds</h3>
            <ol className="grid grid-cols-2 gap-x-4 gap-y-1 text-sm sm:grid-cols-3">
              {seeds.map((id, i) => (
                <li key={id} className="flex gap-2">
                  <span className="text-muted-foreground num w-5 text-right">{i + 1}</span>
                  <span className="truncate">{name(id)}</span>
                </li>
              ))}
            </ol>
          </section>

          {/* Rounds: stacked on a phone, side by side on a wider screen */}
          <div className="grid gap-4 md:auto-cols-fr md:grid-flow-col">
            {b.rounds.map((matches, r) => {
              const played = matches.filter((m) => !m.auto)
              const byes = matches.filter((m) => m.auto && m.winner)
              return (
                <section key={r} className="grid content-start gap-2">
                  <h3 className="font-semibold">{roundTitle(r)}</h3>
                  {played.map((m) => (
                    <MatchCard key={m.key} m={m} name={name} canPick={canEdit && !busy} onPick={(t) => pick(m, t)} />
                  ))}
                  {byes.length > 0 && (
                    <p className="text-muted-foreground text-xs">
                      Byes:{" "}
                      {byes.map((m, i) => (
                        <span key={m.key}>
                          {i ? ", " : ""}
                          {name(m.winner)} ({(m.a.bye ? m.b : m.a).seed})
                        </span>
                      ))}
                    </p>
                  )}
                </section>
              )
            })}
          </div>
          {canEdit && <p className="text-muted-foreground text-xs">Tap a team to mark them the winner. Tap again to undo.</p>}
        </>
      )}
    </main>
  )
}

function MatchCard({
  m,
  name,
  canPick,
  onPick,
}: {
  m: Match
  name: (id: string | null) => string
  canPick: boolean
  onPick: (team: string) => void
}) {
  const ready = !!m.a.team && !!m.b.team
  const line = (s: Slot) => {
    const won = !!m.winner && m.winner === s.team
    const lost = !!m.winner && !!s.team && m.winner !== s.team
    return (
      <button
        type="button"
        disabled={!canPick || !ready || !s.team}
        onClick={() => s.team && onPick(s.team)}
        className={cn(
          "flex min-h-11 w-full items-center gap-2 px-3 text-left text-sm disabled:cursor-default",
          canPick && ready && "hover:bg-muted/60",
          won && "text-win font-semibold",
          lost && "text-muted-foreground line-through decoration-1",
        )}
      >
        <span className="text-muted-foreground num w-5 text-right text-xs">{s.seed ?? ""}</span>
        <span className="min-w-0 flex-1 truncate">{s.team ? name(s.team) : <span className="text-muted-foreground italic">Winner to come</span>}</span>
        {won && <span className="text-[10px] font-bold tracking-wide uppercase">Win</span>}
      </button>
    )
  }
  return (
    <div className="bg-card divide-y overflow-hidden rounded-xl border shadow-xs">
      {line(m.a)}
      {line(m.b)}
    </div>
  )
}
