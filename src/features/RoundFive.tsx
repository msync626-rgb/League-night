import type { ReactNode } from "react"
import { Button } from "@/components/ui/button"
import { NativeSelect } from "@/components/ui/native-select"
import type { Game, LeagueData, Night, Side } from "@/lib/types"
import { gamesOf, other, playerName, roster, teamName } from "@/lib/scoring"
import { r5Answer, r5Cancel, r5Flip, r5Put } from "@/lib/api"

/** Round 5: a coin flip decides who puts up first, then the teams take turns. */
export function RoundFive({
  d,
  night,
  games,
  card,
}: {
  d: LeagueData
  night: Night
  games: Game[]
  card: (games: Game[], children: ReactNode) => ReactNode
}) {
  const team = (s: Side) => (s === "home" ? night.home_id : night.away_id)

  if (!night.r5_first) {
    return card(
      [],
      <div className="grid justify-items-start gap-3 p-4">
        <p className="text-muted-foreground text-sm">Flip to see which team puts up a player first. Then the teams take turns.</p>
        <Button onClick={() => r5Flip(night.id)}>Flip the coin</Button>
      </div>,
    )
  }

  const k = games.length
  const turn: Side = k % 2 === 0 ? night.r5_first : other(night.r5_first)
  const pending = night.r5_pending && night.r5_pending.side === turn ? night.r5_pending : null
  const used = (s: Side) => new Set(games.map((g) => (s === "home" ? g.home_p : g.away_p)))

  // The team's own players, plus any sub who already played for them tonight.
  const regulars = (s: Side) => {
    const ids = new Set(roster(d, team(s)).map((p) => p.id))
    for (const g of gamesOf(d, night.id)) ids.add(s === "home" ? g.home_p : g.away_p)
    return [...ids]
      .filter((id) => !used(s).has(id) && d.players[id])
      .map((id) => d.players[id])
      .sort((a, b) => a.name.localeCompare(b.name))
  }
  const subs = (s: Side) => {
    const shown = new Set(regulars(s).map((p) => p.id))
    return Object.values(d.players)
      .filter((p) => p.team_id !== team(other(s)) && !shown.has(p.id) && !used(s).has(p.id))
      .sort((a, b) => a.name.localeCompare(b.name))
  }

  const picker = (s: Side, onPick: (id: string) => void) => (
    <div className="grid gap-2">
      <div className="flex flex-wrap gap-2">
        {regulars(s).map((p) => (
          <Button key={p.id} variant="outline" onClick={() => onPick(p.id)}>
            {p.name} <span className="text-muted-foreground font-normal">{Number(p.handicap).toFixed(1)}</span>
          </Button>
        ))}
      </div>
      {subs(s).length > 0 && (
        <NativeSelect aria-label="Pick a sub" className="max-w-xs" value="" onChange={(e) => e.target.value && onPick(e.target.value)}>
          <option value="">Or pick a sub…</option>
          {subs(s).map((p) => (
            <option key={p.id} value={p.id}>
              {p.name} ({Number(p.handicap).toFixed(1)})
            </option>
          ))}
        </NativeSelect>
      )}
    </div>
  )

  return card(
    games,
    <div className="grid gap-3 p-4">
      <p className="text-muted-foreground text-sm">{teamName(d, team(night.r5_first))} won the coin flip and put up first.</p>
      {k < 4 && night.status !== "final" && (
        <div className="bg-accent/15 border-accent/60 grid gap-3 rounded-xl border p-3">
          {pending ? (
            <>
              <p className="text-sm">
                <b>{teamName(d, team(turn))}</b> put up <b>{playerName(d, pending.pid)}</b>. {teamName(d, team(other(turn)))}, who
                plays them?
              </p>
              {picker(other(turn), (id) => r5Answer(night.id, id))}
              <div>
                <Button variant="ghost" size="sm" onClick={() => r5Cancel(night.id)}>
                  Change the put-up
                </Button>
              </div>
            </>
          ) : (
            <>
              <p className="text-sm">
                Game {k + 1}: <b>{teamName(d, team(turn))}</b>, put up a player.
              </p>
              {picker(turn, (id) => r5Put(night.id, id))}
            </>
          )}
        </div>
      )}
    </div>,
  )
}
