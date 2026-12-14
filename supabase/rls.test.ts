// Testa as regras de acesso (RLS) da migração num Postgres em memória (PGlite).
// Garante, no banco, o que a skill guardiao-de-spoiler exige.
import { readFileSync } from 'node:fs'
import { PGlite } from '@electric-sql/pglite'
import { beforeEach, describe, expect, it } from 'vitest'

const ler = (p: string) => readFileSync(new URL(p, import.meta.url), 'utf8')
const SIMULADO = ler('./teste/auth-simulado.sql')
const MIGRACAO = ler('./migrations/0001_fichas_online.sql')

const ARTHUR = '00000000-0000-0000-0000-00000000000a'
const MARTA = '00000000-0000-0000-0000-00000000000b'
const OUTRO = '00000000-0000-0000-0000-00000000000c'

let db: PGlite

/** Roda `sql` como o usuário logado `id` (ou como o serviço de auth). */
async function como<T = Record<string, unknown>>(id: string | 'auth', sql: string, params: unknown[] = []) {
  await db.exec('reset role')
  if (id === 'auth') await db.exec('set role supabase_auth_admin')
  else await db.exec(`select set_config('request.jwt.claim.sub', '${id}', false); set role authenticated`)
  try {
    return (await db.query<T>(sql, params)).rows
  } finally {
    await db.exec('reset role')
  }
}

const ficha = (slug: string) => JSON.stringify({ slug, nome: slug, visibilidade: 'publico', habilidades: [] })

beforeEach(async () => {
  db = new PGlite()
  await db.exec(SIMULADO)
  await db.exec(MIGRACAO)
  // Usuários criados pelo Supabase (o gatilho cria os perfis); Arthur é admin, Marta é mestra.
  await db.exec(`
    insert into auth.users values ('${ARTHUR}', 'Arthur@exemplo.com'), ('${MARTA}', 'marta@exemplo.com'), ('${OUTRO}', 'outro@exemplo.com');
    update public.perfis set admin = true where id = '${ARTHUR}';
    update public.perfis set papel = 'mestre' where id = '${MARTA}';
  `)
})

describe('gancho de cadastro', () => {
  it('barra e-mail não convidado e libera o convidado', async () => {
    const evento = (email: string) => JSON.stringify({ user: { email } })
    const [barrado] = await como<{ r: { error?: { http_code: number } } }>('auth', 'select public.barrar_nao_convidado($1) r', [evento('x@exemplo.com')])
    expect(barrado.r.error?.http_code).toBe(403)

    await como(ARTHUR, `insert into public.convites (email) values ('x@exemplo.com')`)
    const [liberado] = await como<{ r: unknown }>('auth', 'select public.barrar_nao_convidado($1) r', [evento('X@Exemplo.com')])
    expect(liberado.r).toEqual({})
  })

  it('cliente logado não chama o gancho direto', async () => {
    await expect(como(OUTRO, `select public.barrar_nao_convidado('{}')`)).rejects.toThrow()
  })
})

describe('perfis e convites', () => {
  it('perfil nasce como jogador, com e-mail em minúsculas', async () => {
    const [p] = await como<{ email: string; papel: string; admin: boolean }>(OUTRO, 'select email, papel, admin from public.perfis')
    expect(p).toEqual({ email: 'outro@exemplo.com', papel: 'jogador', admin: false })
  })

  it('jogador só vê o próprio perfil; admin vê todos', async () => {
    expect(await como(OUTRO, 'select id from public.perfis')).toHaveLength(1)
    expect(await como(ARTHUR, 'select id from public.perfis')).toHaveLength(3)
  })

  it('só o admin muda papel', async () => {
    await como(OUTRO, `update public.perfis set papel = 'mestre', admin = true where id = '${OUTRO}'`)
    const [p] = await como<{ papel: string; admin: boolean }>(OUTRO, 'select papel, admin from public.perfis')
    expect(p).toEqual({ papel: 'jogador', admin: false })

    await como(ARTHUR, `update public.perfis set papel = 'mestre' where id = '${OUTRO}'`)
    const [depois] = await como<{ papel: string }>(OUTRO, 'select papel from public.perfis')
    expect(depois.papel).toBe('mestre')
  })

  it('admin não remove o próprio admin', async () => {
    await expect(como(ARTHUR, `update public.perfis set admin = false where id = '${ARTHUR}'`)).rejects.toThrow(/admin/)
  })

  it('ninguém muda o próprio e-mail', async () => {
    await expect(como(ARTHUR, `update public.perfis set email = 'y@exemplo.com' where id = '${ARTHUR}'`)).rejects.toThrow()
  })

  it('só o admin convida e vê convites', async () => {
    await expect(como(MARTA, `insert into public.convites (email) values ('z@exemplo.com')`)).rejects.toThrow()
    await como(ARTHUR, `insert into public.convites (email) values ('z@exemplo.com')`)
    expect(await como(MARTA, 'select * from public.convites')).toHaveLength(0)
    expect(await como(ARTHUR, 'select * from public.convites')).toHaveLength(1)
  })
})

describe('fichas e visibilidade', () => {
  async function criarFichaDoOutro() {
    const [{ id }] = await como<{ id: string }>(OUTRO, `insert into public.fichas (slug, dados) values ('fulano', $1) returning id`, [ficha('fulano')])
    await como(OUTRO, `insert into public.fichas_privado (ficha_id, visibilidade, dados) values ($1, 'jogador', '{"notas":[{"texto":"segredo do jogador","visibilidade":"jogador"}]}')`, [id])
    await como(MARTA, `insert into public.fichas_privado (ficha_id, visibilidade, dados) values ($1, 'mestre', '{"notas":[{"texto":"segredo da mestra","visibilidade":"mestre"}]}')`, [id])
    return id
  }

  it('todo logado lê a parte pública', async () => {
    await criarFichaDoOutro()
    expect(await como(ARTHUR, 'select slug from public.fichas')).toEqual([{ slug: 'fulano' }])
  })

  it('bloco "jogador": dono e mestra veem; os outros não (nem o admin)', async () => {
    await criarFichaDoOutro()
    const niveis = async (id: string) => (await como<{ visibilidade: string }>(id, 'select visibilidade from public.fichas_privado order by 1')).map((r) => r.visibilidade)
    expect(await niveis(OUTRO)).toEqual(['jogador'])
    expect(await niveis(MARTA)).toEqual(['jogador', 'mestre'])
    expect(await niveis(ARTHUR)).toEqual([])
  })

  it('dono não escreve bloco de mestre', async () => {
    const id = await criarFichaDoOutro()
    await expect(
      como(OUTRO, `insert into public.fichas_privado (ficha_id, visibilidade, dados) values ($1, 'mestre', '{}') on conflict (ficha_id, visibilidade) do update set dados = '{}'`, [id]),
    ).rejects.toThrow()
  })

  it('outro jogador não edita nem apaga ficha alheia', async () => {
    await criarFichaDoOutro()
    await como(ARTHUR, `update public.fichas set dados = $1 where slug = 'fulano'`, [ficha('fulano').replace('"nome":"fulano"', '"nome":"hackeado"')])
    await como(ARTHUR, `delete from public.fichas where slug = 'fulano'`)
    const [f] = await como<{ nome: string }>(OUTRO, `select dados->>'nome' nome from public.fichas`)
    expect(f.nome).toBe('fulano')
  })

  it('ninguém cria ficha em nome de outro nem troca o dono', async () => {
    await expect(como(ARTHUR, `insert into public.fichas (dono, slug, dados) values ('${OUTRO}', 'x', $1)`, [ficha('x')])).rejects.toThrow()
    await criarFichaDoOutro()
    await expect(como(OUTRO, `update public.fichas set dono = '${ARTHUR}'`)).rejects.toThrow()
  })

  it('a parte pública recusa bloco não público', async () => {
    const vazando = JSON.stringify({ slug: 'y', notas: [{ texto: 'x', visibilidade: 'mestre' }] })
    await expect(como(OUTRO, `insert into public.fichas (slug, dados) values ('y', $1)`, [vazando])).rejects.toThrow(/dados_so_publico/)
  })

  it('linha privada recusa bloco de outro nível', async () => {
    const [{ id }] = await como<{ id: string }>(OUTRO, `insert into public.fichas (slug, dados) values ('w', $1) returning id`, [ficha('w')])
    await expect(
      como(OUTRO, `insert into public.fichas_privado (ficha_id, visibilidade, dados) values ($1, 'jogador', '{"notas":[{"texto":"x","visibilidade":"mestre"}]}')`, [id]),
    ).rejects.toThrow(/dados_mesmo_nivel/)
  })

  it('anônimo não lê nada', async () => {
    await criarFichaDoOutro()
    await db.exec('set role anon')
    await expect(db.query('select * from public.fichas')).rejects.toThrow()
    await db.exec('reset role')
  })
})
