// Cliente do Supabase. Sem as variáveis em .env.local o site roda no modo da fase 1
// (fichas JSON do repositório, sem login).
import { createClient, type SupabaseClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
// Chave pública (publishable/anon): pode ir no bundle; quem protege os dados é a RLS.
const chave = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined

export const supabase: SupabaseClient | null = url && chave ? createClient(url, chave) : null
