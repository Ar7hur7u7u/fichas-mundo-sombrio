import { describe, expect, it } from 'vitest'
import { emailsProibidos } from './checar-emails.ts'

describe('checar-emails', () => {
  it('aceita só domínios de exemplo', () => {
    expect(emailsProibidos('host@exemplo.com, X@Example.com')).toEqual([])
  })

  it('acusa e-mail real', () => {
    expect(emailsProibidos("insert into convites values ('fulana@gmail.com')")).toEqual(['fulana@gmail.com'])
  })

  it('não confunde pacote npm com e-mail', () => {
    expect(emailsProibidos('"@types/node": "^26", "react@19.3.1"')).toEqual([])
  })
})
