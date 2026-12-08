-- M.O.N.A.R.C.H. World Forge foundation
-- Additive only: creates a campaign-scoped world hierarchy. Does not alter existing tables.
create table if not exists public.campaign_worlds (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns(id) on delete cascade,
  parent_id uuid references public.campaign_worlds(id) on delete cascade,
  world_type text not null check (world_type in ('universe','galaxy','solar_system','planet')),
  name text not null check (char_length(trim(name)) between 1 and 100),
  summary text not null default '',
  lore text not null default '',
  properties jsonb not null default '{}'::jsonb,
  generation_seed text not null default '',
  visibility text not null default 'gm_only' check (visibility in ('gm_only','public')),
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint campaign_worlds_id_campaign_unique unique (id, campaign_id),
  constraint campaign_worlds_parent_campaign_fk foreign key (parent_id, campaign_id) references public.campaign_worlds(id, campaign_id) on delete cascade,
  constraint campaign_worlds_parent_type_check check (
    (world_type = 'universe' and parent_id is null) or
    (world_type <> 'universe' and parent_id is not null)
  )
);
create index if not exists campaign_worlds_campaign_parent_idx
  on public.campaign_worlds(campaign_id, parent_id, world_type);
create index if not exists campaign_worlds_campaign_type_idx
  on public.campaign_worlds(campaign_id, world_type);
alter table public.campaign_worlds enable row level security;
revoke all on public.campaign_worlds from anon;
grant select, insert, update, delete on public.campaign_worlds to authenticated;
drop policy if exists "Campaign members read public worlds" on public.campaign_worlds;
create policy "Campaign members read public worlds"
on public.campaign_worlds for select to authenticated
using (public.is_campaign_member(campaign_id) and (visibility = 'public' or public.is_campaign_gm(campaign_id)));
drop policy if exists "GM creates campaign worlds" on public.campaign_worlds;
create policy "GM creates campaign worlds"
on public.campaign_worlds for insert to authenticated
with check (public.is_campaign_gm(campaign_id) and created_by = auth.uid());
drop policy if exists "GM updates campaign worlds" on public.campaign_worlds;
create policy "GM updates campaign worlds"
on public.campaign_worlds for update to authenticated
using (public.is_campaign_gm(campaign_id))
with check (public.is_campaign_gm(campaign_id));
drop policy if exists "GM deletes campaign worlds" on public.campaign_worlds;
create policy "GM deletes campaign worlds"
on public.campaign_worlds for delete to authenticated
using (public.is_campaign_gm(campaign_id));
do $$ begin
  alter publication supabase_realtime add table public.campaign_worlds;
exception when duplicate_object then null;
end $$;

-- Enforce the exact hierarchy even if a client bypasses the World Forge UI.
create or replace function public.validate_campaign_world_parent()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_parent_type text;
  v_expected_type text;
begin
  if new.world_type = 'universe' then
    if new.parent_id is not null then raise exception 'A universe cannot have a parent.'; end if;
    return new;
  end if;
  v_expected_type := case new.world_type
    when 'galaxy' then 'universe'
    when 'solar_system' then 'galaxy'
    when 'planet' then 'solar_system'
  end;
  select world_type into v_parent_type
  from public.campaign_worlds
  where id = new.parent_id and campaign_id = new.campaign_id;
  if v_parent_type is distinct from v_expected_type then
    raise exception 'Invalid parent. A % must belong to a % in the same campaign.', new.world_type, v_expected_type;
  end if;
  return new;
end;
$$;
drop trigger if exists campaign_worlds_validate_parent on public.campaign_worlds;
create trigger campaign_worlds_validate_parent
before insert or update of campaign_id, parent_id, world_type
on public.campaign_worlds
for each row execute function public.validate_campaign_world_parent();
