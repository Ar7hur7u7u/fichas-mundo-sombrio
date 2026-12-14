// npm run checar-emails — falha se algum arquivo versionado tiver e-mail real.
//
// O repositório é público: e-mails da mesa só podem existir no seed local
// (supabase/seed.local.sql, fora do git) e no banco. Aqui só passam e-mails de
// domínios de exemplo, usados em testes, documentação e no modelo do seed.

import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'

const DOMINIOS_DE_EXEMPLO = new Set(['exemplo.com', 'example.com', 'example.org', 'example.net'])
const EMAIL = /[A-Za-z0-9._%+-]+@([A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,})/g

export function emailsProibidos(texto: string): string[] {
  return [...texto.matchAll(EMAIL)].filter((m) => !DOMINIOS_DE_EXEMPLO.has(m[1].toLowerCase())).map((m) => m[0])
}

if (import.meta.main) {
  const arquivos = execFileSync('git', ['ls-files', '-z'], { encoding: 'utf8' }).split('\0').filter(Boolean)
  let achados = 0
  for (const arquivo of arquivos) {
    let texto: string
    try {
      texto = readFileSync(arquivo, 'utf8')
    } catch {
      continue
    }
    if (texto.includes('\0')) continue // binário
    for (const email of new Set(emailsProibidos(texto))) {
      console.error(`✗ ${arquivo}: e-mail fora dos domínios de exemplo (${email})`)
      achados++
    }
  }
  if (achados) {
    console.error(`\n${achados} e-mail(s) em arquivo versionado. Mova para supabase/seed.local.sql (fora do git).`)
    process.exit(1)
  }
  console.log(`Nenhum e-mail real em ${arquivos.length} arquivos versionados.`)
}
