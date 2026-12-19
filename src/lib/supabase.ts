import { createClient } from "@supabase/supabase-js"

// The league's Supabase project. The publishable key is made to be public: the database's
// access rules decide what it can do. Environment variables, if set, take priority.
const url = (import.meta.env.VITE_SUPABASE_URL as string | undefined) || "https://eevedxvmcuawvvlkwiyn.supabase.co"
const key =
  (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined) || "sb_publishable_hLvd-lw6tQkw4g_LOr4Lvg_wHSXZUkI"

export const configured = Boolean(url && key)

export const supabase = configured ? createClient(url, key) : null
