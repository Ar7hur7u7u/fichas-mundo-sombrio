---
name: guardiao-de-spoiler
description: Garante que segredos de trama da mesa Mundo Sombrio não vazem para quem não deve ver — visibilidade publico/jogador/mestre nas fichas, no banco (Supabase/RLS) e na UI. Use ao criar ficha, ao adicionar lore, ao mexer em migração, política RLS ou qualquer tela que exiba dados de personagem.
---

# Guardião de spoiler

A campanha tem segredos entre personagens e entre jogadores. **O repositório é público** e o site
é estático: tudo que está no git ou no bundle é legível por qualquer um.

Níveis de cada bloco:
- `publico` — todos os jogadores logados veem.
- `jogador` — só o dono da ficha (e a mestra).
- `mestre` — só quem tem papel Mestre.

Papéis: `jogador`, `mestre` e host (`admin = true`, só o Arthur, com papel jogador). **Host não vê
bloco `mestre`**, exceto no modo suporte, que é auditado.

## Regras
1. Em dúvida se algo é segredo, marque `mestre` e pergunte ao Arthur.
2. **Nada privado vai para o git**: nem blocos `jogador`/`mestre`, nem e-mails. Conteúdo privado
   fica no Supabase; arquivos locais só em caminhos ignorados (`data/privado/`, `*.local.sql`).
   `npm run checar-emails` roda no CI.
3. **Quem garante é o banco**, não a tela: parte `publico` em `fichas.dados` (constraint
   `dados_so_publico`), blocos privados em `fichas_privado` (uma linha por nível), leitura e
   escrita por RLS. A tela pode esconder, mas nunca é a única barreira.
4. Toda política nova usa `public.usuario_efetivo()` (nunca `auth.uid()` direto), senão o modo
   suporte deixa de mostrar "exatamente" o que o usuário vê.
5. Histórico (`historico_fichas`) carrega o nível do bloco que mudou: mudança em bloco `mestre`
   só a mestra lê. Ocultar/revelar NPC também é registro `mestre`.
6. NPC: `oculta = true` até a mestra revelar. Ao exibir NPC, só o que o grupo já descobriu em jogo,
   não o que o Arthur sabe por fora.
7. Toda mudança de regra de acesso tem teste em `supabase/*.test.ts` provando que o jogador
   **não** lê nem grava o que não deve. Avise o Arthur se alguma mudança afrouxar isso.
8. Modo de desenvolvimento sem Supabase (fase 1): `data/privado/<slug>.json` só é mesclado no
   `npm run dev`; o plugin `bloquearPrivado` derruba o build se vazar.
