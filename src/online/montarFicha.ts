// Monta a ficha (formato FichaSchema) a partir do formulário de criação e
// junta as partes pública/privadas que vêm do banco. Funções puras, testadas.
//
// Regra de ouro: campo em branco vira `null` + `pendente: true`. Nada é inventado.
import { FichaSchema, SobreposicaoSchema, type AtributoId, type Ficha, type Sobreposicao } from '../../data/schema.ts'
import { mesclar } from '../lib/sobreposicao.ts'

export const ATRIBUTOS: AtributoId[] = ['AGI', 'FOR', 'INT', 'PRE', 'VIG']

export type EntradaRecurso = { nome: string; max: string }
export type EntradaFicha = {
  nome: string
  jogador: string
  classe: string
  nex: string
  atributos: Record<AtributoId, string>
  recursos: EntradaRecurso[]
}

/** "Dakota Han Moreira" -> "dakota-han-moreira" (minúsculas, sem acento). */
export function slugDe(nome: string): string {
  return nome
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

const texto = (v: string) => (v.trim() ? { valor: v.trim() } : { valor: null, pendente: true })

function inteiro(v: string, campo: string) {
  if (!v.trim()) return { valor: null, pendente: true }
  const n = Number(v)
  if (!Number.isInteger(n) || n < 0) throw new Error(`${campo}: use um número inteiro (0 ou mais) ou deixe em branco.`)
  return { valor: n }
}

/** Valida com o mesmo schema do `npm run validar`. Lança Error com mensagem para a tela. */
export function montarFicha(e: EntradaFicha, slug = slugDe(e.nome)): Ficha {
  if (!e.nome.trim()) throw new Error('Dê um nome ao personagem.')
  if (!slug) throw new Error('O nome precisa ter ao menos uma letra ou número.')

  const recursos = e.recursos
    .filter((r) => r.nome.trim())
    .map((r) => {
      const max = inteiro(r.max, `Máximo de ${r.nome.trim()}`)
      return { id: slugDe(r.nome), nome: r.nome.trim(), max: max.valor, ...(max.pendente && { pendente: true }) }
    })

  const bruto = {
    slug,
    nome: e.nome.trim(),
    jogador: e.jogador.trim() || null,
    tipo: 'PJ',
    visibilidade: 'publico',
    classe: texto(e.classe),
    nex: inteiro(e.nex, 'NEX'),
    atributos: Object.fromEntries(ATRIBUTOS.map((a) => [a, inteiro(e.atributos[a], a)])),
    recursos,
    pericias: [],
    habilidades: [],
    marcas_e_sequelas: [],
    inventario: [],
    notas: [],
    historico: [],
  }
  const r = FichaSchema.safeParse(bruto)
  if (!r.success) throw new Error(r.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('\n'))
  return r.data
}

/** Junta a parte pública com as linhas privadas que a RLS deixou o usuário ler. */
export function juntar(publico: unknown, privados: { dados: unknown }[]): Ficha {
  const ficha = FichaSchema.parse(publico)
  return privados.reduce<Ficha>((f, p) => {
    const extra: Sobreposicao = SobreposicaoSchema.parse({ ...(p.dados as object), slug: f.slug })
    return mesclar(f, extra)
  }, ficha)
}

/** Inverso de montarFicha: preenche o formulário a partir de uma ficha existente. */
export function fichaParaEntrada(f: Ficha): EntradaFicha {
  const t = (v: string | number | null) => (v === null ? '' : String(v))
  return {
    nome: f.nome,
    jogador: f.jogador ?? '',
    classe: t(f.classe.valor),
    nex: t(f.nex.valor),
    atributos: Object.fromEntries(ATRIBUTOS.map((a) => [a, t(f.atributos[a].valor)])) as Record<AtributoId, string>,
    recursos: f.recursos.map((r) => ({ nome: r.nome, max: t(r.max) })),
  }
}
