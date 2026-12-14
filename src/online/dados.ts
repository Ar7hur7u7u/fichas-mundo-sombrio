// Leitura das fichas no Supabase. A RLS já só devolve o que o usuário pode ver.
import type { Ficha } from '../../data/schema.ts'
import { juntar } from './montarFicha.ts'
import { supabase } from './supabase.ts'

export type FichaCarregada = { id: string; dono: string; oculta: boolean; arquivada: boolean; ficha: Ficha }

export async function carregarFicha(slug: string): Promise<FichaCarregada> {
  const { data, error } = await supabase!.from('fichas').select('id, dono, oculta, arquivada, dados').eq('slug', slug).maybeSingle()
  if (error) throw new Error(error.message)
  if (!data) throw new Error(`Personagem "${slug}" não encontrado.`)
  const priv = await supabase!.from('fichas_privado').select('dados').eq('ficha_id', data.id)
  if (priv.error) throw new Error(priv.error.message)
  try {
    return { id: data.id, dono: data.dono, oculta: data.oculta, arquivada: data.arquivada, ficha: juntar(data.dados, priv.data) }
  } catch (x) {
    throw new Error(`Ficha em formato inválido: ${(x as Error).message}`)
  }
}

export type LinhaHistorico = {
  id: number
  visibilidade: string
  campo: string
  antes: unknown
  depois: unknown
  autor_papel: string
  em: string
}

export async function carregarHistorico(fichaId: string): Promise<LinhaHistorico[]> {
  const { data, error } = await supabase!
    .from('historico_fichas')
    .select('id, visibilidade, campo, antes, depois, autor_papel, em')
    .eq('ficha_id', fichaId)
    .order('id', { ascending: false })
    .limit(100)
  if (error) throw new Error(error.message)
  return data as LinhaHistorico[]
}
