import { cn } from "@/lib/utils"

export function EightBall({ className }: { className?: string }) {
  return (
    <span
      aria-hidden
      className={cn("grid size-8 shrink-0 place-items-center rounded-full bg-neutral-950 shadow-inner", className)}
    >
      <span className="grid size-[45%] place-items-center rounded-full bg-white text-[9px] leading-none font-bold text-neutral-950">
        8
      </span>
    </span>
  )
}
