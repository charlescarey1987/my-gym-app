// The real RemoteStore: talks to the Supabase database.

import type { RemoteRow } from './remote.ts'
import type { RemoteStore } from './sync-engine.ts'
import { supabase } from './supabase.ts'

const PAGE = 1000

export const supabaseRemote: RemoteStore = {
  async getUserId() {
    if (!supabase) return null
    const { data } = await supabase.auth.getSession() // read from this device, works offline
    return data.session?.user.id ?? null
  },

  async pull(table, since) {
    if (!supabase) return []
    const rows: RemoteRow[] = []
    for (let from = 0; ; from += PAGE) {
      let query = supabase.from(table).select('*').order('updated_at').order('id').range(from, from + PAGE - 1)
      if (since) query = query.gte('updated_at', since) // >= so rows sharing a timestamp are never missed
      const { data, error } = await query
      if (error) throw new Error(error.message)
      rows.push(...(data as RemoteRow[]))
      if (data.length < PAGE) return rows
    }
  },

  async upsert(table, rows) {
    if (!supabase) return
    const { error } = await supabase.from(table).upsert(rows, { onConflict: 'id' })
    if (error) throw new Error(error.message)
  },
}
