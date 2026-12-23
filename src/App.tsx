import { useEffect, useState, type ComponentType } from "react"
import { Banknote, CalendarDays, CircleDot, ListOrdered, LockKeyhole, Trophy, Users } from "lucide-react"
import { Toaster } from "@/components/ui/sonner"
import { EightBall } from "@/components/EightBall"
import { configured } from "@/lib/supabase"
import { useLeague, type Status } from "@/hooks/useLeague"
import { Tonight } from "@/features/Tonight"
import { Standings } from "@/features/Standings"
import { Players } from "@/features/Players"
import { Admin, StartPage } from "@/features/Setup"
import { Bracket } from "@/features/Bracket"
import { Schedule } from "@/features/Schedule"
import { NotConfigured } from "@/features/NotConfigured"
import { Dues } from "@/features/Dues"
import { cn } from "@/lib/utils"

const TABS = [
  { id: "tonight", label: "Tonight", icon: CircleDot },
  { id: "schedule", label: "Schedule", icon: CalendarDays },
  { id: "standings", label: "Standings", icon: ListOrdered },
  { id: "lcq", label: "LCQ", icon: Trophy },
  { id: "players", label: "Players", icon: Users },
  { id: "dues", label: "Dues", icon: Banknote },
  { id: "admin", label: "Admin", icon: LockKeyhole },
] as const satisfies readonly { id: string; label: string; icon: ComponentType<{ className?: string }> }[]
/** "start" is the start-a-night page, opened from buttons rather than the tab bar. */
type Tab = (typeof TABS)[number]["id"] | "start"

/** What's on screen, kept in the address (like #tonight/<match>) so the phone's back button works. */
type Route = { tab: Tab; match: string | null }

const fromHash = (): Route => {
  const [h, match] = window.location.hash.slice(1).split("/")
  if (h === "start") return { tab: "start", match: null }
  if (h === "setup") return { tab: "admin", match: null }
  const tab = (TABS.find((t) => t.id === h)?.id ?? "tonight") as Tab
  return { tab, match: tab === "tonight" && match ? match : null }
}

export default function App() {
  if (!configured) return <NotConfigured />
  return <LeagueApp />
}

function LeagueApp() {
  const league = useLeague()
  const [{ tab, match }, setRoute] = useState<Route>(fromHash)
  const [prefill, setPrefill] = useState<{ home: string; away: string; date: string } | null>(null)

  useEffect(() => {
    const sync = () => setRoute(fromHash())
    window.addEventListener("hashchange", sync)
    window.addEventListener("popstate", sync)
    return () => {
      window.removeEventListener("hashchange", sync)
      window.removeEventListener("popstate", sync)
    }
  }, [])

  /** Moves to a page or a match. Each move is a step the back button can undo; replace swaps the current step instead. */
  const go = (t: Tab, match: string | null = null, replace = false) => {
    const hash = "#" + t + (match ? "/" + match : "")
    if (hash !== window.location.hash) {
      if (replace) window.history.replaceState(window.history.state, "", hash)
      else window.history.pushState({ inApp: true }, "", hash)
    }
    setRoute({ tab: t, match })
    window.scrollTo({ top: 0 })
  }
  /** One step back, or to the list of matches if this is the first page they opened. */
  const back = () => {
    if (window.history.state?.inApp) window.history.back()
    else go("tonight", null, true)
  }

  return (
    <div className="min-h-dvh pb-[calc(4.5rem+env(safe-area-inset-bottom))] md:pb-0">
      <header className="rail-bar bg-rail/95 sticky top-0 z-40 border-b-2 border-black/25 shadow-md shadow-black/30 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-5xl items-center gap-3 px-4">
          <EightBall className="size-7 shrink-0" />
          <span className="min-w-0 truncate text-[13px] font-bold tracking-wide sm:text-[17px]">INDEPENDENT BILLIARDS LEAGUE</span>
          <LiveDot status={league.status} season={league.data.league?.season} />
          <nav className="ml-auto hidden gap-1 md:flex" aria-label="Main">
            {TABS.map((t) => (
              <button
                key={t.id}
                onClick={() => go(t.id)}
                aria-current={tab === t.id || (tab === "start" && t.id === "tonight") ? "page" : undefined}
                className={cn(
                  "h-9 rounded-full px-3 text-sm font-medium transition-colors",
                  tab === t.id || (tab === "start" && t.id === "tonight") ? "bg-foreground text-background" : "text-muted-foreground hover:text-foreground",
                )}
              >
                {t.label}
              </button>
            ))}
          </nav>
        </div>
      </header>

      {tab === "tonight" && (
        <Tonight
          league={league}
          match={match}
          onMatch={(id) => go("tonight", id, match !== null)}
          onBack={back}
          onAdmin={() => go("admin")}
          onStart={(p) => {
            setPrefill(p)
            go("start")
          }}
        />
      )}
      {tab === "schedule" && (
        <Schedule
          data={league.data}
          onSetup={() => go("admin")}
          onStart={(p) => {
            setPrefill(p)
            go("start")
          }}
        />
      )}
      {tab === "standings" && <Standings data={league.data} />}
      {tab === "players" && <Players data={league.data} />}
      {tab === "lcq" && <Bracket data={league.data} />}
      {tab === "start" && (
        <StartPage
          league={league}
          prefill={prefill}
          onBack={back}
          onStarted={() => {
            setPrefill(null)
            go("tonight", null, true)
          }}
        />
      )}
      {tab === "dues" && <Dues data={league.data} />}
      {tab === "admin" && <Admin league={league} />}

      {/* Phone tab bar */}
      <nav
        aria-label="Main"
        className="bg-background/90 fixed inset-x-0 bottom-0 z-40 border-t pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden"
      >
        <div className="mx-auto grid max-w-lg grid-cols-7">
          {TABS.map((t) => {
            const Icon = t.icon
            const on = tab === t.id || (tab === "start" && t.id === "tonight")
            return (
              <button
                key={t.id}
                onClick={() => go(t.id)}
                aria-current={on ? "page" : undefined}
                className={cn(
                  "flex h-16 min-w-0 flex-col items-center justify-center gap-1 text-[10px] font-medium",
                  on ? "text-primary" : "text-muted-foreground",
                )}
              >
                <Icon className={cn("size-[22px]", on && "stroke-[2.4]")} />
                {t.label}
              </button>
            )
          })}
        </div>
      </nav>
      <Toaster />
    </div>
  )
}

function LiveDot({ status, season }: { status: Status; season?: string }) {
  const label =
    status === "live" ? (season ? `Live · ${season}` : "Live") : status === "connecting" ? "Connecting…" : "Offline"
  return (
    <span
      role="status"
      title={status === "offline" ? "Can't reach the league right now. What you see may be out of date." : undefined}
      className="text-muted-foreground flex shrink-0 items-center gap-1.5 text-xs"
    >
      <span
        className={cn(
          "size-2 rounded-full",
          status === "live" ? "bg-win" : status === "connecting" ? "bg-accent" : "bg-destructive",
        )}
      />
      <span className="sr-only sm:not-sr-only">{label}</span>
    </span>
  )
}
