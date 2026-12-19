import { useEffect, useState } from "react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import type { EndType, Game, GameResult, LeagueData, Side } from "@/lib/types"
import { playerName, points, teamName, timeoutsLeft, tos } from "@/lib/scoring"
import { Minus, Timer } from "lucide-react"
import { callTimeout, saveGame, setGamePlayer } from "@/lib/api"
import { NativeSelect } from "@/components/ui/native-select"
import { cn } from "@/lib/utils"

const blank: GameResult = { winner: null, loser_balls: 0, end_type: "normal", br: false, eb: false }
const pick = (g: Game): GameResult => ({
  winner: g.winner,
  loser_balls: g.loser_balls,
  end_type: g.end_type,
  br: g.br,
  eb: g.eb,
})

const choice = "border bg-card hover:bg-muted data-[on=true]:border-primary data-[on=true]:bg-primary data-[on=true]:text-primary-foreground"

export function GameDialog({
  d,
  game,
  onClose,
  onSaved,
}: {
  d: LeagueData
  game: Game | undefined
  onClose: () => void
  onSaved: (g: Game) => void
}) {
  const [draft, setDraft] = useState<GameResult>(blank)
  const gameId = game?.id

  // Start from the saved result whenever a game is opened.
  useEffect(() => {
    if (game) setDraft(pick(game))
    // Only when a different game opens, not on every live update.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gameId])

  if (!game) return <Dialog open={false} />

  const night = d.nights[game.night_id]
  const hn = playerName(d, game.home_p)
  const an = playerName(d, game.away_p)
  const loser = draft.winner === "home" ? an : draft.winner === "away" ? hn : "the loser"
  const p = points(draft)
  const toLeft = timeoutsLeft(d, game.night_id)
  const set = (patch: Partial<GameResult>) => setDraft((x) => ({ ...x, ...patch }))

  async function save(next: GameResult, msg: string) {
    const prev = pick(game!)
    const id = game!.id
    onClose()
    const r = await saveGame(id, next)
    if (!r.ok || !r.data) return
    onSaved(r.data)
    toast.success(msg, {
      action: {
        label: "Undo",
        onClick: async () => {
          const u = await saveGame(id, prev)
          if (u.ok && u.data) onSaved(u.data)
        },
      },
    })
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            Round {game.round} · Game {game.slot + 1}
          </DialogTitle>
          <DialogDescription>The winner gets 10. Tap how many balls the loser made.</DialogDescription>
        </DialogHeader>

        <section className="bg-muted/60 grid gap-2 rounded-xl border p-3">
          <p className="flex items-center gap-1.5 font-semibold">
            <Timer className="size-4" /> Timeouts
            <span className="text-muted-foreground text-sm font-normal">· 2 minutes each, saved right away</span>
          </p>
          <div className="grid gap-2 sm:grid-cols-2">
            {(["home", "away"] as Side[]).map((s) => {
              const n = tos(game, s)
              const left = s === "home" ? toLeft[0] : toLeft[1]
              const who = s === "home" ? hn : an
              return (
                <div key={s} className="flex items-stretch gap-1.5">
                  <Button
                    className="h-auto min-h-12 flex-1 flex-col gap-0 py-1.5"
                    disabled={left <= 0}
                    onClick={async () => {
                      const r = await callTimeout(game.id, s, 1)
                      if (r.ok && r.data) {
                        onSaved(r.data)
                        // Close so the big clock can take over the screen.
                        onClose()
                      }
                    }}
                  >
                    <span className="max-w-full truncate">Timeout: {who}</span>
                    <span className="text-xs font-normal opacity-80">
                      {left} left for {teamName(d, s === "home" ? night?.home_id : night?.away_id)}
                      {n > 0 ? ` · ${n} this game` : ""}
                    </span>
                  </Button>
                  {n > 0 && (
                    <Button
                      variant="outline"
                      className="h-auto w-11 px-0"
                      aria-label={`Take back a timeout for ${who}`}
                      onClick={async () => {
                        const r = await callTimeout(game.id, s, -1)
                        if (r.ok && r.data) onSaved(r.data)
                      }}
                    >
                      <Minus />
                    </Button>
                  )}
                </div>
              )
            })}
          </div>
        </section>

        <section className="grid gap-2">
          <p className="font-semibold">Who won?</p>
          <div className="grid grid-cols-2 gap-2">
            {(["home", "away"] as Side[]).map((s) => (
              <button
                key={s}
                data-on={draft.winner === s}
                onClick={() => set({ winner: s })}
                className={cn("grid min-h-20 place-content-center gap-0.5 rounded-lg px-2 text-center", choice)}
              >
                <b className="text-lg break-words">{s === "home" ? hn : an}</b>
                <small className="opacity-75">{teamName(d, s === "home" ? night?.home_id : night?.away_id)}</small>
              </button>
            ))}
          </div>
        </section>

        <section className="grid gap-2">
          <p className="font-semibold">How many balls did {loser} make?</p>
          <div className="grid grid-cols-4 gap-1.5 sm:grid-cols-8">
            {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => (
              <button
                key={i}
                data-on={draft.loser_balls === i}
                onClick={() => set({ loser_balls: i })}
                className={cn("num h-12 rounded-lg text-xl font-semibold", choice)}
              >
                {i}
              </button>
            ))}
          </div>
        </section>

        <section className="grid gap-2">
          <p className="font-semibold">How did it end?</p>
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                ["normal", "Normal win"],
                ["tablerun", "Table run"],
                ["early8", `${loser} sank the 8 early`],
                ["scratch8", `${loser} scratched on the 8`],
              ] as [EndType, string][]
            ).map(([k, label]) => (
              <button
                key={k}
                data-on={draft.end_type === k}
                onClick={() => set({ end_type: k })}
                className={cn("min-h-11 flex-auto rounded-lg px-3 font-semibold", choice)}
              >
                {label}
              </button>
            ))}
          </div>
        </section>

        <section className="grid gap-2">
          <p className="font-semibold">Winner's extras</p>
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                ["br", "Break & run"],
                ["eb", "8 on the break"],
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                data-on={draft[k]}
                aria-pressed={draft[k]}
                onClick={() => set({ [k]: !draft[k] })}
                className={cn("min-h-11 flex-auto rounded-lg px-3 font-semibold", choice)}
              >
                {label}
              </button>
            ))}
          </div>
        </section>


        {!game.winner && (
          <details className="rounded-lg border px-3 py-2">
            <summary className="cursor-pointer py-1 text-sm font-medium">Put in a sub or change a player</summary>
            <div className="grid gap-2 py-2 sm:grid-cols-2">
              {(["home", "away"] as Side[]).map((s) => (
                <NativeSelect
                  key={s}
                  aria-label={`Player for ${teamName(d, s === "home" ? night?.home_id : night?.away_id)}`}
                  value={s === "home" ? game.home_p : game.away_p}
                  onChange={async (e) => {
                    await setGamePlayer(game.id, s, e.target.value)
                  }}
                >
                  {Object.values(d.players)
                    .filter(
                      (p) =>
                        p.team_id === (s === "home" ? night?.home_id : night?.away_id) ||
                        p.id === (s === "home" ? game.home_p : game.away_p),
                    )
                    .sort((a, b) => a.name.localeCompare(b.name))
                    .map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({Number(p.handicap).toFixed(1)})
                      </option>
                    ))}
                </NativeSelect>
              ))}
            </div>
            <p className="text-muted-foreground pb-1 text-xs">The new player's handicap is used for this game.</p>
          </details>
        )}

        <div className="bg-muted num rounded-lg p-3 text-center text-xl font-semibold">
          {draft.winner ? `${hn} ${p[0]} – ${p[1]} ${an}` : "Pick the winner"}
        </div>

        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          {game.winner && (
            <Button variant="outline" onClick={() => save(blank, "Result cleared")}>
              Clear result
            </Button>
          )}
          <Button
            size="lg"
            disabled={!draft.winner}
            onClick={() => save(draft, `Saved: ${hn} ${p[0]} – ${p[1]} ${an}`)}
          >
            Save
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
