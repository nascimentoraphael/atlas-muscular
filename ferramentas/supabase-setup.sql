-- Atlas Muscular: tabela de dados por usuário.
-- Cole este script no Supabase em: SQL Editor → New query → Run.

create table if not exists public.dados_usuario (
  user_id       uuid primary key references auth.users (id) on delete cascade,
  dados         jsonb not null default '{}'::jsonb,
  atualizado_em timestamptz not null default now()
);

-- Cada pessoa só enxerga e altera os próprios dados.
alter table public.dados_usuario enable row level security;

drop policy if exists "dono le" on public.dados_usuario;
drop policy if exists "dono insere" on public.dados_usuario;
drop policy if exists "dono atualiza" on public.dados_usuario;
drop policy if exists "dono apaga" on public.dados_usuario;

create policy "dono le"       on public.dados_usuario for select using (auth.uid() = user_id);
create policy "dono insere"   on public.dados_usuario for insert with check (auth.uid() = user_id);
create policy "dono atualiza" on public.dados_usuario for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "dono apaga"    on public.dados_usuario for delete using (auth.uid() = user_id);

-- Uso da IA (limite diário por pessoa; só a Edge Function grava)
create table if not exists public.ia_uso (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  criado_em timestamptz not null default now()
);
-- tipo: 'treino' (gerar-treino), 'refeicao' (analisar-refeicao) ou 'transcricao' (transcrever); cada um tem sua cota diária
alter table public.ia_uso add column if not exists tipo text not null default 'treino';
create index if not exists ia_uso_user_data on public.ia_uso (user_id, criado_em desc);
alter table public.ia_uso enable row level security;
drop policy if exists "dono le uso" on public.ia_uso;
create policy "dono le uso" on public.ia_uso for select using ((select auth.uid()) = user_id);
