// The one place that creates the connection to the online database.
// If the two settings are missing (e.g. a build made without them), the app
// simply keeps working on this device only, as before.

import { createClient, type SupabaseClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

// null when online sync isn't configured.
export const supabase: SupabaseClient | null =
  url && anonKey ? createClient(url, anonKey) : null

export const syncConfigured = supabase !== null
