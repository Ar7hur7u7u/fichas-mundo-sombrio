// Sessão do Supabase + perfil. No modo suporte do host, `perfil` é o do usuário visto
// (o banco devolve os dados dele) e `real` é quem está logado de verdade.
import type { Session } from '@supabase/supabase-js'
import { useEffect, useState } from 'react'
import { consumirLinkMagico, supabase } from './supabase.ts'

export type Perfil = { id: string; email: string; papel: 'jogador' | 'mestre'; admin: boolean }
export type Suporte = { permite_edicao: boolean; inicio: string }
type Atual = { perfil: Perfil; real: Perfil; suporte: Suporte | null }

export type EstadoSessao =
  | { tipo: 'carregando' }
  | { tipo: 'deslogado'; erroLink: string | null }
  | { tipo: 'logado'; sessao: Session; perfil: Perfil; real: Perfil; suporte: Suporte | null; recarregar: () => void }
  | { tipo: 'erro'; mensagem: string }

export function useSessao(): EstadoSessao {
  const [sessao, setSessao] = useState<Session | null | undefined>(undefined)
  const [erroLink, setErroLink] = useState<string | null>(null)
  const [perfil, setPerfil] = useState<{ de: string; r: Atual | { erro: string } } | null>(null)
  const [versao, setVersao] = useState(0)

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
    supabase.rpc('sessao_atual').then(({ data, error }) => {
      if (!ativo) return
      if (error || !data?.perfil) setPerfil({ de: id, r: { erro: error?.message ?? 'perfil não encontrado' } })
      else setPerfil({ de: id, r: data as Atual })
    })
    return () => {
      ativo = false
    }
  }, [id, versao])

  if (sessao === undefined) return { tipo: 'carregando' }
  if (sessao === null) return { tipo: 'deslogado', erroLink }
  if (perfil === null || perfil.de !== id) return { tipo: 'carregando' }
  if ('erro' in perfil.r) return { tipo: 'erro', mensagem: perfil.r.erro }
  return { tipo: 'logado', sessao, ...perfil.r, recarregar: () => setVersao((v) => v + 1) }
}
