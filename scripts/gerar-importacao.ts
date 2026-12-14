// npm run gerar-importacao -- <slug> [<slug>...]
//
// Gera o SQL para importar fichas JSON do repositório (data/personagens/<slug>.json, mais a
// sobreposição data/privado/<slug>.json se existir) para o Supabase. Usado pela mestra e pelo
// host (skills nova-ficha e atualizar-pos-sessao). O SQL sai no terminal: salve num arquivo
// *.local.sql (fora do git), troque EMAIL-DO-DONO e rode no SQL Editor.
//
// Nada de e-mail aqui: o dono é um marcador que você preenche fora do repositório.

import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { FichaSchema, SobreposicaoSchema, type Ficha } from '../data/schema.ts'

export const MARCADOR_DONO = 'EMAIL-DO-DONO'

const literal = (v: unknown) => `'${JSON.stringify(v).replaceAll("'", "''")}'::jsonb`

/** SQL de uma ficha. Já existindo (mesmo slug), atualiza os dados: o histórico registra como "sql". */
export function sqlDeImportacao(ficha: Ficha, privado: { jogador?: object; mestre?: object } = {}): string {
  if (ficha.visibilidade !== 'publico') throw new Error(`${ficha.slug}: a ficha pública precisa ter visibilidade "publico".`)
  const linhas = [
    `-- ${ficha.nome} (${ficha.slug})`,
    `insert into public.fichas (dono, slug, dados)`,
    `select id, '${ficha.slug}', ${literal(ficha)} from public.perfis where email = '${MARCADOR_DONO}'`,
    `on conflict (slug) do update set dados = excluded.dados;`,
  ]
  for (const nivel of ['jogador', 'mestre'] as const) {
    const dados = privado[nivel]
    if (!dados || Object.keys(dados).length === 0) continue
    linhas.push(
      `insert into public.fichas_privado (ficha_id, visibilidade, dados)`,
      `select id, '${nivel}', ${literal(dados)} from public.fichas where slug = '${ficha.slug}'`,
      `on conflict (ficha_id, visibilidade) do update set dados = excluded.dados;`,
    )
  }
  return linhas.join('\n')
}

/** Separa a sobreposição privada por nível, sem o slug. */
export function separarPrivado(sob: unknown): { jogador: object; mestre: object } {
  const s = SobreposicaoSchema.parse(sob)
  const saida = { jogador: {} as Record<string, unknown[]>, mestre: {} as Record<string, unknown[]> }
  for (const [lista, itens] of Object.entries(s)) {
    if (lista === 'slug' || !Array.isArray(itens)) continue
    for (const item of itens as { visibilidade: 'jogador' | 'mestre' }[]) {
      ;(saida[item.visibilidade][lista] ??= []).push(item)
    }
  }
  return saida
}

if (import.meta.main) {
  const slugs = process.argv.slice(2)
  if (slugs.length === 0) {
    console.error('Uso: npm run gerar-importacao -- <slug> [<slug>...]   (ex.: dakota)')
    process.exit(1)
  }
  const raiz = join(import.meta.dirname, '..', 'data')
  const partes = [
    '-- Importação gerada por npm run gerar-importacao. NÃO versionar com e-mail preenchido.',
    `-- Troque ${MARCADOR_DONO} pelo e-mail do jogador (o perfil precisa existir: ele já entrou uma vez).`,
    'begin;',
  ]
  for (const slug of slugs) {
    const ficha = FichaSchema.parse(JSON.parse(readFileSync(join(raiz, 'personagens', `${slug}.json`), 'utf8')))
    const arqPrivado = join(raiz, 'privado', `${slug}.json`)
    const privado = existsSync(arqPrivado) ? separarPrivado(JSON.parse(readFileSync(arqPrivado, 'utf8'))) : {}
    partes.push(sqlDeImportacao(ficha, privado))
  }
  partes.push('commit;')
  console.log(partes.join('\n\n'))
}
