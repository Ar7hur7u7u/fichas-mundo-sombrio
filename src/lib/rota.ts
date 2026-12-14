// Roteamento por hash (#/dakota): funciona em hospedagem estática sem configurar servidor.
import { useEffect, useState } from 'react'

/**
 * O link mágico padrão do Supabase volta com `#access_token=...` (ou `#error=...`) no hash.
 * Isso não é rota: o cliente do Supabase lê e limpa esse hash; até lá, mostramos o início.
 */
export function ehHashDeLogin(hash: string): boolean {
  const corpo = hash.replace(/^#\/?/, '')
  return /(^|&)(access_token|refresh_token|error|error_code|error_description)=/.test(corpo)
}

export function rotaDoHash(hash: string): string {
  if (ehHashDeLogin(hash)) return ''
  return decodeURIComponent(hash.replace(/^#\/?/, ''))
}

const atual = () => rotaDoHash(location.hash)

export function useRota(): string {
  const [rota, setRota] = useState(atual)
  useEffect(() => {
    const ouvir = () => setRota(atual())
    window.addEventListener('hashchange', ouvir)
    return () => window.removeEventListener('hashchange', ouvir)
  }, [])
  return rota
}
