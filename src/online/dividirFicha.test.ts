import { describe, expect, it } from 'vitest'
import { dividir } from './dividirFicha.ts'
import { juntar, montarFicha } from './montarFicha.ts'

const base = montarFicha({
  nome: 'Teste',
  jogador: '',
  classe: '',
  nex: '',
  atributos: { AGI: '', FOR: '', INT: '', PRE: '', VIG: '' },
  recursos: [],
})

describe('dividir', () => {
  const ficha = {
    ...base,
    notas: [
      { texto: 'todos', visibilidade: 'publico' as const },
      { texto: 'dono', visibilidade: 'jogador' as const },
      { texto: 'mestra', visibilidade: 'mestre' as const },
    ],
    inventario: [{ nome: 'Adaga', visibilidade: 'jogador' as const }],
  }

  it('cada bloco vai para o nível dele; a parte pública não leva segredo', () => {
    const { publico, jogador, mestre } = dividir(ficha)
    expect(publico.notas).toEqual([{ texto: 'todos', visibilidade: 'publico' }])
    expect(publico.inventario).toEqual([])
    expect(JSON.stringify(publico)).not.toMatch(/"visibilidade":"(jogador|mestre)"/)
    expect(jogador).toEqual({ notas: [{ texto: 'dono', visibilidade: 'jogador' }], inventario: [{ nome: 'Adaga', visibilidade: 'jogador' }] })
    expect(mestre).toEqual({ notas: [{ texto: 'mestra', visibilidade: 'mestre' }] })
  })

  it('juntar(dividir(f)) devolve os mesmos blocos', () => {
    const { publico, jogador, mestre } = dividir(ficha)
    const volta = juntar(publico, [{ dados: jogador }, { dados: mestre }])
    expect(new Set(volta.notas.map((n) => n.texto))).toEqual(new Set(['todos', 'dono', 'mestra']))
    expect(volta.inventario).toHaveLength(1)
  })
})
