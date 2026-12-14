import { describe, expect, it } from 'vitest'
import { ehHashDeLogin, rotaDoHash } from './rota'

describe('rota por hash', () => {
  it('lê o slug normal', () => {
    expect(rotaDoHash('#/dakota')).toBe('dakota')
    expect(rotaDoHash('')).toBe('')
  })

  it('ignora o retorno do link mágico padrão do Supabase', () => {
    const h = '#access_token=abc&expires_in=3600&refresh_token=xyz&token_type=bearer&type=magiclink'
    expect(ehHashDeLogin(h)).toBe(true)
    expect(rotaDoHash(h)).toBe('')
  })

  it('ignora o retorno de erro do Supabase', () => {
    const h = '#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid'
    expect(ehHashDeLogin(h)).toBe(true)
    expect(rotaDoHash(h)).toBe('')
  })

  it('não confunde slug com parâmetro de login', () => {
    expect(ehHashDeLogin('#/usuarios')).toBe(false)
    expect(ehHashDeLogin('#/error-page')).toBe(false)
  })
})
