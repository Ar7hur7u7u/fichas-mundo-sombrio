-- Fase 2: fichas online com login (Supabase).
-- Decidido pelo Arthur em 2026-12-14: link mágico por e-mail, só convidados entram,
-- o admin (Arthur, host) vê os usuários e muda o papel deles: "mestre" ou "jogador".
--
-- Visibilidade (skill guardiao-de-spoiler), agora garantida pelo banco (RLS),
-- não só pela tela:
--   fichas.dados                      -> "publico": qualquer usuário logado lê.
--   fichas_privado (jogador)          -> dono da ficha e mestre.
--   fichas_privado (mestre)           -> só mestre.
-- "admin" só administra usuários e convites; NÃO dá acesso a conteúdo de mestre
-- (o Arthur também é jogador). Quem vê segredo é quem tem papel "mestre".

-- ---------------------------------------------------------------- perfis
create type public.papel as enum ('jogador', 'mestre');

create table public.perfis (
  id        uuid primary key references auth.users (id) on delete cascade,
  email     text not null unique,
  papel     public.papel not null default 'jogador',
  admin     boolean not null default false,
  criado_em timestamptz not null default now()
);

-- ---------------------------------------------------------------- convites
create table public.convites (
  email         text primary key check (email = lower(btrim(email)) and email like '%_@_%'),
  convidado_por uuid default auth.uid() references public.perfis (id) on delete set null,
  criado_em     timestamptz not null default now()
);

-- ---------------------------------------------------------------- fichas
create table public.fichas (
  id            uuid primary key default gen_random_uuid(),
  dono          uuid not null default auth.uid() references public.perfis (id) on delete cascade,
  slug          text not null unique check (slug ~ '^[a-z0-9-]+$'),
  -- Ficha no formato de data/schema.ts (FichaSchema), só com blocos "publico".
  dados         jsonb not null,
  criado_em     timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  constraint dados_mesmo_slug check (dados ->> 'slug' = slug),
  constraint dados_so_publico check (not jsonb_path_exists(dados, '$.**.visibilidade ? (@ != "publico")'))
);

-- Blocos "jogador" e "mestre": uma linha por nível, no formato SobreposicaoSchema.
create table public.fichas_privado (
  ficha_id      uuid not null references public.fichas (id) on delete cascade,
  visibilidade  text not null check (visibilidade in ('jogador', 'mestre')),
  dados         jsonb not null,
  atualizado_em timestamptz not null default now(),
  primary key (ficha_id, visibilidade),
  constraint dados_mesmo_nivel check (
    not jsonb_path_exists(dados, '$.**.visibilidade ? (@ != $v)', jsonb_build_object('v', visibilidade))
  )
);

-- ---------------------------------------------------------------- funções auxiliares
-- security definer: leem perfis sem cair na própria RLS (evita recursão).
create function public.eh_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select admin from public.perfis where id = auth.uid()), false)
$$;

create function public.eh_mestre() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select papel = 'mestre' from public.perfis where id = auth.uid()), false)
$$;

create function public.eh_dono(ficha uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.fichas where id = ficha and dono = auth.uid())
$$;

-- Cria o perfil quando o Supabase cria o usuário (primeiro login por link mágico).
create function public.criar_perfil() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.perfis (id, email) values (new.id, lower(new.email));
  return new;
end $$;

create trigger ao_criar_usuario after insert on auth.users
  for each row execute function public.criar_perfil();

-- Ninguém tira o próprio admin (evita ficar sem ninguém para administrar).
create function public.proteger_admin() returns trigger
language plpgsql set search_path = '' as $$
begin
  if old.id = auth.uid() and old.admin and not new.admin then
    raise exception 'Você não pode remover o seu próprio acesso de admin.';
  end if;
  return new;
end $$;

create trigger proteger_admin before update on public.perfis
  for each row execute function public.proteger_admin();

create function public.tocar_atualizado_em() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.atualizado_em := now();
  return new;
end $$;

create trigger tocar before update on public.fichas
  for each row execute function public.tocar_atualizado_em();
create trigger tocar before update on public.fichas_privado
  for each row execute function public.tocar_atualizado_em();

-- ---------------------------------------------------------------- gancho de cadastro
-- "Before User Created Hook": barra quem não foi convidado antes de a conta existir.
-- Ativar no painel: Authentication > Hooks > Before User Created > Postgres > esta função.
create function public.barrar_nao_convidado(event jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if exists (select 1 from public.convites where email = lower(event -> 'user' ->> 'email')) then
    return '{}'::jsonb;
  end if;
  return jsonb_build_object('error', jsonb_build_object(
    'http_code', 403,
    'message', 'Este e-mail não foi convidado. Peça um convite ao admin da mesa.'
  ));
end $$;

-- ---------------------------------------------------------------- permissões
-- O projeto do Arthur tem o acesso automático da API a objetos novos DESLIGADO e o RLS
-- automático LIGADO. Por isso tudo aqui é explícito: primeiro tira qualquer permissão
-- padrão, depois concede só o que o site usa. anon (deslogado) não recebe nada.
grant usage on schema public to authenticated, supabase_auth_admin;
grant usage on type public.papel to authenticated;

revoke all on function public.eh_admin(), public.eh_mestre(), public.eh_dono(uuid),
  public.criar_perfil(), public.proteger_admin(), public.tocar_atualizado_em(),
  public.barrar_nao_convidado(jsonb)
  from public, anon, authenticated;
-- Usadas dentro das políticas RLS, que rodam com o papel do usuário logado.
grant execute on function public.eh_admin(), public.eh_mestre(), public.eh_dono(uuid) to authenticated;
-- Gancho de cadastro: só o serviço de autenticação chama.
grant execute on function public.barrar_nao_convidado(jsonb) to supabase_auth_admin;

revoke all on public.perfis, public.convites, public.fichas, public.fichas_privado from anon, authenticated;
grant select on public.perfis to authenticated;
grant update (papel, admin) on public.perfis to authenticated;
grant select, insert, delete on public.convites to authenticated;
grant select, insert, delete on public.fichas to authenticated;
grant update (dados) on public.fichas to authenticated;
grant select, insert, delete on public.fichas_privado to authenticated;
grant update (dados) on public.fichas_privado to authenticated;

alter table public.perfis enable row level security;
alter table public.convites enable row level security;
alter table public.fichas enable row level security;
alter table public.fichas_privado enable row level security;

-- perfis: cada um vê o seu; o admin vê e altera todos.
create policy "ver o proprio perfil ou admin" on public.perfis for select to authenticated
  using (id = auth.uid() or public.eh_admin());
create policy "admin altera papeis" on public.perfis for update to authenticated
  using (public.eh_admin()) with check (public.eh_admin());

-- convites: só o admin.
create policy "admin ve convites" on public.convites for select to authenticated using (public.eh_admin());
create policy "admin convida" on public.convites for insert to authenticated
  with check (public.eh_admin() and convidado_por = auth.uid());
create policy "admin desconvida" on public.convites for delete to authenticated using (public.eh_admin());

-- fichas (parte pública): todo logado lê; cada um cria a sua; dono ou mestre editam e apagam.
create policy "logados leem fichas" on public.fichas for select to authenticated using (true);
create policy "criar a propria ficha" on public.fichas for insert to authenticated
  with check (dono = auth.uid());
create policy "dono ou mestre editam" on public.fichas for update to authenticated
  using (dono = auth.uid() or public.eh_mestre()) with check (dono = auth.uid() or public.eh_mestre());
create policy "dono ou mestre apagam" on public.fichas for delete to authenticated
  using (dono = auth.uid() or public.eh_mestre());

-- fichas_privado: "jogador" = dono + mestre; "mestre" = só mestre. Vale para ler e escrever.
create policy "ler privado" on public.fichas_privado for select to authenticated
  using (public.eh_mestre() or (visibilidade = 'jogador' and public.eh_dono(ficha_id)));
create policy "criar privado" on public.fichas_privado for insert to authenticated
  with check (public.eh_mestre() or (visibilidade = 'jogador' and public.eh_dono(ficha_id)));
create policy "editar privado" on public.fichas_privado for update to authenticated
  using (public.eh_mestre() or (visibilidade = 'jogador' and public.eh_dono(ficha_id)))
  with check (public.eh_mestre() or (visibilidade = 'jogador' and public.eh_dono(ficha_id)));
create policy "apagar privado" on public.fichas_privado for delete to authenticated
  using (public.eh_mestre() or (visibilidade = 'jogador' and public.eh_dono(ficha_id)));
