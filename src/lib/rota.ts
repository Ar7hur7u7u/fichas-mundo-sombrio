// Roteamento por hash (#/dakota): funciona em hospedagem estática sem configurar servidor.
import { useEffect, useState } from 'react'

const atual = () => decodeURIComponent(location.hash.replace(/^#\/?/, ''))

export function useRota(): string {
  const [rota, setRota] = useState(atual)
  useEffect(() => {
    const ouvir = () => setRota(atual())
    window.addEventListener('hashchange', ouvir)
    return () => window.removeEventListener('hashchange', ouvir)
  }, [])
  return rota
}
