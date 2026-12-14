---
name: atualizar-pos-sessao
description: Ajuste em lote das fichas no Supabase depois de uma sessão da mesa Mundo Sombrio — NEX, habilidades novas, itens, sequelas, mudanças de lore. Use quando o Arthur ou a mestra mandarem um recap, transcrição ou "o que mudou na sessão". Ferramenta da mestra e do host; jogadores editam a própria ficha pelo site.
---

# Atualizar pós-sessão (ajuste em lote)

As fichas vivem no Supabase. Cada alteração gera linha automática em `historico_fichas`
(campo, antes, depois, quem, quando); pelo SQL Editor o autor aparece como `sql`.

1. Leia o recap/transcrição. Transcrição automática erra nomes (ex.: "Sebastião" = **Sebastian**,
   "Narcisa" = **Narcissa**). Normalize.
2. Extraia só **mudanças de ficha**: NEX, atributos, recursos máximos, habilidades ganhas/perdidas,
   itens, sequelas permanentes, marcas, relações importantes.
3. Separe **fato confirmado** de **teoria de jogador**. Teoria não entra (no máximo nota com `"teoria": true`).
4. Marque o nível de cada mudança (skill `guardiao-de-spoiler`): segredo vai para o bloco `mestre`.
5. Mostre ao Arthur uma tabela: personagem | campo | antes | depois | nível. **Espere confirmação.**
6. Gere o SQL em `supabase/ajuste-<sessao>.local.sql` (fora do git: pode conter segredo). Padrões:
   ```sql
   begin;
   -- valor simples na parte pública
   update public.fichas set dados = jsonb_set(dados, '{nex,valor}', '25') where slug = 'dakota';
   -- item novo na parte pública
   update public.fichas set dados = jsonb_set(dados, '{inventario}', dados->'inventario' || '[{"nome":"...","visibilidade":"publico"}]') where slug = 'dakota';
   -- bloco de mestre (cria a linha se não existir)
   insert into public.fichas_privado (ficha_id, visibilidade, dados)
   select id, 'mestre', '{"notas":[{"texto":"...","visibilidade":"mestre"}]}' from public.fichas where slug = 'dakota'
   on conflict (ficha_id, visibilidade) do update
     set dados = jsonb_set(fichas_privado.dados, '{notas}', coalesce(fichas_privado.dados->'notas','[]') || (excluded.dados->'notas'));
   -- registro da sessão no histórico da ficha (formato { sessao, mudancas, visibilidade })
   commit;
   ```
   Valide o JSON resultante contra `FichaSchema` antes (monte a ficha num arquivo e rode `npm run validar`
   ou um teste), porque o banco só confere nível e slug, não o schema inteiro.
7. O Arthur roda no SQL Editor. Confira no site (histórico da ficha) que as mudanças entraram.
