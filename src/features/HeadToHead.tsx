import { useMemo, useState } from "react"
import { X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import type { LeagueData } from "@/lib/types"
import { fmtDate, headToHead, opponents, playerName, teamName } from "@/lib/scoring"
import { cn } from "@/lib/utils"

/** Pick two players and see how they've done against each other, over every season scored in the app. */
export function HeadToHead({ d }: { d: LeagueData }) {
  const [a, setA] = useState<string | null>(null)
  const [b, setB] = useState<string | null>(null)
  const recordsA = useMemo(() => (a ? opponents(d, a) : []), [d, a])
  const recordsB = useMemo(() => (b ? opponents(d, b) : []), [d, b])
  const r = useMemo(() => (a && b ? headToHead(d, a, b) : null), [d, a, b])
  const team = (id: string) => {
    const t = d.players[id]?.team_id
    return t ? teamName(d, t) : "No team"
  }

  const side = (id: string, mine: number, theirs: number) => (
    <div className="grid min-w-0 justify-items-center gap-1 text-center">
      <span className={cn("num text-5xl leading-none font-bold", mine > theirs ? "text-win" : mine < theirs ? "text-loss" : "")}>{mine}</span>
      <b className="max-w-full leading-tight break-words">{playerName(d, id)}</b>
      <span className="text-muted-foreground text-xs leading-tight">{team(id)}</span>
    </div>
  )

  return (
    <div className="grid gap-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <PlayerSearch d={d} label="First player" value={a} other={b} played={recordsB} onPick={setA} />
        <PlayerSearch d={d} label="Second player" value={b} other={a} played={recordsA} onPick={setB} />
      </div>

      {!r && (
        <p className="text-muted-foreground text-sm">
          {a || b
            ? `Now pick who to compare ${playerName(d, (a ?? b)!)} with.`
            : "Search for two players to see their record against each other."}
        </p>
      )}

      {r && r.games.length === 0 && (
        <p className="bg-card text-muted-foreground rounded-2xl border p-4">
          {playerName(d, a!)} and {playerName(d, b!)} haven't played each other in the app yet. Games from before the app aren't in here, because the
          old stats sheets only have season totals.
        </p>
      )}

      {r && r.games.length > 0 && (
        <>
          <section className="bg-card match-table rounded-2xl p-4" aria-label="Head to head">
            <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-start gap-3">
              {side(a!, r.wins[0], r.wins[1])}
              <span className="text-muted-foreground pt-3 text-sm">wins</span>
              {side(b!, r.wins[1], r.wins[0])}
            </div>
            <table className="num mt-4 w-full border-t text-sm">
              <tbody>
                {(
                  [
                    ["Points", r.points],
                    ["Points a game", r.points.map((x) => (x / r.games.length).toFixed(1))],
                    ["10–0 wins", r.shutouts],
                    ["Run-outs", r.runOuts],
                  ] as [string, (number | string)[]][]
                ).map(([label, [x, y]]) => (
                  <tr key={label} className="border-b last:border-0">
                    <td className="w-1/3 py-2 text-center font-semibold">{x}</td>
                    <td className="text-muted-foreground py-2 text-center text-xs">{label}</td>
                    <td className="w-1/3 py-2 text-center font-semibold">{y}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>

          <section className="grid gap-2">
            <h3 className="font-display text-xl">
              {r.games.length === 1 ? "Their one game" : `All ${r.games.length} games`}
            </h3>
            <ul className="bg-card overflow-hidden rounded-2xl border">
              {r.games.map((g) => (
                <li key={g.id} className="flex items-center justify-between gap-3 border-b px-4 py-2.5 text-sm last:border-0">
                  <span className="min-w-0">
                    <b className="block truncate">{playerName(d, g.score[0] > g.score[1] ? a! : b!)} won</b>
                    <span className="text-muted-foreground text-xs">
                      {fmtDate(g.date)}
                      {g.season ? `, ${g.season}` : ""}, round {g.round}
                      {g.note ? ` · ${g.note}` : ""}
                    </span>
                  </span>
                  <span className="num shrink-0 text-base font-bold">
                    <span className={g.score[0] > g.score[1] ? "text-win" : "text-loss"}>{g.score[0]}</span>
                    <span className="text-muted-foreground font-normal"> – </span>
                    <span className={g.score[1] > g.score[0] ? "text-win" : "text-loss"}>{g.score[1]}</span>
                  </span>
                </li>
              ))}
            </ul>
          </section>
          <p className="text-muted-foreground text-xs">
            Counts every game these two have played in the app, across all seasons. Run-outs are break and runs, table runs and 8s on the break.
          </p>
        </>
      )}
    </div>
  )
}

/** A search box for one player. Once the other player is picked, the people they've actually played come first, with their record. */
function PlayerSearch({
  d,
  label,
  value,
  other,
  played,
  onPick,
}: {
  d: LeagueData
  label: string
  value: string | null
  other: string | null
  played: { id: string; w: number; l: number }[]
  onPick: (id: string | null) => void
}) {
  const [q, setQ] = useState("")
  const [focus, setFocus] = useState(false)
  const team = (id: string) => {
    const t = d.players[id]?.team_id
    return t ? teamName(d, t) : "No team"
  }

  if (value)
    return (
      <div className="bg-card flex min-h-14 items-center gap-2 rounded-xl border py-1 pr-1 pl-3">
        <span className="min-w-0 flex-1">
          <b className="block truncate leading-tight">{playerName(d, value)}</b>
          <span className="text-muted-foreground block truncate text-xs">{team(value)}</span>
        </span>
        <Button variant="ghost" size="icon" aria-label={`Change ${playerName(d, value)}`} onClick={() => onPick(null)}>
          <X />
        </Button>
      </div>
    )

  const term = q.trim().toLowerCase()
  const record = new Map(played.map((x) => [x.id, x]))
  const list =
    term || focus || other
      ? Object.values(d.players)
          .filter((p) => p.id !== other && (p.team_id || record.has(p.id)))
          .filter((p) => (term ? p.name.toLowerCase().includes(term) || team(p.id).toLowerCase().includes(term) : !other || record.has(p.id)))
          .sort((x, y) => Number(record.has(y.id)) - Number(record.has(x.id)) || x.name.localeCompare(y.name))
          .slice(0, 8)
      : []

  return (
    <div className="grid content-start gap-1.5">
      <Input
        type="search"
        autoComplete="off"
        placeholder={`${label}: search a name`}
        aria-label={label}
        value={q}
        onFocus={() => setFocus(true)}
        onChange={(e) => setQ(e.target.value)}
      />
      {list.length > 0 && (
        <ul className="bg-card overflow-hidden rounded-xl border" aria-label={`${label} matches`}>
          {list.map((p) => {
            const rec = record.get(p.id)
            return (
              <li key={p.id} className="border-b last:border-0">
                <button
                  type="button"
                  className="hover:bg-muted flex min-h-11 w-full items-center justify-between gap-2 px-3 py-1.5 text-left text-sm"
                  onClick={() => {
                    setQ("")
                    setFocus(false)
                    onPick(p.id)
                  }}
                >
                  <span className="min-w-0">
                    <b className="block truncate leading-tight">{p.name}</b>
                    <span className="text-muted-foreground block truncate text-xs">{team(p.id)}</span>
                  </span>
                  {rec && other && (
                    <span className="text-muted-foreground shrink-0 text-xs">
                      Played {rec.w + rec.l} time{rec.w + rec.l === 1 ? "" : "s"}
                    </span>
                  )}
                </button>
              </li>
            )
          })}
        </ul>
      )}
      {term && list.length === 0 && <p className="text-muted-foreground px-1 text-sm">Nobody by that name.</p>}
    </div>
  )
}
