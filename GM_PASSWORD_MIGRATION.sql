-- CALLOUTS: Require the private server-side GM password function for campaign creation.
-- Run this in the Callouts-MONARCH Supabase SQL Editor AFTER deploying the
-- create-gm-campaign Edge Function and setting its secrets.
-- Safe to re-run. Does not delete existing campaigns or memberships.

-- Remove every INSERT policy on campaigns so no browser-authenticated user
-- can bypass the Edge Function and invoke the legacy creator-GM trigger.
do $$
declare
  p record;
begin
  for p in
    select policyname
    from pg_policies
    where schemaname = 'public'
      and tablename = 'campaigns'
      and cmd = 'INSERT'
  loop
    execute format('drop policy if exists %I on public.campaigns', p.policyname);
  end loop;
end;
$$;

revoke insert on table public.campaigns from anon, authenticated, public;

-- Keep normal authenticated campaign reads and GM updates governed by the
-- existing SELECT/UPDATE policies. The Edge Function uses its server-only
-- service-role secret to create a campaign after checking the GM password.
