import { describe, expect, it } from 'vitest'
import type { Ficha } from '../data/schema.ts'
import { filtrarFicha, podeVer, type Leitor } from './visibilidade.ts'

const publico: Leitor = { papel: 'publico' }
const dono: Leitor = { papel: 'jogador', slug: 'teste' }
const outroJogador: Leitor = { papel: 'jogador', slug: 'outro' }
const mestre: Leitor = { papel: 'mestre' }

// Ficha fictícia só para teste (não é personagem da mesa).
const ficha: Ficha = {
  slug: 'teste',
  nome: 'Ficha de teste',
  jogador: null,
  tipo: 'PJ',
  visibilidade: 'publico',
  classe: { valor: null, pendente: true },
  nex: { valor: null, pendente: true },
  atributos: {
    AGI: { valor: null, pendente: true },
    FOR: { valor: null, pendente: true },
    INT: { valor: null, pendente: true },
    PRE: { valor: null, pendente: true },
    VIG: { valor: null, pendente: true },
  },
  recursos: [],
  pericias: [],
  habilidades: [
    { nome: 'H pública', descricao: 'x', visibilidade: 'publico' },
    { nome: 'H do jogador', descricao: 'x', visibilidade: 'jogador' },
    { nome: 'H da mestra', descricao: 'x', visibilidade: 'mestre' },
  ],
  marcas_e_sequelas: [{ nome: 'Marca secreta', visibilidade: 'mestre' }],
  inventario: [{ nome: 'Item do jogador', visibilidade: 'jogador' }],
  notas: [{ texto: 'Nota pública', visibilidade: 'publico' }],
  historico: [],
}

const nomes = (f: Ficha | null) => f?.habilidades.map((h) => h.nome)

describe('podeVer', () => {
  it('público: todos veem', () => {
    for (const l of [publico, dono, outroJogador, mestre]) expect(podeVer('publico', l, 'teste')).toBe(true)
  })
  it('jogador: só o dono da ficha e a mestra', () => {
    expect(podeVer('jogador', dono, 'teste')).toBe(true)
    expect(podeVer('jogador', mestre, 'teste')).toBe(true)
    expect(podeVer('jogador', outroJogador, 'teste')).toBe(false)
    expect(podeVer('jogador', publico, 'teste')).toBe(false)
  })
  it('mestre: só a mestra', () => {
    expect(podeVer('mestre', mestre, 'teste')).toBe(true)
    for (const l of [publico, dono, outroJogador]) expect(podeVer('mestre', l, 'teste')).toBe(false)
  })
})

describe('filtrarFicha', () => {
  it('público vê só blocos públicos', () => {
    const f = filtrarFicha(ficha, publico)
    expect(nomes(f)).toEqual(['H pública'])
    expect(f?.marcas_e_sequelas).toEqual([])
    expect(f?.inventario).toEqual([])
    expect(f?.notas).toHaveLength(1)
  })
  it('dono vê público + jogador, nunca mestre', () => {
    const f = filtrarFicha(ficha, dono)
    expect(nomes(f)).toEqual(['H pública', 'H do jogador'])
    expect(f?.inventario).toHaveLength(1)
    expect(f?.marcas_e_sequelas).toEqual([])
  })
  it('outro jogador não vê o que é do dono', () => {
    expect(nomes(filtrarFicha(ficha, outroJogador))).toEqual(['H pública'])
  })
  it('mestra vê tudo', () => {
    expect(filtrarFicha(ficha, mestre)).toEqual(ficha)
  })
  it('ficha inteira oculta vira null', () => {
    const secreta: Ficha = { ...ficha, visibilidade: 'mestre' }
    expect(filtrarFicha(secreta, publico)).toBeNull()
    expect(filtrarFicha(secreta, dono)).toBeNull()
    expect(filtrarFicha(secreta, mestre)).not.toBeNull()
  })
  it('não altera a ficha original', () => {
    filtrarFicha(ficha, publico)
    expect(ficha.habilidades).toHaveLength(3)
  })
})
