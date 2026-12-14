import { useEffect, useState } from 'react'
import { carregarFicha, type FichaCarregada } from './dados.ts'
import { EditorFicha } from './EditorFicha.tsx'
import type { Perfil } from './useSessao.ts'

/** Carrega a ficha e abre o editor. Só dono e mestra chegam a salvar (o banco recusa os outros). */
export function EditarOnline({ slug, perfil }: { slug: string; perfil: Perfil }) {
  const [c, setC] = useState<FichaCarregada | { erro: string } | null>(null)
  useEffect(() => {
    carregarFicha(slug).then(setC, (x: Error) => setC({ erro: x.message }))
  }, [slug])

  if (c === null) return <main style={{ padding: '1.5rem' }}>Carregando…</main>
  if ('erro' in c) return <main style={{ padding: '1.5rem' }}>{c.erro}</main>
  if (c.dono !== perfil.id && perfil.papel !== 'mestre')
    return <main style={{ padding: '1.5rem' }}>Só o dono da ficha e a mestra editam. <a href={`#/${slug}`}>Voltar</a></main>
  return <EditorFicha perfil={perfil} existente={{ id: c.id, ficha: c.ficha, oculta: c.oculta }} />
}
