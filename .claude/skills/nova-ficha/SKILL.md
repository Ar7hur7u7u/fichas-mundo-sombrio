---
name: nova-ficha
description: Cria a ficha JSON de um personagem novo (PJ ou NPC) da mesa Mundo Sombrio a partir do que o Arthur descrever, de um print ou de um texto colado. Use quando pedirem "cria a ficha do X", "adiciona personagem", "cadastra NPC".
---

# Nova ficha

1. Leia `data/schema.ts` e `data/personagens/dakota.json` (exemplo canônico).
2. Colete do usuário ou do material enviado: nome, jogador (ou "NPC"), classe/arquétipo, NEX/nível, atributos (AGI, FOR, INT, PRE, VIG), recursos que esse personagem usa (PV, PE, PD, Sanidade... — só os que existirem), perícias, habilidades, rituais/invocações, inventário, aparência, notas.
3. Tudo que não foi informado: `null` + `"pendente": true`. **Nunca invente número ou fato de lore.**
4. Marque `visibilidade` de cada bloco. Na dúvida sobre segredo de trama, use `"mestre"` e pergunte (ver skill `guardiao-de-spoiler`).
5. Habilidades com limite de uso: preencha `limite` (`"sessao"`, `"batalha"`, `"cena"`, `"livre"`) e `usos`.
6. Gere o slug do arquivo em minúsculas, sem acento: `data/personagens/<slug>.json`.
7. Rode `npm run validar`. Corrija até passar.
8. No fim, liste em uma linha os campos que ficaram pendentes.
