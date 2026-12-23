import { useMemo, useState } from "react"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { NativeSelect } from "@/components/ui/native-select"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import type { LeagueData } from "@/lib/types"
import { fmtDate, playerName, playerStats, rankingMinimum, statSeasons, type PlayerRow } from "@/lib/scoring"
import { cn } from "@/lib/utils"
import { HeadToHead } from "./HeadToHead"
import { HCP_RULES, handicapSuggestions } from "@/lib/handicap"
import { money, seasonDues } from "@/lib/dues"

const HCP_STEP = HCP_RULES.maxStep.toFixed(1)

type Key = "name" | "team" | "hcp" | "nights" | "gp" | "w" | "l" | "pct" | "pts" | "pa" | "gmPct" | "shut" | "br" | "tr" | "eb" | "mvp" | "e8" | "s8"
const COLS: [Key, string][] = [
  ["name", "Player"],
  ["team", "Team"],
  ["hcp", "Hcp"],
  ["nights", "Wks"],
  ["gp", "Played"],
  ["w", "W"],
  ["l", "L"],
  ["pct", "W%"],
  ["pts", "Pts for"],
  ["pa", "Pts agn"],
  ["gmPct", "Gm Pt %"],
  ["shut", "10/0"],
  ["br", "B&R"],
  ["tr", "TR"],
  ["eb", "8OB"],
  ["mvp", "MVP"],
  ["e8", "e8"],
  ["s8", "s8"],
]

export function Players({ data }: { data: LeagueData }) {
  const current = data.league?.season ?? ""
  const [tab, setTab] = useState<"career" | "season" | "h2h">("season")
  // Under Career: one season, or null for every season added up.
  const [picked, setPicked] = useState<string | null>(null)
  const seasons = useMemo(() => statSeasons(data, true), [data])
  const scope = tab === "career" && picked === null ? "career" : "season"
  const season = tab === "career" && picked !== null ? picked : current
  const scopeName = scope === "career" ? "Career" : tab === "season" ? "This season" : season
  const [q, setQ] = useState("")
  const [sort, setSort] = useState<{ k: Key; dir: 1 | -1 }>({ k: "pct", dir: -1 })
  const [open, setOpen] = useState<string | null>(null)

  const all = useMemo(() => playerStats(data, scope, season), [data, scope, season])
  // Each player's record season by season, newest first. Shown with their career numbers.
  const bySeason = useMemo(() => {
    const m = new Map<string, { season: string; r: PlayerRow }[]>()
    for (const season of statSeasons(data))
      for (const r of playerStats(data, "season", season)) if (r.gp > 0) m.set(r.id, [...(m.get(r.id) ?? []), { season, r }])
    return m
  }, [data])
  const req = useMemo(() => rankingMinimum(data, scope, season), [data, scope, season])
  const qualified = (r: PlayerRow) => r.gp > 0 && r.gp >= req.min
  const hcp = (r: PlayerRow) => Number(data.players[r.id]?.handicap ?? 0)
  const sugg = useMemo(() => handicapSuggestions(data), [data])
  const dues = useMemo(() => new Map(seasonDues(data).players.map((b) => [b.id, b])), [data])
  const duesBar = (id: string) => {
    // Dues are for the current season, so they don't show with another season's stats.
    if (scope === "season" && season !== current) return null
    const b = dues.get(id)
    if (!b || b.owed <= 0) return null
    const pct = Math.min(100, Math.round((b.paid / b.owed) * 100))
    return (
      <span className="mt-0.5 flex items-center gap-1.5" title={`Season dues: ${money(b.paid)} of ${money(b.owed)} paid`}>
        <span
          className="bg-muted h-1.5 w-16 overflow-hidden rounded-full"
          role="progressbar"
          aria-label="Season dues paid"
          aria-valuenow={pct}
          aria-valuemin={0}
          aria-valuemax={100}
        >
          <span className={cn("block h-full rounded-full", pct >= 100 ? "bg-win" : "bg-accent")} style={{ width: `${pct}%` }} />
        </span>
        <span className="text-muted-foreground text-[10px] whitespace-nowrap">
          {pct >= 100 ? "Dues paid" : `${money(b.paid)}/${money(b.owed)}`}
        </span>
      </span>
    )
  }
  const arrow = (id: string) => {
    const x = sugg.get(id)
    if (!x || x.change === 0) return null
    return (
      <span
        className={cn("ml-1 text-xs font-semibold", x.change > 0 ? "text-win" : "text-loss")}
        title={`Suggested ${x.suggested.toFixed(1)}`}
      >
        {x.change > 0 ? "↑" : "↓"}
        {x.suggested.toFixed(1)}
      </span>
    )
  }
  const rows = useMemo(() => {
    const term = q.trim().toLowerCase()
    const list = term ? all.filter((r) => r.name.toLowerCase().includes(term) || r.team.toLowerCase().includes(term)) : all
    const val = (r: PlayerRow) => (sort.k === "hcp" ? hcp(r) : r[sort.k])
    return [...list].sort((a, b) => {
      const x = val(a)
      const y = val(b)
      const c = typeof x === "string" ? x.localeCompare(String(y)) : (x as number) - (y as number)
      // By win %: players with enough games come first, whichever way it's sorted.
      if (sort.k === "pct" && qualified(a) !== qualified(b)) return qualified(a) ? -1 : 1
      // Ties: more wins, then more games played, rank higher.
      return c * sort.dir || b.w - a.w || b.gp - a.gp || a.name.localeCompare(b.name)
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [all, q, sort, req.min])

  // Player standings: everyone gets a place. Players with enough games come first, then the rest,
  // each by win percentage (ties: more wins, then more games).
  const ranked = [...all].sort((a, b) => Number(qualified(b)) - Number(qualified(a)) || b.pct - a.pct || b.w - a.w || b.gp - a.gp || a.name.localeCompare(b.name))
  const rankOf = new Map(ranked.map((r, i) => [r.id, i + 1]))
  const top = ranked.filter((r) => r.gp > 0).slice(0, 3)
  const detail = open ? all.find((r) => r.id === open) : undefined

  const tabs = (
    <div className="flex gap-1.5">
      {(
        [
          ["season", "This season"],
          ["career", "Career"],
          ["h2h", "Head to head"],
        ] as const
      ).map(([s, label]) => (
        <Button key={s} className="px-3" variant={tab === s ? "default" : "outline"} aria-pressed={tab === s} onClick={() => setTab(s)}>
          {label}
        </Button>
      ))}
    </div>
  )

  if (tab === "h2h")
    return (
      <main className="mx-auto grid max-w-5xl gap-4 px-4 py-6">
        <div>
          <h2 className="font-display text-3xl sm:text-4xl">Head to head</h2>
          <p className="text-muted-foreground mt-1">How any two players have done against each other.</p>
        </div>
        {tabs}
        <HeadToHead d={data} />
      </main>
    )

  return (
    <main className="mx-auto max-w-5xl px-4 py-6">
      <h2 className="font-display text-3xl sm:text-4xl">Players</h2>
      <p className="text-muted-foreground mt-1">
        {scope === "career" ? "Overall career: every season added up" : tab === "season" ? (season ? `This season: ${season}` : "This season") : season}
      </p>
      {top.length > 0 && (
        <ol className="mt-4 grid grid-cols-3 gap-2" aria-label="Top three by win percentage">
          {top.map((r, i) => (
            <li key={r.id} className="min-w-0">
              <button
                type="button"
                onClick={() => setOpen(r.id)}
                className={cn(
                  "bg-card hover:border-primary/60 grid h-full w-full content-start justify-items-center gap-1 rounded-2xl border px-2 py-3 text-center transition-colors",
                  i === 0 && "border-accent",
                )}
              >
                <span
                  className={cn(
                    "rounded-full px-2.5 py-0.5 text-xs font-bold",
                    i === 0 ? "bg-accent text-accent-foreground" : "bg-muted text-foreground",
                  )}
                >
                  {["1st", "2nd", "3rd"][i]}
                </span>
                <span className="num text-xl font-bold sm:text-2xl">{(r.pct * 100).toFixed(1)}%</span>
                <span className="max-w-full text-sm leading-tight font-semibold break-words">{r.name}</span>
                <span className="text-muted-foreground max-w-full text-xs leading-tight">{r.team}</span>
              </button>
            </li>
          ))}
        </ol>
      )}
      <div className="my-4 flex flex-wrap gap-2">
        {tabs}
        <Input
          type="search"
          placeholder="Search players or teams"
          aria-label="Search players or teams"
          className="min-w-0 flex-1 basis-56"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
      </div>

      {tab === "career" && (
        <div role="group" aria-label="Career or one season" className="bg-secondary mb-4 flex flex-wrap gap-1.5 rounded-xl border p-1.5">
          {[null, ...seasons].map((x) => (
            <Button
              key={x ?? "career"}
              size="sm"
              variant={picked === x ? "accent" : "ghost"}
              aria-pressed={picked === x}
              onClick={() => setPicked(x)}
            >
              {x === null ? "Overall career" : x || "Season"}
            </Button>
          ))}
        </div>
      )}

      {all.length > 0 && !all.some((r) => r.gp > 0) && (
        <p className="bg-card text-muted-foreground mb-4 rounded-xl border p-4">
          No games played yet{season ? ` in ${season}` : ""}. Stats show up here as soon as scores come in.
        </p>
      )}

      {/* Phones: one compact card per player, every stat visible with no sideways scrolling. */}
      <div className="grid gap-2 sm:hidden">
        <NativeSelect
          aria-label="Sort players by"
          value={`${sort.k}:${sort.dir}`}
          onChange={(e) => {
            const [k, dir] = e.target.value.split(":")
            setSort({ k: k as Key, dir: Number(dir) as 1 | -1 })
          }}
        >
          {COLS.flatMap(([k, label]) => {
            const text = k === "name" ? "Name" : label
            const first: 1 | -1 = k === "name" || k === "team" ? 1 : -1
            return [
              <option key={k + first} value={`${k}:${first}`}>
                Sort: {text} {first < 0 ? "↓" : "↑"}
              </option>,
              <option key={k + -first} value={`${k}:${-first}`}>
                Sort: {text} {first < 0 ? "↑" : "↓"}
              </option>,
            ]
          })}
        </NativeSelect>
        {rows.length === 0 && <p className="text-muted-foreground">No players yet. Add them in Admin.</p>}
        {rows.map((r) => {
          const stats: [Key, string, string | number, string?][] = [
            ["pct", "W%", r.gp ? `${(r.pct * 100).toFixed(1)}` : "–", "font-bold text-foreground"],
            ["w", "W", r.w, "text-win"],
            ["l", "L", r.l, "text-loss"],
            ["gp", "GP", r.gp, r.gp < req.min ? "text-muted-foreground" : ""],
            ["nights", "Wks", r.nights],
            ["pts", "Pts", r.pts],
            ["pa", "Agn", r.pa],
            ["gmPct", "Gm%", r.gp ? (r.gmPct * 100).toFixed(1) : "–"],
            ["shut", "10/0", r.shut],
            ["mvp", "MVP", r.mvp],
            ["br", "B&R", r.br],
            ["tr", "TR", r.tr],
            ["eb", "8OB", r.eb],
            ["e8", "e8", r.e8],
            ["s8", "s8", r.s8],
          ]
          return (
            <div key={r.id} className="bg-card rounded-xl border px-3 py-2 shadow-xs">
              <div className="flex items-start gap-2">
                <span className="text-muted-foreground num w-6 shrink-0 pt-0.5 text-right text-sm">{rankOf.get(r.id)}</span>
                <div className="min-w-0 flex-1">
                  <button className="max-w-full truncate text-left font-semibold underline decoration-border underline-offset-4" onClick={() => setOpen(r.id)}>
                    {r.name}
                  </button>
                  <p className="text-muted-foreground truncate text-xs">{r.team}</p>
                  {duesBar(r.id)}
                </div>
                <span className="num shrink-0 text-right text-sm whitespace-nowrap">
                  <span className="text-muted-foreground text-[10px]">Hcp </span>
                  {hcp(r).toFixed(1)}
                  {arrow(r.id)}
                </span>
              </div>
              <div className="num mt-1.5 grid grid-cols-5 gap-x-1 gap-y-1 text-center">
                {stats.map(([k, label, v, cls]) => (
                  <div key={k} className={cn("rounded-md py-0.5", sort.k === k && "bg-muted")}>
                    <span className={cn("block text-sm leading-tight font-semibold", cls)}>{v}</span>
                    <span className="text-muted-foreground block text-[10px] leading-tight">{label}</span>
                  </div>
                ))}
              </div>
            </div>
          )
        })}
      </div>

      <div className="bg-card hidden rounded-2xl border shadow-xs sm:block">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="w-10 text-right">#</TableHead>
            {COLS.map(([k, label], i) => (
              <TableHead key={k} className={i > 1 ? "text-right" : ""}>
                <button
                  className={cn("min-h-10 px-1 font-semibold", sort.k === k && "text-foreground")}
                  onClick={() =>
                    setSort((s) => (s.k === k ? { k, dir: (s.dir * -1) as 1 | -1 } : { k, dir: k === "name" || k === "team" ? 1 : -1 }))
                  }
                >
                  {label}
                  {sort.k === k ? (sort.dir < 0 ? " ↓" : " ↑") : ""}
                </button>
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.length === 0 ? (
            <TableRow>
              <TableCell colSpan={COLS.length + 1} className="text-muted-foreground">
                No players yet. Add them in Admin.
              </TableCell>
            </TableRow>
          ) : (
            rows.map((r) => (
              <TableRow key={r.id}>
                <TableCell className="text-muted-foreground text-right">{rankOf.get(r.id)}</TableCell>
                <TableCell>
                  <button
                    className="min-h-10 font-semibold underline decoration-border underline-offset-4"
                    onClick={() => setOpen(r.id)}
                  >
                    {r.name}
                  </button>
                  {duesBar(r.id)}
                </TableCell>
                <TableCell>{r.team}</TableCell>
                <TableCell className="text-right whitespace-nowrap">
                  {hcp(r).toFixed(1)}
                  {arrow(r.id)}
                </TableCell>
                <TableCell className="text-right">{r.nights}</TableCell>
                <TableCell className={cn("text-right", r.gp < req.min && "text-muted-foreground")}>{r.gp}</TableCell>
                <TableCell className="text-win text-right">{r.w}</TableCell>
                <TableCell className="text-loss text-right">{r.l}</TableCell>
                <TableCell className="text-right font-semibold">{r.gp ? `${(r.pct * 100).toFixed(1)}%` : "–"}</TableCell>
                <TableCell className="text-right">{r.pts}</TableCell>
                <TableCell className="text-right">{r.pa}</TableCell>
                <TableCell className="text-right">{r.gp ? `${(r.gmPct * 100).toFixed(1)}%` : "–"}</TableCell>
                <TableCell className="text-right">{r.shut}</TableCell>
                <TableCell className="text-right">{r.br}</TableCell>
                <TableCell className="text-right">{r.tr}</TableCell>
                <TableCell className="text-right">{r.eb}</TableCell>
                <TableCell className="text-right">{r.mvp}</TableCell>
                <TableCell className="text-right">{r.e8}</TableCell>
                <TableCell className="text-right">{r.s8}</TableCell>
              </TableRow>
            ))
          )}
        </TableBody>
      </Table>
      </div>
      <p className="text-muted-foreground mt-3 text-sm">
        Everyone is ranked by win percentage (#). Players with at least {req.pct}% of the season's games ({req.min} of {req.possible} so
        far) come first, and everyone with fewer is numbered after them. Ties go to the player with more wins, then more games. Tap a column (or use the sort menu on a phone) to sort another way, or a name to see that player's games. Wks is nights played. Gm Pt % is points for out of all
        points in their games. 10/0 is wins where the other player made no balls. B&amp;R is break and runs, TR is table runs, 8OB is 8 on the
        break, MVP is nights picked as MVP by the other team. A green ↑ or red ↓ next to a handicap is the
        suggested handicap from recent games; tap the player to see why. The bar under a name is how much of their season dues
        they've paid: the $10 season fee plus $3 for each game played. e8 and s8 are losses from sinking the 8 early or scratching on it.
        {data.history.length > 0 &&
          " Totals include each player's numbers from the league stats sheet before the app; the games list only shows games scored in the app."}
      </p>

      <Dialog open={!!detail} onOpenChange={(o) => !o && setOpen(null)}>
        {detail && (
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{detail.name}</DialogTitle>
              <DialogDescription>
                {detail.team} · handicap {hcp(detail).toFixed(1)} · {scopeName}
              </DialogDescription>
            </DialogHeader>
            {(() => {
              const x = sugg.get(detail.id)
              if (!x) return null
              return (
                <div className="bg-muted/60 grid gap-1 rounded-xl border p-3 text-sm">
                  <p className="font-semibold">
                    Handicap check:{" "}
                    {x.change === 0 ? (
                      <span>stay at {x.current.toFixed(1)}</span>
                    ) : (
                      <span className={x.change > 0 ? "text-win" : "text-loss"}>
                        {x.current.toFixed(1)} → {x.suggested.toFixed(1)}
                      </span>
                    )}
                  </p>
                  <p className="text-muted-foreground">{x.why}</p>
                  {x.games > 0 && (
                    <p className="text-muted-foreground text-xs">
                      Last {x.games} games: {x.avgPts.toFixed(1)} points a game, {(x.winPct * 100).toFixed(0)}% wins
                      {x.change !== 0 && x.target !== x.suggested ? `. Heading toward ${x.target.toFixed(1)}, ${HCP_STEP} at most each match` : ""}.
                    </p>
                  )}
                </div>
              )
            })()}
            <div className="grid grid-cols-[repeat(auto-fit,minmax(7rem,1fr))] gap-2">
              {(
                [
                  ["Win %", detail.gp ? `${(detail.pct * 100).toFixed(1)}%` : "–"],
                  ["Avg points", detail.gp ? detail.avg.toFixed(1) : "–"],
                  ["Games", detail.gp],
                  ["Record", `${detail.w}–${detail.l}`],
                  ["Points for", detail.pts],
                  ["Points against", detail.pa],
                  ["Game point %", detail.gp ? `${(detail.gmPct * 100).toFixed(1)}%` : "–"],
                  ["10–0 wins", detail.shut],
                  ["MVP nights", detail.mvp],
                  ["Break & runs", detail.br],
                  ["Table runs", detail.tr],
                  ["8 on the break", detail.eb],
                  ["Sank 8 early", detail.e8],
                  ["Scratched on 8", detail.s8],
                ] as [string, string | number][]
              ).map(([label, v]) => (
                <div key={label} className="bg-card grid gap-0.5 rounded-lg border p-3">
                  <span className="num text-2xl font-bold">{v}</span>
                  <small className="text-muted-foreground">{label}</small>
                </div>
              ))}
            </div>
            {scope === "career" && (bySeason.get(detail.id)?.length ?? 0) > 0 && (
              <>
                <h3 className="text-lg font-semibold">Season records</h3>
                <table className="num w-full text-sm">
                  <thead>
                    <tr className="text-muted-foreground border-b text-xs">
                      <th className="py-1.5 text-left font-medium">Season</th>
                      <th className="py-1.5 text-right font-medium">Record</th>
                      <th className="py-1.5 text-right font-medium">Win %</th>
                      <th className="py-1.5 text-right font-medium">Pts for</th>
                      <th className="py-1.5 text-right font-medium">Agn</th>
                    </tr>
                  </thead>
                  <tbody>
                    {bySeason.get(detail.id)!.map(({ season, r: s }) => (
                      <tr key={season} className="border-b last:border-0">
                        <td className="py-2 font-medium">{season || "Season"}</td>
                        <td className="py-2 text-right">
                          {s.w}–{s.l}
                        </td>
                        <td className="py-2 text-right">{(s.pct * 100).toFixed(1)}%</td>
                        <td className="py-2 text-right">{s.pts}</td>
                        <td className="py-2 text-right">{s.pa}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </>
            )}
            <h3 className="text-lg font-semibold">Recent games</h3>
            <ul className="grid">
              {detail.games.length === 0 && <li className="text-muted-foreground">No games yet.</li>}
              {detail.games.slice(0, 10).map((g, i) => (
                <li key={i} className="flex gap-3 border-b py-2">
                  <span className={cn("w-5 font-bold", g.won ? "text-win" : "text-loss")}>{g.won ? "W" : "L"}</span>
                  <span>
                    <b>
                      {g.my}–{g.op}
                    </b>{" "}
                    vs {playerName(data, g.opp)}{" "}
                    <span className="text-muted-foreground">
                      · {fmtDate(g.date)}, round {g.round}
                    </span>
                  </span>
                </li>
              ))}
            </ul>
          </DialogContent>
        )}
      </Dialog>
    </main>
  )
}
