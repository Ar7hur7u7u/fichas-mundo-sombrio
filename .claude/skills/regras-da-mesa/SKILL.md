---
name: regras-da-mesa
description: Consulta e registra as regras da mesa Mundo Sombrio (Ordem Paranormal com alterações da mestra) antes de implementar rolagem, cálculo de recurso, custo de habilidade ou limite de uso. Use sempre que o código precisar aplicar uma regra de jogo.
---

# Regras da mesa

Fonte da verdade: `docs/regras-da-mesa.md`. Hierarquia: **ficha do personagem > regras-da-mesa.md > Ordem Paranormal oficial**.

1. Procure a regra em `docs/regras-da-mesa.md`.
2. Se não estiver lá, **não chute**: pergunte ao Arthur, citando a regra oficial de Ordem Paranormal como sugestão ("no livro é X — na mesa é igual?").
3. Com a resposta, registre em `docs/regras-da-mesa.md` com data e origem ("confirmado pelo Arthur em AAAA-MM-DD").
4. Implemente a regra num lugar só (`src/regras/`), com teste unitário cobrindo o caso.
5. Regra que depende de decisão da mestra no momento (ex.: "a invocação funcionou?") vira botão manual, não automação.
