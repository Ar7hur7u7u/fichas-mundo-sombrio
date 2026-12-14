// npm run validar — valida as fichas contra o schema. Sai com código 1 se alguma for inválida.
//
// - data/personagens/*.json: públicas (entram no build). Não podem ter nada "mestre".
// - data/privado/*.json: conteúdo de mestre, fora do git (skill guardiao-de-spoiler).

import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { basename, join } from 'node:path'
import { z } from 'zod'
import { FichaSchema } from '../data/schema.ts'

const raiz = join(import.meta.dirname, '..', 'data')
const pastas = [
  { nome: 'personagens', privada: false },
  { nome: 'privado', privada: true },
]

let erros = 0
let total = 0
const slugs = new Map<string, string>()

for (const { nome, privada } of pastas) {
  const pasta = join(raiz, nome)
  if (!existsSync(pasta)) continue
  for (const arquivo of readdirSync(pasta).filter((a) => a.endsWith('.json')).sort()) {
    total++
    const rotulo = `${nome}/${arquivo}`
    const falha = (msg: string) => {
      console.error(`✗ ${rotulo}: ${msg}`)
      erros++
    }

    let dados: unknown
    try {
      dados = JSON.parse(readFileSync(join(pasta, arquivo), 'utf8'))
    } catch (e) {
      falha(`JSON inválido — ${(e as Error).message}`)
      continue
    }

    const r = FichaSchema.safeParse(dados)
    if (!r.success) {
      falha(`\n${z.prettifyError(r.error).replace(/^/gm, '    ')}`)
      continue
    }

    const esperado = basename(arquivo, '.json')
    if (r.data.slug !== esperado) {
      falha(`slug "${r.data.slug}" diferente do nome do arquivo ("${esperado}")`)
      continue
    }
    if (slugs.has(r.data.slug)) {
      falha(`slug "${r.data.slug}" já usado em ${slugs.get(r.data.slug)}`)
      continue
    }
    slugs.set(r.data.slug, rotulo)

    if (!privada) {
      const segredos = caminhosMestre(r.data)
      if (segredos.length) {
        falha(
          `conteúdo "mestre" em ficha pública (iria para o site): ${segredos.join(', ')}\n` +
            '    Mova para data/privado/ (ver skill guardiao-de-spoiler).',
        )
        continue
      }
    }

    const pendentes = contarPendentes(r.data)
    console.log(`✓ ${rotulo}${pendentes ? ` (${pendentes} campo(s) pendente(s))` : ''}`)
  }
}

if (total === 0) {
  console.error('✗ Nenhuma ficha encontrada em data/personagens/')
  process.exit(1)
}
if (erros) {
  console.error(`\n${erros} ficha(s) inválida(s).`)
  process.exit(1)
}
console.log(`\n${total} ficha(s) válida(s).`)

/** Caminhos de todo bloco com visibilidade "mestre" (ex.: "habilidades[1]"). */
function caminhosMestre(obj: unknown, caminho = ''): string[] {
  if (Array.isArray(obj)) return obj.flatMap((v, i) => caminhosMestre(v, `${caminho}[${i}]`))
  if (obj && typeof obj === 'object') {
    const o = obj as Record<string, unknown>
    const aqui = o.visibilidade === 'mestre' ? [caminho || '(ficha inteira)'] : []
    return [
      ...aqui,
      ...Object.entries(o).flatMap(([k, v]) => caminhosMestre(v, caminho ? `${caminho}.${k}` : k)),
    ]
  }
  return []
}

function contarPendentes(obj: unknown): number {
  if (Array.isArray(obj)) return obj.reduce((n, v) => n + contarPendentes(v), 0)
  if (obj && typeof obj === 'object') {
    const o = obj as Record<string, unknown>
    return (o.pendente === true ? 1 : 0) + Object.values(o).reduce<number>((n, v) => n + contarPendentes(v), 0)
  }
  return 0
}
