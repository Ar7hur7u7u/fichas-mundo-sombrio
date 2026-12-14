-- Pedido do Arthur em 2026-12-14:
-- - O jogador cria e edita a própria ficha inteira, menos os blocos "mestre" (que nem vê).
-- - Uma ficha ativa por jogador, com opção de arquivar (não se apaga ficha).
-- - A mestra edita qualquer ficha, cria NPCs e adiciona blocos "mestre".
-- - Toda edição gera registro automático no histórico (campo, antes, depois, quem, quando),
--   por trigger. Ninguém altera nem apaga o histórico.

-- ---------------------------------------------------------------- arquivar e NPC oculto
alter table public.fichas
  add column arquivada boolean not null default false,
  -- NPC escondido dos jogadores até a mestra revelar (skill guardiao-de-spoiler).
  add column oculta boolean not null default false,
  add constraint tipo_valido check (dados ->> 'tipo' in ('PJ', 'NPC'));

-- Uma ficha de personagem (PJ) ativa por jogador.
create unique index um_pj_ativo_por_jogador on public.fichas (dono)
  where not arquivada and dados ->> 'tipo' = 'PJ';

-- Ficha não se apaga: arquiva. (Apagar levaria o histórico junto.)
drop policy "dono ou mestre apagam" on public.fichas;
revoke delete on public.fichas from authenticated;
grant update (arquivada, oculta) on public.fichas to authenticated;

-- Leitura: ficha oculta só a mestra vê.
drop policy "logados leem fichas" on public.fichas;
create policy "logados leem fichas visiveis" on public.fichas for select to authenticated
  using (not oculta or public.eh_mestre());

-- Criação: jogador cria só PJ, para si e visível; mestra cria PJ ou NPC.
drop policy "criar a propria ficha" on public.fichas;
create policy "criar ficha" on public.fichas for insert to authenticated
  with check (dono = auth.uid() and (public.eh_mestre() or (dados ->> 'tipo' = 'PJ' and not oculta)));

-- Regras que dependem do valor antigo (RLS não compara antes/depois).
create function public.regras_de_edicao_da_ficha() returns trigger
language plpgsql set search_path = '' as $$
begin
  if auth.uid() is null or public.eh_mestre() then
    return new;
  end if;
  if new.oculta is distinct from old.oculta then
    raise exception 'Só a mestra oculta ou revela uma ficha.';
  end if;
  if new.dados ->> 'tipo' is distinct from old.dados ->> 'tipo' then
    raise exception 'Só a mestra muda o tipo da ficha (PJ/NPC).';
  end if;
  return new;
end $$;

create trigger regras_de_edicao before update on public.fichas
  for each row execute function public.regras_de_edicao_da_ficha();

-- ---------------------------------------------------------------- histórico
create table public.historico_fichas (
  id           bigint generated always as identity primary key,
  ficha_id     uuid not null references public.fichas (id) on delete restrict,
  -- Nível do que mudou: quem pode ler a linha segue a mesma regra do bloco.
  visibilidade text not null check (visibilidade in ('publico', 'jogador', 'mestre')),
  campo        text not null,
  antes        jsonb,
  depois       jsonb,
  autor        uuid references public.perfis (id) on delete set null,
  -- Rótulo de quem editou no momento: 'dono', 'mestre', 'host' ou 'sql' (SQL Editor).
  autor_papel  text not null,
  em           timestamptz not null default now()
);
create index on public.historico_fichas (ficha_id, em desc);

-- Compara dois jsonb e devolve uma linha por campo folha alterado.
-- Objetos são percorridos ("atributos.AGI"); listas e valores simples são comparados inteiros.
create function public.diferencas_jsonb(prefixo text, a jsonb, b jsonb)
returns table (campo text, antes jsonb, depois jsonb)
language plpgsql immutable set search_path = '' as $$
declare
  chave text;
begin
  if a is not distinct from b then
    return;
  end if;
  if jsonb_typeof(a) = 'object' and jsonb_typeof(b) = 'object' then
    for chave in select k from (select jsonb_object_keys(a) k union select jsonb_object_keys(b)) t order by 1 loop
      return query select * from public.diferencas_jsonb(
        case when prefixo = '' then chave else prefixo || '.' || chave end, a -> chave, b -> chave);
    end loop;
    return;
  end if;
  campo := prefixo; antes := a; depois := b;
  return next;
end $$;

create function public.rotulo_do_autor(ficha uuid) returns text
language sql stable security definer set search_path = '' as $$
  select case
    when auth.uid() is null then 'sql'
    when (select dono from public.fichas where id = ficha) = auth.uid() then 'dono'
    when public.eh_mestre() then 'mestre'
    when public.eh_admin() then 'host'
    else 'outro'
  end
$$;

create function public.registrar_historico_ficha() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    insert into public.historico_fichas (ficha_id, visibilidade, campo, antes, depois, autor, autor_papel)
    values (new.id, 'publico', '(ficha criada)', null, to_jsonb(new.slug), auth.uid(), public.rotulo_do_autor(new.id));
    return new;
  end if;
  insert into public.historico_fichas (ficha_id, visibilidade, campo, antes, depois, autor, autor_papel)
  select new.id, 'publico', d.campo, d.antes, d.depois, auth.uid(), public.rotulo_do_autor(new.id)
  from public.diferencas_jsonb('', old.dados, new.dados) d
  union all
  select new.id, 'publico', 'arquivada', to_jsonb(old.arquivada), to_jsonb(new.arquivada), auth.uid(), public.rotulo_do_autor(new.id)
  where old.arquivada is distinct from new.arquivada
  union all
  -- Ocultar/revelar NPC é decisão da mestra: registro só ela lê.
  select new.id, 'mestre', 'oculta', to_jsonb(old.oculta), to_jsonb(new.oculta), auth.uid(), public.rotulo_do_autor(new.id)
  where old.oculta is distinct from new.oculta;
  return new;
end $$;

create trigger registrar_historico after insert or update on public.fichas
  for each row execute function public.registrar_historico_ficha();

create function public.registrar_historico_privado() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_ficha uuid := coalesce(new.ficha_id, old.ficha_id);
  v_nivel text := coalesce(new.visibilidade, old.visibilidade);
begin
  insert into public.historico_fichas (ficha_id, visibilidade, campo, antes, depois, autor, autor_papel)
  select v_ficha, v_nivel, d.campo, d.antes, d.depois, auth.uid(), public.rotulo_do_autor(v_ficha)
  from public.diferencas_jsonb(
    'privado.' || v_nivel,
    case when tg_op = 'INSERT' then '{}'::jsonb else old.dados end,
    case when tg_op = 'DELETE' then '{}'::jsonb else new.dados end
  ) d;
  return coalesce(new, old);
end $$;

create trigger registrar_historico after insert or update or delete on public.fichas_privado
  for each row execute function public.registrar_historico_privado();

-- Imutável para todos, inclusive SQL Editor (só some se alguém derrubar este trigger de propósito).
create function public.historico_imutavel() returns trigger
language plpgsql set search_path = '' as $$
begin
  raise exception 'O histórico das fichas não pode ser alterado nem apagado.';
end $$;

create trigger historico_imutavel before update or delete on public.historico_fichas
  for each row execute function public.historico_imutavel();
create trigger historico_imutavel_truncate before truncate on public.historico_fichas
  for each statement execute function public.historico_imutavel();

-- ---------------------------------------------------------------- permissões do histórico
revoke all on public.historico_fichas from anon, authenticated;
grant select on public.historico_fichas to authenticated;   -- nada de insert/update/delete
alter table public.historico_fichas enable row level security;

-- Mesma regra dos blocos: mestra lê tudo; dono lê "publico" e "jogador" da própria ficha.
create policy "ler historico" on public.historico_fichas for select to authenticated
  using (public.eh_mestre() or (visibilidade in ('publico', 'jogador') and public.eh_dono(ficha_id)));

revoke all on function public.regras_de_edicao_da_ficha(), public.diferencas_jsonb(text, jsonb, jsonb),
  public.rotulo_do_autor(uuid), public.registrar_historico_ficha(), public.registrar_historico_privado(),
  public.historico_imutavel()
  from public, anon, authenticated;
