import { useCallback, useEffect, useState } from 'react'
import { Ficha } from '../components/Ficha.tsx'
import f from '../components/Ficha.module.css'
import { filtrarFicha, type Leitor } from '../visibilidade.ts'
import { carregarFicha, carregarHistorico, type FichaCarregada, type LinhaHistorico } from './dados.ts'
import s from './Online.module.css'
import { supabase } from './supabase.ts'
import type { Perfil } from './useSessao.ts'

const QUEM: Record<string, string> = { dono: 'dono', mestre: 'mestra', host: 'host', sql: 'SQL Editor', outro: 'outro' }

/** Ficha do banco + ações (editar, arquivar, ocultar) + histórico de alterações. */
export function FichaOnline({ slug, perfil, somenteLeitura = false }: { slug: string; perfil: Perfil; somenteLeitura?: boolean }) {
  const [estado, setEstado] = useState<{ c: FichaCarregada; h: LinhaHistorico[] } | { erro: string } | null>(null)
  const [aviso, setAviso] = useState<string | null>(null)

  const carregar = useCallback(async () => {
    try {
      const c = await carregarFicha(slug)
      setEstado({ c, h: await carregarHistorico(c.id) })
    } catch (x) {
      setEstado({ erro: (x as Error).message })
    }
  }, [slug])

  useEffect(() => {
    let ativo = true
    void Promise.resolve().then(() => {
      if (ativo) void carregar()
    })
    return () => {
      ativo = false
    }
  }, [carregar])

  if (estado === null) return <main style={{ padding: '1.5rem' }}>Carregando…</main>
  if ('erro' in estado)
    return (
      <main style={{ padding: '1.5rem' }}>
        <p>{estado.erro}</p>
        <a href="#/">← Personagens</a>
      </main>
    )

  const { c, h } = estado
  const mestre = perfil.papel === 'mestre'
  const dono = c.dono === perfil.id
  const leitor: Leitor = mestre ? { papel: 'mestre' } : dono ? { papel: 'jogador', slug } : { papel: 'publico' }
  const ficha = filtrarFicha(c.ficha, leitor)
  if (!ficha) return <main style={{ padding: '1.5rem' }}>Ficha oculta.</main>

  async function mudar(campos: { arquivada?: boolean; oculta?: boolean }, pergunta: string) {
    if (!confirm(pergunta)) return
    const { error } = await supabase!.from('fichas').update(campos).eq('id', c.id)
    setAviso(error ? (error.message.includes('um_pj_ativo') ? 'Já existe outra ficha ativa deste jogador.' : error.message) : null)
    await carregar()
  }

  const acoes = !somenteLeitura && (dono || mestre) && (
    <div className={s.barra}>
      {c.arquivada && <span className={s.selo}>arquivada</span>}
      {c.oculta && <span className={s.selo}>oculta dos jogadores</span>}
      <a className={s.botaoLink} href={`#/${slug}/editar`}>Editar</a>
      <button
        type="button"
        className={f.botaoSecundario}
        onClick={() => mudar({ arquivada: !c.arquivada }, c.arquivada ? 'Reativar esta ficha?' : 'Arquivar esta ficha? Ela sai da lista, mas nada é apagado.')}
      >
        {c.arquivada ? 'Reativar' : 'Arquivar'}
      </button>
      {mestre && (
        <button type="button" className={f.botaoSecundario} onClick={() => mudar({ oculta: !c.oculta }, c.oculta ? 'Revelar esta ficha aos jogadores?' : 'Ocultar esta ficha dos jogadores?')}>
          {c.oculta ? 'Revelar aos jogadores' : 'Ocultar dos jogadores'}
        </button>
      )}
      {aviso && <p className={s.aviso} role="alert">{aviso}</p>}
    </div>
  )

  const rodape = h.length > 0 && (
    <section className={f.secao}>
      <h2>Histórico de alterações</h2>
      <ul className={s.historico}>
        {h.map((l) => (
          <li key={l.id}>
            {new Date(l.em).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })} · {QUEM[l.autor_papel] ?? l.autor_papel}
            {l.visibilidade === 'mestre' && ' · só mestra'}
            <br />
            <code>{l.campo}</code>: {resumo(l.antes)} → {resumo(l.depois)}
          </li>
        ))}
      </ul>
    </section>
  )

  return <Ficha key={ficha.slug} ficha={ficha} acoes={acoes} rodape={rodape} />
}

function resumo(v: unknown): string {
  if (v === null || v === undefined) return '—'
  const t = typeof v === 'string' ? v : JSON.stringify(v)
  return t.length > 80 ? `${t.slice(0, 77)}…` : t
}
