-- Pedido do Arthur em 2026-12-14 (substitui as decisões anteriores onde há conflito):
-- - Convite guarda e-mail e papel; o perfil nasce com esse papel no primeiro login.
-- - Três níveis: jogador, mestre e host (admin = true, só o Arthur, com papel jogador).
-- - Só existe um host: o banco impede um segundo admin. O site não dá nem tira admin;
--   isso só pelo SQL Editor.
-- - O host não altera o próprio papel nem o próprio admin pelo site.

-- ---------------------------------------------------------------- convite com papel
alter table public.convites add column papel public.papel not null default 'jogador';

create or replace function public.criar_perfil() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.perfis (id, email, papel)
  values (
    new.id,
    lower(new.email),
    coalesce((select papel from public.convites where email = lower(new.email)), 'jogador')
  );
  return new;
end $$;

-- ---------------------------------------------------------------- um só host
create unique index um_so_host on public.perfis ((admin)) where admin;

-- O site não mexe na coluna admin (só o SQL Editor, que roda como postgres).
revoke update (admin) on public.perfis from authenticated;

-- O host altera o papel dos OUTROS, nunca o próprio.
drop policy "admin altera papeis" on public.perfis;
create policy "host altera papel dos outros" on public.perfis for update to authenticated
  using (public.eh_admin() and id <> auth.uid())
  with check (public.eh_admin() and id <> auth.uid());

-- Segunda camada, valendo para qualquer caminho que passe pelo usuário logado.
create or replace function public.proteger_admin() returns trigger
language plpgsql set search_path = '' as $$
begin
  if auth.uid() is not null then
    if new.admin is distinct from old.admin then
      raise exception 'admin só pode ser alterado pelo SQL Editor.';
    end if;
    if old.id = auth.uid() and new.papel is distinct from old.papel then
      raise exception 'Você não pode alterar o seu próprio papel.';
    end if;
  end if;
  return new;
end $$;

-- ---------------------------------------------------------------- convites
grant update (papel) on public.convites to authenticated;
create policy "host muda papel do convite" on public.convites for update to authenticated
  using (public.eh_admin()) with check (public.eh_admin());
