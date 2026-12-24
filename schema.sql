-- Ski Ting 2027: run once in the Supabase SQL editor of a NEW, separate project.
-- Then set the group passcode with the last line of README.md (never commit the passcode).
create extension if not exists pgcrypto with schema extensions;

create table members (id uuid primary key default gen_random_uuid(), name text not null check (char_length(name) between 2 and 16), created_at timestamptz not null default now());
create unique index members_name on members (lower(name));
create table devices (user_id uuid primary key references auth.users on delete cascade, member_id uuid not null references members on delete cascade);
create table gate (id int primary key default 1 check (id = 1), code_hash text not null);
create table gate_fails (at timestamptz not null default now());
create table pins (member_id uuid primary key references members on delete cascade, lat float8 not null check (lat between -90 and 90), lng float8 not null check (lng between -180 and 180), note text not null default '' check (char_length(note) <= 80), at timestamptz not null default now());
create table coming (member_id uuid primary key references members on delete cascade, to_id uuid not null references pins (member_id) on delete cascade);
create table km (member_id uuid references members on delete cascade, day date, km numeric(5,1) not null check (km between 0 and 200), primary key (member_id, day));
create table plans (day date primary key, lunch text check (char_length(lunch) <= 60), lunch_at text check (char_length(lunch_at) <= 5), apres text check (char_length(apres) <= 60), apres_at text check (char_length(apres_at) <= 5), by_member uuid references members on delete set null);
create table groups (id uuid primary key default gen_random_uuid(), day date not null, name text not null check (char_length(name) between 1 and 30), about text not null default '' check (char_length(about) <= 60));
create table group_members (day date, member_id uuid references members on delete cascade, group_id uuid not null references groups on delete cascade, primary key (day, member_id));
create table apres_in (day date, member_id uuid references members on delete cascade, primary key (day, member_id));
create table places (id uuid primary key default gen_random_uuid(), kind int not null check (kind between 0 and 2), name text not null check (char_length(name) between 2 and 40), place text not null default '' check (char_length(place) <= 50), about text not null default '' check (char_length(about) <= 90), by_member uuid references members on delete set null);
create table votes (place text check (char_length(place) <= 60), member_id uuid references members on delete cascade, primary key (place, member_id));
create table challenge (member_id uuid primary key references members on delete cascade, start int not null default 0 check (start in (0, 1)), leg int not null default 0 check (leg between 0 and 26), lifts int not null default 0 check (lifts between 0 and 32), bailed boolean not null default false);
create table info (key text primary key check (key in ('chalet', 'taxi')), value text not null check (char_length(value) <= 60));

-- Nobody can touch the tables directly. Everything goes through the functions below.
do $$ declare t text; begin
  foreach t in array array['members','devices','gate','gate_fails','pins','coming','km','plans','groups','group_members','apres_in','places','votes','challenge','info'] loop
    execute format('alter table %I enable row level security', t);
    execute format('revoke all on %I from anon, authenticated', t);
  end loop; end $$;

create function me() returns uuid language plpgsql stable security definer set search_path = public as $$
declare m uuid; begin
  select member_id into m from devices where user_id = auth.uid();
  if m is null then raise exception 'NOT_IN_GROUP' using errcode = '42501'; end if;
  return m; end $$;

create function join_group_app(p_code text, p_name text, p_claim boolean default false) returns text language plpgsql security definer set search_path = public, extensions as $$
declare m uuid; n text := btrim(regexp_replace(p_name, '\s+', ' ', 'g')); begin
  if auth.uid() is null then return 'signin'; end if;
  delete from gate_fails where at < now() - interval '15 minutes';
  if (select count(*) from gate_fails) >= 40 then return 'wait'; end if;
  if not exists (select 1 from gate where code_hash = crypt(coalesce(p_code, ''), code_hash)) then
    insert into gate_fails default values; return 'code'; end if;
  if char_length(n) not between 2 and 16 then return 'name'; end if;
  select id into m from members where lower(name) = lower(n);
  if m is not null and not p_claim and not exists (select 1 from devices where user_id = auth.uid() and member_id = m) then return 'taken'; end if;
  if m is null then
    if (select count(*) from members) >= 30 then return 'full'; end if;
    insert into members (name) values (n) returning id into m; end if;
  insert into devices values (auth.uid(), m) on conflict (user_id) do update set member_id = excluded.member_id;
  return 'ok'; end $$;

create function snapshot(p_day date) returns json language plpgsql security definer set search_path = public as $$
declare m uuid := me(); begin
  delete from pins where at < now() - interval '2 hours';
  return json_build_object('me', m, 'now', now(),
    'members', (select coalesce(json_agg(json_build_object('id', id, 'name', name) order by name), '[]') from members),
    'pins', (select coalesce(json_agg(p), '[]') from pins p),
    'coming', (select coalesce(json_agg(c), '[]') from coming c),
    'km', (select coalesce(json_agg(k), '[]') from km k),
    'plan', (select row_to_json(p) from plans p where day = p_day),
    'groups', (select coalesce(json_agg(json_build_object('id', g.id, 'name', g.name, 'about', g.about, 'in', (select coalesce(json_agg(member_id), '[]') from group_members where group_id = g.id)) order by g.name), '[]') from groups g where day = p_day),
    'apres', (select coalesce(json_agg(member_id), '[]') from apres_in where day = p_day),
    'places', (select coalesce(json_agg(p), '[]') from places p),
    'votes', (select coalesce(json_agg(v), '[]') from votes v),
    'challenge', (select coalesce(json_agg(c), '[]') from challenge c),
    'info', (select coalesce(json_object_agg(key, value), '{}') from info)); end $$;

create function set_pin(p_lat float8, p_lng float8, p_note text) returns void language sql security definer set search_path = public as $$
  insert into pins values (me(), p_lat, p_lng, coalesce(p_note, ''), now()) on conflict (member_id) do update set lat = excluded.lat, lng = excluded.lng, note = excluded.note, at = now() $$;
create function clear_pin() returns void language sql security definer set search_path = public as $$ delete from pins where member_id = me() $$;
create function set_coming(p_to uuid) returns void language plpgsql security definer set search_path = public as $$
declare m uuid := me(); begin
  delete from coming where member_id = m;
  if p_to is not null and p_to <> m then insert into coming select m, member_id from pins where member_id = p_to; end if; end $$;
create function set_km(p_day date, p_km numeric) returns void language sql security definer set search_path = public as $$
  insert into km values (me(), p_day, p_km) on conflict (member_id, day) do update set km = excluded.km $$;
create function clear_km(p_day date) returns void language sql security definer set search_path = public as $$ delete from km where member_id = me() and day = p_day $$;
create function set_plan(p_day date, p_lunch text, p_lunch_at text, p_apres text, p_apres_at text) returns void language sql security definer set search_path = public as $$
  insert into plans values (p_day, p_lunch, p_lunch_at, p_apres, p_apres_at, me()) on conflict (day) do update set lunch = excluded.lunch, lunch_at = excluded.lunch_at, apres = excluded.apres, apres_at = excluded.apres_at, by_member = excluded.by_member $$;
create function add_group(p_day date, p_name text, p_about text) returns void language plpgsql security definer set search_path = public as $$
declare m uuid := me(); g uuid; begin
  if (select count(*) from groups where day = p_day) >= 12 then raise exception 'TOO_MANY'; end if;
  insert into groups (day, name, about) values (p_day, btrim(p_name), coalesce(p_about, '')) returning id into g;
  insert into group_members values (p_day, m, g) on conflict (day, member_id) do update set group_id = excluded.group_id;
  delete from groups x where x.day = p_day and x.id <> g and not exists (select 1 from group_members where group_id = x.id); end $$;
create function pick_group(p_group uuid, p_in boolean) returns void language plpgsql security definer set search_path = public as $$
declare m uuid := me(); d date; begin
  select day into d from groups where id = p_group; if d is null then return; end if;
  if p_in then insert into group_members values (d, m, p_group) on conflict (day, member_id) do update set group_id = excluded.group_id;
  else delete from group_members where day = d and member_id = m; end if;
  delete from groups x where x.day = d and not exists (select 1 from group_members where group_id = x.id); end $$;
create function set_apres(p_day date, p_in boolean) returns void language plpgsql security definer set search_path = public as $$
declare m uuid := me(); begin
  if p_in then insert into apres_in values (p_day, m) on conflict do nothing; else delete from apres_in where day = p_day and member_id = m; end if; end $$;
create function set_vote(p_place text, p_in boolean) returns void language plpgsql security definer set search_path = public as $$
declare m uuid := me(); begin
  if p_in then insert into votes values (p_place, m) on conflict do nothing; else delete from votes where place = p_place and member_id = m; end if; end $$;
create function add_place(p_kind int, p_name text, p_place text, p_about text) returns void language plpgsql security definer set search_path = public as $$
declare m uuid := me(); begin
  if (select count(*) from places) >= 100 then raise exception 'TOO_MANY'; end if;
  insert into places (kind, name, place, about, by_member) values (p_kind, btrim(p_name), coalesce(p_place, ''), coalesce(p_about, ''), m); end $$;
create function drop_place(p_id uuid) returns void language plpgsql security definer set search_path = public as $$
declare m uuid := me(); begin
  delete from places where id = p_id and by_member = m;
  if found then delete from votes where place = p_id::text; end if; end $$;
create function set_challenge(p_in boolean, p_start int, p_leg int, p_lifts int, p_bailed boolean) returns void language plpgsql security definer set search_path = public as $$
declare m uuid := me(); begin
  if not p_in then delete from challenge where member_id = m; return; end if;
  insert into challenge values (m, p_start, p_leg, p_lifts, p_bailed) on conflict (member_id) do update set start = excluded.start, leg = excluded.leg, lifts = excluded.lifts, bailed = excluded.bailed; end $$;
create function set_info(p_key text, p_value text) returns void language plpgsql security definer set search_path = public as $$
begin perform me();
  if coalesce(btrim(p_value), '') = '' then delete from info where key = p_key;
  else insert into info values (p_key, btrim(p_value)) on conflict (key) do update set value = excluded.value; end if; end $$;

-- Run this yourself in the SQL editor to set or change the passcode. Not callable from the app.
create function set_passcode(p_code text) returns text language plpgsql security definer set search_path = public, extensions as $$
begin if char_length(p_code) < 8 then return 'Use at least 8 characters'; end if;
  insert into gate values (1, crypt(p_code, gen_salt('bf'))) on conflict (id) do update set code_hash = excluded.code_hash; return 'Passcode set'; end $$;

do $$ declare f record; begin
  for f in select p.oid::regprocedure s, p.proname n from pg_proc p join pg_namespace x on x.oid = p.pronamespace where x.nspname = 'public'
    and p.proname in ('me','join_group_app','snapshot','set_pin','clear_pin','set_coming','set_km','clear_km','set_plan','add_group','pick_group','set_apres','set_vote','add_place','drop_place','set_challenge','set_info','set_passcode') loop
    execute format('revoke all on function %s from public, anon, authenticated', f.s);
    if f.n not in ('me', 'set_passcode') then execute format('grant execute on function %s to authenticated', f.s); end if;
  end loop; end $$;
