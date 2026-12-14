-- Modo suporte do host. Pedido do Arthur em 2026-12-14:
-- - "Ver como <usuário>" só existe e só funciona para o host. Mostra exatamente o que aquele
--   usuário vê (inclusive a mestra).
-- - Edição só se o host ativar "permitir edição"; vai para o histórico como feita pelo host.
-- - Toda entrada e saída é auditada (host, usuário visualizado, início, fim). A mestra lê.
--
-- Como funciona: enquanto o host tem uma sessão de suporte aberta, `usuario_efetivo()`
-- devolve o usuário visualizado, e as políticas RLS passam a usar esse usuário. Assim o banco
-- devolve exatamente os dados dele, sem nenhuma tela especial.

-- ---------------------------------------------------------------- auditoria
create table public.auditoria_suporte (
  id              bigint generated always as identity primary key,
  host            uuid not null references public.perfis (id) on delete restrict,
  visualizado     uuid not null references public.perfis (id) on delete restrict,
  permite_edicao  boolean not null,
  inicio          timestamptz not null default now(),
  fim             timestamptz,
  check (host <> visualizado)
);
-- No máximo uma sessão aberta por host.
create unique index uma_sessao_de_suporte_aberta on public.auditoria_suporte (host) where fim is null;

-- ---------------------------------------------------------------- usuário efetivo
-- Sessão aberta do host logado (se houver). Só conta se quem está logado é mesmo o host.
create function public.sessao_de_suporte() returns public.auditoria_suporte
language sql stable security definer set search_path = '' as $$
  select a.* from public.auditoria_suporte a
  join public.perfis p on p.id = a.host and p.admin
  where a.host = auth.uid() and a.fim is null
$$;

create function public.usuario_efetivo() returns uuid
language sql stable security definer set search_path = '' as $$
  select coalesce((select (public.sessao_de_suporte()).visualizado), auth.uid())
$$;

create function public.em_suporte() returns boolean
language sql stable security definer set search_path = '' as $$
  select (public.sessao_de_suporte()).id is not null
$$;

-- Papel de quem está sendo visto (mestre/jogador) passa a valer nas políticas.
create or replace function public.eh_mestre() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select papel = 'mestre' from public.perfis where id = public.usuario_efetivo()), false)
$$;

create or replace function public.eh_dono(ficha uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.fichas where id = ficha and dono = public.usuario_efetivo())
$$;

-- Papel REAL de quem está logado (para a auditoria: a mestra lê, o host vê só as dele).
create function public.eh_mestre_de_verdade() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select papel = 'mestre' from public.perfis where id = auth.uid()), false)
$$;

-- ---------------------------------------------------------------- políticas com usuário efetivo
alter table public.fichas alter column dono set default public.usuario_efetivo();

drop policy "criar ficha" on public.fichas;
create policy "criar ficha" on public.fichas for insert to authenticated
  with check (dono = public.usuario_efetivo() and (public.eh_mestre() or (dados ->> 'tipo' = 'PJ' and not oculta)));

drop policy "dono ou mestre editam" on public.fichas;
create policy "dono ou mestre editam" on public.fichas for update to authenticated
  using (dono = public.usuario_efetivo() or public.eh_mestre())
  with check (dono = public.usuario_efetivo() or public.eh_mestre());

-- ---------------------------------------------------------------- escrita no modo suporte
-- Sem "permitir edição", nada é gravado enquanto o host está vendo como outro usuário.
create function public.bloquear_escrita_em_suporte() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  s public.auditoria_suporte := public.sessao_de_suporte();
begin
  if s.id is not null and not s.permite_edicao then
    raise exception 'Modo suporte sem permissão de edição: ative "permitir edição" para alterar.';
  end if;
  return coalesce(new, old);
end $$;

create trigger bloquear_escrita_em_suporte before insert or update or delete on public.fichas
  for each row execute function public.bloquear_escrita_em_suporte();
create trigger bloquear_escrita_em_suporte before insert or update or delete on public.fichas_privado
  for each row execute function public.bloquear_escrita_em_suporte();

-- Usuários e convites não se mexem no modo suporte (mesmo com edição): saia primeiro.
create function public.bloquear_admin_em_suporte() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if public.em_suporte() then
    raise exception 'Saia do modo suporte para gerenciar usuários e convites.';
  end if;
  return coalesce(new, old);
end $$;

create trigger bloquear_admin_em_suporte before insert or update or delete on public.perfis
  for each row execute function public.bloquear_admin_em_suporte();
create trigger bloquear_admin_em_suporte before insert or update or delete on public.convites
  for each row execute function public.bloquear_admin_em_suporte();

-- ---------------------------------------------------------------- histórico: feito pelo host
alter table public.historico_fichas add column em_nome_de uuid references public.perfis (id) on delete set null;

create or replace function public.rotulo_do_autor(ficha uuid) returns text
language sql stable security definer set search_path = '' as $$
  select case
    when auth.uid() is null then 'sql'
    when public.em_suporte() then 'host'
    when (select dono from public.fichas where id = ficha) = auth.uid() then 'dono'
    when public.eh_mestre() then 'mestre'
    when public.eh_admin() then 'host'
    else 'outro'
  end
$$;

-- Preenche "em nome de" quando a edição veio do modo suporte (autor continua sendo o host).
create function public.marcar_suporte_no_historico() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if public.em_suporte() then
    new.em_nome_de := public.usuario_efetivo();
  end if;
  return new;
end $$;

create trigger marcar_suporte before insert on public.historico_fichas
  for each row execute function public.marcar_suporte_no_historico();

-- ---------------------------------------------------------------- funções chamadas pelo site
create function public.suporte_entrar(alvo uuid, permitir_edicao boolean default false) returns bigint
language plpgsql security definer set search_path = '' as $$
declare
  novo bigint;
begin
  if not public.eh_admin() then
    raise exception 'Só o host usa o modo suporte.' using errcode = '42501';
  end if;
  if alvo = auth.uid() then
    raise exception 'Não dá para ver como você mesmo.';
  end if;
  if not exists (select 1 from public.perfis where id = alvo) then
    raise exception 'Usuário não encontrado.';
  end if;
  update public.auditoria_suporte set fim = now() where host = auth.uid() and fim is null;
  insert into public.auditoria_suporte (host, visualizado, permite_edicao)
  values (auth.uid(), alvo, permitir_edicao) returning id into novo;
  return novo;
end $$;

create function public.suporte_sair() returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.eh_admin() then
    raise exception 'Só o host usa o modo suporte.' using errcode = '42501';
  end if;
  update public.auditoria_suporte set fim = now() where host = auth.uid() and fim is null;
end $$;

-- O que a tela precisa saber: quem está logado de verdade, quem está sendo visto e se pode editar.
create function public.sessao_atual() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'perfil', (select to_jsonb(p) - 'criado_em' from public.perfis p where p.id = public.usuario_efetivo()),
    'real', (select to_jsonb(p) - 'criado_em' from public.perfis p where p.id = auth.uid()),
    'suporte', (select jsonb_build_object('permite_edicao', s.permite_edicao, 'inicio', s.inicio)
                from public.sessao_de_suporte() s where s.id is not null)
  )
$$;

-- Auditoria com os e-mails (a mestra não lê a tabela de perfis dos outros).
-- Mesma regra da política de leitura da tabela.
create function public.ler_auditoria_suporte()
returns table (id bigint, host_email text, visualizado_email text, permite_edicao boolean, inicio timestamptz, fim timestamptz)
language sql stable security definer set search_path = '' as $$
  select a.id, h.email, v.email, a.permite_edicao, a.inicio, a.fim
  from public.auditoria_suporte a
  join public.perfis h on h.id = a.host
  join public.perfis v on v.id = a.visualizado
  where public.eh_mestre_de_verdade() or a.host = auth.uid()
  order by a.id desc
  limit 200
$$;

-- ---------------------------------------------------------------- permissões
revoke all on public.auditoria_suporte from anon, authenticated;
grant select on public.auditoria_suporte to authenticated;  -- escrita só pelas funções acima
alter table public.auditoria_suporte enable row level security;
create policy "mestra e host leem auditoria" on public.auditoria_suporte for select to authenticated
  using (public.eh_mestre_de_verdade() or host = auth.uid());

-- Auditoria também é imutável (fora o "fim", que só a função de sair preenche).
create function public.auditoria_imutavel() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and old.fim is null and new.fim is not null
     and (new.host, new.visualizado, new.permite_edicao, new.inicio) = (old.host, old.visualizado, old.permite_edicao, old.inicio) then
    return new;
  end if;
  raise exception 'A auditoria do modo suporte não pode ser alterada nem apagada.';
end $$;
create trigger auditoria_imutavel before update or delete on public.auditoria_suporte
  for each row execute function public.auditoria_imutavel();

revoke all on function public.sessao_de_suporte(), public.usuario_efetivo(), public.em_suporte(),
  public.eh_mestre_de_verdade(), public.bloquear_escrita_em_suporte(), public.bloquear_admin_em_suporte(),
  public.marcar_suporte_no_historico(), public.suporte_entrar(uuid, boolean), public.suporte_sair(),
  public.sessao_atual(), public.auditoria_imutavel(), public.ler_auditoria_suporte()
  from public, anon, authenticated;
-- Usadas nas políticas e defaults (rodam como o usuário logado):
grant execute on function public.usuario_efetivo(), public.eh_mestre_de_verdade() to authenticated;
-- Chamadas pelo site (cada uma confere o papel por dentro):
grant execute on function public.suporte_entrar(uuid, boolean), public.suporte_sair(), public.sessao_atual(),
  public.ler_auditoria_suporte() to authenticated;
