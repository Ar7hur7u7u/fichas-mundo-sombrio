// Filtro de visibilidade: o ÚNICO lugar que decide quem vê o quê (skill guardiao-de-spoiler).
//
// Atenção: sem login (fase 1), filtrar aqui só esconde da tela. Tudo que está no bundle
// pode ser lido no DevTools. Por isso conteúdo "mestre" nem entra no build: ele fica em
// data/privado/ (fora do git) e só é carregado no `npm run dev` local.

import type { Ficha, Visibilidade } from '../data/schema.ts'

/** Quem está olhando a ficha. */
export type Leitor =
  | { papel: 'publico' }
  | { papel: 'jogador'; slug: string } // dono da ficha com esse slug
  | { papel: 'mestre' }

export function podeVer(visibilidade: Visibilidade, leitor: Leitor, slugFicha: string): boolean {
  switch (visibilidade) {
    case 'publico':
      return true
    case 'jogador':
      return leitor.papel === 'mestre' || (leitor.papel === 'jogador' && leitor.slug === slugFicha)
    case 'mestre':
      return leitor.papel === 'mestre'
  }
}

/** Devolve a ficha só com os blocos que o leitor pode ver, ou null se a ficha inteira for oculta. */
export function filtrarFicha(ficha: Ficha, leitor: Leitor): Ficha | null {
  const ve = (b: { visibilidade: Visibilidade }) => podeVer(b.visibilidade, leitor, ficha.slug)
  if (!ve(ficha)) return null
  return {
    ...ficha,
    habilidades: ficha.habilidades.filter(ve),
    marcas_e_sequelas: ficha.marcas_e_sequelas.filter(ve),
    inventario: ficha.inventario.filter(ve),
    notas: ficha.notas.filter(ve),
    historico: ficha.historico.filter(ve),
  }
}
