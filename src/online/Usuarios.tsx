import { useCallback, useEffect, useState, type FormEvent } from 'react'
import f from '../components/Ficha.module.css'
import s from './Online.module.css'
import { supabase } from './supabase.ts'
import type { Perfil } from './useSessao.ts'

type Convite = { email: string; papel: Perfil['papel']; criado_em: string }

/**
 * Tela do host: convites e papéis dos usuários. A RLS garante que só o host lê e altera.
 * admin não é editável aqui (só pelo SQL Editor), e o host não muda o próprio papel.
 */
export function Usuarios({ eu, aoEntrarEmSuporte }: { eu: Perfil; aoEntrarEmSuporte: () => void }) {
  const [perfis, setPerfis] = useState<Perfil[]>([])
  const [convites, setConvites] = useState<Convite[]>([])
  const [novo, setNovo] = useState('')
  const [novoPapel, setNovoPapel] = useState<Perfil['papel']>('jogador')
  const [erro, setErro] = useState<string | null>(null)

  const carregar = useCallback(async () => {
    const [p, c] = await Promise.all([
      supabase!.from('perfis').select('id, email, papel, admin').order('email'),
      supabase!.from('convites').select('email, papel, criado_em').order('email'),
    ])
    setErro(p.error?.message ?? c.error?.message ?? null)
    setPerfis((p.data as Perfil[]) ?? [])
    setConvites((c.data as Convite[]) ?? [])
  }, [])

  useEffect(() => {
    // Busca inicial no banco (sistema externo); o setState acontece depois do await.
    let ativo = true
    void Promise.resolve().then(() => {
      if (ativo) void carregar()
    })
    return () => {
      ativo = false
    }
  }, [carregar])

  async function alterarPapel(id: string, papel: Perfil['papel']) {
    const { error } = await supabase!.from('perfis').update({ papel }).eq('id', id)
    if (error) setErro(error.message)
    await carregar()
  }

  // Modo suporte: o banco confere que é o host e registra na auditoria.
  async function verComo(p: Perfil) {
    const { error } = await supabase!.rpc('suporte_entrar', { alvo: p.id, permitir_edicao: false })
    if (error) return setErro(error.message)
    location.hash = '#/'
    aoEntrarEmSuporte()
  }

  async function convidar(e: FormEvent) {
    e.preventDefault()
    const { error } = await supabase!.from('convites').insert({ email: novo.trim().toLowerCase(), papel: novoPapel })
    if (error) setErro(error.code === '23505' ? 'Esse e-mail já está convidado.' : error.message)
    else setNovo('')
    await carregar()
  }

  async function desconvidar(email: string) {
    const { error } = await supabase!.from('convites').delete().eq('email', email)
    if (error) setErro(error.message)
    await carregar()
  }

  if (!eu.admin) return <main className={f.pagina}><p>Só o host acessa esta página.</p></main>

  const cadastrados = new Set(perfis.map((p) => p.email))

  return (
    <main className={f.pagina}>
      <a className={f.voltar} href="#/">← Personagens</a>
      <header className={f.topo}>
        <p className={f.sobretitulo}>Host</p>
        <h1 className={f.titulo}>Usuários</h1>
      </header>
      {erro && <p className={s.aviso} role="alert">{erro}</p>}

      <section className={f.secao}>
        <h2>Cadastrados</h2>
        <p className={s.dica}>"Mestre" vê os segredos de todas as fichas. Host é só você: só muda pelo SQL Editor.</p>
        <table className={s.tabela}>
          <thead>
            <tr><th>E-mail</th><th>Papel</th><th><span className={s.somenteLeitor}>Suporte</span></th></tr>
          </thead>
          <tbody>
            {perfis.map((p) => (
              <tr key={p.id}>
                <td>
                  {p.email}
                  {p.admin && <span className={s.selo}>host</span>}
                  {p.id === eu.id && ' (você)'}
                </td>
                <td>
                  <select
                    aria-label={`Papel de ${p.email}`}
                    value={p.papel}
                    disabled={p.id === eu.id}
                    title={p.id === eu.id ? 'O host não altera o próprio papel.' : undefined}
                    onChange={(e) => alterarPapel(p.id, e.target.value as Perfil['papel'])}
                  >
                    <option value="jogador">Jogador</option>
                    <option value="mestre">Mestre</option>
                  </select>
                </td>
                <td>
                  {p.id !== eu.id && (
                    <button type="button" className={f.botaoSecundario} onClick={() => verComo(p)}>
                      Ver como
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section className={f.secao}>
        <h2>Convites</h2>
        <p className={s.dica}>Só e-mails desta lista conseguem entrar. Depois de convidar, mande o link do site para a pessoa.</p>
        <form className={s.linha} onSubmit={convidar} style={{ marginTop: '0.75rem' }}>
          <label className={s.campo}>
            <span>E-mail</span>
            <input type="email" required value={novo} onChange={(e) => setNovo(e.target.value)} />
          </label>
          <label className={s.campo}>
            <span>Papel</span>
            <select value={novoPapel} onChange={(e) => setNovoPapel(e.target.value as Perfil['papel'])}>
              <option value="jogador">Jogador</option>
              <option value="mestre">Mestre</option>
            </select>
          </label>
          <button className={s.botao}>Convidar</button>
        </form>
        <ul className={f.lista} style={{ marginTop: '0.75rem' }}>
          {convites.map((c) => (
            <li key={c.email} className={f.linhaRecurso}>
              <span>
                {c.email} · {c.papel === 'mestre' ? 'Mestre' : 'Jogador'}
                {cadastrados.has(c.email) ? <span className={s.selo}>entrou</span> : <span className={s.selo}>aguardando</span>}
              </span>
              <button type="button" className={f.botaoSecundario} onClick={() => desconvidar(c.email)}>Remover</button>
            </li>
          ))}
        </ul>
      </section>
    </main>
  )
}
