import { useCallback, useEffect, useState, type FormEvent } from "react"
import { Mail, MapPin, MessageSquare, Phone } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { NativeSelect } from "@/components/ui/native-select"
import { getContacts, removeContact, saveContact } from "@/lib/api"
import type { Contact, LeagueData } from "@/lib/types"
import { sortedTeams, teamName } from "@/lib/scoring"

/** Loads the contacts. They change rarely, so they're read when the page opens rather than kept live. */
function useContacts() {
  const [list, setList] = useState<Contact[] | null>(null)
  const load = useCallback(async () => {
    const r = await getContacts()
    setList(r.ok ? (r.data ?? []) : [])
  }, [])
  useEffect(() => {
    load()
  }, [load])
  return { list, load }
}

const digits = (phone: string) => phone.replace(/[^\d+]/g, "")
const pill =
  "hover:border-primary/60 inline-flex min-h-10 items-center justify-center gap-1.5 rounded-lg border px-2.5 text-sm font-medium transition-colors"

function Reach({ name, phone, email, text = true }: { name: string; phone: string; email?: string; text?: boolean }) {
  return (
    <span className="flex flex-wrap gap-1.5">
      {phone && (
        <a className={pill} href={`tel:${digits(phone)}`} aria-label={`Call ${name}, ${phone}`}>
          <Phone className="size-4" /> <span className="num">{phone}</span>
        </a>
      )}
      {phone && text && (
        <a className={pill} href={`sms:${digits(phone)}`} aria-label={`Text ${name}`}>
          <MessageSquare className="size-4" /> Text
        </a>
      )}
      {email && (
        <a className={pill} href={`mailto:${email}`} aria-label={`Email ${name}, ${email}`}>
          <Mail className="size-4" /> Email
        </a>
      )}
    </span>
  )
}

export function Contacts({ d }: { d: LeagueData }) {
  const { list } = useContacts()
  const officers = list?.filter((c) => c.kind === "league") ?? []
  const bars = list?.filter((c) => c.kind === "bar") ?? []
  const captains = list?.filter((c) => c.kind === "captain") ?? []
  const atBar = (bar: string) =>
    captains.filter((c) => (d.teams[c.team_id ?? ""]?.bar ?? "") === bar).sort((a, b) => a.sort - b.sort)
  const known = new Set(bars.map((b) => b.bar))
  const elsewhere = captains.filter((c) => !known.has(d.teams[c.team_id ?? ""]?.bar ?? ""))

  const captain = (c: Contact) => (
    <li key={c.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t px-4 py-3">
      <span className="min-w-0">
        <b className="block leading-tight">{teamName(d, c.team_id ?? "")}</b>
        <span className="text-muted-foreground text-sm">{c.name}, captain</span>
      </span>
      <Reach name={c.name} phone={c.phone} email={c.email} />
    </li>
  )

  return (
    <main className="mx-auto grid max-w-5xl gap-6 px-4 py-6">
      <div>
        <h2 className="font-display text-3xl sm:text-4xl">Contacts</h2>
        <p className="text-muted-foreground mt-1">Who runs the league, where everyone plays, and how to reach each captain.</p>
      </div>

      {!list && <p className="text-muted-foreground">Loading contacts…</p>}
      {list && list.length === 0 && <p className="text-muted-foreground">No contacts yet. Add them in Admin.</p>}

      {officers.length > 0 && (
        <section className="grid gap-2">
          <h3 className="font-display text-xl">League</h3>
          <ul className="bg-card overflow-hidden rounded-2xl border shadow-xs">
            {officers.map((c) => (
              <li key={c.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b px-4 py-3 last:border-0">
                <span className="min-w-0">
                  <b className="block leading-tight">{c.name}</b>
                  <span className="text-muted-foreground text-sm">{c.role}</span>
                </span>
                <Reach name={c.name} phone={c.phone} email={c.email} />
              </li>
            ))}
          </ul>
        </section>
      )}

      {(bars.length > 0 || elsewhere.length > 0) && (
        <section className="grid gap-2">
          <h3 className="font-display text-xl">Bars and captains</h3>
          <div className="grid items-start gap-3 lg:grid-cols-2">
            {bars.map((b) => (
              <div key={b.id} className="bg-card overflow-hidden rounded-2xl border shadow-xs">
                <div className="bg-muted/60 grid gap-2 px-4 py-3">
                  <b className="text-lg leading-tight">{b.name}</b>
                  <span className="flex flex-wrap gap-1.5">
                    {b.address && (
                      <a
                        className={pill}
                        target="_blank"
                        rel="noreferrer"
                        href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${b.name}, ${b.address}`)}`}
                        aria-label={`Map to ${b.name}, ${b.address}`}
                      >
                        <MapPin className="size-4 shrink-0" /> {b.address}
                      </a>
                    )}
                    <Reach name={b.name} phone={b.phone} email={b.email} text={false} />
                  </span>
                </div>
                <ul>{atBar(b.bar).map(captain)}</ul>
              </div>
            ))}
            {elsewhere.length > 0 && <ul className="bg-card overflow-hidden rounded-2xl border shadow-xs">{elsewhere.map(captain)}</ul>}
          </div>
        </section>
      )}
    </main>
  )
}

/* ---------- Editing, on the PIN-locked Admin page ---------- */

const KINDS = { league: "League officer", bar: "Bar", captain: "Team captain" } as const
const blank: Omit<Contact, "id" | "sort"> = { kind: "captain", name: "", role: "", team_id: null, bar: "", address: "", phone: "", email: "" }

export function ContactsAdmin({ d, pin }: { d: LeagueData; pin: string }) {
  const { list, load } = useContacts()
  const [edit, setEdit] = useState<(Omit<Contact, "id" | "sort"> & { id: string | null }) | null>(null)
  const [sure, setSure] = useState(false)
  const [busy, setBusy] = useState(false)
  const open = (c: Contact | null) => {
    setSure(false)
    setEdit(c ? { ...c } : { ...blank, id: null })
  }
  const set = (patch: Partial<Contact>) => setEdit((e) => (e ? { ...e, ...patch } : e))
  const barNames = [...new Set(Object.values(d.teams).map((t) => t.bar).filter(Boolean))].sort()

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!edit) return
    setBusy(true)
    const r = await saveContact(pin, edit)
    setBusy(false)
    if (!r.ok) return
    toast.success(`Saved ${edit.name.trim()}`)
    setEdit(null)
    load()
  }
  const field = (key: "name" | "role" | "address" | "phone" | "email", label: string, type = "text") => (
    <div className="grid gap-1.5">
      <Label htmlFor={`c-${key}`}>{label}</Label>
      <Input id={`c-${key}`} type={type} value={edit?.[key] ?? ""} onChange={(e) => set({ [key]: e.target.value })} />
    </div>
  )

  return (
    <Card>
      <CardHeader>
        <CardTitle>Contacts</CardTitle>
        <CardDescription>What's on the Contacts page. Anyone with the link can see it, phone numbers included. Tap one to change or remove it.</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-4">
        {(Object.keys(KINDS) as Contact["kind"][]).map((k) => {
          const rows = list?.filter((c) => c.kind === k) ?? []
          if (!rows.length) return null
          return (
            <div key={k} className="grid gap-2">
              <b className="text-sm font-semibold">{KINDS[k]}s</b>
              <div className="flex flex-wrap gap-2">
                {rows.map((c) => (
                  <Button key={c.id} variant="secondary" onClick={() => open(c)}>
                    {c.name}
                    {k === "captain" && <span className="text-muted-foreground font-normal">{teamName(d, c.team_id ?? "")}</span>}
                  </Button>
                ))}
              </div>
            </div>
          )
        })}
        <div>
          <Button onClick={() => open(null)}>Add a contact</Button>
        </div>
      </CardContent>

      <Dialog open={!!edit} onOpenChange={(o) => !o && setEdit(null)}>
        {edit && (
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{edit.id ? `Change ${edit.name}` : "Add a contact"}</DialogTitle>
              <DialogDescription>This shows on the Contacts page for everyone.</DialogDescription>
            </DialogHeader>
            <form className="grid gap-3" onSubmit={submit}>
              <div className="grid gap-1.5">
                <Label htmlFor="c-kind">Type</Label>
                <NativeSelect id="c-kind" value={edit.kind} onChange={(e) => set({ kind: e.target.value as Contact["kind"] })}>
                  {Object.entries(KINDS).map(([k, label]) => (
                    <option key={k} value={k}>
                      {label}
                    </option>
                  ))}
                </NativeSelect>
              </div>
              {field("name", "Name")}
              {edit.kind === "league" && field("role", "What they do")}
              {edit.kind === "captain" && (
                <div className="grid gap-1.5">
                  <Label htmlFor="c-team">Team</Label>
                  <NativeSelect id="c-team" value={edit.team_id ?? ""} onChange={(e) => set({ team_id: e.target.value || null })}>
                    <option value="">Pick a team</option>
                    {sortedTeams(d).map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name}
                      </option>
                    ))}
                  </NativeSelect>
                </div>
              )}
              {edit.kind === "bar" && (
                <>
                  <div className="grid gap-1.5">
                    <Label htmlFor="c-bar">Teams whose home bar is</Label>
                    <NativeSelect id="c-bar" value={edit.bar} onChange={(e) => set({ bar: e.target.value })}>
                      <option value="">Pick a home bar</option>
                      {barNames.map((b) => (
                        <option key={b} value={b}>
                          {b}
                        </option>
                      ))}
                    </NativeSelect>
                  </div>
                  {field("address", "Address")}
                </>
              )}
              {field("phone", "Phone", "tel")}
              {edit.kind !== "bar" && field("email", "Email (optional)", "email")}
              <DialogFooter className="flex-row justify-end">
                {edit.id && (
                  <Button
                    type="button"
                    variant={sure ? "destructive" : "outline"}
                    disabled={busy}
                    onClick={async () => {
                      if (!sure) return setSure(true)
                      const r = await removeContact(pin, edit.id!)
                      if (!r.ok) return
                      toast.success(`Removed ${edit.name}`)
                      setEdit(null)
                      load()
                    }}
                  >
                    {sure ? "Yes, remove" : "Remove"}
                  </Button>
                )}
                <Button type="submit" disabled={busy}>
                  {busy ? "Saving…" : "Save"}
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        )}
      </Dialog>
    </Card>
  )
}
