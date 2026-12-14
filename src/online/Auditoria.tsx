import { useEffect, useState } from 'react'
import f from '../components/Ficha.module.css'
import s from './Online.module.css'
import { supabase } from './supabase.ts'

type Linha = { id: number; host_email: string; visualizado_email: string; permite_edicao: boolean; inicio: string; fim: string | null }

const data = (t: string | null) => (t ? new Date(t).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : 'em andamento')

/** Auditoria do modo suporte. A mestra lê tudo; o host lê as próprias (garantido pela RLS). */
export function Auditoria() {
  const [linhas, setLinhas] = useState<Linha[] | { erro: string } | null>(null)
  useEffect(() => {
    supabase!
      .rpc('ler_auditoria_suporte')
      .then(({ data: d, error }) => setLinhas(error ? { erro: error.message } : (d as Linha[])))
  }, [])

  return (
    <main className={f.pagina}>
      <a className={f.voltar} href="#/">← Personagens</a>
      <header className={f.topo}>
        <p className={f.sobretitulo}>Registro</p>
        <h1 className={f.titulo}>Auditoria do modo suporte</h1>
        <p className={s.dica}>Cada vez que o host vê o site como outro usuário. Ninguém altera nem apaga.</p>
      </header>
      {linhas === null && <p>Carregando…</p>}
      {linhas && 'erro' in linhas && <p className={s.aviso}>{linhas.erro}</p>}
      {Array.isArray(linhas) && (
        <ul className={s.historico} style={{ marginTop: '1rem' }}>
          {linhas.length === 0 && <li>Nenhum registro.</li>}
          {linhas.map((l) => (
            <li key={l.id}>
              {l.host_email} viu como <strong>{l.visualizado_email}</strong>
              {l.permite_edicao ? ' (com edição)' : ' (somente leitura)'}
              <br />
              {data(l.inicio)} até {data(l.fim)}
            </li>
          ))}
        </ul>
      )}
    </main>
  )
}
