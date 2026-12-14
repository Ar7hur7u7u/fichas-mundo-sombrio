// Estado de sessão por personagem (usos gastos etc.), salvo no localStorage.
// A ficha JSON é a fonte da verdade; isto guarda só o que muda durante a sessão.
import { useCallback, useState } from 'react'

export type EstadoSessao = {
  /** usos gastos por habilidade, indexado pelo nome da habilidade */
  usosGastos: Record<string, number>
}

const VAZIO: EstadoSessao = { usosGastos: {} }
const chave = (slug: string) => `mundo-sombrio:ficha:${slug}`

function ler(slug: string): EstadoSessao {
  try {
    const bruto = localStorage.getItem(chave(slug))
    return bruto ? { ...VAZIO, ...JSON.parse(bruto) } : VAZIO
  } catch {
    return VAZIO
  }
}

export function useEstadoSessao(slug: string) {
  const [estado, setEstado] = useState<EstadoSessao>(() => ler(slug))

  const atualizar = useCallback(
    (f: (e: EstadoSessao) => EstadoSessao) =>
      setEstado((atual) => {
        const novo = f(atual)
        localStorage.setItem(chave(slug), JSON.stringify(novo))
        return novo
      }),
    [slug],
  )

  const resetar = useCallback(() => {
    localStorage.removeItem(chave(slug))
    setEstado(VAZIO)
  }, [slug])

  return { estado, atualizar, resetar }
}
