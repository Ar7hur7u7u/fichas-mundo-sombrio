import { describe, expect, it } from 'vitest'
import type { Ficha } from '../../data/schema.ts'
import { filtrarFicha } from '../visibilidade.ts'
import { mesclar } from './sobreposicao.ts'

// Ficha fictícia só para teste (não é personagem da mesa).
const pendente = { valor: null, pendente: true } as const
const base: Ficha = {
  slug: 'teste', nome: 'Teste', jogador: null, tipo: 'PJ', visibilidade: 'publico',
  classe: pendente, nex: pendente,
  atributos: { AGI: pendente, FOR: pendente, INT: pendente, PRE: pendente, VIG: pendente },
  recursos: [], pericias: [],
  habilidades: [{ nome: 'Pública', descricao: 'x', visibilidade: 'publico' }],
  marcas_e_sequelas: [], inventario: [], notas: [], historico: [],
}

describe('mesclar', () => {
  it('acrescenta os blocos extras depois dos públicos', () => {
    const f = mesclar(base, {
      slug: 'teste',
      habilidades: [{ nome: 'Secreta', descricao: 'y', visibilidade: 'mestre' }],
      notas: [{ texto: 'só o dono', visibilidade: 'jogador' }],
    })
    expect(f.habilidades.map((h) => h.nome)).toEqual(['Pública', 'Secreta'])
    expect(f.notas).toHaveLength(1)
    expect(base.habilidades).toHaveLength(1) // não altera a original
  })
  it('recusa sobreposição de outro slug', () => {
    expect(() => mesclar(base, { slug: 'outro' })).toThrow()
  })
  it('filtro continua escondendo o que foi mesclado', () => {
    const f = mesclar(base, { slug: 'teste', habilidades: [{ nome: 'Secreta', descricao: 'y', visibilidade: 'mestre' }] })
    expect(filtrarFicha(f, { papel: 'publico' })?.habilidades.map((h) => h.nome)).toEqual(['Pública'])
  })
})
