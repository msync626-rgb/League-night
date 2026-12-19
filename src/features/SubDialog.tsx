import { useEffect, useState } from "react"
import { toast } from "sonner"
import { UserRoundPlus } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Label } from "@/components/ui/label"
import { NativeSelect } from "@/components/ui/native-select"
import type { LeagueData, Night, Side } from "@/lib/types"
import { gamesOf, playerName, roster, teamName } from "@/lib/scoring"
import { setGamePlayer } from "@/lib/api"
import { cn } from "@/lib/utils"

const choice =
  "border bg-card hover:bg-muted data-[on=true]:border-primary data-[on=true]:bg-primary data-[on=true]:text-primary-foreground"

/**
 * Sub a player out starting at one round, once the match has started. Subs come from the team's own roster.
 * The sub takes that player's unplayed games from this round on, or just this round. Scored games stay with the original player.
 */
export function SubDialog({
  d,
  night,
  round,
  onClose,
}: {
  d: LeagueData
  night: Night
  /** The round the sub starts in. Null when closed. */
  round: number | null
  onClose: () => void
}) {
  const [side, setSide] = useState<Side>("home")
  const [out, setOut] = useState("")
  const [inn, setInn] = useState("")
  const [rest, setRest] = useState(true)
  const [busy, setBusy] = useState(false)
  const open = round !== null
  const r = round ?? 1

  useEffect(() => {
    if (open) {
      setSide("home")
      setOut("")
      setInn("")
      setRest(r < 5)
    }
  }, [open, r])

  const team = (s: Side) => (s === "home" ? night.home_id : night.away_id)
  const pid = (g: { home_p: string; away_p: string }) => (side === "home" ? g.home_p : g.away_p)
  const all = gamesOf(d, night.id)
  const inRange = (round: number) => (rest ? round >= r : round === r)

  // Players on this side with an unplayed game in this round.
  const thisRound = all.filter((g) => g.round === r && !g.winner)
  const outs = [...new Set(thisRound.map(pid))]
    .filter((id) => d.players[id])
    .sort((a, b) => playerName(d, a).localeCompare(playerName(d, b)))

  const toSwap = all.filter((g) => !g.winner && pid(g) === out && inRange(g.round))

  // Only this team's own players, and nobody already playing for them in the rounds being changed.
  const busyIds = new Set(all.filter((g) => inRange(g.round)).map(pid))
  const ins = roster(d, team(side)).filter((p) => !busyIds.has(p.id))

  async function go() {
    setBusy(true)
    let done = 0
    for (const g of toSwap) {
      const r = await setGamePlayer(g.id, side, inn)
      if (!r.ok) break
      done++
    }
    setBusy(false)
    if (done === 0) return
    onClose()
    const games = done === 1 ? "1 game" : `${done} games`
    if (done < toSwap.length) {
      toast.error(`Only ${games} switched over. Try again for the rest.`)
    } else {
      toast.success(`${playerName(d, inn)} is in for ${playerName(d, out)} for ${games}`, {
        action: {
          label: "Undo",
          onClick: async () => {
            for (const g of toSwap) await setGamePlayer(g.id, side, out)
          },
        },
      })
    }
  }

  return (
    <Dialog open={open} onOpenChange={(o) => !o && !busy && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Put in a sub · Round {r}</DialogTitle>
          <DialogDescription>
            Pick a player from the team's own roster. The sub's handicap is used. Games already scored stay with the original
            player.
          </DialogDescription>
        </DialogHeader>

        <section className="grid gap-2">
          <p className="font-semibold">Which team?</p>
          <div className="grid grid-cols-2 gap-2">
            {(["home", "away"] as Side[]).map((s) => (
              <button
                key={s}
                data-on={side === s}
                onClick={() => {
                  setSide(s)
                  setOut("")
                  setInn("")
                }}
                className={cn("min-h-14 rounded-lg px-2 text-center font-semibold break-words", choice)}
              >
                {teamName(d, team(s))}
              </button>
            ))}
          </div>
        </section>

        <section className="grid gap-2">
          <Label htmlFor="sub-out">Who's coming out?</Label>
          {outs.length ? (
            <NativeSelect id="sub-out" value={out} onChange={(e) => setOut(e.target.value)}>
              <option value="">Pick a player</option>
              {outs.map((o) => (
                <option key={o.id} value={o.id}>
                  {playerName(d, o.id)} · {o.n} {o.n === 1 ? "game" : "games"} left
                </option>
              ))}
            </NativeSelect>
          ) : (
            <p className="text-muted-foreground text-sm">Nobody on this team has an unplayed game in round {r}.</p>
          )}
        </section>

        <section className="grid gap-2">
          <Label htmlFor="sub-in">Who's going in?</Label>
          <NativeSelect id="sub-in" value={inn} disabled={!out} onChange={(e) => setInn(e.target.value)}>
            <option value="">{ins.length ? "Pick the sub" : "No one else on the roster is free"}</option>
            {ins.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} ({Number(p.handicap).toFixed(1)})
              </option>
            ))}
          </NativeSelect>
        </section>

        {r < 5 && (
          <section className="grid gap-2">
            <p className="font-semibold">For how long?</p>
            <div className="grid grid-cols-2 gap-2">
              {(
                [
                  [true, "Rest of the night"],
                  [false, `Just round ${r}`],
                ] as const
              ).map(([v, label]) => (
                <button
                  key={label}
                  data-on={rest === v}
                  onClick={() => {
                    setRest(v)
                    setInn("")
                  }}
                  className={cn("min-h-12 rounded-lg px-2 font-semibold", choice)}
                >
                  {label}
                </button>
              ))}
            </div>
          </section>
        )}

        {out && inn && (
          <div className="bg-muted rounded-lg p-3 text-sm">
            <UserRoundPlus className="mr-1.5 inline size-4 align-[-3px]" />
            <b>{playerName(d, inn)}</b> plays {toSwap.length === 1 ? "round" : "rounds"}{" "}
            {toSwap.map((g) => g.round).join(", ")} in place of{" "}
            <b>{playerName(d, out)}</b>.
          </div>
        )}

        <DialogFooter>
          <Button variant="ghost" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button size="lg" disabled={!out || !inn || busy} onClick={go}>
            {busy ? "Switching…" : "Put in the sub"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
