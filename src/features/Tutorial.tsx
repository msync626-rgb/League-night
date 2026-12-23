import { useState } from "react"
import { ChevronDown, CirclePlay } from "lucide-react"
import { cn } from "@/lib/utils"

/** On the Tonight page: a slim bar that opens the how-to video. Nothing downloads until it's opened. */
export function Tutorial() {
  const [open, setOpen] = useState(false)
  return (
    <section className="bg-card overflow-hidden rounded-2xl border" aria-label="How to use the site">
      <button
        type="button"
        aria-expanded={open}
        aria-controls="tutorial-video"
        onClick={() => setOpen(!open)}
        className="hover:bg-muted/60 focus-visible:bg-muted flex min-h-14 w-full items-center gap-3 px-4 py-2 text-left outline-none"
      >
        <CirclePlay className="text-accent size-6 shrink-0" />
        <span className="min-w-0 flex-1">
          <span className="block leading-tight font-semibold">How to use the site</span>
          <span className="text-muted-foreground block text-xs">Watch the 3-minute tutorial</span>
        </span>
        <ChevronDown className={cn("text-muted-foreground size-4 shrink-0 transition-transform motion-reduce:transition-none", open && "rotate-180")} />
      </button>
      {open && (
        <div id="tutorial-video" className="border-t p-3">
          <video
            className="mx-auto block aspect-[9/16] max-h-[75dvh] max-w-full rounded-xl bg-black"
            src="/tutorial.mp4"
            poster="/tutorial.jpg"
            controls
            playsInline
            preload="metadata"
          />
        </div>
      )}
    </section>
  )
}
