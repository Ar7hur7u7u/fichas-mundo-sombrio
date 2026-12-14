-- Simula o mínimo do Supabase para testar a migração no PGlite (só nos testes).
create role anon nologin;
create role authenticated nologin;
create role supabase_auth_admin nologin;
create schema auth;
grant usage on schema auth to anon, authenticated;
create table auth.users (id uuid primary key, email text not null);
create function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
$$;
grant execute on function auth.uid() to anon, authenticated;
-- Como no projeto do Arthur: nada de permissão automática para objetos novos.
-- (No Postgres, funções novas dão EXECUTE a PUBLIC por padrão; aqui isso é desligado,
-- então a migração precisa conceder tudo explicitamente para os testes passarem.)
alter default privileges revoke execute on functions from public;
revoke all on schema public from public;
