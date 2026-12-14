import { describe, expect, it } from 'vitest'
import { juntar, montarFicha, slugDe, type EntradaFicha } from './montarFicha.ts'

const vazia: EntradaFicha = {
  nome: 'Dakota Han Moreira',
  jogador: '',
  classe: '',
  nex: '',
  atributos: { AGI: '', FOR: '', INT: '', PRE: '', VIG: '' },
  recursos: [],
}

describe('slugDe', () => {
  it('tira acento, espaço e maiúscula', () => {
    expect(slugDe('  Dália da Luz! ')).toBe('dalia-da-luz')
  })
})

describe('montarFicha', () => {
  it('campo em branco vira pendente, nunca um número inventado', () => {
    const f = montarFicha(vazia)
    expect(f.slug).toBe('dakota-han-moreira')
    expect(f.jogador).toBeNull()
    expect(f.classe).toEqual({ valor: null, pendente: true })
    expect(f.nex).toEqual({ valor: null, pendente: true })
    expect(f.atributos.AGI).toEqual({ valor: null, pendente: true })
    expect(f.visibilidade).toBe('publico')
  })

  it('aceita valores preenchidos e recursos com ou sem máximo', () => {
    const f = montarFicha({
      ...vazia,
      classe: 'Ocultista',
      nex: '10',
      atributos: { ...vazia.atributos, AGI: '2' },
      recursos: [{ nome: 'PV', max: '20' }, { nome: 'Sanidade', max: '' }, { nome: '  ', max: '5' }],
    })
    expect(f.classe.valor).toBe('Ocultista')
    expect(f.nex.valor).toBe(10)
    expect(f.atributos.AGI.valor).toBe(2)
    expect(f.recursos).toEqual([
      { id: 'pv', nome: 'PV', max: 20 },
      { id: 'sanidade', nome: 'Sanidade', max: null, pendente: true },
    ])
  })

  it('recusa número inválido e nome vazio', () => {
    expect(() => montarFicha({ ...vazia, nex: '-1' })).toThrow(/NEX/)
    expect(() => montarFicha({ ...vazia, atributos: { ...vazia.atributos, FOR: '1.5' } })).toThrow(/FOR/)
    expect(() => montarFicha({ ...vazia, nome: '  ' })).toThrow(/nome/)
  })

  it('recusa recurso repetido', () => {
    expect(() => montarFicha({ ...vazia, recursos: [{ nome: 'PV', max: '' }, { nome: 'pv', max: '' }] })).toThrow(/repetido/)
  })
})

describe('juntar', () => {
  it('mescla as linhas privadas na ficha pública', () => {
    const publico = montarFicha(vazia)
    const f = juntar(publico, [{ dados: { notas: [{ texto: 'segredo', visibilidade: 'jogador' }] } }])
    expect(f.notas).toEqual([{ texto: 'segredo', visibilidade: 'jogador' }])
  })
})
