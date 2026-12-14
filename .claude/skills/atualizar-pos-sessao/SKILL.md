---
name: atualizar-pos-sessao
description: Atualiza as fichas depois de uma sessão da mesa Mundo Sombrio — XP/NEX, habilidades novas, itens, ferimentos permanentes, mudanças de lore. Use quando o Arthur mandar um recap, transcrição ou "o que mudou na sessão".
---

# Atualizar pós-sessão

1. Leia o recap/transcrição. Transcrição automática erra nomes (ex.: "Sebastião" = **Sebastian**, "Narcisa" = **Narcissa**). Normalize.
2. Extraia só **mudanças de ficha**: NEX/nível, atributos, recursos máximos, habilidades ganhas/perdidas, itens, sequelas permanentes (ex.: amputação), marcas, relações importantes.
3. Separe o que é **fato confirmado** do que é **teoria de jogador**. Teoria não entra na ficha (no máximo em `notas` com `"teoria": true`).
4. Mostre ao Arthur uma tabela: personagem | campo | antes | depois. **Espere confirmação antes de escrever.**
5. Aplique, rode `npm run validar`, e registre no `historico` da ficha: `{ "sessao": "<nome/data>", "mudancas": [...] }`.
6. Commit: `Atualiza fichas pós-sessão <nome>`.
