import { useRota } from '../lib/rota.ts'
import { Auditoria } from './Auditoria.tsx'
import { EditarOnline } from './EditarOnline.tsx'
import { EditorFicha } from './EditorFicha.tsx'
import { FaixaSuporte } from './FaixaSuporte.tsx'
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

  // No modo suporte, `perfil` é o usuário visto: o banco já devolve os dados dele.
  const { perfil, real, suporte, recarregar } = sessao
  const somenteLeitura = !!suporte && !suporte.permite_edicao
  const podeVerAuditoria = !suporte && (real.admin || real.papel === 'mestre')
  const bloqueado = <main style={{ padding: '1.5rem' }}>Modo suporte em somente leitura. <a href="#/">Voltar</a></main>

  let tela
  if (rota === '') tela = <ListaOnline perfil={perfil} auditoria={podeVerAuditoria} somenteLeitura={somenteLeitura} />
  else if (rota === 'nova') tela = somenteLeitura ? bloqueado : <EditorFicha key="nova" perfil={perfil} />
  else if (rota === 'nova-npc' && perfil.papel === 'mestre') tela = somenteLeitura ? bloqueado : <EditorFicha key="npc" perfil={perfil} npc />
  else if (rota === 'usuarios' && !suporte) tela = <Usuarios eu={perfil} aoEntrarEmSuporte={recarregar} />
  else if (rota === 'auditoria' && podeVerAuditoria) tela = <Auditoria />
  else if (rota.endsWith('/editar'))
    tela = somenteLeitura ? bloqueado : <EditarOnline key={rota} slug={rota.slice(0, -'/editar'.length)} perfil={perfil} />
  else tela = <FichaOnline key={rota} slug={rota} perfil={perfil} somenteLeitura={somenteLeitura} />

  return (
    <>
      {suporte && <FaixaSuporte visto={perfil} suporte={suporte} aoMudar={recarregar} />}
      {/* key: ao entrar/sair do suporte, a tela recarrega os dados do novo usuário efetivo */}
      <div key={`${perfil.id}:${suporte?.permite_edicao ?? ''}`}>{tela}</div>
    </>
  )
}
