import { useEffect, useState } from 'react'
import { FichaSchema, type Ficha } from '../../data/schema.ts'
import { Valor } from '../components/Pendente.tsx'
import f from '../components/Ficha.module.css'
import s from './Online.module.css'
import { supabase } from './supabase.ts'
import type { Perfil } from './useSessao.ts'

type Linha = { slug: string; dono: string; ficha: Ficha | null }

export function ListaOnline({ perfil }: { perfil: Perfil }) {
  const [linhas, setLinhas] = useState<Linha[] | { erro: string } | null>(null)

  useEffect(() => {
    supabase!
      .from('fichas')
      .select('slug, dono, dados')
      .order('slug')
      .then(({ data, error }) => {
        if (error) return setLinhas({ erro: error.message })
        setLinhas(data.map((l) => ({ slug: l.slug, dono: l.dono, ficha: FichaSchema.safeParse(l.dados).data ?? null })))
      })
  }, [])

  const temFicha = Array.isArray(linhas) && linhas.some((l) => l.dono === perfil.id)

  return (
    <main className={f.pagina}>
      <header className={f.topo}>
        <p className={f.sobretitulo}>Mundo Sombrio</p>
        <h1 className={f.titulo}>Personagens</h1>
        <div className={s.barra}>
          <span className={s.quem}>
            {perfil.email}
            {perfil.papel === 'mestre' && <span className={s.selo}>mestre</span>}
            {perfil.admin && <span className={s.selo}>admin</span>}
          </span>
          {perfil.admin && <a className={s.botaoLink} href="#/usuarios">Usuários</a>}
          <button type="button" className={f.botaoSecundario} onClick={() => supabase!.auth.signOut()}>Sair</button>
        </div>
      </header>

      {linhas === null && <p>Carregando…</p>}
      {linhas && 'erro' in linhas && <p className={s.aviso}>Erro ao carregar as fichas: {linhas.erro}</p>}
      {Array.isArray(linhas) && (
        <>
          {!temFicha && (
            <p className={s.barra}>
              <a className={s.botao} style={{ display: 'inline-flex', alignItems: 'center', textDecoration: 'none' }} href="#/nova">
                Criar minha ficha
              </a>
            </p>
          )}
          {linhas.length === 0 && <p className={s.dica}>Nenhuma ficha ainda.</p>}
          <ul className={f.cards}>
            {linhas.map((l) => (
              <li key={l.slug}>
                <a className={f.card} href={`#/${l.slug}`}>
                  <span className={f.cardNome}>
                    {l.ficha?.nome ?? l.slug}
                    {l.dono === perfil.id && <span className={f.seloPrivado}> · sua</span>}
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
        </>
      )}
    </main>
  )
}
