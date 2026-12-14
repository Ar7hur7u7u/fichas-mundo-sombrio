import { useState, type FormEvent } from 'react'
import f from '../components/Ficha.module.css'
import { ATRIBUTOS, montarFicha, slugDe, type EntradaFicha } from './montarFicha.ts'
import s from './Online.module.css'
import { supabase } from './supabase.ts'

// Nomes dos recursos que aparecem na mesa (CLAUDE.md). Só atalhos: cada ficha escolhe os seus,
// e o máximo fica pendente se o jogador não souber.
const SUGESTOES = ['PV', 'PE', 'PD', 'Sanidade']

const INICIAL: EntradaFicha = {
  nome: '',
  jogador: '',
  classe: '',
  nex: '',
  atributos: { AGI: '', FOR: '', INT: '', PRE: '', VIG: '' },
  recursos: [],
}

/** Criação da ficha pelo próprio jogador, no molde da ficha do Dakota. Habilidades e itens vêm depois. */
export function NovaFicha() {
  const [e, setE] = useState(INICIAL)
  const [erro, setErro] = useState<string | null>(null)
  const [salvando, setSalvando] = useState(false)

  const mudar = <K extends keyof EntradaFicha>(k: K, v: EntradaFicha[K]) => setE((x) => ({ ...x, [k]: v }))
  const mudarRecurso = (i: number, campo: 'nome' | 'max', v: string) =>
    mudar('recursos', e.recursos.map((r, j) => (j === i ? { ...r, [campo]: v } : r)))
  const nomesRecursos = new Set(e.recursos.map((r) => slugDe(r.nome)))

  async function salvar(ev: FormEvent) {
    ev.preventDefault()
    setErro(null)
    let ficha
    try {
      ficha = montarFicha(e)
    } catch (x) {
      return setErro((x as Error).message)
    }
    setSalvando(true)
    // Slug já usado por outra ficha: tenta nome-2, nome-3...
    for (let n = 1; n <= 20; n++) {
      const slug = n === 1 ? ficha.slug : `${ficha.slug}-${n}`
      const { error } = await supabase!.from('fichas').insert({ slug, dados: { ...ficha, slug } })
      if (!error) {
        location.hash = `#/${slug}`
        return
      }
      if (error.code !== '23505') {
        setSalvando(false)
        return setErro(error.message)
      }
    }
    setSalvando(false)
    setErro('Não consegui gerar um endereço livre para esse nome. Tente outro nome.')
  }

  return (
    <main className={f.pagina}>
      <a className={f.voltar} href="#/">← Personagens</a>
      <header className={f.topo}>
        <p className={f.sobretitulo}>Nova ficha</p>
        <h1 className={f.titulo}>Criar personagem</h1>
        <p className={s.dica}>O que você ainda não souber, deixe em branco: fica marcado como pendente.</p>
      </header>

      <form className={s.form} onSubmit={salvar}>
        <label className={s.campo}>
          <span>Nome do personagem *</span>
          <input required value={e.nome} onChange={(x) => mudar('nome', x.target.value)} />
        </label>
        <label className={s.campo}>
          <span>Seu nome (jogador)</span>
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

        <fieldset className={s.campo} style={{ border: 0, padding: 0, margin: 0 }}>
          <span>Atributos</span>
          <div className={s.grade5}>
            {ATRIBUTOS.map((a) => (
              <label key={a} className={s.campo}>
                <span style={{ textAlign: 'center' }}>{a}</span>
                <input
                  inputMode="numeric"
                  aria-label={a}
                  value={e.atributos[a]}
                  onChange={(x) => mudar('atributos', { ...e.atributos, [a]: x.target.value })}
                />
              </label>
            ))}
          </div>
        </fieldset>

        <fieldset className={s.campo} style={{ border: 0, padding: 0, margin: 0 }}>
          <span>Recursos (só os que o seu personagem usa)</span>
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
              <button
                type="button"
                className={f.botaoSecundario}
                aria-label={`Remover ${r.nome || 'recurso'}`}
                onClick={() => mudar('recursos', e.recursos.filter((_, j) => j !== i))}
              >
                ✕
              </button>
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
        </fieldset>

        {erro && <p className={s.aviso} role="alert">{erro}</p>}
        <button className={s.botao} disabled={salvando}>{salvando ? 'Salvando…' : 'Criar ficha'}</button>
      </form>
    </main>
  )
}
