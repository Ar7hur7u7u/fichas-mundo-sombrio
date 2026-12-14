// Cliente do Supabase. Sem as variáveis em .env.local o site roda no modo da fase 1
// (fichas JSON do repositório, sem login).
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { ehHashDeLogin } from '../lib/rota'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
// Chave pública (publishable/anon): pode ir no bundle; quem protege os dados é a RLS.
const chave = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined

export const supabase: SupabaseClient | null = url && chave ? createClient(url, chave) : null

/**
 * Link mágico. Aceita os dois formatos:
 * - `?token_hash=...&type=email` (template personalizado, ver docs/supabase.md): funciona mesmo
 *   aberto noutro navegador (ex.: app de e-mail do celular). Só dá para editar o template com SMTP próprio.
 * - `#access_token=...` (template padrão do Supabase): o próprio cliente lê o hash ao iniciar;
 *   aqui só esperamos ele terminar e limpamos o endereço.
 * Devolve uma mensagem de erro para a tela, ou null.
 */
export async function consumirLinkMagico(): Promise<string | null> {
  if (!supabase) return null
  const params = new URLSearchParams(location.search)
  const hash = new URLSearchParams(location.hash.replace(/^#\/?/, ''))
  const tokenHash = params.get('token_hash')
  const erroUrl = params.get('error_description') ?? hash.get('error_description')
  const linkPadrao = ehHashDeLogin(location.hash)
  if (!tokenHash && !erroUrl && !linkPadrao) return null

  if (linkPadrao && !erroUrl) {
    // Espera o cliente ler o #access_token; depois tira o token do endereço.
    const { error } = await supabase.auth.getSession()
    if (ehHashDeLogin(location.hash)) history.replaceState(null, '', location.pathname + location.search)
    return error ? traduzirErroDoLink(error.message) : null
  }

  // Tira o token do endereço antes de qualquer coisa (não fica no histórico nem em print).
  const hashLimpo = ehHashDeLogin(location.hash) ? '' : location.hash
  history.replaceState(null, '', location.pathname + hashLimpo)
  if (erroUrl) return traduzirErroDoLink(erroUrl)

  const { error } = await supabase.auth.verifyOtp({ token_hash: tokenHash!, type: 'email' })
  return error ? traduzirErroDoLink(error.message) : null
}

function traduzirErroDoLink(mensagem: string): string {
  return /expired|invalid/i.test(mensagem)
    ? 'Este link expirou ou já foi usado. Peça um novo abaixo.'
    : mensagem
}
