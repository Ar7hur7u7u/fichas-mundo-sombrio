import { useEffect, useState } from 'react'
import { FichaSchema, type Ficha } from '../../data/schema.ts'
import { Valor } from '../components/Pendente.tsx'
import f from '../components/Ficha.module.css'
import s from './Online.module.css'
import { supabase } from './supabase.ts'
import type { Perfil } from './useSessao.ts'

type Linha = { slug: string; dono: string; arquivada: boolean; oculta: boolean; ficha: Ficha | null }

export function ListaOnline({ perfil, auditoria, somenteLeitura }: { perfil: Perfil; auditoria: boolean; somenteLeitura: boolean }) {
  const [linhas, setLinhas] = useState<Linha[] | { erro: string } | null>(null)

  useEffect(() => {
    supabase!
      .from('fichas')
      .select('slug, dono, arquivada, oculta, dados')
      .order('slug')
      .then(({ data, error }) => {
        if (error) return setLinhas({ erro: error.message })
        setLinhas(
          data.map((l) => ({ slug: l.slug, dono: l.dono, arquivada: l.arquivada, oculta: l.oculta, ficha: FichaSchema.safeParse(l.dados).data ?? null })),
        )
      })
  }, [])

  const mestre = perfil.papel === 'mestre'
  const lista = Array.isArray(linhas) ? linhas : []
  const minhaAtiva = lista.some((l) => l.dono === perfil.id && !l.arquivada && l.ficha?.tipo === 'PJ')
  const ativas = lista.filter((l) => !l.arquivada)
  const arquivadas = lista.filter((l) => l.arquivada && (mestre || l.dono === perfil.id))

  return (
    <main className={f.pagina}>
      <header className={f.topo}>
        <p className={f.sobretitulo}>Mundo Sombrio</p>
        <h1 className={f.titulo}>Personagens</h1>
        <div className={s.barra}>
          <span className={s.quem}>
            {perfil.email}
            {mestre && <span className={s.selo}>mestre</span>}
            {perfil.admin && <span className={s.selo}>host</span>}
          </span>
          {perfil.admin && <a className={s.botaoLink} href="#/usuarios">Usuários</a>}
          {auditoria && <a className={s.botaoLink} href="#/auditoria">Auditoria</a>}
          <button type="button" className={f.botaoSecundario} onClick={() => supabase!.auth.signOut()}>Sair</button>
        </div>
      </header>

      {linhas === null && <p>Carregando…</p>}
      {linhas && 'erro' in linhas && <p className={s.aviso}>Erro ao carregar as fichas: {linhas.erro}</p>}
      {Array.isArray(linhas) && (
        <>
          <div className={s.barra}>
            {!somenteLeitura && !minhaAtiva && <a className={s.botaoPrincipal} href="#/nova">Criar minha ficha</a>}
            {!somenteLeitura && mestre && <a className={s.botaoLink} href="#/nova-npc">Novo NPC</a>}
          </div>
          {ativas.length === 0 && <p className={s.dica}>Nenhuma ficha ainda.</p>}
          <Cards linhas={ativas} perfil={perfil} />
          {arquivadas.length > 0 && (
            <details className={f.secao}>
              <summary>Arquivadas ({arquivadas.length})</summary>
              <Cards linhas={arquivadas} perfil={perfil} />
            </details>
          )}
        </>
      )}
    </main>
  )
}

function Cards({ linhas, perfil }: { linhas: Linha[]; perfil: Perfil }) {
  return (
    <ul className={f.cards}>
      {linhas.map((l) => (
        <li key={l.slug}>
          <a className={f.card} href={`#/${l.slug}`}>
            <span className={f.cardNome}>
              {l.ficha?.nome ?? l.slug}
              {l.dono === perfil.id && l.ficha?.tipo === 'PJ' && <span className={f.seloPrivado}> · sua</span>}
              {l.oculta && <span className={f.seloPrivado}> · oculta</span>}
            </span>
            {l.ficha ? (
              <span className={f.cardInfo}>
                {l.ficha.tipo}
                {l.ficha.jogador && ` · ${l.ficha.jogador}`} · Classe: <Valor valor={l.ficha.classe.valor} />
              </span>
            ) : (
              <span className={f.cardInfo}>Ficha em formato inválido</span>
            )}
          </a>
        </li>
      ))}
    </ul>
  )
}
