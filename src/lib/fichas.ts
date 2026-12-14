// Carrega as fichas e valida com o mesmo schema do `npm run validar`.
//
// - data/personagens/*.json: públicas, versionadas, entram no build.
// - data/privado/*.json: conteúdo de mestre, fora do git, carregado SÓ no `npm run dev`.
//   O plugin `bloquearPrivado` (vite.config.ts) derruba o build se algo dali vazar para o bundle.
import { z } from 'zod'
import { FichaSchema, type Ficha } from '../../data/schema.ts'
import { filtrarFicha, type Leitor } from '../visibilidade.ts'

export type ResultadoFicha =
  | { ok: true; ficha: Ficha; privada: boolean }
  | { ok: false; arquivo: string; erro: string }

const publicas = import.meta.glob<unknown>('../../data/personagens/*.json', {
  eager: true,
  import: 'default',
})

// Glob preguiçoso (não-eager) dentro de `if (DEV)`: em produção o ramo é removido
// e os arquivos de data/privado/ nunca viram chunk.
let privadas: Record<string, unknown> = {}
if (import.meta.env.DEV) {
  const modulos = import.meta.glob<unknown>('../../data/privado/*.json', { import: 'default' })
  const entradas = await Promise.all(Object.entries(modulos).map(async ([c, carregar]) => [c, await carregar()]))
  privadas = Object.fromEntries(entradas)
}

/**
 * Quem está lendo. Fase 1, sem login: no build publicado todo mundo é "publico";
 * no `npm run dev` local é a mestra (vê tudo, inclusive data/privado/).
 */
export const leitor: Leitor = import.meta.env.DEV ? { papel: 'mestre' } : { papel: 'publico' }

function validar(caminho: string, dados: unknown, privada: boolean): ResultadoFicha {
  const arquivo = caminho.split('/').pop() ?? caminho
  const r = FichaSchema.safeParse(dados)
  return r.success ? { ok: true, ficha: r.data, privada } : { ok: false, arquivo, erro: z.prettifyError(r.error) }
}

export const resultados: ResultadoFicha[] = [
  ...Object.entries(publicas).map(([c, d]) => validar(c, d, false)),
  ...Object.entries(privadas).map(([c, d]) => validar(c, d, true)),
]
  .flatMap((r): ResultadoFicha[] => {
    if (!r.ok) return [r]
    const visivel = filtrarFicha(r.ficha, leitor)
    return visivel ? [{ ...r, ficha: visivel }] : []
  })
  .sort((a, b) => (a.ok && b.ok ? a.ficha.nome.localeCompare(b.ficha.nome, 'pt-BR') : 0))

export const fichas: Ficha[] = resultados.flatMap((r) => (r.ok ? [r.ficha] : []))
