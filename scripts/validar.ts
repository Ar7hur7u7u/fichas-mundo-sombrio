// npm run validar — valida as fichas contra o schema. Sai com código 1 se algo for inválido.
//
// - data/personagens/<slug>.json: ficha pública (entra no build). Só pode ter conteúdo "publico".
// - data/privado/<slug>.json: sobreposição com blocos "jogador"/"mestre", fora do git e do build.
//   O slug precisa existir em data/personagens/ (skill guardiao-de-spoiler).

import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { basename, join } from 'node:path'
import { z } from 'zod'
import { FichaSchema, SobreposicaoSchema } from '../data/schema.ts'

const raiz = join(import.meta.dirname, '..', 'data')
let erros = 0
const slugsPublicos = new Set<string>()

function falha(rotulo: string, msg: string) {
  console.error(`✗ ${rotulo}: ${msg}`)
  erros++
}

/** Lê e valida cada .json da pasta; devolve os que passaram no schema e no nome do arquivo. */
function lerPasta<T extends { slug: string }>(nome: string, schema: z.ZodType<T>) {
  const pasta = join(raiz, nome)
  if (!existsSync(pasta)) return []
  const ok: { rotulo: string; dados: T }[] = []
  for (const arquivo of readdirSync(pasta).filter((a) => a.endsWith('.json')).sort()) {
    const rotulo = `${nome}/${arquivo}`
    let bruto: unknown
    try {
      bruto = JSON.parse(readFileSync(join(pasta, arquivo), 'utf8'))
    } catch (e) {
      falha(rotulo, `JSON inválido — ${(e as Error).message}`)
      continue
    }
    const r = schema.safeParse(bruto)
    if (!r.success) {
      falha(rotulo, `\n${z.prettifyError(r.error).replace(/^/gm, '    ')}`)
      continue
    }
    const esperado = basename(arquivo, '.json')
    if (r.data.slug !== esperado) {
      falha(rotulo, `slug "${r.data.slug}" diferente do nome do arquivo ("${esperado}")`)
      continue
    }
    ok.push({ rotulo, dados: r.data })
  }
  return ok
}

const publicas = lerPasta('personagens', FichaSchema)
for (const { rotulo, dados } of publicas) {
  slugsPublicos.add(dados.slug)
  const naoPublicos = caminhosNaoPublicos(dados)
  if (naoPublicos.length) {
    falha(
      rotulo,
      `conteúdo não público em ficha pública (iria para o site): ${naoPublicos.join(', ')}\n` +
        `    Mova para data/privado/${dados.slug}.json (ver skill guardiao-de-spoiler).`,
    )
    continue
  }
  const pendentes = contarPendentes(dados)
  console.log(`✓ ${rotulo}${pendentes ? ` (${pendentes} campo(s) pendente(s))` : ''}`)
}

for (const { rotulo, dados } of lerPasta('privado', SobreposicaoSchema)) {
  if (!slugsPublicos.has(dados.slug)) {
    falha(rotulo, `não existe data/personagens/${dados.slug}.json para receber esta sobreposição`)
    continue
  }
  console.log(`✓ ${rotulo} (sobreposição privada)`)
}

if (publicas.length === 0 && erros === 0) {
  console.error('✗ Nenhuma ficha encontrada em data/personagens/')
  process.exit(1)
}
if (erros) {
  console.error(`\n${erros} arquivo(s) inválido(s).`)
  process.exit(1)
}
console.log('\nTudo válido.')

/** Caminhos de todo bloco com visibilidade diferente de "publico" (ex.: "habilidades[1]"). */
function caminhosNaoPublicos(obj: unknown, caminho = ''): string[] {
  if (Array.isArray(obj)) return obj.flatMap((v, i) => caminhosNaoPublicos(v, `${caminho}[${i}]`))
  if (obj && typeof obj === 'object') {
    const o = obj as Record<string, unknown>
    const aqui = 'visibilidade' in o && o.visibilidade !== 'publico' ? [`${caminho || '(ficha inteira)'} (${o.visibilidade})`] : []
    return [
      ...aqui,
      ...Object.entries(o).flatMap(([k, v]) => caminhosNaoPublicos(v, caminho ? `${caminho}.${k}` : k)),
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
