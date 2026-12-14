import { useEffect, useState } from 'react'
import type { Ficha as TFicha } from '../../data/schema.ts'
import { Ficha } from '../components/Ficha.tsx'
import { filtrarFicha, type Leitor } from '../visibilidade.ts'
import { juntar } from './montarFicha.ts'
import { supabase } from './supabase.ts'
import type { Perfil } from './useSessao.ts'

/** Carrega a ficha do banco. A RLS já só devolve o que o usuário pode ver; o filtro é segunda camada. */
export function FichaOnline({ slug, perfil }: { slug: string; perfil: Perfil }) {
  const [estado, setEstado] = useState<TFicha | { erro: string } | null>(null)

  useEffect(() => {
    let ativo = true
    ;(async () => {
      const { data, error } = await supabase!.from('fichas').select('id, dono, dados').eq('slug', slug).maybeSingle()
      if (!ativo) return
      if (error || !data) return setEstado({ erro: error?.message ?? `Personagem "${slug}" não encontrado.` })
      const priv = await supabase!.from('fichas_privado').select('dados').eq('ficha_id', data.id)
      if (!ativo) return
      if (priv.error) return setEstado({ erro: priv.error.message })
      try {
        const leitor: Leitor =
          perfil.papel === 'mestre' ? { papel: 'mestre' } : data.dono === perfil.id ? { papel: 'jogador', slug } : { papel: 'publico' }
        setEstado(filtrarFicha(juntar(data.dados, priv.data), leitor) ?? { erro: 'Ficha oculta.' })
      } catch (x) {
        setEstado({ erro: `Ficha em formato inválido: ${(x as Error).message}` })
      }
    })()
    return () => {
      ativo = false
    }
  }, [slug, perfil])

  if (estado === null) return <main style={{ padding: '1.5rem' }}>Carregando…</main>
  if ('erro' in estado)
    return (
      <main style={{ padding: '1.5rem' }}>
        <p>{estado.erro}</p>
        <a href="#/">← Personagens</a>
      </main>
    )
  return <Ficha key={estado.slug} ficha={estado} />
}
