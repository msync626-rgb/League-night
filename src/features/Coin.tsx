import { useEffect, useRef, useState, type CSSProperties } from "react"
import { cn } from "@/lib/utils"

type Face = "heads" | "tails"

/**
 * A coin that tosses and spins, then lands on `result`.
 * It plays when `result` goes from nothing to heads or tails while on screen, so every phone sees the flip.
 */
export function Coin({
  result,
  onPlaying,
  className,
}: {
  result: Face | null | undefined
  onPlaying?: (playing: boolean) => void
  className?: string
}) {
  const [playing, setPlaying] = useState(false)
  const prev = useRef(result)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  useEffect(() => () => clearTimeout(timer.current), [])

  useEffect(() => {
    if (!prev.current && result) {
      prev.current = result
      setPlaying(true)
      onPlaying?.(true)
      clearTimeout(timer.current)
      timer.current = setTimeout(() => {
        setPlaying(false)
        onPlaying?.(false)
      }, 2000)
      return
    }
    prev.current = result
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [result])

  // Spin a whole number of turns, then half a turn more for tails.
  const end = result === "tails" ? "1980deg" : "1800deg"

  return (
    <div className={cn("coin-stage grid place-items-center", className)}>
      <div className={cn(playing && "coin-toss")}>
        <div
          className={cn("coin size-24", playing && "coin-spin")}
          style={
            {
              "--coin-end": end,
              transform: playing ? undefined : result === "tails" ? "rotateY(180deg)" : "rotateY(0deg)",
            } as CSSProperties
          }
          aria-label={result && !playing ? `The coin landed on ${result}` : "Coin"}
          role="img"
        >
          <div className="coin-face">
            <span className="text-center leading-none">
              <span className="block text-2xl font-black">H</span>
              <span className="block text-[10px] font-bold tracking-widest">HEADS</span>
            </span>
          </div>
          <div className="coin-face coin-tails">
            <span className="text-center leading-none">
              <span className="block text-2xl font-black">T</span>
              <span className="block text-[10px] font-bold tracking-widest">TAILS</span>
            </span>
          </div>
        </div>
      </div>
    </div>
  )
}
