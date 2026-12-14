import { leitor, resultados } from '../lib/fichas.ts'
import { Valor } from './Pendente.tsx'
import s from './Ficha.module.css'

export function ListaPersonagens() {
  return (
    <main className={s.pagina}>
      <header className={s.topo}>
        <p className={s.sobretitulo}>Mundo Sombrio</p>
        <h1 className={s.titulo}>Personagens</h1>
        {leitor.papel === 'mestre' && (
          <p className={s.avisoLocal}>
            Modo local (npm run dev): mostrando tudo, inclusive conteúdo de mestre e data/privado/. O site
            publicado mostra só o público.
          </p>
        )}
      </header>
      <ul className={s.cards}>
        {resultados.map((r) =>
          r.ok ? (
            <li key={r.ficha.slug}>
              <a className={s.card} href={`#/${r.ficha.slug}`}>
                <span className={s.cardNome}>
                  {r.ficha.nome}
                  {r.comPrivado && <span className={s.seloPrivado}> + privado</span>}
                </span>
                <span className={s.cardInfo}>
                  {r.ficha.tipo}
                  {r.ficha.jogador && ` · ${r.ficha.jogador}`} · Classe: <Valor valor={r.ficha.classe.valor} />
                </span>
              </a>
            </li>
          ) : (
            <li key={r.arquivo} className={s.erro}>
              <strong>{r.arquivo} inválida</strong>
              <pre>{r.erro}</pre>
            </li>
          ),
        )}
      </ul>
    </main>
  )
}
