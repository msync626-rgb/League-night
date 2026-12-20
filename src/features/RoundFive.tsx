import { useState, type ReactNode } from "react"
import { Button } from "@/components/ui/button"
import type { Game, LeagueData, Night, Side } from "@/lib/types"
import { gamesOf, other, playerName, roster, teamName } from "@/lib/scoring"
import { r5Answer, r5Cancel, r5Choose, r5CoinFlip, r5Put } from "@/lib/api"
import { Coin } from "./Coin"

/** Round 5: the home team flips a coin, the away team calls it, and the winner picks who puts up first. Then the teams take turns. */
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

  const [localCoin, setLocalCoin] = useState<"heads" | "tails" | null>(null)
  const [busy, setBusy] = useState(false)
  const [rolling, setRolling] = useState(false)
  const coin = night.r5_coin ?? localCoin
  const winner = night.r5_winner ?? null
  const home = teamName(d, night.home_id)
  const away = teamName(d, night.away_id)

  const flip = async (call: "heads" | "tails") => {
    setBusy(true)
    const r = await r5CoinFlip(night.id, call)
    if (r.ok && r.data) setLocalCoin(r.data)
    setBusy(false)
  }
  const choose = async (first: Side) => {
    setBusy(true)
    await r5Choose(night.id, first)
    setBusy(false)
  }

  if (!night.r5_first) {
    // The flip is done but the coin is still in the air, or the winner hasn't chosen yet.
    const call = night.r5_call
    return card(
      [],
      <div className="grid justify-items-center gap-4 p-4 text-center">
        <Coin result={coin} onPlaying={setRolling} className="mt-2 h-36 items-end" />
        {!coin ? (
          <>
            <p className="text-muted-foreground max-w-sm text-sm">
              <b className="text-foreground">{home}</b> flips the coin. <b className="text-foreground">{away}</b>, call it in the
              air.
            </p>
            <div className="flex gap-2">
              <Button disabled={busy} onClick={() => flip("heads")}>
                Heads
              </Button>
              <Button disabled={busy} variant="outline" onClick={() => flip("tails")}>
                Tails
              </Button>
            </div>
          </>
        ) : rolling || !winner ? (
          <p className="text-muted-foreground text-sm">
            {call ? `${away} called ${call}…` : "Flipping…"}
          </p>
        ) : (
          <>
            <p className="text-sm">
              It's <b>{coin}</b>{call ? <>. {away} called {call}</> : null}. <b>{teamName(d, team(winner))}</b> wins the flip!
            </p>
            <p className="text-muted-foreground text-sm">{teamName(d, team(winner))}, who puts up first?</p>
            <div className="flex flex-wrap justify-center gap-2">
              <Button disabled={busy} onClick={() => choose(winner)}>
                {teamName(d, team(winner))} puts up first
              </Button>
              <Button disabled={busy} variant="outline" onClick={() => choose(other(winner))}>
                {teamName(d, team(other(winner)))} puts up first
              </Button>
            </div>
          </>
        )}
      </div>,
    )
  }

  const k = games.length
  const turn: Side = k % 2 === 0 ? night.r5_first : other(night.r5_first)
  const pending = night.r5_pending && night.r5_pending.side === turn ? night.r5_pending : null
  // Each player plays once in round 5. A team with a ghost may have one player play a second game.
  const timesPlayed = (s: Side, id: string) => games.filter((g) => (s === "home" ? g.home_p : g.away_p) === id).length
  const canPlay = (s: Side, id: string) => {
    const t = timesPlayed(s, id)
    if (t === 0) return true
    if (t >= 2 || !(s === "home" ? night.home_ghost : night.away_ghost)) return false
    return !games.some((g) => timesPlayed(s, s === "home" ? g.home_p : g.away_p) >= 2)
  }

  // The team's own players, plus any sub who already played for them tonight.
  const regulars = (s: Side) => {
    const ids = new Set(roster(d, team(s)).map((p) => p.id))
    for (const g of gamesOf(d, night.id)) ids.add(s === "home" ? g.home_p : g.away_p)
    return [...ids]
      .filter((id) => canPlay(s, id) && d.players[id])
      .map((id) => d.players[id])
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
    </div>
  )

  return card(
    games,
    <div className="grid gap-3 p-4">
      <p className="text-muted-foreground text-sm">
        {winner
          ? `${teamName(d, team(winner))} won the coin flip${night.r5_coin ? ` (${night.r5_coin})` : ""} and chose ${
              winner === night.r5_first ? "to put up first" : `${teamName(d, team(night.r5_first))} to put up first`
            }.`
          : `${teamName(d, team(night.r5_first))} won the coin flip and put up first.`}
      </p>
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
