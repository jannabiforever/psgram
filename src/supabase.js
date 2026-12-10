import { createClient } from '@supabase/supabase-js'

// Publishable (client-safe) key. Data is protected by Row Level Security.
const url = import.meta.env.VITE_SUPABASE_URL || 'https://ijqzzkqwmhmzcjjnqeyf.supabase.co'
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || 'sb_publishable_0QfGRkZdAAaBEtM0v0jtig_2fGrE7dd'

export const supabase = createClient(url, key)

export const imageUrl = (path) =>
  path ? supabase.storage.from('post-images').getPublicUrl(path).data.publicUrl : null
