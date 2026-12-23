import { useMemo, useState, type ReactNode } from "react"
import { Check } from "lucide-react"
import { NativeSelect } from "@/components/ui/native-select"
import type { LeagueData, Side } from "@/lib/types"
import { fmtDate, teamName } from "@/lib/scoring"
import { FEE, SEASON_FEE, duesNights, money, nightDues, seasonDues, teamSeasonFees, type Balance } from "@/lib/dues"
import { setPaid, setTeamSeasonFee } from "@/lib/api"
import { cn } from "@/lib/utils"

/**
 * Dues for each night and the season. On the Dues tab it's read-only. On the Admin page (with the PIN) payments can be
 * marked paid.
 */
export function Dues({ data: d, pin }: { data: LeagueData; pin?: string }) {
  const editable = !!pin
  const nights = useMemo(() => duesNights(d), [d])
  const [picked, setPicked] = useState<string | null>(null)
  const night = (picked && d.nights[picked]) || nights.find((n) => n.status !== "final") || nights[0]
  const season = useMemo(() => seasonDues(d), [d])

  const fees = useMemo(() => teamSeasonFees(d), [d])
  const totalDue = season.teams.reduce((t, b) => t + b.due, 0)

  return (
    <Wrap editable={editable}>
      <div>
        {editable ? (
          <h3 className="font-display text-2xl">Dues payments</h3>
        ) : (
          <h2 className="font-display text-3xl sm:text-4xl">Dues</h2>
        )}
        <p className="text-muted-foreground mt-1">
          {editable
            ? `${money(FEE)} a game. A full night is ${money(FEE * 5)} a player and ${money(FEE * 20)} a team.`
            : `Team dues to the league: ${money(FEE)} a game, ${money(FEE * 20)} for a full night.`}
          {season.season ? ` Totals are for ${season.season}.` : ""}
          {editable ? " Tap a button to mark it paid or not paid." : " Each player's season dues show on the Players page."}
        </p>
      </div>

      {/* ---------- One night ---------- */}
      {night ? (
        <section className="grid gap-3">
          <NativeSelect aria-label="Pick a night" value={night.id} onChange={(e) => setPicked(e.target.value)}>
            {nights.map((n) => (
              <option key={n.id} value={n.id}>
                {fmtDate(n.date)} · {teamName(d, n.away_id)} @ {teamName(d, n.home_id)}
              </option>
            ))}
          </NativeSelect>
          <div className="grid gap-3 md:grid-cols-2">
            {(["home", "away"] as Side[]).map((side) => {
              const nd = nightDues(d, night.id, side)
              return (
                <div key={side} className="bg-card overflow-hidden rounded-2xl border shadow-xs">
                  <div className="flex items-baseline justify-between gap-2 border-b px-3 py-2.5">
                    <h3 className="font-semibold">{nd.teamName}</h3>
                    {editable && (
                      <span className="text-muted-foreground text-sm">
                        {money(nd.collected)} of {money(nd.total)} collected
                      </span>
                    )}
                  </div>
                  {!editable ? null : nd.players.length === 0 ? (
                    <p className="text-muted-foreground px-3 py-3 text-sm">No games scored yet.</p>
                  ) : (
                    <ul className="divide-y">
                      {nd.players.map((p) => (
                        <li key={p.id} className="flex items-center gap-3 px-3 py-2">
                          <span className="min-w-0 flex-1 truncate font-medium">{p.name}</span>
                          <span className="text-muted-foreground num text-sm">
                            {p.games} {p.games === 1 ? "game" : "games"}
                          </span>
                          <span className="num w-12 text-right font-semibold">{money(p.owed)}</span>
                          <PaidButton
                            paid={p.paid}
                            editable={editable}
                            label={`${p.name} paid`}
                            onToggle={() => setPaid(pin!, night.id, "player", p.id, p.owed, !p.paid)}
                          />
                        </li>
                      ))}
                    </ul>
                  )}
                  <div className="bg-muted/60 flex items-center gap-3 border-t px-3 py-2.5">
                    <span className="min-w-0 flex-1 text-sm font-semibold">Team dues to the league</span>
                    <span className="num font-bold">{money(nd.total)}</span>
                    <PaidButton
                      paid={nd.teamPaid}
                      editable={editable && !!nd.teamId && nd.total > 0}
                      label={`${nd.teamName} paid the league`}
                      onToggle={() => setPaid(pin!, night.id, "team", nd.teamId, nd.total, !nd.teamPaid)}
                    />
                  </div>
                </div>
              )
            })}
          </div>
        </section>
      ) : (
        <p className="text-muted-foreground">Nothing owed right now. Dues show up once the next match is scored.</p>
      )}

      {/* ---------- Season: teams ---------- */}
      {night && (
      <section className="grid gap-2">
        <h3 className="font-display text-xl">Teams</h3>
        <BalanceTable rows={season.teams} empty="No team dues yet." />
        {totalDue > 0 && <p className="text-muted-foreground text-sm">Teams still owe the league {money(totalDue)} in all.</p>}
      </section>
      )}


      {/* ---------- Season fee, one line per team (Admin only) ---------- */}
      {editable && fees.length > 0 && (
        <section className="grid gap-2">
          <h3 className="font-display text-xl">Season fee</h3>
          <p className="text-muted-foreground text-sm">
            {money(SEASON_FEE)} a player, paid by the whole team. {fees.filter((f) => f.paid).length} of {fees.length} teams paid
            {season.season ? ` for ${season.season}` : ""}.
          </p>
          <ul className="bg-card divide-y overflow-hidden rounded-2xl border shadow-xs">
            {fees.map((f) => (
              <li key={f.id} className="flex items-center gap-3 px-3 py-2">
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{f.name}</span>
                  <span className="text-muted-foreground block text-xs">
                    {f.players} players{f.got > 0 && !f.paid ? `, ${money(f.got)} paid so far` : ""}
                  </span>
                </span>
                <span className="num w-12 text-right font-semibold">{money(f.owed)}</span>
                <PaidButton
                  paid={f.paid}
                  editable
                  label={`${f.name} season fee paid`}
                  onToggle={() => setTeamSeasonFee(pin!, season.season, f.id, f.owed, !f.paid)}
                />
              </li>
            ))}
          </ul>
        </section>
      )}
    </Wrap>
  )
}

function Wrap({ editable, children }: { editable: boolean; children: ReactNode }) {
  return editable ? (
    <section className="grid gap-4 pt-2">{children}</section>
  ) : (
    <main className="mx-auto grid max-w-5xl gap-4 px-4 py-6">{children}</main>
  )
}

function PaidButton({ paid, editable, label, onToggle }: { paid: boolean; editable: boolean; label: string; onToggle: () => void }) {
  // Read-only: just show the status.
  if (!editable)
    return (
      <span
        className={cn(
          "flex h-9 min-w-[5.5rem] items-center justify-center gap-1 rounded-lg px-2.5 text-sm font-semibold",
          paid ? "bg-win/15 text-win" : "text-muted-foreground",
        )}
      >
        {paid ? (
          <>
            <Check className="size-4" /> Paid
          </>
        ) : (
          "Not paid"
        )}
      </span>
    )
  return (
    <button
      aria-pressed={paid}
      aria-label={label}
      onClick={onToggle}
      className={cn(
        "hover:bg-muted flex h-9 min-w-[5.5rem] items-center justify-center gap-1 rounded-lg border px-2.5 text-sm font-semibold",
        paid ? "border-win bg-win/15 text-win" : "bg-background text-muted-foreground",
      )}
    >
      {paid ? (
        <>
          <Check className="size-4" /> Paid
        </>
      ) : (
        "Not paid"
      )}
    </button>
  )
}

function BalanceTable({ rows, empty }: { rows: Balance[]; empty: string }) {
  if (!rows.length) return <p className="text-muted-foreground text-sm">{empty}</p>
  return (
    <div className="bg-card overflow-x-auto rounded-2xl border shadow-xs">
      <table className="num w-full text-sm">
        <thead>
          <tr className="text-muted-foreground border-b text-xs">
            <th className="px-3 py-2 text-left font-medium">Name</th>
            <th className="px-2 py-2 text-right font-medium">Owed</th>
            <th className="px-2 py-2 text-right font-medium">Paid</th>
            <th className="px-3 py-2 text-right font-medium">Still owes</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id} className="border-b last:border-0">
              <td className="px-3 py-2">
                <span className="font-medium">{r.name}</span>
              </td>
              <td className="px-2 py-2 text-right">{money(r.owed)}</td>
              <td className="text-win px-2 py-2 text-right">{money(r.paid)}</td>
              <td className={cn("px-3 py-2 text-right font-semibold", r.due > 0 ? "text-loss" : "text-muted-foreground")}>
                {r.due > 0 ? money(r.due) : "Paid up"}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
