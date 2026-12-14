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
grant usage on schema public to anon, authenticated, supabase_auth_admin;
