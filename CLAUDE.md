# Fichas — Mundo Sombrio

Site interativo com as fichas dos personagens da mesa **Mundo Sombrio** (mestra: Marta). Objetivo: qualquer jogador abrir no celular durante a sessão, ver a própria ficha, controlar recursos (PV, PE/PD, Sanidade), rolar dados e consultar habilidades sem caçar PDF ou print no WhatsApp.

Dono do projeto: Arthur (joga o **Dakota**). Estudante de Engenharia de Software — explique decisões técnicas quando não forem óbvias, mas sem aula desnecessária. Respostas diretas.

## Idioma
- Toda a interface, textos, commits e comentários de domínio em **português (BR)**.
- Nomes de variáveis/funções em inglês ou português, mas **consistente** dentro do projeto (padrão: inglês no código, português no conteúdo e na UI).

## Stack (padrão — mude aqui se decidir outra)
- **Vite + React + TypeScript** com **CSS Modules** (escolhido na fase 1; sem dependência extra).
- Dados das fichas em **JSON versionado** em `data/personagens/` — o repositório é a fonte da verdade.
- Estado de sessão (PV atual, PE gasto, condições) salvo em `localStorage` por personagem, com botão "Resetar para a ficha".
- Deploy estático (GitHub Pages ou Vercel).
- **Fase 2 (em andamento; especificação do Arthur de 2026-12-14):** Supabase, login só por link mágico (`token_hash`), só convidados. Níveis: `jogador`, `mestre` e host (`admin = true`, um só, imposto pelo banco; só muda pelo SQL Editor; não muda o próprio papel). Código em `src/online/`, banco em `supabase/migrations/` (nunca edite migração já aplicada: crie a próxima), passo a passo em `docs/supabase.md`. Sem `.env.local` o site roda no modo da fase 1.
- Visibilidade no modo online é garantida no banco (RLS, triggers, funções): parte `publico` em `fichas.dados`, blocos `jogador`/`mestre` em `fichas_privado`. Toda regra de acesso precisa de teste em `supabase/rls.test.ts`.
- Fichas no modo online: jogador cria e edita a própria (uma PJ ativa; arquiva, não apaga); mestra edita todas, cria NPC (pode ocultar) e blocos `mestre`. Histórico automático e imutável em `historico_fichas` (trigger). `data/personagens/*.json` vira só seed/importação.
- Modo suporte (só host): `suporte_entrar`/`suporte_sair`; políticas usam `usuario_efetivo()`, não `auth.uid()`. Sem "permitir edição" nada grava; tudo auditado em `auditoria_suporte` (mestra lê). Toda política nova deve usar `usuario_efetivo()`.
- **Repositório público: nenhum e-mail real em arquivo versionado.** Convites reais só em `supabase/seed.local.sql` (gitignored; modelo em `supabase/seed.exemplo.sql`). `npm run checar-emails` roda no CI; nos testes e docs use só `@exemplo.com`.

## Sistema da mesa
- Base: **Ordem Paranormal**, com alterações da mestra. d20 para rolagens de simulação.
- A mesa tem elementos próprios (anjos, bruxas de luz/trevas, invocações, Segunda Chance). **Nunca assuma regra oficial de Ordem Paranormal quando a ficha ou `docs/regras-da-mesa.md` disser outra coisa.**
- Recursos são **flexíveis**: cada ficha declara a lista de recursos que tem (PV, PE, PD, Sanidade...). Não fixe esses campos no código.
- Antes de implementar qualquer cálculo de regra, use a skill `regras-da-mesa`.

## Modelo de dados
- Schema em `data/schema.ts`, escrito em **zod** (tipos TypeScript derivados dele com `z.infer`) — toda ficha JSON precisa validar contra ele. `npm run validar` (`scripts/validar.ts`, roda direto no Node 22.18+) falha se alguma ficha for inválida. O site usa o mesmo schema ao carregar as fichas.
- Exemplo canônico: `data/personagens/dakota.json`.
- Em `data/personagens/` só entra conteúdo `publico`. Blocos `jogador`/`mestre` ficam em `data/privado/<slug>.json` (sobreposição da ficha pública de mesmo slug, fora do git e do build, mesclada só no `npm run dev`). O filtro de visibilidade fica só em `src/visibilidade.ts`.
- Campo `visibilidade` em cada bloco: `"publico"` (todos veem), `"jogador"` (só o dono da ficha) ou `"mestre"` (só a Marta). Ver skill `guardiao-de-spoiler`.
- Valores desconhecidos ficam `null` com `"pendente": true` — **nunca invente número, habilidade ou fato de lore** para preencher lacuna.

## Funcionalidades (ordem de prioridade)
1. Lista de personagens (cards) → página da ficha.
2. Barras de recurso clicáveis (+/−), com o valor salvo localmente.
3. Rolador de dados: clicar em atributo/perícia rola (Ordem: nº de d20 = valor do atributo, pega o maior; somar bônus da perícia). Histórico das últimas rolagens.
4. Habilidades e rituais com custo, alcance, limite de uso (ex.: "1x por sessão", "1x por batalha") e contador de usos.
5. Inventário e anotações.
6. Modo mestre (filtra por `visibilidade`), busca, tema escuro "Mundo Sombrio".

## Lore e canon
- Fatos da campanha vêm do Arthur. Quando ele corrigir algo, a correção é canônica — atualize o JSON, não discuta.
- Não misture personagens (ex.: Dália ≠ Voz Misteriosa; Willow ≠ Miriam).
- Mudanças após sessão: skill `atualizar-pos-sessao` (ajuste em lote no Supabase pela mestra/host). Fichas fora do site: skill `nova-ficha` (importação).

## Design
- Clima: horror sobrenatural + iconografia sacra (vitrais, latim, ouro envelhecido, preto, vinho). Legível no celular, em ambiente escuro, com uma mão.
- Use a skill `frontend-design` para decisões visuais. Evite visual de template genérico.
- Acessibilidade: contraste AA, alvos de toque ≥ 44px, sem informação só por cor.

## Fluxo de trabalho
- Trabalhe em passos pequenos; o Arthur passa detalhes aos poucos. Pergunte quando uma regra da mesa não estiver documentada.
- Antes de dizer que terminou: `npm run build`, `npm run validar` e, se houver testes, `npm test`.
- Commits pequenos, mensagem em português, imperativo ("Adiciona rolador de dados").
- Não instale dependência pesada sem justificar em uma linha.

## Comandos
```
npm install
npm run dev       # servidor local
npm run build
npm run validar   # valida todas as fichas contra o schema
npm run checar-emails  # nenhum e-mail real em arquivo versionado
npm run gerar-importacao -- dakota > supabase/importar.local.sql  # SQL p/ importar ficha JSON no Supabase
npm test          # testes (vitest)
```
