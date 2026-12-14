-- MODELO do seed de convites. Este arquivo vai para o git, então só tem e-mails falsos.
--
-- 1. Copie para supabase/seed.local.sql (fica fora do git: está no .gitignore).
-- 2. Troque pelos e-mails reais da mesa e o papel de cada um.
-- 3. Cole no SQL Editor do Supabase e rode uma vez (pode rodar de novo: atualiza o papel).
-- 4. Depois que VOCÊ (host) entrar pela primeira vez, rode o bloco do final.
--
-- Papéis: 'jogador' ou 'mestre'. O host é jogador com admin = true (só um, imposto pelo banco).

insert into public.convites (email, papel) values
  ('host@exemplo.com',     'jogador'),  -- você (vira host no passo 4)
  ('mestra@exemplo.com',   'mestre'),
  ('jogador1@exemplo.com', 'jogador'),
  ('jogador2@exemplo.com', 'jogador')
on conflict (email) do update set papel = excluded.papel;

-- Passo 4: só depois do seu primeiro login (o perfil é criado nessa hora).
-- update public.perfis set admin = true where email = 'host@exemplo.com';
