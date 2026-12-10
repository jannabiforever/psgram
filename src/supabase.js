import { createClient } from '@supabase/supabase-js'

// Publishable (client-safe) key. Data is protected by Row Level Security.
const url = import.meta.env.VITE_SUPABASE_URL || 'https://zlrkdvczekvxnrkfuqcr.supabase.co'
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || 'sb_publishable_nsyHNzJdwwi1u3HNcJTyTw_XwmyNql1'

export const supabase = createClient(url, key)

export const imageUrl = (path) =>
  path ? supabase.storage.from('post-images').getPublicUrl(path).data.publicUrl : null
