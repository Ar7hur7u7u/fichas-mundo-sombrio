import { useRota } from '../lib/rota.ts'
import { EditarOnline } from './EditarOnline.tsx'
import { EditorFicha } from './EditorFicha.tsx'
import { FichaOnline } from './FichaOnline.tsx'
import { ListaOnline } from './ListaOnline.tsx'
import { Login } from './Login.tsx'
import { Usuarios } from './Usuarios.tsx'
import { useSessao } from './useSessao.ts'

/** Modo online (fase 2): login por link mágico, fichas no Supabase. */
export function AppOnline() {
  const sessao = useSessao()
  const rota = useRota()

  if (sessao.tipo === 'carregando') return <main style={{ padding: '1.5rem' }}>Carregando…</main>
  if (sessao.tipo === 'deslogado') return <Login erroLink={sessao.erroLink} />
  if (sessao.tipo === 'erro') return <main style={{ padding: '1.5rem' }}>Erro ao carregar seu perfil: {sessao.mensagem}</main>

  const { perfil } = sessao
  if (rota === '') return <ListaOnline perfil={perfil} />
  if (rota === 'nova') return <EditorFicha key="nova" perfil={perfil} />
  if (rota === 'nova-npc' && perfil.papel === 'mestre') return <EditorFicha key="npc" perfil={perfil} npc />
  if (rota === 'usuarios') return <Usuarios eu={perfil} />
  if (rota.endsWith('/editar')) return <EditarOnline key={rota} slug={rota.slice(0, -'/editar'.length)} perfil={perfil} />
  return <FichaOnline key={rota} slug={rota} perfil={perfil} />
}
