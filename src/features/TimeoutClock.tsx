import { useEffect, useRef, useState } from "react"
import { Timer } from "lucide-react"
import { Button } from "@/components/ui/button"
import type { LeagueData, Night } from "@/lib/types"
import { playerName, teamName, timeoutsLeft } from "@/lib/scoring"
import { endTimeout } from "@/lib/api"

const LENGTH = 120 // seconds

const WARN = 15 // seconds left when the warning sounds

/** Plays a few beeps. Phones may block the sound until someone has tapped the page. */
function beep(freq: number, times: number[], len: number, buzz: number[]) {
  try {
    navigator.vibrate?.(buzz)
  } catch {
    /* not supported */
  }
  try {
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
    const ctx = new Ctx()
    times.forEach((at) => {
      const o = ctx.createOscillator()
      const g = ctx.createGain()
      o.frequency.value = freq
      g.gain.setValueAtTime(0.0001, ctx.currentTime + at)
      g.gain.exponentialRampToValueAtTime(0.4, ctx.currentTime + at + 0.02)
      g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + at + len)
      o.connect(g).connect(ctx.destination)
      o.start(ctx.currentTime + at)
      o.stop(ctx.currentTime + at + len + 0.02)
    })
    setTimeout(() => ctx.close(), (Math.max(...times) + len + 0.5) * 1000)
  } catch {
    /* no sound */
  }
}

/** 15 seconds left: one long, low tone and a single buzz. */
const warning = () => beep(440, [0], 0.7, [400])
/** Time's up: three quick high beeps and a double buzz. */
const alarm = () => beep(988, [0, 0.25, 0.5], 0.18, [300, 150, 300])

/** The 2-minute clock, docked at the bottom so scores can still be entered. It shows on every phone looking at the night. */
export function TimeoutClock({ d, night }: { d: LeagueData; night: Night }) {
  const started = night.to_started_at ? Date.parse(night.to_started_at) : null
  const [now, setNow] = useState(() => Date.now())
  const [hidden, setHidden] = useState<number | null>(null)
  const rang = useRef<number | null>(null)
  const warned = useRef<number | null>(null)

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

  const warn = started !== null && !over && left <= WARN
  useEffect(() => {
    // Only sound the warning if the clock passed 15 seconds while this phone was watching.
    if (warn && started && warned.current !== started && left > WARN - 2) {
      warned.current = started
      warning()
    }
  }, [warn, started, left])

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

  const clockCls = over ? "animate-pulse text-[oklch(0.86_0.07_80)]" : warn ? "text-[oklch(0.86_0.07_80)]" : ""

  return (
    <>
      {/* Room at the bottom of the page so the clock never covers the last game or buttons. */}
      <div aria-hidden className="h-32" />
      <div
        role="timer"
        aria-label={`Timeout for ${playerName(d, night.to_player)}`}
        className="pointer-events-none fixed inset-x-0 bottom-[calc(4.75rem+env(safe-area-inset-bottom))] z-40 px-3 md:bottom-4"
      >
        <div className="bg-felt-dark pointer-events-auto mx-auto flex max-w-xl items-center gap-3 rounded-2xl border border-white/10 p-3 text-[oklch(0.97_0.015_95)] shadow-xl">
          <div className="min-w-0 flex-1">
            <p className="flex items-center gap-1.5 text-xs font-semibold tracking-wide uppercase opacity-80">
              <Timer className="size-3.5" /> Timeout
            </p>
            <p className="truncate font-bold">{playerName(d, night.to_player)}</p>
            <p className="truncate text-xs opacity-80" aria-live="polite">
              {over ? "Time's up" : warn ? "15 seconds left" : `${team} · ${remaining} left`}
            </p>
          </div>
          <div className={`num text-5xl leading-none font-bold tracking-tight sm:text-6xl ${clockCls}`}>
            {over ? "0:00" : `${mm}:${ss}`}
          </div>
          <div className="flex shrink-0 flex-col gap-1.5">
            {over ? (
              <Button size="sm" variant="accent" onClick={() => setHidden(started)}>
                Close
              </Button>
            ) : (
              <>
                <Button size="sm" variant="accent" onClick={() => endTimeout(night.id)}>
                  End
                </Button>
                <Button size="sm" variant="ghost" className="text-inherit hover:bg-white/10" onClick={() => setHidden(started)}>
                  Hide
                </Button>
              </>
            )}
          </div>
        </div>
      </div>
    </>
  )
}
