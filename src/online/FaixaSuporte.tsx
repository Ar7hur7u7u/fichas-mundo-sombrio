import { useState } from 'react'
import f from '../components/Ficha.module.css'
import s from './Online.module.css'
import { supabase } from './supabase.ts'
import type { Perfil, Suporte } from './useSessao.ts'

/** Faixa fixa do modo suporte. Toda entrada e saída fica na auditoria (feito pelo banco). */
export function FaixaSuporte({ visto, suporte, aoMudar }: { visto: Perfil; suporte: Suporte; aoMudar: () => void }) {
  const [erro, setErro] = useState<string | null>(null)

  async function chamar(fn: () => PromiseLike<{ error: { message: string } | null }>) {
    const { error } = await fn()
    setErro(error?.message ?? null)
    location.hash = '#/'
    aoMudar()
  }

  return (
    <div className={s.faixa} role="status">
      Modo suporte: vendo como {visto.email}
      {suporte.permite_edicao ? ' · edição permitida' : ' · somente leitura'}
      <div className={s.barra} style={{ justifyContent: 'center', marginTop: '0.4rem' }}>
        <button
          type="button"
          className={f.botaoSecundario}
          style={{ color: '#1a1416', borderColor: '#1a1416' }}
          onClick={() => chamar(() => supabase!.rpc('suporte_entrar', { alvo: visto.id, permitir_edicao: !suporte.permite_edicao }))}
        >
          {suporte.permite_edicao ? 'Bloquear edição' : 'Permitir edição'}
        </button>
        <button
          type="button"
          className={f.botaoSecundario}
          style={{ color: '#1a1416', borderColor: '#1a1416' }}
          onClick={() => chamar(() => supabase!.rpc('suporte_sair'))}
        >
          Sair do modo suporte
        </button>
      </div>
      {erro && <p role="alert">{erro}</p>}
    </div>
  )
}
