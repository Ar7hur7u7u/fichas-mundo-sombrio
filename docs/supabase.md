# Configurar o Supabase (modo online com login)

Decidido pelo Arthur em 2026-12-14: Supabase, link mágico por e-mail, só convidados entram,
o admin (Arthur) gerencia papéis e convites pelo site.

Quem faz cada passo: **o Arthur** (conta e painel são dele). A chave secreta (`service_role`/secret)
nunca vai para o site nem para o git: o site só usa a chave pública.

## 1. Criar o projeto
1. Crie a conta em supabase.com e um projeto novo (plano grátis serve).
2. Anote a **URL do projeto** e a **chave pública** (publishable ou anon), em *Project Settings > API* (ou no botão *Connect*).

## 2. Criar as tabelas e as regras de acesso
1. No painel, abra *SQL Editor*, cole todo o conteúdo de `supabase/migrations/0001_fichas_online.sql` e rode.
2. O projeto tem o acesso automático da API a tabelas novas desligado: a migração concede cada permissão explicitamente (e o usuário deslogado não recebe nenhuma). Não ligue o acesso automático.
3. Ainda no SQL Editor, convide a si mesmo (troque pelo seu e-mail):
   ```sql
   insert into public.convites (email) values ('seu-email@exemplo.com');
   ```

## 3. Barrar quem não foi convidado
*Authentication > Hooks* > **Before User Created** > tipo *Postgres* > schema `public`, função
`barrar_nao_convidado`. Salve e deixe ativado.
Sem este passo, qualquer pessoa com o link do site consegue criar conta.

## 4. Envio de e-mail (obrigatório para os jogadores)
O e-mail padrão do Supabase só envia para membros da equipe do projeto e no máximo 2 por hora.
Para os jogadores receberem o link mágico, configure um SMTP próprio em
*Authentication > Emails > SMTP Settings* (ex.: Resend, Brevo, Postmark, que têm plano grátis).
Opcional: traduza o modelo do e-mail "Magic Link" em *Authentication > Emails > Templates*.

## 5. Endereços permitidos
*Authentication > URL Configuration*:
- **Site URL**: o endereço do site publicado (ex.: `https://SEU-USUARIO.github.io/fichas-mundo-sombrio/`).
- **Redirect URLs**: o mesmo endereço e `http://localhost:5173/` (para testar com `npm run dev`).

## 6. Ligar o site ao projeto
1. Copie `.env.example` para `.env.local` e preencha `VITE_SUPABASE_URL` e `VITE_SUPABASE_PUBLISHABLE_KEY`.
2. No GitHub: *Settings > Secrets and variables > Actions > Secrets*, com os mesmos dois nomes. O workflow `deploy.yml` lê de lá no build.
3. `npm run dev`, entre com o seu e-mail e clique no link que chegar.

## 7. Virar admin
Depois do primeiro login (o perfil é criado nessa hora), no SQL Editor:
```sql
update public.perfis set admin = true where email = 'seu-email@exemplo.com';
```
Recarregue o site: aparece o botão **Usuários**. Lá você convida e-mails e define quem é
**Mestre** (vê os segredos de todas as fichas) ou **Jogador**.

## Quem vê o quê (garantido pelo banco, não só pela tela)
| | Parte pública | Bloco "jogador" | Bloco "mestre" | Usuários e convites |
|---|---|---|---|---|
| Jogador | lê todas; edita a sua | só da própria ficha | não | só o próprio perfil |
| Mestre | lê e edita todas | todas | todas | só o próprio perfil |
| Admin | como o papel dele | como o papel dele | como o papel dele | vê e altera |

Admin não dá acesso a segredo de trama: para ver blocos "mestre", o papel precisa ser Mestre.
As regras estão testadas em `supabase/rls.test.ts` (`npm test`, roda num Postgres em memória).

## Plano grátis
Projeto sem uso por 7 dias é pausado; reative em um clique no painel.
