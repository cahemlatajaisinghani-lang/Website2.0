-- Local Groups Directory schema for Supabase
-- Run this file once in Supabase SQL Editor, then enable Phone Auth in Authentication > Providers.

create extension if not exists pgcrypto;

-- ---------- ENUMS ----------
do $$ begin
  if not exists (select 1 from pg_type where typname = 'group_platform') then
    create type public.group_platform as enum ('whatsapp', 'telegram');
  end if;
  if not exists (select 1 from pg_type where typname = 'group_kind') then
    create type public.group_kind as enum ('general', 'residential', 'office', 'both');
  end if;
  if not exists (select 1 from pg_type where typname = 'group_status') then
    create type public.group_status as enum ('pending', 'approved', 'rejected');
  end if;
  if not exists (select 1 from pg_type where typname = 'user_role') then
    create type public.user_role as enum ('member', 'portal_admin');
  end if;
  if not exists (select 1 from pg_type where typname = 'report_status') then
    create type public.report_status as enum ('open', 'resolved');
  end if;
  if not exists (select 1 from pg_type where typname = 'location_request_status') then
    create type public.location_request_status as enum ('open', 'completed', 'rejected');
  end if;
end $$;

-- ---------- LOCATION MASTER DATA ----------
create table if not exists public.countries (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  code text not null,
  created_at timestamptz not null default now(),
  unique (code),
  unique (name)
);

create table if not exists public.states (
  id uuid primary key default gen_random_uuid(),
  country_id uuid not null references public.countries(id) on delete cascade,
  name text not null,
  created_at timestamptz not null default now(),
  unique (country_id, name)
);

create table if not exists public.cities (
  id uuid primary key default gen_random_uuid(),
  state_id uuid not null references public.states(id) on delete cascade,
  name text not null,
  created_at timestamptz not null default now(),
  unique (state_id, name)
);

create table if not exists public.residential_areas (
  id uuid primary key default gen_random_uuid(),
  city_id uuid not null references public.cities(id) on delete cascade,
  name text not null,
  created_at timestamptz not null default now(),
  unique (city_id, name)
);

create table if not exists public.office_areas (
  id uuid primary key default gen_random_uuid(),
  city_id uuid not null references public.cities(id) on delete cascade,
  name text not null,
  created_at timestamptz not null default now(),
  unique (city_id, name)
);

create table if not exists public.residential_societies (
  id uuid primary key default gen_random_uuid(),
  residential_area_id uuid not null references public.residential_areas(id) on delete cascade,
  name text not null,
  created_at timestamptz not null default now(),
  unique (residential_area_id, name)
);

create table if not exists public.office_buildings (
  id uuid primary key default gen_random_uuid(),
  office_area_id uuid not null references public.office_areas(id) on delete cascade,
  name text not null,
  created_at timestamptz not null default now(),
  unique (office_area_id, name)
);

-- ---------- USERS ----------
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  phone text,
  display_name text,
  role public.user_role not null default 'member',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------- GROUP LINKS ----------
create table if not exists public.group_links (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references auth.users(id) on delete set null,
  created_by_phone text,
  title text not null check (char_length(title) between 2 and 120),
  platform public.group_platform not null,
  invite_url text not null check (invite_url ~* '^https://'),
  description text,
  rules text,
  owner_display_name text,
  group_kind public.group_kind not null default 'general',
  category text not null default 'community' check (category in ('community','buy_sell','rentals','jobs','commute','events','services','emergency','parents','pets','other')),
  status public.group_status not null default 'pending',
  click_count integer not null default 0 check (click_count >= 0),
  report_count integer not null default 0 check (report_count >= 0),
  moderation_note text,
  reviewed_by uuid references auth.users(id) on delete set null,
  reviewed_at timestamptz,
  last_verified_at timestamptz,
  country_id uuid references public.countries(id) on delete set null,
  state_id uuid references public.states(id) on delete set null,
  city_id uuid references public.cities(id) on delete set null,
  residential_area_id uuid references public.residential_areas(id) on delete set null,
  office_area_id uuid references public.office_areas(id) on delete set null,
  residential_society_id uuid references public.residential_societies(id) on delete set null,
  office_building_id uuid references public.office_buildings(id) on delete set null,
  constraint group_links_has_country check (country_id is not null),
  constraint group_links_valid_whatsapp check (
    platform <> 'whatsapp'
    or invite_url ~* '^https://(chat\.)?whatsapp\.com/'
    or invite_url ~* '^https://whatsapp\.com/channel/'
  ),
  constraint group_links_valid_telegram check (
    platform <> 'telegram'
    or invite_url ~* '^https://(t\.me|telegram\.me|telegram\.dog)/'
  )
);

-- Safe upgrade path for older installs of this project.
alter table if exists public.group_links add column if not exists rules text;
alter table if exists public.group_links add column if not exists owner_display_name text;
alter table if exists public.group_links add column if not exists category text not null default 'community';
alter table if exists public.group_links add column if not exists click_count integer not null default 0;
alter table if exists public.group_links add column if not exists report_count integer not null default 0;
alter table if exists public.group_links add column if not exists moderation_note text;
alter table if exists public.group_links add column if not exists reviewed_by uuid references auth.users(id) on delete set null;
alter table if exists public.group_links add column if not exists reviewed_at timestamptz;
alter table if exists public.group_links add column if not exists last_verified_at timestamptz;

create table if not exists public.group_reports (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  group_link_id uuid not null references public.group_links(id) on delete cascade,
  reporter_id uuid references auth.users(id) on delete set null,
  reporter_phone text,
  reason text not null,
  details text,
  status public.report_status not null default 'open',
  admin_note text,
  resolved_by uuid references auth.users(id) on delete set null,
  resolved_at timestamptz
);

create table if not exists public.location_requests (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  requested_by uuid references auth.users(id) on delete set null,
  requester_phone text,
  request_type text not null check (request_type in ('country','state','city','residential_area','office_area','residential_society','office_building')),
  requested_name text not null,
  details text,
  status public.location_request_status not null default 'open',
  admin_note text
);

create table if not exists public.group_clicks (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  group_link_id uuid not null references public.group_links(id) on delete cascade,
  user_id uuid references auth.users(id) on delete set null,
  user_agent text,
  ip_hash text
);

-- ---------- TIMESTAMPS ----------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists set_profiles_updated_at on public.profiles;
create trigger set_profiles_updated_at
before update on public.profiles
for each row execute function public.set_updated_at();

drop trigger if exists set_group_links_updated_at on public.group_links;
create trigger set_group_links_updated_at
before update on public.group_links
for each row execute function public.set_updated_at();

drop trigger if exists set_group_reports_updated_at on public.group_reports;
create trigger set_group_reports_updated_at
before update on public.group_reports
for each row execute function public.set_updated_at();

drop trigger if exists set_location_requests_updated_at on public.location_requests;
create trigger set_location_requests_updated_at
before update on public.location_requests
for each row execute function public.set_updated_at();

-- ---------- AUTH PROFILE CREATION ----------
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, phone, role)
  values (new.id, new.phone, 'member')
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
after insert on auth.users
for each row execute function public.handle_new_user();

-- ---------- ADMIN HELPER ----------
create or replace function public.is_portal_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles
    where id = auth.uid()
      and role = 'portal_admin'
  );
$$;

create or replace function public.update_group_report_count()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    update public.group_links set report_count = report_count + 1 where id = new.group_link_id;
    return new;
  elsif tg_op = 'DELETE' then
    update public.group_links set report_count = greatest(report_count - 1, 0) where id = old.group_link_id;
    return old;
  end if;
  return null;
end;
$$;

create or replace function public.increment_group_click_count(target_group_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.group_links
  set click_count = click_count + 1
  where id = target_group_id
    and status = 'approved';
end;
$$;

revoke all on function public.increment_group_click_count(uuid) from public, anon, authenticated;
grant execute on function public.increment_group_click_count(uuid) to service_role;

drop trigger if exists update_group_report_count_insert on public.group_reports;
create trigger update_group_report_count_insert
after insert on public.group_reports
for each row execute function public.update_group_report_count();

drop trigger if exists update_group_report_count_delete on public.group_reports;
create trigger update_group_report_count_delete
after delete on public.group_reports
for each row execute function public.update_group_report_count();

-- ---------- ROW LEVEL SECURITY ----------
alter table public.countries enable row level security;
alter table public.states enable row level security;
alter table public.cities enable row level security;
alter table public.residential_areas enable row level security;
alter table public.office_areas enable row level security;
alter table public.residential_societies enable row level security;
alter table public.office_buildings enable row level security;
alter table public.profiles enable row level security;
alter table public.group_links enable row level security;
alter table public.group_reports enable row level security;
alter table public.location_requests enable row level security;
alter table public.group_clicks enable row level security;

-- Location tables are readable by logged-in users. Admins maintain these in Supabase or via an internal admin screen.
do $$ declare tbl text; begin
  foreach tbl in array array['countries','states','cities','residential_areas','office_areas','residential_societies','office_buildings'] loop
    execute format('drop policy if exists %I on public.%I', 'Authenticated users can read ' || tbl, tbl);
    execute format('create policy %I on public.%I for select to authenticated using (true)', 'Authenticated users can read ' || tbl, tbl);
    execute format('drop policy if exists %I on public.%I', 'Admins can insert ' || tbl, tbl);
    execute format('create policy %I on public.%I for insert to authenticated with check (public.is_portal_admin())', 'Admins can insert ' || tbl, tbl);
    execute format('drop policy if exists %I on public.%I', 'Admins can update ' || tbl, tbl);
    execute format('create policy %I on public.%I for update to authenticated using (public.is_portal_admin()) with check (public.is_portal_admin())', 'Admins can update ' || tbl, tbl);
    execute format('drop policy if exists %I on public.%I', 'Admins can delete ' || tbl, tbl);
    execute format('create policy %I on public.%I for delete to authenticated using (public.is_portal_admin())', 'Admins can delete ' || tbl, tbl);
  end loop;
end $$;

-- Profiles
drop policy if exists "Users can read own profile" on public.profiles;
create policy "Users can read own profile"
on public.profiles for select to authenticated
using (id = auth.uid() or public.is_portal_admin());

drop policy if exists "Users can update own profile" on public.profiles;
-- Own-profile updates are intentionally disabled in this production build so members cannot elevate their role.
-- Add a separate RPC later if you want members to edit display_name safely.

drop policy if exists "Admins can update profiles" on public.profiles;
create policy "Admins can update profiles"
on public.profiles for update to authenticated
using (public.is_portal_admin())
with check (public.is_portal_admin());

-- Group links
drop policy if exists "Read approved own or admin group links" on public.group_links;
create policy "Read approved own or admin group links"
on public.group_links for select to authenticated
using (status = 'approved' or created_by = auth.uid() or public.is_portal_admin());

drop policy if exists "Members can submit pending group links" on public.group_links;
create policy "Members can submit pending group links"
on public.group_links for insert to authenticated
with check (created_by = auth.uid() and status = 'pending');

drop policy if exists "Owners can update unapproved own group links" on public.group_links;
create policy "Owners can update unapproved own group links"
on public.group_links for update to authenticated
using (created_by = auth.uid() and status in ('pending', 'rejected'))
with check (created_by = auth.uid() and status in ('pending', 'rejected'));

drop policy if exists "Admins can update all group links" on public.group_links;
create policy "Admins can update all group links"
on public.group_links for update to authenticated
using (public.is_portal_admin())
with check (public.is_portal_admin());

drop policy if exists "Owners can delete unapproved own group links" on public.group_links;
create policy "Owners can delete unapproved own group links"
on public.group_links for delete to authenticated
using (created_by = auth.uid() and status in ('pending', 'rejected'));

drop policy if exists "Admins can delete group links" on public.group_links;
create policy "Admins can delete group links"
on public.group_links for delete to authenticated
using (public.is_portal_admin());

-- Group reports
drop policy if exists "Users can create reports" on public.group_reports;
create policy "Users can create reports"
on public.group_reports for insert to authenticated
with check (reporter_id = auth.uid());

drop policy if exists "Users can read own reports or admins read all" on public.group_reports;
create policy "Users can read own reports or admins read all"
on public.group_reports for select to authenticated
using (reporter_id = auth.uid() or public.is_portal_admin());

drop policy if exists "Admins can update reports" on public.group_reports;
create policy "Admins can update reports"
on public.group_reports for update to authenticated
using (public.is_portal_admin())
with check (public.is_portal_admin());

drop policy if exists "Admins can delete reports" on public.group_reports;
create policy "Admins can delete reports"
on public.group_reports for delete to authenticated
using (public.is_portal_admin());

-- Location requests
drop policy if exists "Users can create location requests" on public.location_requests;
create policy "Users can create location requests"
on public.location_requests for insert to authenticated
with check (requested_by = auth.uid());

drop policy if exists "Users can read own location requests or admins read all" on public.location_requests;
create policy "Users can read own location requests or admins read all"
on public.location_requests for select to authenticated
using (requested_by = auth.uid() or public.is_portal_admin());

drop policy if exists "Admins can update location requests" on public.location_requests;
create policy "Admins can update location requests"
on public.location_requests for update to authenticated
using (public.is_portal_admin())
with check (public.is_portal_admin());

-- Group clicks are inserted by the server-side service role route. Admins can read analytics.
drop policy if exists "Admins can read group clicks" on public.group_clicks;
create policy "Admins can read group clicks"
on public.group_clicks for select to authenticated
using (public.is_portal_admin());

-- ---------- INDEXES ----------
create index if not exists idx_states_country on public.states(country_id);
create index if not exists idx_cities_state on public.cities(state_id);
create index if not exists idx_residential_areas_city on public.residential_areas(city_id);
create index if not exists idx_office_areas_city on public.office_areas(city_id);
create index if not exists idx_residential_societies_area on public.residential_societies(residential_area_id);
create index if not exists idx_office_buildings_area on public.office_buildings(office_area_id);
create index if not exists idx_group_links_status on public.group_links(status);
create index if not exists idx_group_links_location on public.group_links(country_id, state_id, city_id, residential_area_id, office_area_id, residential_society_id, office_building_id);
create index if not exists idx_group_links_created_by on public.group_links(created_by);
create index if not exists idx_group_links_category on public.group_links(category);
create unique index if not exists idx_group_links_invite_url_unique on public.group_links (lower(invite_url));
create index if not exists idx_group_reports_group on public.group_reports(group_link_id);
create index if not exists idx_group_reports_status on public.group_reports(status);
create index if not exists idx_location_requests_status on public.location_requests(status);
create index if not exists idx_group_clicks_group_created on public.group_clicks(group_link_id, created_at desc);

-- ---------- STARTER LOCATION SEED DATA ----------
insert into public.countries (id, name, code) values
('11111111-1111-1111-1111-111111111111', 'India', 'IN'),
('22222222-2222-2222-2222-222222222222', 'United Arab Emirates', 'AE')
on conflict (code) do nothing;

insert into public.states (id, country_id, name) values
('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1', '11111111-1111-1111-1111-111111111111', 'Maharashtra'),
('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa2', '11111111-1111-1111-1111-111111111111', 'Karnataka'),
('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa3', '11111111-1111-1111-1111-111111111111', 'Delhi'),
('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa4', '22222222-2222-2222-2222-222222222222', 'Dubai')
on conflict (country_id, name) do nothing;

insert into public.cities (id, state_id, name) values
('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbb1', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1', 'Mumbai'),
('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbb2', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1', 'Pune'),
('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbb3', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa2', 'Bengaluru'),
('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbb4', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa3', 'New Delhi'),
('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbb5', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa4', 'Dubai')
on conflict (state_id, name) do nothing;

insert into public.residential_areas (id, city_id, name) values
('cccccccc-cccc-cccc-cccc-ccccccccccc1', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbb1', 'Andheri West'),
('cccccccc-cccc-cccc-cccc-ccccccccccc2', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbb1', 'Powai'),
('cccccccc-cccc-cccc-cccc-ccccccccccc3', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbb2', 'Baner'),
('cccccccc-cccc-cccc-cccc-ccccccccccc4', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbb3', 'Whitefield'),
('cccccccc-cccc-cccc-cccc-ccccccccccc5', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbb4', 'Dwarka'),
('cccccccc-cccc-cccc-cccc-ccccccccccc6', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbb5', 'Dubai Marina')
on conflict (city_id, name) do nothing;

insert into public.office_areas (id, city_id, name) values
('dddddddd-dddd-dddd-dddd-ddddddddddd1', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbb1', 'Bandra Kurla Complex'),
('dddddddd-dddd-dddd-dddd-ddddddddddd2', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbb2', 'Hinjewadi IT Park'),
('dddddddd-dddd-dddd-dddd-ddddddddddd3', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbb3', 'Manyata Tech Park'),
('dddddddd-dddd-dddd-dddd-ddddddddddd4', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbb4', 'Connaught Place'),
('dddddddd-dddd-dddd-dddd-ddddddddddd5', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbb5', 'Jumeirah Lakes Towers')
on conflict (city_id, name) do nothing;

insert into public.residential_societies (id, residential_area_id, name) values
('eeeeeeee-eeee-eeee-eeee-eeeeeeeeeee1', 'cccccccc-cccc-cccc-cccc-ccccccccccc2', 'Raheja Vihar'),
('eeeeeeee-eeee-eeee-eeee-eeeeeeeeeee2', 'cccccccc-cccc-cccc-cccc-ccccccccccc1', 'Lodha Bel Air'),
('eeeeeeee-eeee-eeee-eeee-eeeeeeeeeee3', 'cccccccc-cccc-cccc-cccc-ccccccccccc3', 'Paranjape Schemes'),
('eeeeeeee-eeee-eeee-eeee-eeeeeeeeeee4', 'cccccccc-cccc-cccc-cccc-ccccccccccc4', 'Prestige Shantiniketan'),
('eeeeeeee-eeee-eeee-eeee-eeeeeeeeeee5', 'cccccccc-cccc-cccc-cccc-ccccccccccc5', 'Sector 12 Apartments'),
('eeeeeeee-eeee-eeee-eeee-eeeeeeeeeee6', 'cccccccc-cccc-cccc-cccc-ccccccccccc6', 'Marina Diamond')
on conflict (residential_area_id, name) do nothing;

insert into public.office_buildings (id, office_area_id, name) values
('ffffffff-ffff-ffff-ffff-fffffffffff1', 'dddddddd-dddd-dddd-dddd-ddddddddddd1', 'One BKC'),
('ffffffff-ffff-ffff-ffff-fffffffffff2', 'dddddddd-dddd-dddd-dddd-ddddddddddd2', 'EON IT Park'),
('ffffffff-ffff-ffff-ffff-fffffffffff3', 'dddddddd-dddd-dddd-dddd-ddddddddddd3', 'Embassy Manyata'),
('ffffffff-ffff-ffff-ffff-fffffffffff4', 'dddddddd-dddd-dddd-dddd-ddddddddddd4', 'Statesman House'),
('ffffffff-ffff-ffff-ffff-fffffffffff5', 'dddddddd-dddd-dddd-dddd-ddddddddddd5', 'JLT Cluster X')
on conflict (office_area_id, name) do nothing;

-- Starter approved groups. These are seeded without a created_by owner.
insert into public.group_links (
  id, title, platform, invite_url, description, rules, group_kind, category, status, click_count,
  country_id, state_id, city_id, residential_area_id, residential_society_id, office_area_id, office_building_id
) values
('99999999-9999-9999-9999-999999999991', 'Mumbai Neighbourhood Updates', 'whatsapp', 'https://chat.whatsapp.com/exampleMumbaiCity', 'City-wide alerts, community updates, local recommendations and classifieds.', 'Be respectful. No spam or unrelated promotions.', 'general', 'community', 'approved', 18, '11111111-1111-1111-1111-111111111111', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbb1', null, null, null, null),
('99999999-9999-9999-9999-999999999992', 'Powai Residents Helpdesk', 'telegram', 'https://t.me/examplePowaiResidents', 'Residents-only conversation for Powai services, safety, lost-and-found and events.', 'Residents only. No spam.', 'residential', 'services', 'approved', 11, '11111111-1111-1111-1111-111111111111', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbb1', 'cccccccc-cccc-cccc-cccc-ccccccccccc2', null, null, null),
('99999999-9999-9999-9999-999999999993', 'Raheja Vihar Buy / Sell / Rent', 'whatsapp', 'https://chat.whatsapp.com/exampleRahejaVihar', 'Society-level group for residents and flat owners.', 'Society residents only. No broker spam without disclosure.', 'residential', 'buy_sell', 'approved', 22, '11111111-1111-1111-1111-111111111111', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbb1', 'cccccccc-cccc-cccc-cccc-ccccccccccc2', 'eeeeeeee-eeee-eeee-eeee-eeeeeeeeeee1', null, null),
('99999999-9999-9999-9999-999999999994', 'BKC Professionals Network', 'telegram', 'https://t.me/exampleBkcNetwork', 'Lunch deals, commute discussions, networking and job referrals around BKC.', 'Professionals around the office area only. No spam.', 'office', 'jobs', 'approved', 9, '11111111-1111-1111-1111-111111111111', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbb1', null, null, 'dddddddd-dddd-dddd-dddd-ddddddddddd1', null)
on conflict (id) do nothing;

-- After the first real login, make yourself a portal admin by running:
-- update public.profiles set role = 'portal_admin' where phone = '+919876543210';
