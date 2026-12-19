import type { LeagueData } from "@/lib/types"
import { standings } from "@/lib/scoring"

const fmt = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1))

export function Standings({ data }: { data: LeagueData }) {
  const rows = standings(data)
  const season = data.league?.season
  const rp = data.league?.round_points ?? 2
  const top = rows[0]
  const max = Math.max(1, ...rows.map((r) => r.rp))

  return (
    <main className="mx-auto max-w-5xl px-4 py-6">
      <h2 className="font-display text-3xl sm:text-4xl">
        {top && top.rp > 0 ? `${top.name} lead with ${fmt(top.rp)} points` : "Standings"}
      </h2>
      <p className="text-muted-foreground mt-1 mb-5">
        {season ? `${season} · ` : "All nights · "}each round won is worth {rp} points, plus {data.league?.night_bonus ?? 3} for
        the most balls on the night. Total balls break ties. Win–loss counts finished nights.
      </p>
      {rows.length === 0 ? (
        <p className="text-muted-foreground">Add teams in Setup and the standings show up here.</p>
      ) : (
        <ol className="bg-card grid rounded-2xl border px-4 shadow-xs">
          {rows.map((r, i) => (
            <li key={r.id} className="grid grid-cols-[2rem_minmax(0,1fr)_auto] items-center gap-4 border-b py-4 last:border-0">
              <span className="num text-muted-foreground text-lg font-semibold">{i + 1}</span>
              <span className="grid gap-0.5">
                <b className="text-lg">{r.name}</b>
                <small className="text-muted-foreground">
                  {r.nights} night{r.nights === 1 ? "" : "s"} · {r.w}–{r.l}
                  {r.t ? `–${r.t}` : ""} · {r.roundsWon} rounds won · {r.pts} balls
                </small>
                <span className="bg-muted mt-1.5 block h-2 rounded-full">
                  <span
                    className={i === 0 ? "bg-primary block h-full rounded-full" : "bg-primary/45 block h-full rounded-full"}
                    style={{ width: `${(r.rp / max) * 100}%` }}
                  />
                </span>
              </span>
              <span className="num text-3xl font-bold">{fmt(r.rp)}</span>
            </li>
          ))}
        </ol>
      )}
    </main>
  )
}
