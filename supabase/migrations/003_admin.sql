-- Administrators: see who has signed up, block or delete accounts.
-- BEFORE RUNNING: replace YOUR-EMAIL-HERE below with the email address you sign
-- in to the app with. Then: SQL Editor > New query > paste > Run.
-- (Don't save your real address in this file: the project is public.)
-- Safe to run again if something goes wrong.
--
-- The app hides the Administrator page from everyone else, but the real
-- protection is here: each function checks who is calling it.

begin;

create table if not exists public.admins (
  user_id uuid primary key references auth.users (id) on delete cascade,
  is_owner boolean not null default false, -- the main administrator
  added_at timestamptz not null default now()
);
-- There can only ever be one owner.
create unique index if not exists admins_one_owner on public.admins (is_owner) where is_owner;

create table if not exists public.blocked_users (
  user_id uuid primary key references auth.users (id) on delete cascade,
  blocked_at timestamptz not null default now()
);

-- Nobody can read or change these two tables directly, only through the functions below.
alter table public.admins enable row level security;
alter table public.blocked_users enable row level security;
revoke all on public.admins, public.blocked_users from public, anon, authenticated;

-- Make you the owner.
do $$
declare
  owner_email text := 'YOUR-EMAIL-HERE';
  owner_id uuid;
begin
  select id into owner_id from auth.users where lower(email) = lower(trim(owner_email));
  if owner_id is null then
    raise exception 'No account uses the email "%". Put in the address you sign in to the app with.', owner_email;
  end if;
  insert into public.admins (user_id, is_owner) values (owner_id, true)
  on conflict (user_id) do update set is_owner = true;
end $$;

-- --- Who is calling? ---

create or replace function public.is_blocked() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.blocked_users where user_id = auth.uid());
$$;

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.admins where user_id = auth.uid()) and not public.is_blocked();
$$;

create or replace function public.is_owner() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.admins where user_id = auth.uid() and is_owner);
$$;

-- What the app may show the signed-in person. 'gone' = their account was deleted.
create or replace function public.my_access() returns text
language sql stable security definer set search_path = '' as $$
  select case
    when not exists (select 1 from auth.users where id = auth.uid()) then 'gone'
    when public.is_blocked() then 'blocked'
    when public.is_owner() then 'owner'
    when public.is_admin() then 'admin'
    else 'user'
  end;
$$;

-- --- A blocked account can't read or change any data, from any device ---

do $$
declare t text;
begin
  foreach t in array array['profiles', 'exercises', 'entries', 'templates'] loop
    execute format('drop policy if exists not_blocked on public.%I', t);
    execute format('create policy not_blocked on public.%I as restrictive for all to authenticated
                    using (not (select public.is_blocked())) with check (not (select public.is_blocked()))', t);
  end loop;
end $$;

-- --- What administrators can do ---

create or replace function public.admin_list_users()
returns table (
  id uuid, email text, name text, signed_up_at timestamptz, last_sign_in_at timestamptz,
  is_blocked boolean, is_admin boolean, is_owner boolean
)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_admin() then
    raise exception 'Only an administrator can do this.' using errcode = '42501';
  end if;
  return query
    select u.id, u.email::text,
      coalesce(u.raw_user_meta_data ->> 'full_name', u.raw_user_meta_data ->> 'name'),
      u.created_at, u.last_sign_in_at,
      b.user_id is not null, a.user_id is not null, coalesce(a.is_owner, false)
    from auth.users u
    left join public.admins a on a.user_id = u.id
    left join public.blocked_users b on b.user_id = u.id
    order by u.created_at desc;
end $$;

-- Stops the call unless the caller may block or delete this account: never your
-- own or the owner's, and only the owner can act on another administrator.
create or replace function public.admin_check_target(target uuid) returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_admin() then
    raise exception 'Only an administrator can do this.' using errcode = '42501';
  end if;
  if target = auth.uid() then
    raise exception 'You can''t do this to your own account.' using errcode = '42501';
  end if;
  if exists (select 1 from public.admins where user_id = target) and not public.is_owner() then
    raise exception 'Only the main administrator can do this to another administrator.' using errcode = '42501';
  end if;
  if not exists (select 1 from auth.users where id = target) then
    raise exception 'That account no longer exists.';
  end if;
end $$;

create or replace function public.admin_set_blocked(target uuid, blocked boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.admin_check_target(target);
  if blocked then
    insert into public.blocked_users (user_id) values (target) on conflict do nothing;
  else
    delete from public.blocked_users where user_id = target;
  end if;
end $$;

-- Deletes the account for good. Its profiles, exercises, workouts and templates
-- go with it (they are all linked with "on delete cascade").
create or replace function public.admin_delete_user(target uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.admin_check_target(target);
  delete from auth.users where id = target;
end $$;

-- Only the owner can add or remove administrators.
create or replace function public.admin_set_admin(target uuid, make_admin boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_owner() then
    raise exception 'Only the main administrator can add or remove administrators.' using errcode = '42501';
  end if;
  perform public.admin_check_target(target);
  if make_admin then
    insert into public.admins (user_id) values (target) on conflict do nothing;
  else
    delete from public.admins where user_id = target;
  end if;
end $$;

-- Only signed-in people can call these at all.
revoke all on function
  public.is_blocked(), public.is_admin(), public.is_owner(), public.my_access(),
  public.admin_list_users(), public.admin_check_target(uuid), public.admin_set_blocked(uuid, boolean),
  public.admin_delete_user(uuid), public.admin_set_admin(uuid, boolean)
  from public, anon, authenticated;
grant execute on function
  public.is_blocked(), public.my_access(), public.admin_list_users(),
  public.admin_set_blocked(uuid, boolean), public.admin_delete_user(uuid), public.admin_set_admin(uuid, boolean)
  to authenticated;

commit;

-- Tell Supabase's API about the new functions straight away.
notify pgrst, 'reload schema';
