import { describe, expect, it } from 'vitest'
import { formParaHabilidade, habilidadeParaForm, type HabilidadeForm } from './blocos.ts'

const vazio: HabilidadeForm = { nome: 'Segunda Chance', descricao: 'Volta de pé.', limite: '', usos: '', custo: '', alcance: '', origem: '', visibilidade: 'publico' }

describe('formParaHabilidade', () => {
  it('sem limite não leva usos; campos vazios somem', () => {
    expect(formParaHabilidade(vazio)).toEqual({ nome: 'Segunda Chance', descricao: 'Volta de pé.', visibilidade: 'publico' })
  })

  it('limite por batalha exige usos', () => {
    expect(() => formParaHabilidade({ ...vazio, limite: 'batalha' })).toThrow(/usos/)
    expect(formParaHabilidade({ ...vazio, limite: 'batalha', usos: '1' })).toMatchObject({ limite: 'batalha', usos: 1 })
  })

  it('ida e volta preserva a habilidade', () => {
    const h = { nome: 'X', descricao: 'Y', limite: 'sessao' as const, usos: 2, custo: '1 PE', visibilidade: 'jogador' as const }
    expect(formParaHabilidade(habilidadeParaForm(h))).toEqual(h)
  })
})
