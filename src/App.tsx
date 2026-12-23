import { useEffect, useState, type ComponentType } from "react"
import { CalendarDays, CircleDot, Contact as ContactIcon, ListOrdered, LockKeyhole, Users } from "lucide-react"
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
import { Contacts } from "@/features/Contacts"
import { resetPractice, usePractice } from "@/lib/practice"
import { cn } from "@/lib/utils"

const TABS = [
  { id: "tonight", label: "Tonight", icon: CircleDot },
  { id: "schedule", label: "Schedule", icon: CalendarDays },
  { id: "standings", label: "Standings", icon: ListOrdered },
  { id: "players", label: "Players", icon: Users },
  { id: "contacts", label: "Contacts", icon: ContactIcon },
] as const satisfies readonly { id: string; label: string; icon: ComponentType<{ className?: string }> }[]
/** Pages opened from buttons on the Tonight page rather than the tab bar: starting a night, and the Test Bar's practice match. */
const UNDER_TONIGHT = ["start", "practice", "practice-start"] as const
/** The Standings tab holds three pages, switched with the buttons at the top of each. */
const UNDER_STANDINGS = [
  { id: "standings", label: "Standings" },
  { id: "lcq", label: "LCQ bracket" },
  { id: "dues", label: "Dues" },
] as const
type Tab = (typeof TABS)[number]["id"] | (typeof UNDER_TONIGHT)[number] | (typeof UNDER_STANDINGS)[number]["id"] | "admin"
const inStandings = (t: Tab) => UNDER_STANDINGS.some((p) => p.id === t)
/** Which tab lights up for a page. Admin has its own button in the top bar, so no tab does. */
const tabOf = (t: Tab): Tab => ((UNDER_TONIGHT as readonly string[]).includes(t) ? "tonight" : inStandings(t) ? "standings" : t)

/** What's on screen, kept in the address (like #tonight/<match>) so the phone's back button works. */
type Route = { tab: Tab; match: string | null }

const fromHash = (): Route => {
  const [h, match] = window.location.hash.slice(1).split("/")
  if (h === "start" || h === "practice-start") return { tab: h, match: null }
  if (h === "practice") return { tab: h, match: match || null }
  if (h === "admin" || h === "setup") return { tab: "admin", match: null }
  const tab: Tab = [...TABS, ...UNDER_STANDINGS].find((t) => t.id === h)?.id ?? "tonight"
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
  const back = (to: Tab = "tonight") => {
    if (window.history.state?.inApp) window.history.back()
    else go(to, null, true)
  }
  const practice = usePractice(league)
  // The test match deletes itself once they're done: on Done, on any other page, or the next time the site opens.
  const inPractice = tab === "practice" || tab === "practice-start"
  useEffect(() => {
    if (!inPractice) resetPractice()
  }, [inPractice])

  return (
    <div className="min-h-dvh pb-[calc(4.5rem+env(safe-area-inset-bottom))] md:pb-0">
      <header className="rail-bar bg-rail/95 sticky top-0 z-40 border-b-2 border-black/25 shadow-md shadow-black/30 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-5xl items-center gap-3 px-4">
          <EightBall className="size-7 shrink-0" />
          <span className="min-w-0 text-[13px] leading-tight font-bold tracking-wide sm:truncate sm:text-[17px]">INDEPENDENT BILLIARDS LEAGUE</span>
          <LiveDot status={league.status} season={league.data.league?.season} />
          <nav className="ml-auto hidden gap-1 md:flex" aria-label="Main">
            {TABS.map((t) => (
              <button
                key={t.id}
                onClick={() => go(t.id)}
                aria-current={tabOf(tab) === t.id ? "page" : undefined}
                className={cn(
                  "h-9 rounded-full px-3 text-sm font-medium transition-colors",
                  tabOf(tab) === t.id ? "bg-foreground text-background" : "text-muted-foreground hover:text-foreground",
                )}
              >
                {t.label}
              </button>
            ))}
          </nav>
          <button
            onClick={() => go("admin")}
            aria-current={tab === "admin" ? "page" : undefined}
            className={cn(
              "ml-auto flex h-10 shrink-0 items-center gap-1.5 rounded-full border px-3 text-sm font-medium transition-colors md:ml-0 md:h-9",
              tab === "admin" ? "bg-foreground text-background border-transparent" : "border-foreground/40 hover:bg-foreground/10",
            )}
          >
            <LockKeyhole className="size-4" />
            Admin
          </button>
        </div>
      </header>

      {inStandings(tab) && (
        <nav aria-label="Standings pages" className="mx-auto max-w-5xl px-4 pt-4">
          <div className="bg-card grid grid-cols-3 gap-1 rounded-full border p-1 sm:max-w-md">
            {UNDER_STANDINGS.map((p) => (
              <button
                key={p.id}
                onClick={() => go(p.id)}
                aria-current={tab === p.id ? "page" : undefined}
                className={cn(
                  "h-10 rounded-full px-2 text-sm font-medium transition-colors",
                  tab === p.id ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground",
                )}
              >
                {p.label}
              </button>
            ))}
          </div>
        </nav>
      )}

      {tab === "tonight" && (
        <Tonight
          league={league}
          match={match}
          onMatch={(id) => go("tonight", id, match !== null)}
          onBack={() => back()}
          onAdmin={() => go("admin")}
          onStart={(p) => {
            setPrefill(p)
            go("start")
          }}
          onPractice={() => go("practice")}
        />
      )}
      {inPractice && (
        <PracticeBanner
          onReset={() => {
            resetPractice()
            go("practice", null, true)
          }}
          onDone={() => go("tonight")}
        />
      )}
      {tab === "practice" && (
        <Tonight
          key="practice"
          practice
          league={practice}
          match={match}
          onMatch={(id) => go("practice", id, match !== null)}
          onBack={() => back("practice")}
          onAdmin={() => {}}
          onStart={() => go("practice-start")}
        />
      )}
      {tab === "practice-start" && (
        <StartPage
          league={practice}
          prefill={null}
          practice
          onBack={() => back("practice")}
          onStarted={() => go("practice", null, true)}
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
          onBack={() => back()}
          onStarted={() => {
            setPrefill(null)
            go("tonight", null, true)
          }}
        />
      )}
      {tab === "dues" && <Dues data={league.data} />}
      {tab === "contacts" && <Contacts d={league.data} />}
      {tab === "admin" && <Admin league={league} />}

      {/* Phone tab bar */}
      <nav
        aria-label="Main"
        className="bg-background/90 fixed inset-x-0 bottom-0 z-40 border-t pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden"
      >
        <div className="mx-auto grid max-w-lg grid-cols-5">
          {TABS.map((t) => {
            const Icon = t.icon
            const on = tabOf(tab) === t.id
            return (
              <button
                key={t.id}
                onClick={() => go(t.id)}
                aria-current={on ? "page" : undefined}
                className={cn(
                  "flex h-16 min-w-0 flex-col items-center justify-center gap-1 text-[11px] font-medium",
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

/** Stays on top of the Test Bar so nobody mistakes it for a real match. */
function PracticeBanner({ onReset, onDone }: { onReset: () => void; onDone: () => void }) {
  return (
    <div className="bg-accent text-accent-foreground">
      <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2">
        <p className="min-w-0 flex-1 basis-full text-sm sm:basis-52">
          <b>Test Bar.</b> This is a practice match on your phone only. Nothing here counts.
        </p>
        <button className="min-h-9 text-sm font-semibold underline underline-offset-4" onClick={onReset}>
          Start over
        </button>
        <button className="min-h-9 text-sm font-semibold underline underline-offset-4" onClick={onDone}>
          Done, delete it
        </button>
      </div>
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
      <span className="sr-only sm:not-sr-only md:sr-only">{label}</span>
    </span>
  )
}
