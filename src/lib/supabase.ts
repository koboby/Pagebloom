import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY

// The public anon key is safe for browser use only when Row Level Security is
// enabled and policies restrict reads to published content. Never use a
// service-role key in this client.
export const supabase = url && anonKey ? createClient(url, anonKey) : null
