import { useSyncExternalStore } from "react"

/**
 * Putting the site on a phone's home screen, where it opens full screen like an app.
 * Android's Chrome hands over a prompt we can open from a button. On an iPhone, people add it themselves from the Share menu.
 */
interface InstallPrompt extends Event {
  prompt: () => Promise<unknown>
}
let offer: InstallPrompt | null = null
const listeners = new Set<() => void>()
const tell = () => listeners.forEach((f) => f())

window.addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault()
  offer = e as InstallPrompt
  tell()
})
window.addEventListener("appinstalled", () => {
  offer = null
  tell()
})

/** The browser's own install prompt, when it has one to offer. */
export const useInstallPrompt = () =>
  useSyncExternalStore(
    (f) => {
      listeners.add(f)
      return () => {
        listeners.delete(f)
      }
    },
    () => offer,
  )

/** Already opened from the home screen icon. */
export const isInstalled = () =>
  window.matchMedia("(display-mode: standalone)").matches || (navigator as unknown as { standalone?: boolean }).standalone === true

/** iPads call themselves Macs, so check for a touch screen too. */
export const isApplePhone = () =>
  /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1)
export const isAndroid = () => /Android/.test(navigator.userAgent)

/**
 * There's no refresh button in the home screen app, so when it's opened again after a while, check for a newer version of
 * the site and load it. Never while a window is open, so nobody loses what they were entering.
 */
export function keepUpToDate() {
  const mine = document.querySelector<HTMLScriptElement>('script[type="module"][src]')?.getAttribute("src")
  if (!mine || !import.meta.env.PROD) return
  let left = Date.now()
  document.addEventListener("visibilitychange", async () => {
    if (document.visibilityState === "hidden") {
      left = Date.now()
      return
    }
    if (Date.now() - left < 60_000 || document.querySelector('[role="dialog"]')) return
    try {
      const r = await fetch("/", { cache: "no-store" })
      const html = await r.text()
      const latest = /<script[^>]+type="module"[^>]+src="([^"]+)"/.exec(html)?.[1]
      if (r.ok && latest && latest !== mine && !document.querySelector('[role="dialog"]')) window.location.reload()
    } catch {
      /* offline: keep what's on screen */
    }
  })
}
