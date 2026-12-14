// Separa a ficha completa nos três níveis guardados no banco:
//   publico -> fichas.dados; jogador/mestre -> fichas_privado (uma linha por nível).
// É o inverso de `juntar` (montarFicha.ts). Funções puras, testadas.
import type { Ficha, Visibilidade } from '../../data/schema.ts'

export type BlocosPrivados = Partial<Pick<Ficha, 'habilidades' | 'marcas_e_sequelas' | 'inventario' | 'notas' | 'historico'>>
export const LISTAS = ['habilidades', 'marcas_e_sequelas', 'inventario', 'notas', 'historico'] as const

export function dividir(ficha: Ficha): { publico: Ficha; jogador: BlocosPrivados; mestre: BlocosPrivados } {
  const de = (nivel: Visibilidade) => {
    const blocos: BlocosPrivados = {}
    for (const lista of LISTAS) {
      const itens = (ficha[lista] as { visibilidade: Visibilidade }[]).filter((b) => b.visibilidade === nivel)
      if (itens.length) (blocos as Record<string, unknown>)[lista] = itens
    }
    return blocos
  }
  const publico = { ...ficha, ...Object.fromEntries(LISTAS.map((l) => [l, []])), ...de('publico') } as Ficha
  return { publico, jogador: de('jogador'), mestre: de('mestre') }
}
