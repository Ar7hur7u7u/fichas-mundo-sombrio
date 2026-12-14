// Sessão do Supabase + perfil do usuário logado (papel e admin).
import type { Session } from '@supabase/supabase-js'
import { useEffect, useState } from 'react'
import { consumirLinkMagico, supabase } from './supabase.ts'

export type Perfil = { id: string; email: string; papel: 'jogador' | 'mestre'; admin: boolean }

export type EstadoSessao =
  | { tipo: 'carregando' }
  | { tipo: 'deslogado'; erroLink: string | null }
  | { tipo: 'logado'; sessao: Session; perfil: Perfil }
  | { tipo: 'erro'; mensagem: string }

export function useSessao(): EstadoSessao {
  const [sessao, setSessao] = useState<Session | null | undefined>(undefined)
  const [erroLink, setErroLink] = useState<string | null>(null)
  const [perfil, setPerfil] = useState<{ de: string; r: Perfil | { erro: string } } | null>(null)

  useEffect(() => {
    if (!supabase) return
    const cliente = supabase
    let ativo = true
    // Primeiro troca o token do link mágico (se houver) por sessão; depois lê a sessão.
    consumirLinkMagico()
      .then((erro) => {
        if (ativo) setErroLink(erro)
        return cliente.auth.getSession()
      })
      .then(({ data }) => ativo && setSessao(data.session))
    const { data } = cliente.auth.onAuthStateChange((_evento, s) => setSessao(s))
    return () => {
      ativo = false
      data.subscription.unsubscribe()
    }
  }, [])

  const id = sessao?.user.id
  useEffect(() => {
    if (!supabase || !id) return
    let ativo = true
    supabase
      .from('perfis')
      .select('id, email, papel, admin')
      .eq('id', id)
      .single()
      .then(({ data, error }) => {
        if (ativo) setPerfil({ de: id, r: error ? { erro: error.message } : (data as Perfil) })
      })
    return () => {
      ativo = false
    }
  }, [id])

  if (sessao === undefined) return { tipo: 'carregando' }
  if (sessao === null) return { tipo: 'deslogado', erroLink }
  if (perfil === null || perfil.de !== id) return { tipo: 'carregando' }
  if ('erro' in perfil.r) return { tipo: 'erro', mensagem: perfil.r.erro }
  return { tipo: 'logado', sessao, perfil: perfil.r }
}
