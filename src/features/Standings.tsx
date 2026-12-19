import type { LeagueData } from "@/lib/types"
import { standings } from "@/lib/scoring"
import { cn } from "@/lib/utils"

const fmt = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1))

export function Standings({ data }: { data: LeagueData }) {
  const rows = standings(data)
  const season = data.league?.season
  const rp = data.league?.round_points ?? 2
  const nb = data.league?.night_bonus ?? 3
  const top = rows[0]
  const max = Math.max(1, ...rows.map((r) => r.pf))

  return (
    <main className="mx-auto grid max-w-5xl gap-4 px-4 py-6">
      <div>
        <h2 className="font-display text-3xl sm:text-4xl">
          {top && top.pf > 0 ? `${top.name} lead with ${fmt(top.pf)} points` : "Standings"}
        </h2>
        <p className="text-muted-foreground mt-1">
          {season ? `${season} · ` : ""}Ranked by match points: {rp} for each round won, plus {nb} for the most balls on the
          night. Game points total breaks ties.
        </p>
      </div>

      {rows.length === 0 ? (
        <p className="text-muted-foreground">Add teams in Setup and the standings show up here.</p>
      ) : (
        <>
          {/* End-of-season places: top 3 paid, top 4 to playoffs, the rest to the last chance qualifier */}
          <div className="text-muted-foreground flex flex-wrap gap-x-4 gap-y-1 text-xs">
            <span className="flex items-center gap-1.5">
              <span className="bg-win/25 border-win size-3 rounded-sm border" /> Top 3 get paid
            </span>
            <span>Top 4 go to the playoffs</span>
            <span>Everyone else plays the last chance qualifier for the last 2 playoff spots</span>
          </div>

          {/* Ranking */}
          <ol className="bg-card grid overflow-hidden rounded-2xl border shadow-xs">
            {rows.map((r, i) => (
              <li
                key={r.id}
                className={cn(
                  "grid grid-cols-[2rem_minmax(0,1fr)_auto] items-center gap-4 border-b px-4 py-3.5 last:border-0",
                  i < 3 && "bg-win/10 border-l-win border-l-4 pl-3",
                  i === 3 && rows.length > 4 && "border-b-foreground/40 border-b-2",
                )}
              >
                <span className="num text-muted-foreground text-lg font-semibold">{i + 1}</span>
                <span className="grid gap-0.5">
                  <span className="flex flex-wrap items-center gap-2">
                    <b className="text-base">{r.name}</b>
                    <span
                      className={cn(
                        "rounded-full px-2 py-0.5 text-[11px] font-semibold",
                        i < 3 ? "bg-win/20 text-win" : i === 3 ? "bg-primary/15 text-primary" : "bg-muted text-muted-foreground",
                      )}
                    >
                      {i < 3 ? "Paid · Playoffs" : i === 3 ? "Playoffs" : "Last chance qualifier"}
                    </span>
                  </span>
                  <small className="text-muted-foreground num">
                    {r.matches} matches · {(r.pct * 100).toFixed(1)}% · {fmt(r.tot)} game pts
                  </small>
                  <span className="bg-muted mt-1.5 block h-1.5 rounded-full">
                    <span
                      className={cn("block h-full rounded-full", i === 0 ? "bg-primary" : "bg-primary/45")}
                      style={{ width: `${(r.pf / max) * 100}%` }}
                    />
                  </span>
                </span>
                <span className="num text-right">
                  <span className="block text-2xl font-bold">{fmt(r.pf)}</span>
                  <span className="text-muted-foreground block text-xs">{fmt(r.pa)} against</span>
                </span>
              </li>
            ))}
          </ol>

          {/* Full team stats, like the league sheet */}
          <section className="grid gap-2">
            <h3 className="font-display text-xl">Team stats</h3>
            <div className="bg-card overflow-x-auto rounded-2xl border shadow-xs">
              <table className="num w-full min-w-[46rem] text-sm">
                <thead>
                  <tr className="text-muted-foreground border-b text-xs">
                    <th className="px-3 py-2 text-left font-medium" rowSpan={2}>
                      Team
                    </th>
                    <th className="px-2 py-1 text-right font-medium" rowSpan={2}>
                      Played
                    </th>
                    <th className="border-l px-2 pt-2 text-center font-medium" colSpan={3}>
                      Match points
                    </th>
                    <th className="border-l px-2 pt-2 text-center font-medium" colSpan={2}>
                      Earned game pts
                    </th>
                    <th className="border-l px-2 pt-2 text-center font-medium" colSpan={2}>
                      Hcp pts
                    </th>
                    <th className="border-l px-2 py-1 text-right font-medium" rowSpan={2}>
                      Gm pts total
                    </th>
                    <th className="border-l px-2 pt-2 text-center font-medium" colSpan={4}>
                      Team totals
                    </th>
                  </tr>
                  <tr className="text-muted-foreground border-b text-xs">
                    <th className="border-l px-2 pb-2 text-right font-medium">For</th>
                    <th className="px-2 pb-2 text-right font-medium">Agn</th>
                    <th className="px-2 pb-2 text-right font-medium">Win %</th>
                    <th className="border-l px-2 pb-2 text-right font-medium">For</th>
                    <th className="px-2 pb-2 text-right font-medium">Agn</th>
                    <th className="border-l px-2 pb-2 text-right font-medium">Rec'd</th>
                    <th className="px-2 pb-2 text-right font-medium">Gave</th>
                    <th className="border-l px-2 pb-2 text-right font-medium">10/0</th>
                    <th className="px-2 pb-2 text-right font-medium">8OB</th>
                    <th className="px-2 pb-2 text-right font-medium">B&amp;R</th>
                    <th className="px-2 pb-2 text-right font-medium">13/0</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r, i) => (
                    <tr
                      key={r.id}
                      className={cn("border-b last:border-0", i < 3 && "bg-win/10", i === 3 && rows.length > 4 && "border-b-foreground/40 border-b-2")}
                    >
                      <td className="px-3 py-2 font-medium whitespace-nowrap">
                        <span className="text-muted-foreground mr-2">{i + 1}</span>
                        {r.name}
                      </td>
                      <td className="px-2 py-2 text-right">{r.matches}</td>
                      <td className="text-win border-l px-2 py-2 text-right font-semibold">{fmt(r.pf)}</td>
                      <td className="text-loss px-2 py-2 text-right">{fmt(r.pa)}</td>
                      <td className="px-2 py-2 text-right">{(r.pct * 100).toFixed(1)}%</td>
                      <td className="border-l px-2 py-2 text-right">{fmt(r.bf)}</td>
                      <td className="px-2 py-2 text-right">{fmt(r.ba)}</td>
                      <td className="border-l px-2 py-2 text-right">{fmt(r.hr)}</td>
                      <td className="px-2 py-2 text-right">{fmt(r.hg)}</td>
                      <td className="border-l px-2 py-2 text-right font-semibold">{fmt(r.tot)}</td>
                      <td className="border-l px-2 py-2 text-right">{r.shut}</td>
                      <td className="px-2 py-2 text-right">{r.eb}</td>
                      <td className="px-2 py-2 text-right">{r.br}</td>
                      <td className="px-2 py-2 text-right">{r.sweep}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {data.teamHistory.length > 0 && (
              <p className="text-muted-foreground text-xs">
                Includes each team's totals from the league standings sheet before the app, plus every night scored here.
              </p>
            )}
          </section>
        </>
      )}
    </main>
  )
}
