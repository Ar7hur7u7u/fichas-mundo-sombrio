import { readFileSync } from 'node:fs'
import { PGlite } from '@electric-sql/pglite'
import { describe, expect, it } from 'vitest'
import { FichaSchema } from '../data/schema.ts'
import { criarBanco } from '../supabase/teste/banco.ts'
import { MARCADOR_DONO, separarPrivado, sqlDeImportacao } from './gerar-importacao.ts'

const dakota = FichaSchema.parse(JSON.parse(readFileSync(new URL('../data/personagens/dakota.json', import.meta.url), 'utf8')))

describe('gerar-importacao', () => {
  it('não tem e-mail, só o marcador do dono', () => {
    const sql = sqlDeImportacao(dakota)
    expect(sql).toContain(MARCADOR_DONO)
    expect(sql).not.toMatch(/@/)
  })

  it('separa a sobreposição privada por nível', () => {
    const p = separarPrivado({
      slug: 'dakota',
      notas: [
        { texto: 'a', visibilidade: 'jogador' },
        { texto: 'b', visibilidade: 'mestre' },
      ],
    })
    expect(p).toEqual({ jogador: { notas: [{ texto: 'a', visibilidade: 'jogador' }] }, mestre: { notas: [{ texto: 'b', visibilidade: 'mestre' }] } })
  })

  it('o SQL roda no banco: importa o Dakota com bloco de mestre e registra no histórico como "sql"', async () => {
    const { db }: { db: PGlite } = await criarBanco()
    const sql = sqlDeImportacao(dakota, { mestre: { notas: [{ texto: 'x', visibilidade: 'mestre' }] } }).replaceAll(MARCADOR_DONO, 'arthur@exemplo.com')
    await db.exec(sql)
    await db.exec(sql) // rodar de novo atualiza, não duplica
    const { rows } = await db.query<{ n: number }>(`select count(*)::int n from public.fichas where slug = 'dakota'`)
    expect(rows[0].n).toBe(1)
    const h = await db.query<{ autor_papel: string }>(`select distinct autor_papel from public.historico_fichas`)
    expect(h.rows).toEqual([{ autor_papel: 'sql' }])
  })
})
