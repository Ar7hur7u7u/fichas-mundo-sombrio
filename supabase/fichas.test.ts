// Fichas editáveis e histórico automático (migração 0003). Pedido do Arthur em 2026-12-14.
import type { PGlite } from '@electric-sql/pglite'
import { beforeEach, describe, expect, it } from 'vitest'
import { ARTHUR, BIA, MARTA, OUTRO, criarBanco, fichaJson } from './teste/banco.ts'

let db: PGlite
let como: Awaited<ReturnType<typeof criarBanco>>['como']

beforeEach(async () => {
  ;({ db, como } = await criarBanco())
})

async function criarPJ(dono: string, slug: string, extra: Record<string, unknown> = {}) {
  const [{ id }] = await como<{ id: string }>(dono, `insert into public.fichas (slug, dados) values ($1, $2) returning id`, [slug, fichaJson(slug, extra)])
  return id
}

const historico = (leitor: string, ficha: string) =>
  como<{ visibilidade: string; campo: string; antes: unknown; depois: unknown; autor: string | null; autor_papel: string }>(
    leitor,
    `select visibilidade, campo, antes, depois, autor, autor_papel from public.historico_fichas where ficha_id = $1 order by id`,
    [ficha],
  )

describe('uma ficha ativa por jogador, com arquivamento', () => {
  it('segunda ficha ativa é recusada; depois de arquivar, pode criar outra', async () => {
    const id = await criarPJ(BIA, 'bia-1')
    await expect(criarPJ(BIA, 'bia-2')).rejects.toThrow(/um_pj_ativo_por_jogador/)
    await como(BIA, `update public.fichas set arquivada = true where id = $1`, [id])
    await criarPJ(BIA, 'bia-2')
  })

  it('ninguém apaga ficha (nem a mestra): só arquiva', async () => {
    const id = await criarPJ(BIA, 'bia')
    await expect(como(MARTA, `delete from public.fichas where id = $1`, [id])).rejects.toThrow(/permission denied/)
  })
})

describe('quem edita o quê', () => {
  it('jogador edita a própria ficha', async () => {
    const id = await criarPJ(BIA, 'bia')
    await como(BIA, `update public.fichas set dados = jsonb_set(dados, '{nome}', '"Bia Nova"') where id = $1`, [id])
    const [f] = await como<{ nome: string }>(BIA, `select dados->>'nome' nome from public.fichas where id = $1`, [id])
    expect(f.nome).toBe('Bia Nova')
  })

  it('jogador não edita a ficha de outro jogador (nem o host)', async () => {
    const id = await criarPJ(BIA, 'bia')
    for (const intruso of [OUTRO, ARTHUR]) {
      await como(intruso, `update public.fichas set dados = jsonb_set(dados, '{nome}', '"invadido"') where id = $1`, [id])
      await como(intruso, `update public.fichas set arquivada = true where id = $1`, [id])
    }
    const [f] = await como<{ nome: string; arquivada: boolean }>(BIA, `select dados->>'nome' nome, arquivada from public.fichas where id = $1`, [id])
    expect(f).toEqual({ nome: 'bia', arquivada: false })
  })

  it('jogador não lê nem grava bloco "mestre" da própria ficha', async () => {
    const id = await criarPJ(BIA, 'bia')
    await expect(
      como(BIA, `insert into public.fichas_privado (ficha_id, visibilidade, dados) values ($1, 'mestre', '{}')`, [id]),
    ).rejects.toThrow(/row-level security/)
    await como(MARTA, `insert into public.fichas_privado (ficha_id, visibilidade, dados) values ($1, 'mestre', '{"notas":[{"texto":"x","visibilidade":"mestre"}]}')`, [id])
    await como(BIA, `update public.fichas_privado set dados = '{}' where ficha_id = $1 and visibilidade = 'mestre'`, [id])
    expect(await como(BIA, `select 1 from public.fichas_privado where visibilidade = 'mestre'`)).toEqual([])
    const [m] = await como<{ n: number }>(MARTA, `select jsonb_array_length(dados->'notas') n from public.fichas_privado where visibilidade = 'mestre'`)
    expect(m.n).toBe(1)
  })

  it('mestra edita a ficha de qualquer jogador e adiciona bloco "mestre"', async () => {
    const id = await criarPJ(BIA, 'bia')
    await como(MARTA, `update public.fichas set dados = jsonb_set(dados, '{nome}', '"pela mestra"') where id = $1`, [id])
    await como(MARTA, `insert into public.fichas_privado (ficha_id, visibilidade, dados) values ($1, 'mestre', '{}')`, [id])
    const [f] = await como<{ nome: string }>(BIA, `select dados->>'nome' nome from public.fichas where id = $1`, [id])
    expect(f.nome).toBe('pela mestra')
  })

  it('jogador não cria NPC nem ficha oculta; não muda o tipo', async () => {
    await expect(criarPJ(BIA, 'npc', { tipo: 'NPC' })).rejects.toThrow(/row-level security/)
    await expect(
      como(BIA, `insert into public.fichas (slug, dados, oculta) values ('bia', $1, true)`, [fichaJson('bia')]),
    ).rejects.toThrow(/row-level security/)
    const id = await criarPJ(BIA, 'bia')
    await expect(
      como(BIA, `update public.fichas set dados = jsonb_set(dados, '{tipo}', '"NPC"') where id = $1`, [id]),
    ).rejects.toThrow(/mestra/)
  })

  it('mestra cria NPC oculto: jogadores não veem até ela revelar', async () => {
    const [{ id }] = await como<{ id: string }>(MARTA, `insert into public.fichas (slug, dados, oculta) values ('vulto', $1, true) returning id`, [
      fichaJson('vulto', { tipo: 'NPC' }),
    ])
    expect(await como(BIA, `select 1 from public.fichas where id = $1`, [id])).toEqual([])
    await expect(como(BIA, `update public.fichas set oculta = false where id = $1`, [id])).resolves.toEqual([])
    await como(MARTA, `update public.fichas set oculta = false where id = $1`, [id])
    expect(await como(BIA, `select 1 from public.fichas where id = $1`, [id])).toHaveLength(1)
  })
})

describe('histórico automático', () => {
  it('registra campo, antes, depois, quem e quando, por trigger', async () => {
    const id = await criarPJ(BIA, 'bia', { atributos: { AGI: { valor: 1 } } })
    await como(BIA, `update public.fichas set dados = jsonb_set(dados, '{atributos,AGI,valor}', '2') where id = $1`, [id])
    await como(MARTA, `update public.fichas set arquivada = true where id = $1`, [id])
    const h = await historico(MARTA, id)
    expect(h.map(({ campo, antes, depois, autor, autor_papel }) => ({ campo, antes, depois, autor, autor_papel }))).toEqual([
      { campo: '(ficha criada)', antes: null, depois: 'bia', autor: BIA, autor_papel: 'dono' },
      { campo: 'atributos.AGI.valor', antes: 1, depois: 2, autor: BIA, autor_papel: 'dono' },
      { campo: 'arquivada', antes: false, depois: true, autor: MARTA, autor_papel: 'mestre' },
    ])
    const [{ em }] = await como<{ em: Date }>(MARTA, `select em from public.historico_fichas order by id desc limit 1`)
    expect(em).toBeInstanceOf(Date)
  })

  it('mudanças em blocos privados entram com o nível do bloco', async () => {
    const id = await criarPJ(BIA, 'bia')
    await como(BIA, `insert into public.fichas_privado (ficha_id, visibilidade, dados) values ($1, 'jogador', '{"notas":[]}')`, [id])
    await como(MARTA, `insert into public.fichas_privado (ficha_id, visibilidade, dados) values ($1, 'mestre', '{"notas":[{"texto":"segredo","visibilidade":"mestre"}]}')`, [id])
    const campos = (await historico(MARTA, id)).map((h) => `${h.visibilidade}:${h.campo}`)
    expect(campos).toEqual(['publico:(ficha criada)', 'jogador:privado.jogador.notas', 'mestre:privado.mestre.notas'])
  })

  it('jogador não lê o histórico dos blocos "mestre" (nem de fichas alheias)', async () => {
    const id = await criarPJ(BIA, 'bia')
    await como(MARTA, `insert into public.fichas_privado (ficha_id, visibilidade, dados) values ($1, 'mestre', '{"notas":[{"texto":"segredo","visibilidade":"mestre"}]}')`, [id])
    expect((await historico(BIA, id)).map((h) => h.visibilidade)).toEqual(['publico'])
    expect(await historico(OUTRO, id)).toEqual([])
  })

  it('ninguém altera nem apaga o histórico', async () => {
    const id = await criarPJ(BIA, 'bia')
    for (const quem of [BIA, MARTA, ARTHUR]) {
      await expect(como(quem, `update public.historico_fichas set campo = 'x'`)).rejects.toThrow(/permission denied/)
      await expect(como(quem, `delete from public.historico_fichas`)).rejects.toThrow(/permission denied/)
      await expect(
        como(quem, `insert into public.historico_fichas (ficha_id, visibilidade, campo, autor_papel) values ($1, 'publico', 'falso', 'dono')`, [id]),
      ).rejects.toThrow(/permission denied/)
    }
    // Nem o SQL Editor (dono das tabelas):
    await expect(db.exec(`update public.historico_fichas set campo = 'x'`)).rejects.toThrow(/não pode ser alterado/)
    await expect(db.exec(`delete from public.historico_fichas`)).rejects.toThrow(/não pode ser alterado/)
    await expect(db.exec(`truncate public.historico_fichas`)).rejects.toThrow(/não pode ser alterado/)
  })
})
