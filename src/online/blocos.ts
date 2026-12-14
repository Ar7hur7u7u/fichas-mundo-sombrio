// Edição dos blocos com visibilidade (habilidades, marcas, inventário, notas).
// O formulário trabalha com texto; aqui viram os tipos do schema.
import { HabilidadeSchema, type Habilidade, type Item, type Limite, type Nota, type Visibilidade } from '../../data/schema.ts'

export type HabilidadeForm = {
  nome: string
  descricao: string
  limite: '' | Limite
  usos: string
  custo: string
  alcance: string
  origem: string
  visibilidade: Visibilidade
}

export const habilidadeParaForm = (h: Habilidade): HabilidadeForm => ({
  nome: h.nome,
  descricao: h.descricao,
  limite: h.limite ?? '',
  usos: h.usos === undefined ? '' : String(h.usos),
  custo: h.custo ?? '',
  alcance: h.alcance ?? '',
  origem: h.origem ?? '',
  visibilidade: h.visibilidade,
})

export function formParaHabilidade(h: HabilidadeForm): Habilidade {
  const opcional = (v: string) => (v.trim() ? v.trim() : undefined)
  const comUsos = h.limite !== '' && h.limite !== 'livre'
  const bruto = {
    nome: h.nome.trim(),
    descricao: h.descricao.trim(),
    ...(h.limite && { limite: h.limite }),
    ...(comUsos && { usos: Number(h.usos) }),
    ...(opcional(h.custo) && { custo: opcional(h.custo) }),
    ...(opcional(h.alcance) && { alcance: opcional(h.alcance) }),
    ...(opcional(h.origem) && { origem: opcional(h.origem) }),
    visibilidade: h.visibilidade,
  }
  const r = HabilidadeSchema.safeParse(bruto)
  if (!r.success) {
    const nome = h.nome.trim() || '(sem nome)'
    if (comUsos && !(Number.isInteger(Number(h.usos)) && Number(h.usos) >= 1))
      throw new Error(`Habilidade "${nome}": informe quantos usos (1 ou mais) para esse limite.`)
    throw new Error(`Habilidade "${nome}": ${r.error.issues.map((i) => i.message).join('; ')}`)
  }
  return r.data
}

export const itemLimpo = (i: Item): Item => ({
  nome: i.nome.trim(),
  ...(i.descricao?.trim() && { descricao: i.descricao.trim() }),
  visibilidade: i.visibilidade,
})

export const notaLimpa = (n: Nota): Nota => ({
  texto: n.texto.trim(),
  ...(n.teoria && { teoria: true }),
  visibilidade: n.visibilidade,
})
