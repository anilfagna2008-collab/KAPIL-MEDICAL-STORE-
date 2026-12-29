-- KIPAL MEDICAL STORE: two-device shared sync
create table if not exists public.store_devices (
  slot integer primary key check (slot in (1,2)),
  user_id uuid unique,
  device_id text unique,
  role text not null check (role in ('admin','staff'))
);
insert into public.store_devices(slot,role) values (1,'admin'),(2,'staff')
on conflict (slot) do nothing;

create table if not exists public.shared_store (
  id integer primary key check (id=1),
  data jsonb not null default '{"customers":[]}'::jsonb,
  initialized boolean not null default false,
  updated_at timestamptz not null default now(),
  updated_by uuid
);
insert into public.shared_store(id) values (1) on conflict (id) do nothing;

alter table public.store_devices enable row level security;
alter table public.shared_store enable row level security;
drop policy if exists "registered device can read own slot" on public.store_devices;
create policy "registered device can read own slot" on public.store_devices
for select to authenticated using (user_id = auth.uid());
drop policy if exists "registered devices can read shared store" on public.shared_store;
create policy "registered devices can read shared store" on public.shared_store
for select to authenticated using (
  exists(select 1 from public.store_devices d where d.user_id=auth.uid())
);
revoke all on public.store_devices from anon, authenticated;
grant select on public.store_devices to authenticated;
revoke all on public.shared_store from anon, authenticated;
grant select on public.shared_store to authenticated;

create or replace function public.register_store_device(p_device_id text)
returns table(slot integer, role text)
language plpgsql
security definer
set search_path = public
as $$
declare uid uuid := auth.uid(); existing public.store_devices%rowtype; free_slot integer;
begin
  if uid is null then raise exception 'Please log in first'; end if;
  if p_device_id is null or length(p_device_id) < 20 then raise exception 'Invalid device registration'; end if;
  select * into existing from public.store_devices where user_id=uid;
  if found then
    if existing.device_id <> p_device_id then raise exception 'This account is already linked to another device'; end if;
    return query select existing.slot, existing.role; return;
  end if;
  if exists(select 1 from public.store_devices where device_id=p_device_id) then
    raise exception 'This device is already registered to another account';
  end if;
  select d.slot into free_slot from public.store_devices d
  where d.user_id is null order by d.slot for update skip locked limit 1;
  if free_slot is null then raise exception 'Only two devices are allowed. Both device slots are occupied.'; end if;
  update public.store_devices d set user_id=uid, device_id=p_device_id
  where d.slot=free_slot;
  return query select d.slot,d.role from public.store_devices d where d.slot=free_slot;
end;
$$;

create or replace function public.save_store_data(p_data jsonb,p_device_id text)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then raise exception 'Please log in first'; end if;
  if not exists(select 1 from public.store_devices d where d.user_id=auth.uid() and d.device_id=p_device_id) then
    raise exception 'Unregistered device';
  end if;
  if jsonb_typeof(p_data) <> 'object' or jsonb_typeof(p_data->'customers') <> 'array' then
    raise exception 'Invalid store data';
  end if;
  update public.shared_store set data=p_data, initialized=true, updated_at=now(), updated_by=auth.uid() where id=1;
  return true;
end;
$$;
revoke all on function public.register_store_device(text) from public, anon;
revoke all on function public.save_store_data(jsonb,text) from public, anon;
grant execute on function public.register_store_device(text) to authenticated;
grant execute on function public.save_store_data(jsonb,text) to authenticated;

do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='shared_store') then
    alter publication supabase_realtime add table public.shared_store;
  end if;
end $$;
