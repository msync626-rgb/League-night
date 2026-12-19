import { useEffect, useRef, useState } from "react"
import { Timer } from "lucide-react"
import { Button } from "@/components/ui/button"
import type { LeagueData, Night } from "@/lib/types"
import { playerName, teamName, timeoutsLeft } from "@/lib/scoring"
import { endTimeout } from "@/lib/api"

const LENGTH = 120 // seconds

/** A short double beep and a buzz when time is up. Phones may block the sound until someone has tapped the page. */
function alarm() {
  try {
    navigator.vibrate?.([300, 150, 300])
  } catch {
    /* not supported */
  }
  try {
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
    const ctx = new Ctx()
    ;[0, 0.35].forEach((at) => {
      const o = ctx.createOscillator()
      const g = ctx.createGain()
      o.frequency.value = 880
      g.gain.setValueAtTime(0.0001, ctx.currentTime + at)
      g.gain.exponentialRampToValueAtTime(0.4, ctx.currentTime + at + 0.02)
      g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + at + 0.28)
      o.connect(g).connect(ctx.destination)
      o.start(ctx.currentTime + at)
      o.stop(ctx.currentTime + at + 0.3)
    })
    setTimeout(() => ctx.close(), 1000)
  } catch {
    /* no sound */
  }
}

/** The big 2-minute clock. It shows on every phone looking at the night while a timeout is running. */
export function TimeoutClock({ d, night }: { d: LeagueData; night: Night }) {
  const started = night.to_started_at ? Date.parse(night.to_started_at) : null
  const [now, setNow] = useState(() => Date.now())
  const [hidden, setHidden] = useState<number | null>(null)
  const rang = useRef<number | null>(null)

  useEffect(() => {
    if (!started) return
    const t = setInterval(() => setNow(Date.now()), 250)
    return () => clearInterval(t)
  }, [started])

  // Keep the screen on while the clock runs, where the phone allows it.
  useEffect(() => {
    if (!started) return
    let lock: { release: () => Promise<void> } | null = null
    const nav = navigator as unknown as { wakeLock?: { request: (t: "screen") => Promise<{ release: () => Promise<void> }> } }
    nav.wakeLock
      ?.request("screen")
      .then((l) => (lock = l))
      .catch(() => {})
    return () => {
      lock?.release().catch(() => {})
    }
  }, [started])

  const left = started ? Math.max(0, LENGTH - (now - started) / 1000) : 0
  const over = started !== null && left <= 0
  // A clock that ran out more than a minute ago is old news.
  const stale = started !== null && now - started > (LENGTH + 60) * 1000

  useEffect(() => {
    if (over && started && rang.current !== started && !stale) {
      rang.current = started
      alarm()
    }
  }, [over, started, stale])

  if (!started || hidden === started || stale) return null

  const secs = Math.ceil(left)
  const mm = Math.floor(secs / 60)
  const ss = String(secs % 60).padStart(2, "0")
  const side = night.to_side ?? "home"
  const team = teamName(d, side === "home" ? night.home_id : night.away_id)
  const remaining = timeoutsLeft(d, night.id)[side === "home" ? 0 : 1]

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Timeout clock"
      className="bg-felt fixed inset-0 z-[60] grid place-items-center p-6 text-center text-[oklch(0.97_0.015_95)]"
    >
      <div className="grid w-full max-w-xl justify-items-center gap-4">
        <p className="flex items-center gap-2 text-lg font-semibold opacity-90">
          <Timer className="size-5" /> Timeout
        </p>
        <p className="text-2xl font-bold sm:text-3xl">{playerName(d, night.to_player)}</p>
        <p className="-mt-3 opacity-80">{team}</p>

        <div
          className={`num leading-none font-bold tracking-tight ${over ? "animate-pulse text-[oklch(0.86_0.07_80)]" : ""}`}
          style={{ fontSize: "min(34vw, 13rem)" }}
          aria-live="off"
        >
          {over ? "0:00" : `${mm}:${ss}`}
        </div>
        <p className="text-lg font-semibold" aria-live="polite">
          {over ? "Time's up" : `${remaining} timeout${remaining === 1 ? "" : "s"} left for ${team}`}
        </p>

        <div className="mt-2 flex flex-wrap justify-center gap-2">
          {over ? (
            <Button size="lg" variant="accent" className="min-w-40" onClick={() => setHidden(started)}>
              Close
            </Button>
          ) : (
            <>
              <Button size="lg" variant="accent" className="min-w-40" onClick={() => endTimeout(night.id)}>
                End timeout
              </Button>
              <Button
                size="lg"
                variant="ghost"
                className="text-inherit hover:bg-white/10"
                onClick={() => setHidden(started)}
              >
                Hide on this phone
              </Button>
            </>
          )}
        </div>
      </div>
    </div>
  )
}
