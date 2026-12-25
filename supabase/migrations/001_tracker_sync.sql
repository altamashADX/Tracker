-- Tracker Supabase Sync Schema v1
-- Run this in your Supabase Dashboard -> SQL Editor (or via supabase db push).
-- Enforces strict Row Level Security (RLS), atomic optimistic concurrency
-- (no silent overwrites across devices), and device revocation.

create table if not exists public.tracker_devices (
  device_id text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  device_name text not null default 'Browser',
  created_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  revoked_at timestamptz
);

create table if not exists public.tracker_snapshots (
  user_id uuid primary key references auth.users(id) on delete cascade,
  schema_version integer not null default 1,
  revision bigint not null default 1,
  checksum_sha256 text not null,
  payload jsonb not null,
  updated_by_device text not null,
  updated_at timestamptz not null default now()
);

alter table public.tracker_devices enable row level security;
alter table public.tracker_snapshots enable row level security;

-- Devices: user can inspect/register/revoke only their own devices
drop policy if exists "devices_select_own" on public.tracker_devices;
create policy "devices_select_own"
  on public.tracker_devices for select
  using (auth.uid() = user_id);

drop policy if exists "devices_insert_own" on public.tracker_devices;
create policy "devices_insert_own"
  on public.tracker_devices for insert
  with check (auth.uid() = user_id);

drop policy if exists "devices_update_own" on public.tracker_devices;
create policy "devices_update_own"
  on public.tracker_devices for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- Snapshots: user can read/write only their own workspace snapshot
drop policy if exists "snapshots_select_own" on public.tracker_snapshots;
create policy "snapshots_select_own"
  on public.tracker_snapshots for select
  using (auth.uid() = user_id);

drop policy if exists "snapshots_insert_own" on public.tracker_snapshots;
create policy "snapshots_insert_own"
  on public.tracker_snapshots for insert
  with check (auth.uid() = user_id);

drop policy if exists "snapshots_update_own" on public.tracker_snapshots;
create policy "snapshots_update_own"
  on public.tracker_snapshots for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- Atomic optimistic-concurrency push RPC.
-- Rejects revoked devices and surfaces conflicts instead of silently overwriting.
create or replace function public.push_tracker_snapshot(
  p_expected_revision bigint,
  p_checksum text,
  p_payload jsonb,
  p_device_id text,
  p_device_name text default 'Browser',
  p_schema_version integer default 1
)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_existing public.tracker_snapshots%rowtype;
  v_revoked timestamptz;
  v_new_revision bigint;
  v_now timestamptz := now();
begin
  if v_user_id is null then
    return jsonb_build_object('ok', false, 'reason', 'unauthenticated');
  end if;

  -- Check if this device has been revoked
  select revoked_at into v_revoked
  from public.tracker_devices
  where device_id = p_device_id and user_id = v_user_id;

  if v_revoked is not null then
    return jsonb_build_object('ok', false, 'reason', 'device_revoked');
  end if;

  -- Register or refresh active device heartbeat
  insert into public.tracker_devices (device_id, user_id, device_name, last_seen_at)
  values (p_device_id, v_user_id, coalesce(nullif(p_device_name, ''), 'Browser'), v_now)
  on conflict (device_id) do update
    set device_name = excluded.device_name,
        last_seen_at = v_now
    where public.tracker_devices.user_id = v_user_id
      and public.tracker_devices.revoked_at is null;

  -- Lock the user's snapshot row (if present) for race-safe revision comparison
  select * into v_existing
  from public.tracker_snapshots
  where user_id = v_user_id
  for update;

  if not found then
    if p_expected_revision <> 0 then
      return jsonb_build_object('ok', false, 'reason', 'conflict', 'server_revision', 0);
    end if;

    insert into public.tracker_snapshots (
      user_id, schema_version, revision, checksum_sha256, payload, updated_by_device, updated_at
    ) values (
      v_user_id, p_schema_version, 1, p_checksum, p_payload, p_device_id, v_now
    );

    return jsonb_build_object('ok', true, 'revision', 1, 'updated_at', v_now);
  end if;

  -- Idempotent no-op if checksum already matches server
  if v_existing.checksum_sha256 = p_checksum then
    return jsonb_build_object('ok', true, 'revision', v_existing.revision, 'updated_at', v_existing.updated_at);
  end if;

  if v_existing.revision <> p_expected_revision then
    return jsonb_build_object(
      'ok', false,
      'reason', 'conflict',
      'server_revision', v_existing.revision,
      'server_checksum', v_existing.checksum_sha256,
      'server_payload', v_existing.payload,
      'server_updated_at', v_existing.updated_at,
      'server_updated_by_device', v_existing.updated_by_device
    );
  end if;

  v_new_revision := v_existing.revision + 1;
  update public.tracker_snapshots
  set schema_version = p_schema_version,
      revision = v_new_revision,
      checksum_sha256 = p_checksum,
      payload = p_payload,
      updated_by_device = p_device_id,
      updated_at = v_now
  where user_id = v_user_id;

  return jsonb_build_object('ok', true, 'revision', v_new_revision, 'updated_at', v_now);
end;
$$;
