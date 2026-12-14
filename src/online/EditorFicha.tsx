import { useState, type FormEvent, type ReactNode } from 'react'
import { FichaSchema, type Ficha, type Item, type Limite, type Nota, type Visibilidade } from '../../data/schema.ts'
import f from '../components/Ficha.module.css'
import { formParaHabilidade, habilidadeParaForm, itemLimpo, notaLimpa, type HabilidadeForm } from './blocos.ts'
import { dividir } from './dividirFicha.ts'
import { ATRIBUTOS, fichaParaEntrada, montarFicha, slugDe, type EntradaFicha } from './montarFicha.ts'
import s from './Online.module.css'
import { supabase } from './supabase.ts'
import type { Perfil } from './useSessao.ts'

// Nomes dos recursos que aparecem na mesa (CLAUDE.md). Só atalhos: o máximo fica pendente se em branco.
const SUGESTOES = ['PV', 'PE', 'PD', 'Sanidade']
const LIMITES: { valor: '' | Limite; rotulo: string }[] = [
  { valor: '', rotulo: 'Sem limite definido' },
  { valor: 'livre', rotulo: 'Livre' },
  { valor: 'cena', rotulo: 'Por cena' },
  { valor: 'batalha', rotulo: 'Por batalha' },
  { valor: 'sessao', rotulo: 'Por sessão' },
]

const ENTRADA_VAZIA: EntradaFicha = {
  nome: '',
  jogador: '',
  classe: '',
  nex: '',
  atributos: { AGI: '', FOR: '', INT: '', PRE: '', VIG: '' },
  recursos: [],
}

export type FichaExistente = { id: string; ficha: Ficha; oculta: boolean }

/**
 * Cria ou edita uma ficha. O jogador edita tudo da própria ficha menos os blocos "mestre",
 * que ele nem recebe do banco. A mestra também marca blocos "mestre", cria NPC e oculta.
 * Quem garante isso é o banco (RLS + triggers); a tela só não oferece o que seria recusado.
 */
export function EditorFicha({ perfil, existente, npc = false }: { perfil: Perfil; existente?: FichaExistente; npc?: boolean }) {
  const mestre = perfil.papel === 'mestre'
  const inicial = existente?.ficha
  const [e, setE] = useState<EntradaFicha>(inicial ? fichaParaEntrada(inicial) : ENTRADA_VAZIA)
  const [tipo, setTipo] = useState<'PJ' | 'NPC'>(inicial?.tipo ?? (npc ? 'NPC' : 'PJ'))
  const [oculta, setOculta] = useState(existente?.oculta ?? npc)
  const [habilidades, setHabilidades] = useState<HabilidadeForm[]>(inicial?.habilidades.map(habilidadeParaForm) ?? [])
  const [marcas, setMarcas] = useState<Item[]>(inicial?.marcas_e_sequelas ?? [])
  const [inventario, setInventario] = useState<Item[]>(inicial?.inventario ?? [])
  const [notas, setNotas] = useState<Nota[]>(inicial?.notas ?? [])
  const [erro, setErro] = useState<string | null>(null)
  const [salvando, setSalvando] = useState(false)

  const niveis: Visibilidade[] = mestre ? ['publico', 'jogador', 'mestre'] : ['publico', 'jogador']
  const mudar = <K extends keyof EntradaFicha>(k: K, v: EntradaFicha[K]) => setE((x) => ({ ...x, [k]: v }))
  const mudarRecurso = (i: number, campo: 'nome' | 'max', v: string) =>
    mudar('recursos', e.recursos.map((r, j) => (j === i ? { ...r, [campo]: v } : r)))
  const nomesRecursos = new Set(e.recursos.map((r) => slugDe(r.nome)))

  function montar(slug: string): Ficha {
    const base = montarFicha(e, slug)
    const r = FichaSchema.safeParse({
      ...base,
      tipo,
      pericias: inicial?.pericias ?? [], // formato de perícia ainda pendente: preserva o que existe
      historico: inicial?.historico ?? [],
      habilidades: habilidades.filter((h) => h.nome.trim()).map(formParaHabilidade),
      marcas_e_sequelas: marcas.filter((i) => i.nome.trim()).map(itemLimpo),
      inventario: inventario.filter((i) => i.nome.trim()).map(itemLimpo),
      notas: notas.filter((n) => n.texto.trim()).map(notaLimpa),
    })
    if (!r.success) throw new Error(r.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('\n'))
    return r.data
  }

  async function gravarPrivados(fichaId: string, ficha: Ficha) {
    const { jogador, mestre: blocosMestre } = dividir(ficha)
    const linhas = [{ ficha_id: fichaId, visibilidade: 'jogador', dados: jogador }]
    // Só a mestra envia a linha "mestre"; o jogador nunca a recebe nem a sobrescreve.
    if (mestre) linhas.push({ ficha_id: fichaId, visibilidade: 'mestre', dados: blocosMestre })
    const { error } = await supabase!.from('fichas_privado').upsert(linhas, { onConflict: 'ficha_id,visibilidade' })
    if (error) throw new Error(error.message)
  }

  async function salvar(ev: FormEvent) {
    ev.preventDefault()
    setErro(null)
    setSalvando(true)
    try {
      if (existente) {
        const ficha = montar(existente.ficha.slug)
        const mudancas: Record<string, unknown> = { dados: dividir(ficha).publico }
        if (mestre) mudancas.oculta = oculta
        const { error } = await supabase!.from('fichas').update(mudancas).eq('id', existente.id)
        if (error) throw new Error(error.message)
        await gravarPrivados(existente.id, ficha)
        location.hash = `#/${ficha.slug}`
        return
      }
      const ficha0 = montar(slugDe(e.nome) || 'x')
      // Slug já usado por outra ficha: tenta nome-2, nome-3...
      for (let n = 1; n <= 20; n++) {
        const slug = n === 1 ? ficha0.slug : `${ficha0.slug}-${n}`
        const ficha = { ...ficha0, slug }
        const { data, error } = await supabase!
          .from('fichas')
          .insert({ slug, dados: dividir(ficha).publico, ...(mestre && { oculta }) })
          .select('id')
          .single()
        if (!error) {
          await gravarPrivados(data.id, ficha)
          location.hash = `#/${slug}`
          return
        }
        if (error.code !== '23505') throw new Error(error.message)
        if (error.message.includes('um_pj_ativo_por_jogador')) throw new Error('Você já tem uma ficha ativa. Arquive a atual para criar outra.')
      }
      throw new Error('Não consegui gerar um endereço livre para esse nome. Tente outro nome.')
    } catch (x) {
      setErro((x as Error).message)
    } finally {
      setSalvando(false)
    }
  }

  const voltar = existente ? `#/${existente.ficha.slug}` : '#/'

  return (
    <main className={f.pagina}>
      <a className={f.voltar} href={voltar}>← Voltar</a>
      <header className={f.topo}>
        <p className={f.sobretitulo}>{existente ? 'Editar ficha' : tipo === 'NPC' ? 'Novo NPC' : 'Nova ficha'}</p>
        <h1 className={f.titulo}>{existente ? existente.ficha.nome : 'Criar personagem'}</h1>
        <p className={s.dica}>
          O que você ainda não souber, deixe em branco: fica marcado como pendente. Toda alteração fica registrada no histórico.
        </p>
      </header>

      <form className={s.form} onSubmit={salvar}>
        {mestre && (
          <div className={s.linha}>
            <label className={s.campo}>
              <span>Tipo</span>
              <select value={tipo} onChange={(x) => setTipo(x.target.value as 'PJ' | 'NPC')}>
                <option value="PJ">PJ</option>
                <option value="NPC">NPC</option>
              </select>
            </label>
            <label className={s.marcar}>
              <input type="checkbox" checked={oculta} onChange={(x) => setOculta(x.target.checked)} />
              <span>Oculta dos jogadores</span>
            </label>
          </div>
        )}

        <label className={s.campo}>
          <span>Nome do personagem *</span>
          <input required value={e.nome} onChange={(x) => mudar('nome', x.target.value)} />
        </label>
        <label className={s.campo}>
          <span>{tipo === 'NPC' ? 'Jogador (deixe em branco para NPC)' : 'Seu nome (jogador)'}</span>
          <input value={e.jogador} onChange={(x) => mudar('jogador', x.target.value)} />
        </label>
        <div className={s.linha}>
          <label className={s.campo}>
            <span>Classe</span>
            <input value={e.classe} onChange={(x) => mudar('classe', x.target.value)} />
          </label>
          <label className={s.campo}>
            <span>NEX (%)</span>
            <input inputMode="numeric" value={e.nex} onChange={(x) => mudar('nex', x.target.value)} />
          </label>
        </div>

        <Grupo titulo="Atributos">
          <div className={s.grade5}>
            {ATRIBUTOS.map((a) => (
              <label key={a} className={s.campo}>
                <span style={{ textAlign: 'center' }}>{a}</span>
                <input
                  inputMode="numeric"
                  value={e.atributos[a]}
                  onChange={(x) => mudar('atributos', { ...e.atributos, [a]: x.target.value })}
                />
              </label>
            ))}
          </div>
        </Grupo>

        <Grupo titulo="Recursos (só os que o personagem usa)">
          {e.recursos.map((r, i) => (
            <div key={i} className={s.linha}>
              <label className={s.campo}>
                <span>Nome</span>
                <input value={r.nome} onChange={(x) => mudarRecurso(i, 'nome', x.target.value)} />
              </label>
              <label className={s.campo}>
                <span>Máximo</span>
                <input inputMode="numeric" value={r.max} onChange={(x) => mudarRecurso(i, 'max', x.target.value)} />
              </label>
              <Remover rotulo={r.nome || 'recurso'} onClick={() => mudar('recursos', e.recursos.filter((_, j) => j !== i))} />
            </div>
          ))}
          <div className={s.barra}>
            {SUGESTOES.filter((n) => !nomesRecursos.has(slugDe(n))).map((n) => (
              <button key={n} type="button" className={f.botaoSecundario} onClick={() => mudar('recursos', [...e.recursos, { nome: n, max: '' }])}>
                + {n}
              </button>
            ))}
            <button type="button" className={f.botaoSecundario} onClick={() => mudar('recursos', [...e.recursos, { nome: '', max: '' }])}>
              + Outro
            </button>
          </div>
        </Grupo>

        <Grupo titulo="Habilidades e rituais">
          {habilidades.map((h, i) => {
            const set = (m: Partial<HabilidadeForm>) => setHabilidades((l) => l.map((x, j) => (j === i ? { ...x, ...m } : x)))
            return (
              <fieldset key={i} className={s.cartao}>
                <div className={s.linha}>
                  <label className={s.campo}>
                    <span>Nome</span>
                    <input value={h.nome} onChange={(x) => set({ nome: x.target.value })} />
                  </label>
                  <Remover rotulo={h.nome || 'habilidade'} onClick={() => setHabilidades((l) => l.filter((_, j) => j !== i))} />
                </div>
                <label className={s.campo}>
                  <span>Descrição</span>
                  <textarea rows={2} value={h.descricao} onChange={(x) => set({ descricao: x.target.value })} />
                </label>
                <div className={s.linha}>
                  <label className={s.campo}>
                    <span>Limite de uso</span>
                    <select value={h.limite} onChange={(x) => set({ limite: x.target.value as HabilidadeForm['limite'] })}>
                      {LIMITES.map((l) => (
                        <option key={l.valor} value={l.valor}>{l.rotulo}</option>
                      ))}
                    </select>
                  </label>
                  {h.limite !== '' && h.limite !== 'livre' && (
                    <label className={s.campo}>
                      <span>Usos</span>
                      <input inputMode="numeric" value={h.usos} onChange={(x) => set({ usos: x.target.value })} />
                    </label>
                  )}
                </div>
                <div className={s.linha}>
                  <label className={s.campo}>
                    <span>Custo</span>
                    <input value={h.custo} onChange={(x) => set({ custo: x.target.value })} />
                  </label>
                  <label className={s.campo}>
                    <span>Alcance</span>
                    <input value={h.alcance} onChange={(x) => set({ alcance: x.target.value })} />
                  </label>
                </div>
                <label className={s.campo}>
                  <span>Origem</span>
                  <input value={h.origem} onChange={(x) => set({ origem: x.target.value })} />
                </label>
                <Nivel niveis={niveis} valor={h.visibilidade} onChange={(v) => set({ visibilidade: v })} />
              </fieldset>
            )
          })}
          <Adicionar
            rotulo="habilidade"
            onClick={() =>
              setHabilidades((l) => [...l, { nome: '', descricao: '', limite: '', usos: '', custo: '', alcance: '', origem: '', visibilidade: 'publico' }])
            }
          />
        </Grupo>

        <ListaItens titulo="Marcas e sequelas" itens={marcas} setItens={setMarcas} niveis={niveis} />
        <ListaItens titulo="Inventário" itens={inventario} setItens={setInventario} niveis={niveis} />

        <Grupo titulo="Anotações">
          {notas.map((n, i) => {
            const set = (m: Partial<Nota>) => setNotas((l) => l.map((x, j) => (j === i ? { ...x, ...m } : x)))
            return (
              <fieldset key={i} className={s.cartao}>
                <div className={s.linha}>
                  <label className={s.campo}>
                    <span>Texto</span>
                    <textarea rows={2} value={n.texto} onChange={(x) => set({ texto: x.target.value })} />
                  </label>
                  <Remover rotulo="anotação" onClick={() => setNotas((l) => l.filter((_, j) => j !== i))} />
                </div>
                <label className={s.marcar}>
                  <input type="checkbox" checked={!!n.teoria} onChange={(x) => set({ teoria: x.target.checked })} />
                  <span>É teoria (não fato confirmado)</span>
                </label>
                <Nivel niveis={niveis} valor={n.visibilidade} onChange={(v) => set({ visibilidade: v })} />
              </fieldset>
            )
          })}
          <Adicionar rotulo="anotação" onClick={() => setNotas((l) => [...l, { texto: '', visibilidade: 'jogador' }])} />
        </Grupo>

        {erro && <p className={s.aviso} role="alert">{erro}</p>}
        <button className={s.botao} disabled={salvando}>{salvando ? 'Salvando…' : existente ? 'Salvar alterações' : 'Criar ficha'}</button>
      </form>
    </main>
  )
}

const ROTULO_NIVEL: Record<Visibilidade, string> = { publico: 'Todos veem', jogador: 'Só o dono e a mestra', mestre: 'Só a mestra' }

function Nivel({ niveis, valor, onChange }: { niveis: Visibilidade[]; valor: Visibilidade; onChange: (v: Visibilidade) => void }) {
  return (
    <label className={s.campo}>
      <span>Quem vê</span>
      <select value={valor} onChange={(x) => onChange(x.target.value as Visibilidade)}>
        {niveis.map((n) => (
          <option key={n} value={n}>{ROTULO_NIVEL[n]}</option>
        ))}
      </select>
    </label>
  )
}

function ListaItens({ titulo, itens, setItens, niveis }: { titulo: string; itens: Item[]; setItens: (f: (l: Item[]) => Item[]) => void; niveis: Visibilidade[] }) {
  return (
    <Grupo titulo={titulo}>
      {itens.map((it, i) => {
        const set = (m: Partial<Item>) => setItens((l) => l.map((x, j) => (j === i ? { ...x, ...m } : x)))
        return (
          <fieldset key={i} className={s.cartao}>
            <div className={s.linha}>
              <label className={s.campo}>
                <span>Nome</span>
                <input value={it.nome} onChange={(x) => set({ nome: x.target.value })} />
              </label>
              <Remover rotulo={it.nome || 'item'} onClick={() => setItens((l) => l.filter((_, j) => j !== i))} />
            </div>
            <label className={s.campo}>
              <span>Descrição</span>
              <input value={it.descricao ?? ''} onChange={(x) => set({ descricao: x.target.value })} />
            </label>
            <Nivel niveis={niveis} valor={it.visibilidade} onChange={(v) => set({ visibilidade: v })} />
          </fieldset>
        )
      })}
      <Adicionar rotulo={titulo.toLowerCase()} onClick={() => setItens((l) => [...l, { nome: '', visibilidade: 'publico' }])} />
    </Grupo>
  )
}

function Grupo({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <fieldset className={s.grupo}>
      <legend>{titulo}</legend>
      {children}
    </fieldset>
  )
}

function Remover({ rotulo, onClick }: { rotulo: string; onClick: () => void }) {
  return (
    <button type="button" className={f.botaoSecundario} aria-label={`Remover ${rotulo}`} onClick={onClick}>
      ✕
    </button>
  )
}

function Adicionar({ rotulo, onClick }: { rotulo: string; onClick: () => void }) {
  return (
    <div className={s.barra}>
      <button type="button" className={f.botaoSecundario} onClick={onClick}>+ Adicionar {rotulo}</button>
    </div>
  )
}
