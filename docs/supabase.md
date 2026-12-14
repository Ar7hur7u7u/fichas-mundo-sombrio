# Configurar o Supabase (modo online com login)

Decisões do Arthur (2026-12-14): Supabase, login só por link mágico (sem senha), só convidados
entram, três níveis: **jogador**, **mestre** e **host** (admin, só o Arthur, com papel jogador).

Quem faz cada passo: **o Arthur** (conta e painel são dele). A chave secreta (`service_role`/secret)
nunca vai para o site nem para o git: o site só usa a chave pública.

## 1. Projeto
Crie o projeto (plano grátis serve) e anote a **URL** e a **chave pública** (publishable),
em *Project Settings > API* (ou no botão *Connect*).

O projeto tem o acesso automático da API a tabelas novas **desligado** e o RLS automático ligado:
as migrações concedem cada permissão explicitamente. Não ligue o acesso automático.

## 2. Migrações
No *SQL Editor*, rode **em ordem** cada arquivo de `supabase/migrations/` que ainda não rodou
(`0001_...` a `0004_...`). Cada um roda uma vez só.

## 3. Convites (seed local, fora do git)
O repositório é público: **nenhum e-mail real** vai para arquivo versionado (o CI barra).
1. Copie `supabase/seed.exemplo.sql` para `supabase/seed.local.sql` (está no `.gitignore`).
2. Preencha os e-mails reais e o papel de cada um (`jogador` ou `mestre`).
3. Cole no SQL Editor e rode. Pode rodar de novo: atualiza o papel do convite.

No primeiro login, o perfil nasce com o papel do convite.

## 4. Barrar quem não foi convidado
*Authentication > Hooks* > **Before User Created** > *Postgres* > schema `public`, função
`barrar_nao_convidado`.

## 5. E-mail (SMTP)
O e-mail padrão do Supabase só envia para a equipe do projeto e no máximo 2 por hora.
Configure um SMTP em *Authentication > Emails > SMTP Settings*. Com Gmail: `smtp.gmail.com`,
porta `465`, usuário = o e-mail, senha = uma **senha de app** do Google (exige verificação em
duas etapas na conta).

## 6. URLs e template do link mágico
*Authentication > URL Configuration*:
- **Site URL:** `https://ar7hur7u7u.github.io/fichas-mundo-sombrio/`
- **Redirect URLs:** `https://ar7hur7u7u.github.io/fichas-mundo-sombrio/**` e `http://localhost:5173/**`

Sem essas URLs salvas, o link do e-mail leva para `localhost:3000` (padrão do Supabase).

O site aceita **os dois formatos** de link mágico:
- **Padrão do Supabase** (`#access_token=...`): funciona sem mexer em nada. O cliente do Supabase lê o
  `#`, o site ignora esse `#` como rota e limpa o endereço. A sessão vem inteira no link, então
  quem tiver o link entra: não encaminhe o e-mail nem cole o endereço em lugar nenhum.
- **Com `token_hash`** (recomendado depois do SMTP próprio): o Supabase **só deixa editar os
  templates com SMTP próprio configurado**. Aí, em *Authentication > Emails > Templates*, nos modelos
  **Magic Link** e **Confirm signup** (o primeiro login de um convidado usa este):
  ```html
  <a href="{{ .RedirectTo }}?token_hash={{ .TokenHash }}&type=email">Entrar no Mundo Sombrio</a>
  ```
  O site troca o token pela sessão (`src/online/supabase.ts`); o token não fica no `#` nem no histórico.

Os dois valem uma vez só. Sem SMTP próprio, o Supabase manda no máximo 2 e-mails por hora.

## 7. Ligar o site
- Local: `.env.local` (fora do git) com `VITE_SUPABASE_URL` e `VITE_SUPABASE_PUBLISHABLE_KEY`.
- GitHub: os mesmos nomes em *Settings > Secrets and variables > Actions > Secrets*.

## 8. Virar host
Depois do seu primeiro login, no SQL Editor:
```sql
update public.perfis set admin = true where email = 'SEU-EMAIL';
```
O banco aceita **um só** host (índice `um_so_host`). O site não dá nem tira admin, e o host não
muda o próprio papel. Trocar de host: tire o admin de um e dê ao outro, pelo SQL Editor.

## Quem pode o quê (garantido pelo banco, testado em `supabase/*.test.ts`)
| | Parte pública | Bloco "jogador" | Bloco "mestre" | Usuários e convites |
|---|---|---|---|---|
| Jogador | lê as visíveis; cria e edita a sua | só da própria ficha | não lê nem grava | só o próprio perfil |
| Mestre | lê e edita todas; cria NPC; oculta/revela | todas | todas | só o próprio perfil |
| Host | como jogador | como jogador | não (só no modo suporte, auditado) | vê; muda o papel dos outros |

- Uma ficha de PJ ativa por jogador. Ficha não se apaga: arquiva (e pode reativar).
- NPC oculto: só a mestra vê até revelar.
- Toda alteração vira linha em `historico_fichas` (campo, antes, depois, quem, quando), por trigger.
  Ninguém altera nem apaga o histórico, nem pelo SQL Editor. Cada linha tem o nível do bloco que mudou:
  o jogador não vê o histórico dos blocos "mestre".

## Modo suporte (só o host)
Em **Usuários**, o botão **Ver como** abre o site exatamente como aquele usuário vê (inclusive a
mestra), com a faixa fixa "Modo suporte: vendo como X". Funciona no banco: enquanto a sessão de
suporte está aberta, `usuario_efetivo()` devolve o usuário visto e as políticas RLS usam ele.
- Começa em **somente leitura**. "Permitir edição" libera gravar; a edição entra no histórico
  como feita pelo host (`autor_papel = 'host'`, `em_nome_de` = usuário visto).
- Usuários e convites não mudam durante o suporte: saia primeiro.
- Cada entrada e saída vira linha em `auditoria_suporte` (host, usuário visto, edição, início, fim).
  A mestra lê tudo (tela **Auditoria**); ninguém altera nem apaga.
- Qualquer outro usuário que chame `suporte_entrar` pela API recebe erro.

## Plano grátis
Projeto sem uso por 7 dias é pausado; reative em um clique no painel.
