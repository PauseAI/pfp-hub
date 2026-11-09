-- One row per person who signed up: the hub's source of truth for contacts.
-- A profile is created by trigger when an auth user is created (the join
-- function does that), from the metadata the function passes along.

create extension if not exists citext with schema extensions;

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email extensions.citext unique not null,
  name text,
  zip text check (zip ~ '^\d{5}$'),
  state text,                      -- derived later from a ZIP lookup table
  source text,                     -- where the signup came from (?src=)
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- No policies: only the service role (server code) reads or writes for now.
alter table public.profiles enable row level security;

create function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

create function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, email, name, zip, source)
  values (
    new.id,
    new.email,
    nullif(new.raw_user_meta_data ->> 'name', ''),
    nullif(new.raw_user_meta_data ->> 'zip', ''),
    nullif(new.raw_user_meta_data ->> 'source', '')
  );
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();
