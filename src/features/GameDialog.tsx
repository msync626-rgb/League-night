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
  const [swap, setSwap] = useState(false)
  const gameId = game?.id

  // Start from the saved result whenever a game is opened.
  useEffect(() => {
    if (game) setDraft(pick(game))
    setSwap(false)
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

  const label = "text-sm leading-none font-semibold"
  const small = "h-10 rounded-lg px-1.5 text-sm leading-tight font-semibold"
  const teamId = (s: Side) => (s === "home" ? night?.home_id : night?.away_id)
  const who = (s: Side) => (s === "home" ? hn : an)

  // Laid out to fit a phone screen without scrolling.
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="gap-3 p-3.5 sm:p-5 [@media(max-height:590px)]:gap-1.5 [@media(max-height:590px)]:p-3">
        <DialogHeader className="min-h-7 flex-row items-center gap-3">
          <DialogTitle className="text-lg leading-none">
            Round {game.round} · Game {game.slot + 1}
          </DialogTitle>
          <DialogDescription className="sr-only">The winner gets 10. Tap how many balls the loser made.</DialogDescription>
          {!game.winner && (
            <button
              type="button"
              aria-expanded={swap}
              onClick={() => setSwap(!swap)}
              className="text-muted-foreground min-h-9 text-sm underline underline-offset-4"
            >
              {swap ? "Done changing" : "Change a player"}
            </button>
          )}
        </DialogHeader>

        <section className="grid gap-1.5">
          <p className={label}>Who won?</p>
          <div className="grid grid-cols-2 gap-1.5">
            {(["home", "away"] as Side[]).map((s) => (
              <button
                key={s}
                data-on={draft.winner === s}
                onClick={() => set({ winner: s })}
                className={cn("grid min-h-14 min-w-0 place-content-center rounded-lg px-2 py-1 text-center", choice)}
              >
                <b className="text-base leading-tight break-words">{who(s)}</b>
                <small className="text-xs leading-tight opacity-75">{teamName(d, teamId(s))}</small>
              </button>
            ))}
          </div>
        </section>

        <section className="grid gap-1.5">
          <p className={cn(label, "truncate leading-tight")}>How many balls did {loser} make?</p>
          <div className="grid grid-cols-8 gap-1">
            {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => (
              <button
                key={i}
                data-on={draft.loser_balls === i}
                onClick={() => set({ loser_balls: i })}
                className={cn("num h-11 rounded-lg text-lg font-semibold", choice)}
              >
                {i}
              </button>
            ))}
          </div>
        </section>

        <section className="grid gap-1.5">
          <p className={label}>How did it end?</p>
          <div className="grid grid-cols-2 gap-1.5">
            {(
              [
                ["normal", "Normal win"],
                ["tablerun", "Table run"],
                ["early8", "Loser sank 8 early"],
                ["scratch8", "Loser scratched on 8"],
              ] as [EndType, string][]
            ).map(([k, text]) => (
              <button key={k} data-on={draft.end_type === k} onClick={() => set({ end_type: k })} className={cn(small, choice)}>
                {text}
              </button>
            ))}
          </div>
        </section>

        <section className="grid gap-1.5">
          <p className={label}>Winner's extras</p>
          <div className="grid grid-cols-2 gap-1.5">
            {(
              [
                ["br", "Break & run"],
                ["eb", "8 on the break"],
              ] as const
            ).map(([k, text]) => (
              <button key={k} data-on={draft[k]} aria-pressed={draft[k]} onClick={() => set({ [k]: !draft[k] })} className={cn(small, choice)}>
                {text}
              </button>
            ))}
          </div>
        </section>

        {/* Changing a player takes the timeouts' place, so the window doesn't grow. */}
        {swap && !game.winner ? (
          <section className="grid gap-1.5">
            <p className={label}>Change a player</p>
            <div className="grid grid-cols-2 gap-1.5">
              {(["home", "away"] as Side[]).map((s) => (
                <NativeSelect
                  key={s}
                  className="min-w-0"
                  aria-label={`Player for ${teamName(d, teamId(s))}`}
                  value={s === "home" ? game.home_p : game.away_p}
                  onChange={async (e) => {
                    await setGamePlayer(game.id, s, e.target.value)
                  }}
                >
                  {Object.values(d.players)
                    .filter((p) => p.team_id === teamId(s) || p.id === (s === "home" ? game.home_p : game.away_p))
                    .sort((a, b) => a.name.localeCompare(b.name))
                    .map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({Number(p.handicap).toFixed(1)})
                      </option>
                    ))}
                </NativeSelect>
              ))}
            </div>
          </section>
        ) : (
          <section className="grid gap-1.5">
            <p className={cn(label, "flex items-center gap-1")}>
              <Timer className="size-3.5" /> Call a timeout
            </p>
            <div className="grid grid-cols-2 gap-1.5">
              {(["home", "away"] as Side[]).map((s) => {
                const n = tos(game, s)
                const left = s === "home" ? toLeft[0] : toLeft[1]
                return (
                  <div key={s} className="flex min-w-0 gap-1">
                    <Button
                      variant="outline"
                      className="h-11 min-w-0 flex-1 flex-col gap-0 border px-1.5 py-0"
                      aria-label={`Timeout for ${who(s)}, ${left} left`}
                      disabled={left <= 0}
                      onClick={async () => {
                        const r = await callTimeout(game.id, s, 1)
                        if (r.ok && r.data) {
                          onSaved(r.data)
                          // Close so the clock at the bottom is in view.
                          onClose()
                        }
                      }}
                    >
                      <span className="max-w-full truncate leading-tight">{who(s)}</span>
                      <span className="text-muted-foreground text-xs leading-tight font-normal">
                        {left} left{n > 0 ? ` · ${n} this game` : ""}
                      </span>
                    </Button>
                    {n > 0 && (
                      <Button
                        variant="outline"
                        className="h-11 w-10 border px-0"
                        aria-label={`Take back a timeout for ${who(s)}`}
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
        )}

        <DialogFooter className="flex-row gap-1.5">
          {game.winner && (
            <Button variant="outline" className="h-12" onClick={() => save(blank, "Result cleared")}>
              Clear result
            </Button>
          )}
          <Button
            className="num h-12 flex-1 text-base"
            disabled={!draft.winner}
            onClick={() => save(draft, `Saved: ${hn} ${p[0]} – ${p[1]} ${an}`)}
          >
            {draft.winner ? `Save ${p[0]} – ${p[1]}` : "Pick the winner"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
