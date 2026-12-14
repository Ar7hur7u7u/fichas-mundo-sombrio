// Mescla a sobreposição privada (data/privado/<slug>.json) com a ficha pública.
// Só é usada no `npm run dev`; no build a sobreposição nem é carregada.
import type { Ficha, Sobreposicao } from '../../data/schema.ts'

export function mesclar(ficha: Ficha, extra: Sobreposicao): Ficha {
  if (extra.slug !== ficha.slug) throw new Error(`sobreposição "${extra.slug}" aplicada à ficha "${ficha.slug}"`)
  return {
    ...ficha,
    habilidades: [...ficha.habilidades, ...(extra.habilidades ?? [])],
    marcas_e_sequelas: [...ficha.marcas_e_sequelas, ...(extra.marcas_e_sequelas ?? [])],
    inventario: [...ficha.inventario, ...(extra.inventario ?? [])],
    notas: [...ficha.notas, ...(extra.notas ?? [])],
    historico: [...ficha.historico, ...(extra.historico ?? [])],
  }
}
