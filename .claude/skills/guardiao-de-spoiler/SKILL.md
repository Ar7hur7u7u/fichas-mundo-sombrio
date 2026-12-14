---
name: guardiao-de-spoiler
description: Garante que segredos de trama da mesa Mundo Sombrio não vazem para quem não deve ver — visibilidade publico/jogador/mestre nas fichas e na UI. Use ao criar ficha, ao adicionar lore e ao mexer em qualquer tela que exiba dados de personagem.
---

# Guardião de spoiler

A campanha tem segredos entre personagens e entre jogadores (o que um PJ sabe e outro não). O site é estático, então **qualquer dado no bundle é legível por quem abrir o DevTools**.

Níveis:
- `publico` — todos os jogadores veem.
- `jogador` — só o dono da ficha.
- `mestre` — só a mestra.

Regras:
1. Em dúvida se algo é segredo, marque `mestre` e pergunte.
2. Na fase 1 (sem login), conteúdo `mestre` **não vai para o build**: fica em `data/privado/` (no `.gitignore`) e só é carregado em `npm run dev` local. Avise o Arthur se alguma mudança tentar alterar isso.
3. Filtro de visibilidade num único lugar (`src/visibilidade.ts`), com teste.
4. Ao exibir NPC, mostre só o que o grupo já descobriu em jogo, não o que o Arthur sabe por fora.
