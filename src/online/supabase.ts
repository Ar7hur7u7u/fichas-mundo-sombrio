// Cliente do Supabase. Sem as variáveis em .env.local o site roda no modo da fase 1
// (fichas JSON do repositório, sem login).
import { createClient, type SupabaseClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
// Chave pública (publishable/anon): pode ir no bundle; quem protege os dados é a RLS.
const chave = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined

export const supabase: SupabaseClient | null = url && chave ? createClient(url, chave) : null

/**
 * Link mágico: o template do e-mail manda `?token_hash=...&type=email` (ver docs/supabase.md).
 * Usamos token_hash, e não o link padrão, porque o site roteia por `#/...` e porque assim o
 * link funciona mesmo aberto noutro navegador (ex.: app de e-mail do celular).
 * Devolve uma mensagem de erro para a tela, ou null.
 */
export async function consumirLinkMagico(): Promise<string | null> {
  if (!supabase) return null
  const params = new URLSearchParams(location.search)
  const tokenHash = params.get('token_hash')
  const erroUrl = params.get('error_description')
  if (!tokenHash && !erroUrl) return null

  // Tira o token do endereço antes de qualquer coisa (não fica no histórico nem em print).
  history.replaceState(null, '', location.pathname + location.hash)
  if (erroUrl) return erroUrl

  const { error } = await supabase.auth.verifyOtp({ token_hash: tokenHash!, type: 'email' })
  if (!error) return null
  return /expired|invalid/i.test(error.message)
    ? 'Este link expirou ou já foi usado. Peça um novo abaixo.'
    : error.message
}
