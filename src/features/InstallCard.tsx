import { useState } from "react"
import { X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { isAndroid, isApplePhone, isInstalled, useInstallPrompt } from "@/lib/install"

const KEY = "league-night-install-hidden"

/** Shows how to put the league on this phone's home screen. Gone once it's there, or once they close it. */
export function InstallCard() {
  const offer = useInstallPrompt()
  const [hidden, setHidden] = useState(() => {
    try {
      return localStorage.getItem(KEY) === "1"
    } catch {
      return false
    }
  })
  const apple = isApplePhone()
  if (hidden || isInstalled() || (!offer && !apple && !isAndroid())) return null

  return (
    <section className="bg-card flex items-start gap-3 rounded-2xl border p-4" aria-label="Add to home screen">
      <img src="/icon-192.png?v=2" alt="" width={48} height={48} className="size-12 shrink-0 rounded-xl" />
      <div className="grid min-w-0 flex-1 gap-2">
        <div>
          <h3 className="font-semibold">Put IBL on your home screen</h3>
          <p className="text-muted-foreground text-sm">
            {offer ? (
              "Open the league with one tap, full screen like an app."
            ) : apple ? (
              <>
                Tap your browser's <b className="text-foreground">Share</b> button (it may be under the three dots), then{" "}
                <b className="text-foreground">Add to Home Screen</b>.
              </>
            ) : (
              <>
                Open your browser's menu, then tap <b className="text-foreground">Add to Home screen</b> or{" "}
                <b className="text-foreground">Install</b>.
              </>
            )}
          </p>
        </div>
        {offer && (
          <Button size="sm" className="justify-self-start" onClick={() => offer.prompt()}>
            Add it
          </Button>
        )}
      </div>
      <Button
        variant="ghost"
        size="icon"
        className="-mt-2 -mr-2 shrink-0"
        aria-label="Hide this"
        onClick={() => {
          setHidden(true)
          try {
            localStorage.setItem(KEY, "1")
          } catch {
            /* hidden until the page is closed */
          }
        }}
      >
        <X />
      </Button>
    </section>
  )
}
