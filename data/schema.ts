// Schema das fichas do Mundo Sombrio.
// Toda ficha em data/personagens/*.json precisa validar contra `FichaSchema`
// (ver `npm run validar`). Os tipos TypeScript são derivados daqui, então
// schema e tipos nunca se desencontram.
//
// Regra de ouro: valor desconhecido = `null` com `"pendente": true`.
// Nunca preencher lacuna com número, habilidade ou fato inventado.

import { z } from 'zod'

// "publico" (todos veem), "jogador" (só o dono da ficha), "mestre" (só a Marta).
export const VisibilidadeSchema = z.enum(['publico', 'jogador', 'mestre'])

/**
 * Campo que pode estar pendente: `{ "valor": X }` ou `{ "valor": null, "pendente": true }`.
 * Valor `null` sem `pendente: true` é erro (evita lacuna esquecida).
 */
type CampoBruto = { valor: unknown; pendente?: boolean }

function comRegraPendente<S extends z.ZodType<CampoBruto>>(schema: S) {
  return schema
    .refine((c) => c.valor !== null || c.pendente === true, {
      message: 'valor null precisa de "pendente": true',
    })
    .refine((c) => !(c.valor !== null && c.pendente === true), {
      message: 'campo com valor não pode estar marcado como pendente',
    })
}

const campoTexto = () =>
  comRegraPendente(z.object({ valor: z.string().min(1).nullable(), pendente: z.boolean().optional() }).strict())

const campoInteiro = () =>
  comRegraPendente(z.object({ valor: z.number().int().min(0).nullable(), pendente: z.boolean().optional() }).strict())

// Atributos de Ordem Paranormal. Valor inteiro >= 0 (limite superior: a confirmar com a mestra).
export const AtributoIdSchema = z.enum(['AGI', 'FOR', 'INT', 'PRE', 'VIG'])

// Recursos são flexíveis: cada ficha declara os seus (PV, PE, PD, Sanidade...).
export const RecursoSchema = z
  .object({
    id: z.string().regex(/^[a-z0-9-]+$/, 'id em minúsculas, sem espaço (ex.: "pv")'),
    nome: z.string().min(1),
    max: z.number().int().min(0).nullable(),
    pendente: z.boolean().optional(),
  })
  .strict()
  .refine((r) => r.max !== null || r.pendente === true, {
    message: 'max null precisa de "pendente": true',
  })

// SUPOSIÇÃO: formato de perícia ainda não aparece em nenhuma ficha.
export const PericiaSchema = z
  .object({
    nome: z.string().min(1),
    atributo: AtributoIdSchema.nullable(),
    bonus: z.number().int().nullable(),
    pendente: z.boolean().optional(),
  })
  .strict()

// Limite de uso. Só os valores vistos nas fichas até agora; acrescente quando aparecer outro.
export const LimiteSchema = z.enum(['sessao', 'batalha'])

export const HabilidadeSchema = z
  .object({
    nome: z.string().min(1),
    descricao: z.string().min(1),
    limite: LimiteSchema.optional(),
    usos: z.number().int().min(1).optional(),
    custo: z.string().optional(),
    alcance: z.string().optional(),
    origem: z.string().optional(),
    visibilidade: VisibilidadeSchema,
  })
  .strict()
  .refine((h) => (h.limite === undefined) === (h.usos === undefined), {
    message: '"limite" e "usos" andam juntos (os dois ou nenhum)',
  })

// Bloco genérico com nome + descrição: marcas/sequelas, itens de inventário.
export const ItemSchema = z
  .object({
    nome: z.string().min(1),
    descricao: z.string().optional(),
    visibilidade: VisibilidadeSchema,
  })
  .strict()

// SUPOSIÇÃO: formato de nota e de histórico ainda não aparece em nenhuma ficha.
export const NotaSchema = z
  .object({
    texto: z.string().min(1),
    visibilidade: VisibilidadeSchema,
  })
  .strict()

export const EventoHistoricoSchema = z
  .object({
    sessao: z.string().optional(),
    texto: z.string().min(1),
    visibilidade: VisibilidadeSchema,
  })
  .strict()

export const FichaSchema = z
  .object({
    slug: z.string().regex(/^[a-z0-9-]+$/, 'slug em minúsculas, sem espaço'),
    nome: z.string().min(1),
    jogador: z.string().nullable(),
    // SUPOSIÇÃO: "NPC" aceito para quando a mestra quiser fichas de NPC.
    tipo: z.enum(['PJ', 'NPC']),
    visibilidade: VisibilidadeSchema,
    classe: campoTexto(),
    nex: campoInteiro(),
    atributos: z
      .object({
        AGI: campoInteiro(),
        FOR: campoInteiro(),
        INT: campoInteiro(),
        PRE: campoInteiro(),
        VIG: campoInteiro(),
      })
      .strict(),
    recursos: z.array(RecursoSchema),
    pericias: z.array(PericiaSchema),
    habilidades: z.array(HabilidadeSchema),
    marcas_e_sequelas: z.array(ItemSchema),
    inventario: z.array(ItemSchema),
    notas: z.array(NotaSchema),
    historico: z.array(EventoHistoricoSchema),
  })
  .strict()
  .superRefine((f, ctx) => {
    const ids = f.recursos.map((r) => r.id)
    ids.forEach((id, i) => {
      if (ids.indexOf(id) !== i) {
        ctx.addIssue({ code: 'custom', path: ['recursos', i, 'id'], message: `id de recurso repetido: "${id}"` })
      }
    })
  })

export type Visibilidade = z.infer<typeof VisibilidadeSchema>
export type AtributoId = z.infer<typeof AtributoIdSchema>
export type Recurso = z.infer<typeof RecursoSchema>
export type Pericia = z.infer<typeof PericiaSchema>
export type Limite = z.infer<typeof LimiteSchema>
export type Habilidade = z.infer<typeof HabilidadeSchema>
export type Item = z.infer<typeof ItemSchema>
export type Nota = z.infer<typeof NotaSchema>
export type EventoHistorico = z.infer<typeof EventoHistoricoSchema>
export type Ficha = z.infer<typeof FichaSchema>
