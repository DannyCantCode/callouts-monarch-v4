-- CALLOUTS V4 MULTIPLAYER ADD-ON
-- Run this AFTER the original five-table setup has succeeded.
-- Safe to re-run. Does not delete campaign or character records.

create table if not exists public.campaign_shared_state (
  campaign_id uuid primary key references public.campaigns(id) on delete cascade,
  state jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.campaign_shared_state enable row level security;

-- Explicit table privileges for authenticated application sessions; RLS below
-- remains the actual row-level security boundary.
grant select, insert, update on public.campaigns to authenticated;
grant select, insert, delete on public.campaign_members to authenticated;
grant select, insert, update, delete on public.characters to authenticated;
grant select, insert, update on public.campaign_state to authenticated;
grant select, insert, update on public.campaign_shared_state to authenticated;
grant select, insert, update on public.player_actions to authenticated;

-- Player accounts read only this sanitized shared snapshot.
drop policy if exists "Members can read shared campaign state" on public.campaign_shared_state;
create policy "Members can read shared campaign state"
on public.campaign_shared_state for select
using (public.is_campaign_member(campaign_id));

drop policy if exists "GM can create shared state" on public.campaign_shared_state;
create policy "GM can create shared state"
on public.campaign_shared_state for insert
with check (public.is_campaign_gm(campaign_id));

drop policy if exists "GM can update shared state" on public.campaign_shared_state;
create policy "GM can update shared state"
on public.campaign_shared_state for update
using (public.is_campaign_gm(campaign_id))
with check (public.is_campaign_gm(campaign_id));

-- Important: remove the original broad player-read policy from the full GM snapshot.
-- The full campaign_state may contain secret threat notes and encounter information.
drop policy if exists "Campaign members can read state" on public.campaign_state;
drop policy if exists "GM can read full campaign state" on public.campaign_state;
create policy "GM can read full campaign state"
on public.campaign_state for select
using (public.is_campaign_gm(campaign_id));

-- Invitation codes are stored as hashes and cannot be read directly by clients.
create table if not exists public.campaign_invites (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns(id) on delete cascade,
  player_slot integer not null check (player_slot between 1 and 4),
  code_hash text not null unique,
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  redeemed_by uuid references auth.users(id),
  redeemed_at timestamptz
);

create index if not exists campaign_invites_lookup_idx
on public.campaign_invites(code_hash, expires_at)
where redeemed_by is null;

alter table public.campaign_invites enable row level security;
-- Intentionally no direct table policies or direct client privileges.
-- Access is through the two checked RPCs below, running as their owner.
revoke all on table public.campaign_invites from anon, authenticated, public;

create or replace function public.create_player_invite(
  p_campaign_id uuid,
  p_player_slot integer,
  p_expires_hours integer default 168
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_code text;
  v_expires integer;
begin
  if auth.uid() is null then
    raise exception 'Sign in before creating an invitation.';
  end if;
  if p_player_slot not between 1 and 4 then
    raise exception 'Player slot must be between 1 and 4.';
  end if;
  if not exists (
    select 1 from public.campaign_members
    where campaign_id = p_campaign_id
      and user_id = auth.uid()
      and role = 'gm'
  ) then
    raise exception 'Only this campaign GM can create player invitations.';
  end if;
  if exists (
    select 1 from public.campaign_members
    where campaign_id = p_campaign_id
      and role = 'player'
      and player_slot = p_player_slot
  ) then
    raise exception 'That player slot is already occupied.';
  end if;

  delete from public.campaign_invites
  where campaign_id = p_campaign_id
    and player_slot = p_player_slot
    and redeemed_by is null;

  v_code := upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 20));
  v_expires := greatest(1, least(coalesce(p_expires_hours, 168), 720));

  insert into public.campaign_invites (
    campaign_id, player_slot, code_hash, created_by, expires_at
  ) values (
    p_campaign_id, p_player_slot, pg_catalog.md5(v_code), auth.uid(),
    now() + make_interval(hours => v_expires)
  );
  return v_code;
end;
$$;

create or replace function public.redeem_player_invite(p_code text)
returns table(campaign_id uuid, player_slot integer)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_campaign_id uuid;
  v_slot integer;
  v_state jsonb;
  v_profile jsonb;
begin
  if auth.uid() is null then
    raise exception 'Sign in before redeeming an invitation.';
  end if;
  if nullif(trim(coalesce(p_code, '')), '') is null then
    raise exception 'Enter an invitation code.';
  end if;
  if exists (
    select 1 from public.campaign_members
    where user_id = auth.uid()
  ) then
    raise exception 'This account is already assigned to a campaign.';
  end if;

  update public.campaign_invites
  set redeemed_by = auth.uid(), redeemed_at = now()
  where code_hash = pg_catalog.md5(upper(trim(p_code)))
    and redeemed_by is null
    and expires_at > now()
  returning campaign_invites.campaign_id, campaign_invites.player_slot
  into v_campaign_id, v_slot;

  if v_campaign_id is null then
    raise exception 'Invitation code is invalid, expired, or already used.';
  end if;

  insert into public.campaign_members(campaign_id, user_id, role, player_slot)
  values (v_campaign_id, auth.uid(), 'player', v_slot);

  select state into v_state
  from public.campaign_state
  where campaign_state.campaign_id = v_campaign_id;
  v_profile := coalesce(v_state->'players'->(v_slot - 1), '{}'::jsonb);

  insert into public.characters (
    campaign_id, owner_id, player_slot, display_name, stats,
    hp, max_hp, focus, status
  ) values (
    v_campaign_id,
    auth.uid(),
    v_slot,
    coalesce(nullif(v_profile->>'name', ''), 'PLAYER ' || v_slot),
    coalesce(v_profile->'stats', '{"STR":10,"AGI":10,"INT":10,"WIL":10,"CTL":10}'::jsonb),
    least(
      greatest(0, coalesce((v_profile->>'hp')::integer, 100)),
      greatest(1, coalesce((v_profile->>'maxHp')::integer, 100))
    ),
    greatest(1, coalesce((v_profile->>'maxHp')::integer, 100)),
    greatest(0, coalesce((v_profile->>'focus')::integer, 5)),
    coalesce(v_profile->'status', '[]'::jsonb)
  );

  return query select v_campaign_id, v_slot;
end;
$$;

revoke all on function public.create_player_invite(uuid, integer, integer) from public;
revoke all on function public.redeem_player_invite(text) from public;
grant execute on function public.create_player_invite(uuid, integer, integer) to authenticated;
grant execute on function public.redeem_player_invite(text) to authenticated;

-- Enable live updates for the player-safe state feed.
do $$
begin
  alter publication supabase_realtime add table public.campaign_shared_state;
exception when duplicate_object then null;
end $$;

do $$
begin
  alter publication supabase_realtime add table public.campaign_members;
exception when duplicate_object then null;
end $$;
