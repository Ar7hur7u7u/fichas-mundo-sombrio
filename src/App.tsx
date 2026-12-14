import { Ficha } from './components/Ficha.tsx'
import { ListaPersonagens } from './components/ListaPersonagens.tsx'
import { fichas } from './lib/fichas.ts'
import { useRota } from './lib/rota.ts'
import { AppOnline } from './online/AppOnline.tsx'
import { supabase } from './online/supabase.ts'

export default function App() {
  // Com Supabase configurado (.env.local), o site é o modo online com login.
  return supabase ? <AppOnline /> : <AppEstatico />
}

/** Modo da fase 1: fichas JSON do repositório, sem login. */
function AppEstatico() {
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
