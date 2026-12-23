import { useCallback, useEffect, useState, type FormEvent } from "react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { getSuggestions, readSuggestion, removeSuggestion, sendSuggestion } from "@/lib/api"
import type { Suggestion } from "@/lib/types"
import { cn } from "@/lib/utils"

/** On the Tonight page: anyone can leave a comment. Only the league's admin sees it. */
export function SuggestionBox() {
  const [message, setMessage] = useState("")
  const [name, setName] = useState("")
  const [busy, setBusy] = useState(false)

  async function send(e: FormEvent) {
    e.preventDefault()
    if (!message.trim()) return void toast.error("Write something first.")
    setBusy(true)
    const r = await sendSuggestion(name, message)
    setBusy(false)
    if (!r.ok) return
    setMessage("")
    toast.success("Sent. Thanks!")
  }

  return (
    <section className="bg-card grid gap-3 rounded-2xl border p-4" aria-label="Comments and suggestions">
      <div>
        <h3 className="font-semibold">Comments and suggestions</h3>
        <p className="text-muted-foreground text-sm">Got an idea or a problem? Only the league's admins can read these.</p>
      </div>
      <form className="grid gap-2" onSubmit={send}>
        <textarea
          aria-label="Your comment or suggestion"
          placeholder="What's on your mind?"
          rows={3}
          maxLength={2000}
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          className="border-input bg-background placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-ring/50 w-full rounded-md border px-3 py-2 text-base outline-none focus-visible:ring-[3px]"
        />
        <div className="flex gap-2">
          <Input aria-label="Your name (optional)" placeholder="Your name (optional)" maxLength={80} value={name} onChange={(e) => setName(e.target.value)} />
          <Button type="submit" disabled={busy}>
            {busy ? "Sending…" : "Send"}
          </Button>
        </div>
      </form>
    </section>
  )
}

const when = (iso: string) => new Date(iso).toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })

/** On the PIN-locked Admin page: everything people have sent. */
export function SuggestionsAdmin({ pin }: { pin: string }) {
  const [list, setList] = useState<Suggestion[] | null>(null)
  const [sure, setSure] = useState<string | null>(null)
  const load = useCallback(async () => {
    const r = await getSuggestions(pin)
    setList(r.ok ? (r.data ?? []) : [])
  }, [pin])
  useEffect(() => {
    load()
  }, [load])
  const fresh = list?.filter((s) => !s.read).length ?? 0

  return (
    <Card>
      <CardHeader>
        <CardTitle>
          Comments and suggestions{" "}
          {fresh > 0 && <span className="bg-accent text-accent-foreground ml-1 rounded-full px-2 py-0.5 text-xs">{fresh} new</span>}
        </CardTitle>
        <CardDescription>Sent from the box on the Tonight page. Only people with the PIN can read these.</CardDescription>
      </CardHeader>
      <CardContent>
        {!list ? (
          <p className="text-muted-foreground text-sm">Loading…</p>
        ) : list.length === 0 ? (
          <p className="text-muted-foreground text-sm">Nothing yet.</p>
        ) : (
          <ul className="divide-y rounded-xl border">
            {list.map((s) => (
              <li key={s.id} className={cn("grid gap-2 px-3 py-3", s.read && "text-muted-foreground")}>
                <p className="text-sm break-words whitespace-pre-wrap">{s.message}</p>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-muted-foreground text-xs">
                    {s.name || "No name"} · {when(s.created_at)}
                  </span>
                  <span className="flex gap-1.5">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={async () => {
                        const r = await readSuggestion(pin, s.id, !s.read)
                        if (r.ok) load()
                      }}
                    >
                      {s.read ? "Mark new" : "Mark read"}
                    </Button>
                    <Button
                      size="sm"
                      variant={sure === s.id ? "destructive" : "ghost"}
                      onClick={async () => {
                        if (sure !== s.id) return setSure(s.id)
                        const r = await removeSuggestion(pin, s.id)
                        if (r.ok) load()
                      }}
                    >
                      {sure === s.id ? "Yes, delete" : "Delete"}
                    </Button>
                  </span>
                </div>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  )
}
