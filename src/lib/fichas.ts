// Carrega todas as fichas de data/personagens/ no build (import.meta.glob)
// e valida com o mesmo schema do `npm run validar`.
import { z } from 'zod'
import { FichaSchema, type Ficha } from '../../data/schema.ts'

const modulos = import.meta.glob<unknown>('../../data/personagens/*.json', {
  eager: true,
  import: 'default',
})

export type ResultadoFicha =
  | { ok: true; ficha: Ficha }
  | { ok: false; arquivo: string; erro: string }

export const resultados: ResultadoFicha[] = Object.entries(modulos)
  .map(([caminho, dados]): ResultadoFicha => {
    const r = FichaSchema.safeParse(dados)
    const arquivo = caminho.split('/').pop() ?? caminho
    return r.success ? { ok: true, ficha: r.data } : { ok: false, arquivo, erro: z.prettifyError(r.error) }
  })
  .sort((a, b) => (a.ok && b.ok ? a.ficha.nome.localeCompare(b.ficha.nome, 'pt-BR') : 0))

export const fichas: Ficha[] = resultados.flatMap((r) => (r.ok ? [r.ficha] : []))
