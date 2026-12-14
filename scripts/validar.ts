// npm run validar — valida todas as fichas em data/personagens/ contra o schema.
// Sai com código 1 se alguma ficha for inválida.

import { readdirSync, readFileSync } from 'node:fs'
import { basename, join } from 'node:path'
import { z } from 'zod'
import { FichaSchema } from '../data/schema.ts'

const pasta = join(import.meta.dirname, '..', 'data', 'personagens')
const arquivos = readdirSync(pasta).filter((a) => a.endsWith('.json')).sort()

let erros = 0
const slugs = new Map<string, string>()

if (arquivos.length === 0) {
  console.error('✗ Nenhuma ficha encontrada em data/personagens/')
  process.exit(1)
}

for (const arquivo of arquivos) {
  let dados: unknown
  try {
    dados = JSON.parse(readFileSync(join(pasta, arquivo), 'utf8'))
  } catch (e) {
    console.error(`✗ ${arquivo}: JSON inválido — ${(e as Error).message}`)
    erros++
    continue
  }

  const r = FichaSchema.safeParse(dados)
  if (!r.success) {
    console.error(`✗ ${arquivo}:\n${z.prettifyError(r.error).replace(/^/gm, '    ')}`)
    erros++
    continue
  }

  const esperado = basename(arquivo, '.json')
  if (r.data.slug !== esperado) {
    console.error(`✗ ${arquivo}: slug "${r.data.slug}" diferente do nome do arquivo ("${esperado}")`)
    erros++
    continue
  }
  if (slugs.has(r.data.slug)) {
    console.error(`✗ ${arquivo}: slug "${r.data.slug}" já usado em ${slugs.get(r.data.slug)}`)
    erros++
    continue
  }
  slugs.set(r.data.slug, arquivo)

  const pendentes = contarPendentes(r.data)
  console.log(`✓ ${arquivo}${pendentes ? ` (${pendentes} campo(s) pendente(s))` : ''}`)
}

if (erros) {
  console.error(`\n${erros} ficha(s) inválida(s).`)
  process.exit(1)
}
console.log(`\n${arquivos.length} ficha(s) válida(s).`)

function contarPendentes(obj: unknown): number {
  if (Array.isArray(obj)) return obj.reduce((n, v) => n + contarPendentes(v), 0)
  if (obj && typeof obj === 'object') {
    const o = obj as Record<string, unknown>
    return (o.pendente === true ? 1 : 0) + Object.values(o).reduce<number>((n, v) => n + contarPendentes(v), 0)
  }
  return 0
}
