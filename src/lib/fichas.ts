// Carrega as fichas e valida com o mesmo schema do `npm run validar`.
//
// - data/personagens/*.json: só conteúdo "publico", versionado, entra no build.
// - data/privado/<slug>.json: sobreposição com blocos "jogador"/"mestre" de uma ficha pública.
//   Fora do git; carregada e mesclada SÓ no `npm run dev`. O plugin `bloquearPrivado`
//   (vite.config.ts) derruba o build se algo dali vazar para o bundle.
import { z } from 'zod'
import { FichaSchema, SobreposicaoSchema, type Ficha, type Sobreposicao } from '../../data/schema.ts'
import { filtrarFicha, type Leitor } from '../visibilidade.ts'
import { mesclar } from './sobreposicao.ts'

export type ResultadoFicha =
  | { ok: true; ficha: Ficha; comPrivado: boolean }
  | { ok: false; arquivo: string; erro: string }

const nomeArquivo = (caminho: string) => caminho.split('/').pop() ?? caminho

const publicas = import.meta.glob<unknown>('../../data/personagens/*.json', {
  eager: true,
  import: 'default',
})

// Glob preguiçoso (não-eager) dentro de `if (DEV)`: em produção o ramo é removido
// e os arquivos de data/privado/ nunca viram chunk.
const sobreposicoes = new Map<string, Sobreposicao>()
const errosPrivados: ResultadoFicha[] = []
if (import.meta.env.DEV) {
  const modulos = import.meta.glob<unknown>('../../data/privado/*.json', { import: 'default' })
  for (const [caminho, carregar] of Object.entries(modulos)) {
    const r = SobreposicaoSchema.safeParse(await carregar())
    if (r.success) sobreposicoes.set(r.data.slug, r.data)
    else errosPrivados.push({ ok: false, arquivo: `privado/${nomeArquivo(caminho)}`, erro: z.prettifyError(r.error) })
  }
}

/**
 * Quem está lendo. Fase 1, sem login: no build publicado todo mundo é "publico";
 * no `npm run dev` local é a mestra (vê tudo, inclusive data/privado/).
 */
export const leitor: Leitor = import.meta.env.DEV ? { papel: 'mestre' } : { papel: 'publico' }

export const resultados: ResultadoFicha[] = [
  ...Object.entries(publicas).map(([caminho, dados]): ResultadoFicha => {
    const r = FichaSchema.safeParse(dados)
    if (!r.success) return { ok: false, arquivo: nomeArquivo(caminho), erro: z.prettifyError(r.error) }
    const extra = sobreposicoes.get(r.data.slug)
    return { ok: true, ficha: extra ? mesclar(r.data, extra) : r.data, comPrivado: !!extra }
  }),
  ...errosPrivados,
]
  .flatMap((r): ResultadoFicha[] => {
    if (!r.ok) return [r]
    const visivel = filtrarFicha(r.ficha, leitor)
    return visivel ? [{ ...r, ficha: visivel }] : []
  })
  .sort((a, b) => (a.ok && b.ok ? a.ficha.nome.localeCompare(b.ficha.nome, 'pt-BR') : 0))

export const fichas: Ficha[] = resultados.flatMap((r) => (r.ok ? [r.ficha] : []))
