import { useState, type FormEvent } from 'react'
import f from '../components/Ficha.module.css'
import s from './Online.module.css'
import { supabase } from './supabase.ts'

/** Login por link mágico. Só e-mails convidados conseguem entrar (gancho no Supabase). */
export function Login({ erroLink }: { erroLink: string | null }) {
  const [email, setEmail] = useState('')
  const [estado, setEstado] = useState<'livre' | 'enviando' | 'enviado' | { erro: string }>('livre')

  async function enviar(e: FormEvent) {
    e.preventDefault()
    setEstado('enviando')
    const { error } = await supabase!.auth.signInWithOtp({
      email: email.trim().toLowerCase(),
      options: { emailRedirectTo: location.origin + location.pathname },
    })
    setEstado(error ? { erro: traduzir(error.message) } : 'enviado')
  }

  return (
    <main className={f.pagina}>
      <header className={f.topo}>
        <p className={f.sobretitulo}>Mundo Sombrio</p>
        <h1 className={f.titulo}>Entrar</h1>
      </header>
      {estado === 'enviado' ? (
        <p className={s.ok}>Enviamos um link para <strong>{email}</strong>. Abra o e-mail neste aparelho para entrar.</p>
      ) : (
        <form className={s.form} onSubmit={enviar}>
          {erroLink && estado === 'livre' && <p className={s.aviso} role="alert">{erroLink}</p>}
          <label className={s.campo}>
            <span>Seu e-mail (o mesmo do convite)</span>
            <input type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
          </label>
          <button className={s.botao} disabled={estado === 'enviando'}>
            {estado === 'enviando' ? 'Enviando…' : 'Receber link de acesso'}
          </button>
          {typeof estado === 'object' && <p className={s.aviso} role="alert">{estado.erro}</p>}
        </form>
      )}
    </main>
  )
}

function traduzir(msg: string) {
  if (/convidado|signups? not allowed/i.test(msg)) return 'Este e-mail não foi convidado. Peça um convite ao admin da mesa.'
  if (/rate limit/i.test(msg)) return 'Muitos pedidos seguidos. Espere um pouco e tente de novo.'
  return msg
}
