---
name: nova-ficha
description: Prepara a importação de uma ficha (PJ ou NPC) da mesa Mundo Sombrio para o Supabase, a partir do que o Arthur ou a mestra descreverem, de um print ou de um texto colado. Use quando pedirem "cria a ficha do X", "importa o personagem", "cadastra NPC". Jogadores criam a própria ficha pelo site; esta skill é a ferramenta da mestra e do host.
---

# Nova ficha (importação)

Os jogadores criam e editam a própria ficha **pelo site**. Use esta skill quando a mestra ou o
host precisarem montar uma ficha fora do site (NPC, ficha passada por print, importação inicial).

1. Leia `data/schema.ts` e `data/personagens/dakota.json` (molde).
2. Colete: nome, jogador (ou vazio para NPC), tipo (`PJ`/`NPC`), classe, NEX, atributos
   (AGI, FOR, INT, PRE, VIG), recursos que esse personagem usa (só os que existirem), perícias,
   habilidades, inventário, marcas, notas.
3. Tudo que não foi informado: `null` + `"pendente": true`. **Nunca invente número ou fato de lore.**
4. Marque `visibilidade` de cada bloco (skill `guardiao-de-spoiler`). Em dúvida, `mestre` e pergunte.
5. Habilidade com limite: `limite` (`"sessao"`, `"batalha"`, `"cena"`, `"livre"`) e `usos`.
6. Arquivos (o repositório é público):
   - parte `publico` em `data/personagens/<slug>.json` **só se o Arthur quiser versionar**;
   - blocos `jogador`/`mestre` em `data/privado/<slug>.json` (fora do git);
   - NPC secreto: tudo em `data/privado/` ou direto no SQL local, nunca versionado.
7. `npm run validar` até passar.
8. `npm run gerar-importacao -- <slug> > supabase/importar-<slug>.local.sql` (fora do git).
   O Arthur troca `EMAIL-DO-DONO` (NPC: e-mail da mestra) e roda no SQL Editor.
   NPC que deve começar oculto: acrescente `update public.fichas set oculta = true where slug = '<slug>';`.
9. No fim, liste em uma linha os campos pendentes.
