import { EightBall } from "@/components/EightBall"

export function NotConfigured() {
  return (
    <main className="mx-auto grid max-w-xl gap-4 px-5 py-16">
      <h1 className="font-display flex items-center gap-3 text-4xl">
        <EightBall /> League Night
      </h1>
      <p>The app isn't connected to a database yet.</p>
      <p className="text-muted-foreground">
        Add two settings, <code className="font-semibold">VITE_SUPABASE_URL</code> and{" "}
        <code className="font-semibold">VITE_SUPABASE_ANON_KEY</code>, from your Supabase project. On Vercel they go in
        Project Settings, Environment Variables. Then redeploy. The README has every step.
      </p>
    </main>
  )
}
