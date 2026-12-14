// Testa as regras de acesso (RLS) da migração num Postgres em memória (PGlite).
// Garante, no banco, o que a skill guardiao-de-spoiler exige.
import { readdirSync, readFileSync } from 'node:fs'
import { PGlite } from '@electric-sql/pglite'
import { beforeEach, describe, expect, it } from 'vitest'

const ler = (p: string) => readFileSync(new URL(p, import.meta.url), 'utf8')
const SIMULADO = ler('./teste/auth-simulado.sql')
// Todas as migrações, em ordem, como o Supabase aplica.
const MIGRACOES = readdirSync(new URL('./migrations/', import.meta.url))
  .filter((a) => a.endsWith('.sql'))
  .sort()
  .map((a) => ler(`./migrations/${a}`))

const ARTHUR = '00000000-0000-0000-0000-00000000000a'
const MARTA = '00000000-0000-0000-0000-00000000000b'
const OUTRO = '00000000-0000-0000-0000-00000000000c'
const BIA = '00000000-0000-0000-0000-00000000000d'

let db: PGlite

/** Roda `sql` como o usuário logado `id` (ou como o serviço de auth). */
async function como<T = Record<string, unknown>>(id: string | 'auth', sql: string, params: unknown[] = []) {
  await db.exec('reset role')
  if (id === 'auth') await db.exec('set role supabase_auth_admin')
  else await db.exec(`select set_config('request.jwt.claim.sub', '${id}', false); set role authenticated`)
  try {
    return (await db.query<T>(sql, params)).rows
  } finally {
    await db.exec(`reset role; select set_config('request.jwt.claim.sub', '', false)`)
  }
}

const ficha = (slug: string) => JSON.stringify({ slug, nome: slug, tipo: 'PJ', visibilidade: 'publico', habilidades: [] })

beforeEach(async () => {
  db = new PGlite()
  await db.exec(SIMULADO)
  for (const m of MIGRACOES) await db.exec(m)
  // Usuários criados pelo Supabase (o gatilho cria os perfis); Arthur é admin, Marta é mestra.
  await db.exec(`
    insert into auth.users values ('${ARTHUR}', 'Arthur@exemplo.com'), ('${MARTA}', 'marta@exemplo.com'), ('${OUTRO}', 'outro@exemplo.com'), ('${BIA}', 'bia@exemplo.com');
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
    expect(await como(ARTHUR, 'select id from public.perfis')).toHaveLength(4)
  })

  it('só o admin muda papel', async () => {
    await expect(como(OUTRO, `update public.perfis set papel = 'mestre', admin = true where id = '${OUTRO}'`)).rejects.toThrow()
    await como(OUTRO, `update public.perfis set papel = 'mestre' where id = '${OUTRO}'`)
    const [p] = await como<{ papel: string; admin: boolean }>(OUTRO, 'select papel, admin from public.perfis')
    expect(p).toEqual({ papel: 'jogador', admin: false })

    await como(ARTHUR, `update public.perfis set papel = 'mestre' where id = '${OUTRO}'`)
    const [depois] = await como<{ papel: string }>(OUTRO, 'select papel from public.perfis')
    expect(depois.papel).toBe('mestre')
  })

  it('admin não remove o próprio admin', async () => {
    await expect(como(ARTHUR, `update public.perfis set admin = false where id = '${ARTHUR}'`)).rejects.toThrow()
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
    // Ficha não se apaga (0003): arquiva. Delete é negado para todos.
    await expect(como(ARTHUR, `delete from public.fichas where slug = 'fulano'`)).rejects.toThrow(/permission denied/)
    const [f] = await como<{ nome: string }>(OUTRO, `select dados->>'nome' nome from public.fichas`)
    expect(f.nome).toBe('fulano')
  })

  it('ninguém cria ficha em nome de outro nem troca o dono', async () => {
    await expect(como(ARTHUR, `insert into public.fichas (dono, slug, dados) values ('${OUTRO}', 'x', $1)`, [ficha('x')])).rejects.toThrow()
    await criarFichaDoOutro()
    await expect(como(OUTRO, `update public.fichas set dono = '${ARTHUR}'`)).rejects.toThrow()
  })

  it('a parte pública recusa bloco não público', async () => {
    const vazando = JSON.stringify({ slug: 'y', tipo: 'PJ', notas: [{ texto: 'x', visibilidade: 'mestre' }] })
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

// Pedido do Arthur (2026-12-14), antes de ligar o login: provar que um jogador não lê
// blocos "mestre" nem os blocos "jogador" do personagem de outro jogador.
describe('jogador não lê segredo alheio', () => {
  /** Cria a ficha de `dono` com um bloco "jogador" (do dono) e um "mestre" (da Marta). */
  async function fichaCompleta(dono: string, slug: string) {
    const [{ id }] = await como<{ id: string }>(dono, `insert into public.fichas (slug, dados) values ($1, $2) returning id`, [slug, ficha(slug)])
    await como(dono, `insert into public.fichas_privado (ficha_id, visibilidade, dados) values ($1, 'jogador', $2)`, [
      id,
      JSON.stringify({ notas: [{ texto: `segredo de jogador de ${slug}`, visibilidade: 'jogador' }] }),
    ])
    await como(MARTA, `insert into public.fichas_privado (ficha_id, visibilidade, dados) values ($1, 'mestre', $2)`, [
      id,
      JSON.stringify({ notas: [{ texto: `segredo de mestre de ${slug}`, visibilidade: 'mestre' }] }),
    ])
    return id
  }

  /** Todos os textos privados que `leitor` consegue ler, de qualquer ficha. */
  const segredosVistos = async (leitor: string) =>
    (await como<{ t: string }>(leitor, `select n->>'texto' t from public.fichas_privado, jsonb_array_elements(dados->'notas') n order by 1`)).map((r) => r.t)

  beforeEach(async () => {
    await fichaCompleta(OUTRO, 'personagem-do-outro')
    await fichaCompleta(BIA, 'personagem-da-bia')
  })

  it('jogador lê só o bloco "jogador" da própria ficha', async () => {
    expect(await segredosVistos(BIA)).toEqual(['segredo de jogador de personagem-da-bia'])
    expect(await segredosVistos(OUTRO)).toEqual(['segredo de jogador de personagem-do-outro'])
  })

  it('jogador não lê nenhum bloco "mestre", nem o da própria ficha', async () => {
    const vistos = await segredosVistos(BIA)
    expect(vistos.some((t) => t.startsWith('segredo de mestre'))).toBe(false)
    expect(await como(BIA, `select 1 from public.fichas_privado where visibilidade = 'mestre'`)).toEqual([])
  })

  it('jogador não lê o bloco "jogador" de outro personagem, nem filtrando pelo id', async () => {
    const [{ id }] = await como<{ id: string }>(BIA, `select id from public.fichas where slug = 'personagem-do-outro'`)
    expect(await como(BIA, `select * from public.fichas_privado where ficha_id = $1`, [id])).toEqual([])
  })

  it('jogador não altera nem apaga bloco privado de outro personagem', async () => {
    const [{ id }] = await como<{ id: string }>(BIA, `select id from public.fichas where slug = 'personagem-do-outro'`)
    await como(BIA, `update public.fichas_privado set dados = '{}' where ficha_id = $1`, [id])
    await como(BIA, `delete from public.fichas_privado where ficha_id = $1`, [id])
    await expect(
      como(BIA, `insert into public.fichas_privado (ficha_id, visibilidade, dados) values ($1, 'jogador', '{}')`, [id]),
    ).rejects.toThrow()
    expect(await segredosVistos(MARTA)).toHaveLength(4)
  })

  it('a mestra lê todos os blocos privados', async () => {
    expect(await segredosVistos(MARTA)).toEqual([
      'segredo de jogador de personagem-da-bia',
      'segredo de jogador de personagem-do-outro',
      'segredo de mestre de personagem-da-bia',
      'segredo de mestre de personagem-do-outro',
    ])
  })

  it('jogador promovido a mestre passa a ver; rebaixado, deixa de ver', async () => {
    await como(ARTHUR, `update public.perfis set papel = 'mestre' where id = '${BIA}'`)
    expect(await segredosVistos(BIA)).toHaveLength(4)
    await como(ARTHUR, `update public.perfis set papel = 'jogador' where id = '${BIA}'`)
    expect(await segredosVistos(BIA)).toEqual(['segredo de jogador de personagem-da-bia'])
  })
})

describe('permissões explícitas (sem acesso automático da API)', () => {
  it('deslogado (anon) não tem permissão em nenhuma tabela', async () => {
    for (const t of ['perfis', 'convites', 'fichas', 'fichas_privado', 'historico_fichas', 'auditoria_suporte']) {
      await db.exec('set role anon')
      await expect(db.query(`select 1 from public.${t}`)).rejects.toThrow(/permission denied/)
      await db.exec('reset role')
    }
  })

  it('RLS ligada em todas as tabelas', async () => {
    const { rows } = await db.query<{ relname: string; relrowsecurity: boolean }>(
      `select relname, relrowsecurity from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r' order by 1`,
    )
    expect(rows).toEqual([
      { relname: 'auditoria_suporte', relrowsecurity: true },
      { relname: 'convites', relrowsecurity: true },
      { relname: 'fichas', relrowsecurity: true },
      { relname: 'fichas_privado', relrowsecurity: true },
      { relname: 'historico_fichas', relrowsecurity: true },
      { relname: 'perfis', relrowsecurity: true },
    ])
  })
})

// Pedido do Arthur (2026-12-14): convite com papel, um só host, host não mexe em si mesmo.
describe('convites com papel e host único', () => {
  it('convidado como mestre já nasce mestre no primeiro login', async () => {
    await como(ARTHUR, `insert into public.convites (email, papel) values ('nova.mestra@exemplo.com', 'mestre')`)
    const NOVA = '00000000-0000-0000-0000-0000000000ee'
    await db.exec(`insert into auth.users values ('${NOVA}', 'Nova.Mestra@exemplo.com')`)
    const [p] = await como<{ papel: string; admin: boolean }>(NOVA, 'select papel, admin from public.perfis')
    expect(p).toEqual({ papel: 'mestre', admin: false })
  })

  it('não é possível criar um segundo admin, nem pelo SQL Editor', async () => {
    await expect(db.exec(`update public.perfis set admin = true where id = '${MARTA}'`)).rejects.toThrow(/um_so_host/)
  })

  it('o site não dá nem tira admin de ninguém (nem o host)', async () => {
    await expect(como(ARTHUR, `update public.perfis set admin = true where id = '${OUTRO}'`)).rejects.toThrow()
    await expect(como(ARTHUR, `update public.perfis set admin = false where id = '${ARTHUR}'`)).rejects.toThrow()
  })

  it('o host não muda o próprio papel', async () => {
    await como(ARTHUR, `update public.perfis set papel = 'mestre' where id = '${ARTHUR}'`)
    const [p] = await como<{ papel: string }>(ARTHUR, `select papel from public.perfis where id = '${ARTHUR}'`)
    expect(p.papel).toBe('jogador')
  })

  it('o host muda o papel dos outros; ninguém mais muda', async () => {
    await como(MARTA, `update public.perfis set papel = 'jogador' where id = '${OUTRO}'`)
    await como(ARTHUR, `update public.perfis set papel = 'mestre' where id = '${BIA}'`)
    const [bia] = await como<{ papel: string }>(BIA, 'select papel from public.perfis')
    expect(bia.papel).toBe('mestre')
  })

  it('SQL Editor (sem usuário logado) ainda troca o host', async () => {
    await db.exec(`update public.perfis set admin = false where id = '${ARTHUR}'; update public.perfis set admin = true where id = '${MARTA}'`)
    const { rows } = await db.query<{ id: string }>('select id from public.perfis where admin')
    expect(rows).toEqual([{ id: MARTA }])
  })
})
