// Modo suporte do host (migração 0004). Pedido do Arthur em 2026-12-14.
import type { PGlite } from '@electric-sql/pglite'
import { beforeEach, describe, expect, it } from 'vitest'
import { ARTHUR, BIA, MARTA, OUTRO, criarBanco, fichaJson } from './teste/banco.ts'

let db: PGlite
let como: Awaited<ReturnType<typeof criarBanco>>['como']
let fichaBia: string

beforeEach(async () => {
  ;({ db, como } = await criarBanco())
  ;[{ id: fichaBia }] = await como<{ id: string }>(BIA, `insert into public.fichas (slug, dados) values ('bia', $1) returning id`, [fichaJson('bia')])
  await como(BIA, `insert into public.fichas_privado (ficha_id, visibilidade, dados) values ($1, 'jogador', '{"notas":[{"texto":"segredo da bia","visibilidade":"jogador"}]}')`, [fichaBia])
  await como(MARTA, `insert into public.fichas_privado (ficha_id, visibilidade, dados) values ($1, 'mestre', '{"notas":[{"texto":"segredo da mestra","visibilidade":"mestre"}]}')`, [fichaBia])
})

const entrar = (alvo: string, edicao = false) => como(ARTHUR, `select public.suporte_entrar($1, $2)`, [alvo, edicao])
const sair = () => como(ARTHUR, `select public.suporte_sair()`)
const segredos = (quem: string) =>
  como<{ v: string }>(quem, `select visibilidade v from public.fichas_privado order by 1`).then((r) => r.map((x) => x.v))

describe('função do modo suporte', () => {
  it('usuário comum (jogador ou mestra) chamando pela API recebe erro', async () => {
    for (const quem of [BIA, MARTA, OUTRO]) {
      await expect(como(quem, `select public.suporte_entrar($1, false)`, [ARTHUR])).rejects.toThrow(/Só o host/)
      await expect(como(quem, `select public.suporte_sair()`)).rejects.toThrow(/Só o host/)
    }
  })

  it('deslogado nem consegue chamar', async () => {
    await db.exec('set role anon')
    await expect(db.query(`select public.suporte_entrar('${BIA}', false)`)).rejects.toThrow(/permission denied/)
    await db.exec('reset role')
  })

  it('entrar no modo suporte gera registro de auditoria; sair fecha o registro', async () => {
    await entrar(BIA)
    let [a] = await como<{ host: string; visualizado: string; permite_edicao: boolean; fim: Date | null }>(
      MARTA,
      `select host, visualizado, permite_edicao, fim from public.auditoria_suporte`,
    )
    expect(a).toEqual({ host: ARTHUR, visualizado: BIA, permite_edicao: false, fim: null })
    await sair()
    ;[a] = await como(MARTA, `select host, visualizado, permite_edicao, fim from public.auditoria_suporte`)
    expect(a.fim).toBeInstanceOf(Date)
  })

  it('a mestra lê a auditoria (com e-mails); jogador não', async () => {
    await entrar(BIA)
    expect(await como(MARTA, `select 1 from public.auditoria_suporte`)).toHaveLength(1)
    expect(await como(BIA, `select 1 from public.auditoria_suporte`)).toEqual([])
    const [l] = await como<{ host_email: string; visualizado_email: string }>(MARTA, `select * from public.ler_auditoria_suporte()`)
    expect(l).toMatchObject({ host_email: 'arthur@exemplo.com', visualizado_email: 'bia@exemplo.com' })
    expect(await como(BIA, `select * from public.ler_auditoria_suporte()`)).toEqual([])
  })

  it('ninguém altera nem apaga a auditoria', async () => {
    await entrar(BIA)
    await sair()
    for (const quem of [ARTHUR, MARTA]) {
      await expect(como(quem, `delete from public.auditoria_suporte`)).rejects.toThrow(/permission denied/)
      await expect(como(quem, `update public.auditoria_suporte set fim = null`)).rejects.toThrow(/permission denied/)
    }
    await expect(db.exec(`delete from public.auditoria_suporte`)).rejects.toThrow(/não pode ser alterada/)
    await expect(db.exec(`update public.auditoria_suporte set visualizado = '${OUTRO}'`)).rejects.toThrow(/não pode ser alterada/)
  })
})

describe('ver como', () => {
  it('fora do modo suporte o host vê só o que um jogador vê', async () => {
    expect(await segredos(ARTHUR)).toEqual([])
  })

  it('vendo como a jogadora: vê exatamente o que ela vê', async () => {
    await entrar(BIA)
    expect(await segredos(ARTHUR)).toEqual(await segredos(BIA))
    expect(await segredos(ARTHUR)).toEqual(['jogador'])
  })

  it('vendo como a mestra: vê também os blocos "mestre"', async () => {
    await entrar(MARTA)
    expect(await segredos(ARTHUR)).toEqual(['jogador', 'mestre'])
    await sair()
    expect(await segredos(ARTHUR)).toEqual([])
  })

  it('sessao_atual devolve o perfil visto, o real e o estado do suporte', async () => {
    await entrar(MARTA, true)
    const [{ s }] = await como<{ s: { perfil: { id: string; papel: string }; real: { id: string }; suporte: { permite_edicao: boolean } } }>(
      ARTHUR,
      `select public.sessao_atual() s`,
    )
    expect(s.perfil).toMatchObject({ id: MARTA, papel: 'mestre' })
    expect(s.real.id).toBe(ARTHUR)
    expect(s.suporte.permite_edicao).toBe(true)
  })
})

describe('edição no modo suporte', () => {
  const renomear = (quem: string) =>
    como(quem, `update public.fichas set dados = jsonb_set(dados, '{nome}', '"pelo suporte"') where id = $1`, [fichaBia])

  it('sem "permitir edição", nada é gravado', async () => {
    await entrar(BIA)
    await expect(renomear(ARTHUR)).rejects.toThrow(/permitir edição/)
    await expect(
      como(ARTHUR, `update public.fichas_privado set dados = '{}' where ficha_id = $1`, [fichaBia]),
    ).rejects.toThrow(/permitir edição/)
  })

  it('com "permitir edição", grava e o histórico registra como feito pelo host', async () => {
    await entrar(BIA, true)
    await renomear(ARTHUR)
    const [h] = await como<{ autor: string; autor_papel: string; em_nome_de: string }>(
      MARTA,
      `select autor, autor_papel, em_nome_de from public.historico_fichas where campo = 'nome'`,
    )
    expect(h).toEqual({ autor: ARTHUR, autor_papel: 'host', em_nome_de: BIA })
  })

  it('usuários e convites não mudam durante o modo suporte', async () => {
    await entrar(BIA, true)
    await expect(como(ARTHUR, `update public.perfis set papel = 'mestre' where id = '${OUTRO}'`)).rejects.toThrow(/Saia do modo suporte/)
    await expect(como(ARTHUR, `insert into public.convites (email) values ('z@exemplo.com')`)).rejects.toThrow(/Saia do modo suporte/)
  })

  it('ex-host com sessão aberta perde o modo suporte na hora', async () => {
    await entrar(MARTA)
    await db.exec(`update public.perfis set admin = false where id = '${ARTHUR}'`)
    expect(await segredos(ARTHUR)).toEqual([])
  })
})
