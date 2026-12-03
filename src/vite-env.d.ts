/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Supabase project URL for the shared leaderboard, e.g. https://abcd.supabase.co. */
  readonly VITE_SUPABASE_URL?: string
  /** Supabase publishable (anon) key. Public by design; the table's RLS allows only select + insert. */
  readonly VITE_SUPABASE_KEY?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
