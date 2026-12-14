import { Ficha } from './components/Ficha.tsx'
import { ListaPersonagens } from './components/ListaPersonagens.tsx'
import { fichas } from './lib/fichas.ts'
import { useRota } from './lib/rota.ts'

export default function App() {
  const rota = useRota()
  if (!rota) return <ListaPersonagens />

  const ficha = fichas.find((f) => f.slug === rota)
  if (!ficha) {
    return (
      <main style={{ padding: '1.5rem' }}>
        <p>Personagem "{rota}" não encontrado.</p>
        <a href="#/">← Personagens</a>
      </main>
    )
  }
  // key: remonta ao trocar de personagem, relendo o estado salvo dele
  return <Ficha key={ficha.slug} ficha={ficha} />
}
