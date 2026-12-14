// Banco de teste: PGlite (Postgres em memória) com o mínimo do Supabase simulado
// e todas as migrações aplicadas em ordem, como no projeto real.
import { readdirSync, readFileSync } from 'node:fs'
import { PGlite } from '@electric-sql/pglite'

const ler = (p: string) => readFileSync(new URL(p, import.meta.url), 'utf8')
const SIMULADO = ler('./auth-simulado.sql')
const MIGRACOES = readdirSync(new URL('../migrations/', import.meta.url))
  .filter((a) => a.endsWith('.sql'))
  .sort()
  .map((a) => ler(`../migrations/${a}`))

export const ARTHUR = '00000000-0000-0000-0000-00000000000a' // host (jogador + admin)
export const MARTA = '00000000-0000-0000-0000-00000000000b' // mestre
export const OUTRO = '00000000-0000-0000-0000-00000000000c' // jogador
export const BIA = '00000000-0000-0000-0000-00000000000d' // jogador

export async function criarBanco() {
  const db = new PGlite()
  await db.exec(SIMULADO)
  for (const m of MIGRACOES) await db.exec(m)
  await db.exec(`
    insert into auth.users values ('${ARTHUR}', 'arthur@exemplo.com'), ('${MARTA}', 'marta@exemplo.com'),
      ('${OUTRO}', 'outro@exemplo.com'), ('${BIA}', 'bia@exemplo.com');
    update public.perfis set admin = true where id = '${ARTHUR}';
    update public.perfis set papel = 'mestre' where id = '${MARTA}';
  `)

  /** Roda `sql` como o usuário logado `id` (role authenticated), ou como o serviço de auth. */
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

  return { db, como }
}

/** Ficha mínima válida no formato de data/schema.ts (só o que os testes de banco precisam). */
export const fichaJson = (slug: string, extra: Record<string, unknown> = {}) =>
  JSON.stringify({ slug, nome: slug, tipo: 'PJ', visibilidade: 'publico', habilidades: [], ...extra })
