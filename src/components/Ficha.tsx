import type { ReactNode } from 'react'
import type { AtributoId, Ficha as TFicha, Item, Limite } from '../../data/schema.ts'
import { useEstadoSessao } from '../lib/estadoLocal.ts'
import { Valor } from './Pendente.tsx'
import s from './Ficha.module.css'

const ATRIBUTOS: AtributoId[] = ['AGI', 'FOR', 'INT', 'PRE', 'VIG']
const LIMITE: Record<Exclude<Limite, 'livre'>, string> = { sessao: 'por sessão', batalha: 'por batalha', cena: 'por cena' }

/** `acoes` e `rodape`: extras do modo online (editar, arquivar, histórico). */
export function Ficha({ ficha, acoes, rodape }: { ficha: TFicha; acoes?: ReactNode; rodape?: ReactNode }) {
  const { estado, atualizar, resetar } = useEstadoSessao(ficha.slug)

  const gastar = (nome: string, max: number, delta: number) =>
    atualizar((e) => {
      const atual = e.usosGastos[nome] ?? 0
      const novo = Math.min(max, Math.max(0, atual + delta))
      return { ...e, usosGastos: { ...e.usosGastos, [nome]: novo } }
    })

  return (
    <main className={s.pagina}>
      <a className={s.voltar} href="#/">← Personagens</a>

      <header className={s.topo}>
        <p className={s.sobretitulo}>
          {ficha.tipo}
          {ficha.jogador && ` · jogador: ${ficha.jogador}`}
        </p>
        <h1 className={s.titulo}>{ficha.nome}</h1>
        <dl className={s.linhaInfo}>
          <div><dt>Classe</dt><dd><Valor valor={ficha.classe.valor} /></dd></div>
          <div><dt>NEX</dt><dd><Valor valor={ficha.nex.valor === null ? null : `${ficha.nex.valor}%`} /></dd></div>
        </dl>
        {acoes}
      </header>

      <section className={s.secao}>
        <h2>Atributos</h2>
        <ul className={s.atributos}>
          {ATRIBUTOS.map((a) => (
            <li key={a}>
              <span className={s.atributoSigla}>{a}</span>
              <span className={s.atributoValor}><Valor valor={ficha.atributos[a].valor} /></span>
            </li>
          ))}
        </ul>
      </section>

      <section className={s.secao}>
        <h2>Recursos</h2>
        <ul className={s.lista}>
          {ficha.recursos.map((r) => (
            <li key={r.id} className={s.linhaRecurso}>
              <span>{r.nome}</span>
              <span>máx. <Valor valor={r.max} /></span>
            </li>
          ))}
        </ul>
      </section>

      {ficha.pericias.length > 0 && (
        <section className={s.secao}>
          <h2>Perícias</h2>
          <ul className={s.lista}>
            {ficha.pericias.map((p) => (
              <li key={p.nome} className={s.linhaRecurso}>
                <span>{p.nome}{p.atributo && ` (${p.atributo})`}</span>
                <span><Valor valor={p.bonus === null ? null : `+${p.bonus}`} /></span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className={s.secao}>
        <div className={s.secaoTopo}>
          <h2>Habilidades</h2>
          <button type="button" className={s.botaoSecundario} onClick={resetar}>
            Resetar para a ficha
          </button>
        </div>
        <ul className={s.lista}>
          {ficha.habilidades.map((h) => {
            const gastos = estado.usosGastos[h.nome] ?? 0
            return (
              <li key={h.nome} className={s.bloco}>
                <h3>{h.nome}</h3>
                <p>{h.descricao}</p>
                {h.origem && <p className={s.meta}>Origem: {h.origem}</p>}
                {(h.custo || h.alcance) && (
                  <p className={s.meta}>
                    {h.custo && `Custo: ${h.custo}`}
                    {h.custo && h.alcance && ' · '}
                    {h.alcance && `Alcance: ${h.alcance}`}
                  </p>
                )}
                {h.limite === 'livre' && <p className={s.meta}>Uso livre</p>}
                {h.limite && h.limite !== 'livre' && h.usos && (
                  <div className={s.usos}>
                    <span>
                      {h.usos - gastos}/{h.usos} {LIMITE[h.limite]}
                    </span>
                    <button
                      type="button"
                      aria-label={`Desfazer uso de ${h.nome}`}
                      onClick={() => gastar(h.nome, h.usos!, -1)}
                      disabled={gastos === 0}
                    >
                      −
                    </button>
                    <button type="button" onClick={() => gastar(h.nome, h.usos!, 1)} disabled={gastos >= h.usos}>
                      Usar
                    </button>
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      </section>

      <BlocoItens titulo="Marcas e sequelas" itens={ficha.marcas_e_sequelas} />
      <BlocoItens titulo="Inventário" itens={ficha.inventario} />

      {ficha.notas.length > 0 && (
        <section className={s.secao}>
          <h2>Anotações</h2>
          {ficha.notas.map((n, i) => (
            <p key={i}>
              {n.teoria && <strong>Teoria: </strong>}
              {n.texto}
            </p>
          ))}
        </section>
      )}
      {rodape}
    </main>
  )
}

function BlocoItens({ titulo, itens }: { titulo: string; itens: Item[] }) {
  if (itens.length === 0) return null
  return (
    <section className={s.secao}>
      <h2>{titulo}</h2>
      <ul className={s.lista}>
        {itens.map((i) => (
          <li key={i.nome} className={s.bloco}>
            <h3>{i.nome}</h3>
            {i.descricao && <p>{i.descricao}</p>}
          </li>
        ))}
      </ul>
    </section>
  )
}
