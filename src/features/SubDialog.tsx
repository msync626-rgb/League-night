import { useEffect, useState } from "react"
import { toast } from "sonner"
import { UserRoundPlus } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Label } from "@/components/ui/label"
import { NativeSelect } from "@/components/ui/native-select"
import type { LeagueData, Night, Side } from "@/lib/types"
import { gamesOf, other, playerName, teamName } from "@/lib/scoring"
import { setGamePlayer } from "@/lib/api"
import { cn } from "@/lib/utils"

const choice =
  "border bg-card hover:bg-muted data-[on=true]:border-primary data-[on=true]:bg-primary data-[on=true]:text-primary-foreground"

/**
 * Sub a player out for the rest of the night, once the match has started.
 * Every game they haven't played yet goes to the sub. Games already scored stay with the original player.
 */
export function SubDialog({ d, night, open, onClose }: { d: LeagueData; night: Night; open: boolean; onClose: () => void }) {
  const [side, setSide] = useState<Side>("home")
  const [out, setOut] = useState("")
  const [inn, setInn] = useState("")
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (open) {
      setSide("home")
      setOut("")
      setInn("")
    }
  }, [open])

  const team = (s: Side) => (s === "home" ? night.home_id : night.away_id)
  const pid = (g: { home_p: string; away_p: string }) => (side === "home" ? g.home_p : g.away_p)
  const left = gamesOf(d, night.id).filter((g) => !g.winner)

  // Players on this side with games still to play tonight.
  const outs = [...new Set(left.map(pid))]
    .filter((id) => d.players[id])
    .map((id) => ({ id, n: left.filter((g) => pid(g) === id).length }))
    .sort((a, b) => playerName(d, a.id).localeCompare(playerName(d, b.id)))

  // Anyone not on the other team who isn't already playing for this side tonight.
  const playing = new Set(left.map(pid))
  const ins = Object.values(d.players)
    .filter((p) => p.team_id !== team(other(side)) && !playing.has(p.id))
    .sort((a, b) => Number(b.team_id === team(side)) - Number(a.team_id === team(side)) || a.name.localeCompare(b.name))

  const toSwap = left.filter((g) => pid(g) === out)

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
          <DialogTitle>Put in a sub</DialogTitle>
          <DialogDescription>
            The sub takes every game the player hasn't played yet tonight, using the sub's handicap. Games already scored stay
            with the original player.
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
            <p className="text-muted-foreground text-sm">Nobody on this team has a game left to play.</p>
          )}
        </section>

        <section className="grid gap-2">
          <Label htmlFor="sub-in">Who's going in?</Label>
          <NativeSelect id="sub-in" value={inn} disabled={!out} onChange={(e) => setInn(e.target.value)}>
            <option value="">Pick the sub</option>
            {ins.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} ({Number(p.handicap).toFixed(1)})
                {p.team_id !== team(side) ? " · from another team" : ""}
              </option>
            ))}
          </NativeSelect>
        </section>

        {out && inn && (
          <div className="bg-muted rounded-lg p-3 text-sm">
            <UserRoundPlus className="mr-1.5 inline size-4 align-[-3px]" />
            <b>{playerName(d, inn)}</b> plays {toSwap.map((g) => `round ${g.round}`).join(", ")} in place of{" "}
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
