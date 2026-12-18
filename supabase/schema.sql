-- Run once in the Supabase SQL Editor. Safe to run again.

create table if not exists public.app_data (
  key text primary key,
  data jsonb not null,
  revision integer not null default 0,
  updated_at timestamptz not null default now()
);

-- RLS on with no policies: only the server's secret key (which bypasses RLS) can read or write.
alter table public.app_data enable row level security;
revoke all on public.app_data from anon, authenticated;

-- Saves the catalog only if nobody else saved since `expected`. Returns the new catalog, or null on conflict.
create or replace function public.save_catalog(expected integer, payload jsonb)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  next_revision integer := expected + 1;
  result jsonb := jsonb_set(payload, '{revision}', to_jsonb(next_revision));
begin
  update public.app_data
     set data = result, revision = next_revision, updated_at = now()
   where key = 'catalog' and revision = expected;
  if found then return result; end if;

  insert into public.app_data (key, data, revision)
  values ('catalog', result, next_revision)
  on conflict (key) do nothing;
  if found then return result; end if;

  return null;
end;
$$;

-- Adds one consultation for a tonic and returns the whole usage map.
create or replace function public.increment_usage(tonic_id text)
returns jsonb
language sql
security invoker
set search_path = ''
as $$
  insert into public.app_data as existing (key, data)
  values ('usage', jsonb_build_object(tonic_id, 1))
  on conflict (key) do update
    set data = jsonb_set(existing.data, array[tonic_id], to_jsonb(coalesce((existing.data ->> tonic_id)::integer, 0) + 1)),
        updated_at = now()
  returning data;
$$;

revoke execute on function public.save_catalog(integer, jsonb) from public, anon, authenticated;
revoke execute on function public.increment_usage(text) from public, anon, authenticated;
grant execute on function public.save_catalog(integer, jsonb) to service_role;
grant execute on function public.increment_usage(text) to service_role;

-- Bucket for the photos of every site (catalogue, recipes, products, sauna). Public for reading: next.config.ts rewrites /api/images/<name>
-- straight to it, so serving a photo runs no function on Vercel. Every photo here is shown on a public site anyway; names are random UUIDs,
-- listing still needs the secret key, and only the app (secret key) uploads.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('images', 'images', true, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = excluded.public;

-- Recipes of the recipe sites (lib/sites.ts, kind "recetas"). One row per recipe; ingredients and steps travel with it.
create table if not exists public.recipes (
  id uuid primary key,
  site_id text not null,
  slug text not null,
  title text not null,
  summary text not null default '',
  image text,
  categories text[] not null default '{}',
  servings text not null default '',
  prep_minutes integer check (prep_minutes >= 0),
  cook_minutes integer check (cook_minutes >= 0),
  ingredients jsonb not null default '[]',
  steps jsonb not null default '[]',
  notes text not null default '',
  published boolean not null default false,
  -- The panel saves only if revision still matches what it read (lib/recipe-store.ts).
  revision integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (site_id, slug)
);
create index if not exists recipes_site_published on public.recipes (site_id, published);
alter table public.recipes enable row level security;
revoke all on public.recipes from anon, authenticated;

-- First publication date. The public site lists recipes by it, so fixing an old recipe does not move it to the top.
-- The trigger fills it the first time a recipe is saved as published and never changes it afterwards.
alter table public.recipes add column if not exists published_at timestamptz;
update public.recipes set published_at = created_at where published and published_at is null;
create or replace function public.recipes_set_published_at() returns trigger language plpgsql set search_path = '' as $$
begin
  if new.published and new.published_at is null then new.published_at := now(); end if;
  return new;
end $$;
drop trigger if exists recipes_published_at on public.recipes;
create trigger recipes_published_at before insert or update on public.recipes
  for each row execute function public.recipes_set_published_at();

-- Views counter (most viewed recipes in the panel) and extra photos. The public site counts through increment_recipe_view.
alter table public.recipes add column if not exists views integer not null default 0;
alter table public.recipes add column if not exists images jsonb not null default '[]';
create or replace function public.increment_recipe_view(recipe_id uuid)
returns void
language sql
security invoker
set search_path = ''
as $$
  update public.recipes set views = views + 1 where id = recipe_id and published;
$$;
revoke execute on function public.increment_recipe_view(uuid) from public, anon, authenticated;
grant execute on function public.increment_recipe_view(uuid) to service_role;

-- Taxonomy: when it is eaten (moments, fixed ids in lib/recipes.ts), nation and difficulty. `categories` stays as the recipe's type.
alter table public.recipes add column if not exists moments text[] not null default '{}';
alter table public.recipes add column if not exists cuisine text not null default '';
alter table public.recipes add column if not exists difficulty text check (difficulty in ('facil', 'media', 'dificil'));
create index if not exists recipes_moments on public.recipes using gin (moments);

-- The moment a category label stands for ("Postres", "Desayuno y merienda", "Almuerzos"), or null when it is a type.
create or replace function public.recipe_moment_of(label text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case
    when k ~ '^(desayunos?|meriendas?)(\s*(/|y|e|,|-)\s*(desayunos?|meriendas?))?$' then 'desayuno-merienda'
    when k ~ '^(almuerzos?|cenas?)(\s*(/|y|e|,|-)\s*(almuerzos?|cenas?))?$' then 'almuerzo-cena'
    when k ~ '^postres?$' then 'postre'
    when k ~ '^(para )?cualquier momento$' then 'cualquier-momento'
  end
  from (select translate(lower(trim(label)), 'áéíóúü', 'aeiouu') as k) normalized;
$$;

-- One-time move: categories that are really moments become moments. Running it again finds nothing to move.
-- The revision goes up so a panel that had the old copy open cannot overwrite the move.
update public.recipes r
   set moments = (
         select coalesce(array_agg(m order by m), '{}')
           from (select unnest(r.moments) as m union select public.recipe_moment_of(c) from unnest(r.categories) c) found
          where m is not null),
       categories = array(
         select c from unnest(r.categories) with ordinality as u(c, n)
          where public.recipe_moment_of(c) is null
          order by n),
       revision = r.revision + 1
 where exists (select 1 from unnest(r.categories) c where public.recipe_moment_of(c) is not null);
-- Types are stored in capitals (the app does the same on save and on read). Running it again changes nothing.
update public.recipes r
   set categories = array(select upper(c) from unnest(r.categories) with ordinality as u(c, n) order by n)
 where exists (select 1 from unnest(r.categories) c where c <> upper(c));
-- "Cualquier momento" goes alone.
update public.recipes set moments = '{cualquier-momento}', revision = revision + 1
 where 'cualquier-momento' = any(moments) and cardinality(moments) > 1;

-- What a recipe is fit for or free of, as letters (recipeDiets in lib/recipes.ts): 'W' sin alcohol, 'Z' sin azúcar…
alter table public.recipes add column if not exists diets text[] not null default '{}';

-- Reader comments on recipes (no ratings). They arrive as 'pending'; the panel approves or hides them and only 'approved' ones show on the site.
-- ip_hash is a keyed hash of the visitor's address (never the address itself), used to limit how many a person can send per hour.
create table if not exists public.recipe_comments (
  id uuid primary key default gen_random_uuid(),
  recipe_id uuid not null references public.recipes (id) on delete cascade,
  site_id text not null,
  name text not null default '' check (char_length(name) <= 60),
  body text not null check (char_length(body) between 1 and 1000),
  status text not null default 'pending' check (status in ('pending', 'approved', 'hidden')),
  ip_hash text not null default '',
  created_at timestamptz not null default now()
);
create index if not exists recipe_comments_recipe on public.recipe_comments (recipe_id, status, created_at desc);
create index if not exists recipe_comments_site on public.recipe_comments (site_id, status, created_at desc);
create index if not exists recipe_comments_ip on public.recipe_comments (ip_hash, created_at desc);
alter table public.recipe_comments enable row level security;
revoke all on public.recipe_comments from anon, authenticated;

-- Own metrics: one counter per site, recipe, kind, channel and day (so the table grows with the number of recipes, not of visits).
-- kind: page_view (any public page), recipe_view (a recipe's page), share (a share button). recipe_id is null for the site itself.
-- channel is only used by shares: 'nativo' (the phone's share sheet), 'whatsapp', 'copiar'; '' otherwise.
-- Days are Argentina's calendar days. `recipes.views` stops growing: it keeps the views counted before this table existed.
create table if not exists public.site_metrics (
  site_id text not null,
  recipe_id uuid references public.recipes (id) on delete cascade,
  kind text not null check (kind in ('page_view', 'recipe_view', 'share')),
  channel text not null default '' check (char_length(channel) <= 20),
  day date not null,
  count integer not null default 0
);
-- A primary key cannot hold nulls, so uniqueness goes through the nil uuid standing in for "the site itself".
create unique index if not exists site_metrics_unique on public.site_metrics (site_id, coalesce(recipe_id, '00000000-0000-0000-0000-000000000000'::uuid), kind, channel, day);
create index if not exists site_metrics_day on public.site_metrics (site_id, day desc);
alter table public.site_metrics enable row level security;
revoke all on public.site_metrics from anon, authenticated;

-- Adds one to today's counter (creating it the first time) in a single statement.
create or replace function public.track_metric(p_site text, p_recipe uuid, p_kind text, p_channel text)
returns void
language sql
security invoker
set search_path = ''
as $$
  insert into public.site_metrics as m (site_id, recipe_id, kind, channel, day, count)
  values (p_site, p_recipe, p_kind, coalesce(p_channel, ''), (now() at time zone 'America/Argentina/Buenos_Aires')::date, 1)
  on conflict (site_id, coalesce(recipe_id, '00000000-0000-0000-0000-000000000000'::uuid), kind, channel, day)
  do update set count = m.count + 1;
$$;

-- Everything the panel's Métricas page shows for the last p_days days (today included), in one call.
create or replace function public.metrics_report(p_site text, p_days integer)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  with bounds as (
    select (now() at time zone 'America/Argentina/Buenos_Aires')::date as today, greatest(1, least(coalesce(p_days, 30), 365)) as days
  ),
  win as (
    select m.* from public.site_metrics m, bounds b where m.site_id = p_site and m.day > b.today - b.days
  )
  select jsonb_build_object(
    'today', (select today from bounds),
    'days', (select days from bounds),
    'totals', jsonb_build_object(
      'pageViews', coalesce((select sum(count) from win where kind = 'page_view'), 0),
      'recipeViews', coalesce((select sum(count) from win where kind = 'recipe_view'), 0),
      'shares', coalesce((select sum(count) from win where kind = 'share'), 0)),
    'daily', coalesce((select jsonb_agg(jsonb_build_object('day', d.day, 'pageViews', d.pv, 'recipeViews', d.rv, 'shares', d.sh) order by d.day)
      from (select day,
                   coalesce(sum(count) filter (where kind = 'page_view'), 0) as pv,
                   coalesce(sum(count) filter (where kind = 'recipe_view'), 0) as rv,
                   coalesce(sum(count) filter (where kind = 'share'), 0) as sh
              from win group by day) d), '[]'::jsonb),
    'recipes', coalesce((select jsonb_agg(jsonb_build_object('id', r.recipe_id, 'views', r.rv, 'shares', r.sh))
      from (select recipe_id,
                   coalesce(sum(count) filter (where kind = 'recipe_view'), 0) as rv,
                   coalesce(sum(count) filter (where kind = 'share'), 0) as sh
              from win where recipe_id is not null group by recipe_id) r), '[]'::jsonb),
    'channels', coalesce((select jsonb_object_agg(c.channel, c.n)
      from (select channel, sum(count) as n from win where kind = 'share' and channel <> '' group by channel) c), '{}'::jsonb)
  );
$$;

-- Views of every recipe since the metrics began, to add to the old counter in the panel's lists.
create or replace function public.recipe_view_totals(p_site text)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  select coalesce(jsonb_object_agg(t.recipe_id, t.n), '{}'::jsonb)
    from (select recipe_id, sum(count) as n from public.site_metrics
           where site_id = p_site and kind = 'recipe_view' and recipe_id is not null group by recipe_id) t;
$$;

revoke execute on function public.track_metric(text, uuid, text, text) from public, anon, authenticated;
revoke execute on function public.metrics_report(text, integer) from public, anon, authenticated;
revoke execute on function public.recipe_view_totals(text) from public, anon, authenticated;
grant execute on function public.track_metric(text, uuid, text, text) to service_role;
grant execute on function public.metrics_report(text, integer) to service_role;
grant execute on function public.recipe_view_totals(text) to service_role;


-- ---------------------------------------------------------------------------------------------------------------------
-- Site registry (lib/site-registry.ts). One row per public site; the panel and proxy.ts read it, with lib/sites.ts as fallback.
-- `kind` is not constrained here: the kinds are code (lib/sites.ts SiteKind), so a new kind needs no migration.
-- `options` holds what only some kinds use (product sites: wording, accent colour, icons).
create table if not exists public.sites (
  id text primary key check (id ~ '^[a-z0-9][a-z0-9-]{1,38}$'),
  kind text not null check (char_length(kind) between 1 and 30),
  name text not null check (char_length(name) between 1 and 80),
  url text not null,
  catalog_key text,
  panel_icon text,
  options jsonb not null default '{}',
  active boolean not null default true,
  -- Order of the panel's site switcher.
  position integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.sites enable row level security;
revoke all on public.sites from anon, authenticated;

-- One row per host, so a host can never belong to two sites. Hosts are stored without "www." or port, in lower case.
create table if not exists public.site_domains (
  domain text primary key check (domain = lower(domain) and domain !~ '^www\.' and domain !~ ':'),
  site_id text not null references public.sites (id) on delete cascade,
  created_at timestamptz not null default now()
);
create index if not exists site_domains_site on public.site_domains (site_id);
alter table public.site_domains enable row level security;
revoke all on public.site_domains from anon, authenticated;

-- The sites that existed before this table. `do nothing`: running this again never overwrites what the panel changed.
insert into public.sites (id, kind, name, url, catalog_key, panel_icon, options, position) values
  ('nekurel', 'herboristeria', 'Ñekurel', 'https://nekurel.vercel.app', 'catalog', null, '{}', 0),
  ('comidasdelcielo', 'recetas', 'Comidas del cielo', 'https://comidasdelcielo.vercel.app', null, '/comidasdelcielo-icon.png', '{}', 1),
  ('purificacion', 'productos', 'Purificación', 'https://purificacion.vercel.app', null, '/purificacion-icon.png',
    '{"items":{"one":"agua","many":"aguas","feminine":true},"descriptionLabel":"Cómo se obtiene","application":true,"accent":"#0b6e99","icon":{"any":"/purificacion-icon.png","maskable":"/purificacion-icon-maskable.png"}}', 2),
  ('yakuchil', 'productos', 'Yakuchil', 'https://yakuchil.vercel.app', null, '/icons/yakuchil-icon-64.png',
    '{"items":{"one":"voz sagrada","many":"voces sagradas","feminine":true},"descriptionLabel":"Descripción","application":false,"accent":"#8a5a12","icon":{"any":"/yakuchil-icon.png","maskable":"/yakuchil-icon-maskable.png"},"appColor":"#000000","og":"/icons/yakuchil-og.jpg","advice":{"chapterName":"Zanshei"},"landing":"news"}', 3)
on conflict (id) do nothing;
insert into public.site_domains (domain, site_id) values
  ('nekurel.com', 'nekurel'), ('nekurel.vercel.app', 'nekurel'), ('nekurel.localhost', 'nekurel'),
  ('comidasdelcielo.vercel.app', 'comidasdelcielo'), ('comidasdelcielo.localhost', 'comidasdelcielo'),
  ('purificacion.vercel.app', 'purificacion'), ('purificacion.localhost', 'purificacion'),
  ('yakuchil.vercel.app', 'yakuchil'), ('yakuchil.localhost', 'yakuchil')
on conflict (domain) do nothing;

-- Tables that already carry a site_id now point at the registry. NOT VALID: new rows are checked, rows that exist are not,
-- so this never fails on old data. The block below validates them when there are no orphans.
do $$
declare t text;
begin
  foreach t in array array['recipes', 'recipe_comments', 'site_metrics'] loop
    if not exists (select 1 from pg_constraint where conname = t || '_site_fk') then
      execute format('alter table public.%I add constraint %I foreign key (site_id) references public.sites (id) not valid', t, t || '_site_fk');
    end if;
  end loop;
end $$;

-- Checks the rows that existed before those foreign keys. A table with orphan rows is left as it was and reported, so this script never fails on old data.
do $$
declare
  t text;
  orphans bigint;
begin
  foreach t in array array['recipes', 'recipe_comments', 'site_metrics'] loop
    if exists (select 1 from pg_constraint where conname = t || '_site_fk' and not convalidated) then
      execute format('select count(*) from public.%I r where r.site_id is not null and not exists (select 1 from public.sites s where s.id = r.site_id)', t) into orphans;
      if orphans = 0 then
        execute format('alter table public.%I validate constraint %I', t, t || '_site_fk');
      else
        raise warning '%: % filas con un site_id que no existe; la clave foránea queda sin validar.', t, orphans;
      end if;
    end if;
  end loop;
end $$;


-- ---------------------------------------------------------------------------------------------------------------------
-- Panel notices (docs/tareas-notificaciones.md, platform/notifications/). Where to tell what happens in the sites: phones subscribed to push and
-- linked Telegram chats. They belong to the panel, not to a site, so they carry the sites they want instead of a site_id (empty: every site).
-- Only the server reaches them. Each destination is removed when its channel says it no longer exists.

create table if not exists public.panel_push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  endpoint text not null unique check (char_length(endpoint) between 1 and 1000 and endpoint like 'https://%'),
  p256dh text not null check (char_length(p256dh) between 1 and 200),
  auth text not null check (char_length(auth) between 1 and 100),
  label text not null default '' check (char_length(label) <= 60),
  site_ids text[] not null default '{}',
  failures integer not null default 0 check (failures >= 0),
  last_sent_at timestamptz,
  created_at timestamptz not null default now()
);
alter table public.panel_push_subscriptions enable row level security;
revoke all on public.panel_push_subscriptions from anon, authenticated;

create table if not exists public.panel_telegram_chats (
  id uuid primary key default gen_random_uuid(),
  chat_id bigint not null unique,
  label text not null default '' check (char_length(label) <= 60),
  site_ids text[] not null default '{}',
  failures integer not null default 0 check (failures >= 0),
  last_sent_at timestamptz,
  created_at timestamptz not null default now()
);
alter table public.panel_telegram_chats enable row level security;
revoke all on public.panel_telegram_chats from anon, authenticated;

-- A code to link a chat: only its SHA-256, so a copy of the table cannot link anything. It lasts 10 minutes and works once; the label and the sites
-- chosen in the panel pass to the chat it links. Rows older than a day are deleted as new ones are created.
create table if not exists public.panel_telegram_links (
  id uuid primary key default gen_random_uuid(),
  code_hash text not null unique check (code_hash ~ '^[0-9a-f]{64}$'),
  label text not null default '' check (char_length(label) <= 60),
  site_ids text[] not null default '{}',
  expires_at timestamptz not null,
  used_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists panel_telegram_links_created on public.panel_telegram_links (created_at);
alter table public.panel_telegram_links enable row level security;
revoke all on public.panel_telegram_links from anon, authenticated;


-- ---------------------------------------------------------------------------------------------------------------------
-- Sauna (docs/SAUNA.md §5, modules/sauna/). Reservations with seats, deposits, codes and packs for sites of kind "sauna".
--
-- - Foreign keys between these tables include site_id, so a row can never point at another site's row, whatever the code does.
-- - Money is whole cents in bigint. Times are timestamptz; business days and weekdays are Buenos Aires ones.
-- - Rows that a panel must keep for the record (rooms, schedules, codes, plans) are deactivated, not deleted: their foreign keys refuse it.
-- - Uses of a code, seats and pack sessions are counted under a lock and never stored, so a lapsed hold gives them back with no scheduled task.
-- - Locks are always taken in this order, so two calls can never wait on each other: pack purchase → room → code → booking.

-- The fallback list of lib/sites.ts leaves this site out on purpose: it stays inactive until phase S6.
insert into public.sites (id, kind, name, url, catalog_key, panel_icon, options, active, position) values
  ('fropexio', 'sauna', 'Fropexio', 'https://fropexio.vercel.app', null, '/fropexio-icon.png', '{}', false, 4)
on conflict (id) do nothing;
-- Already-created databases: give the site its icon for the panel's site switcher.
update public.sites set panel_icon = '/fropexio-icon.png' where id = 'fropexio' and panel_icon is null;
insert into public.site_domains (domain, site_id) values
  ('fropexio.vercel.app', 'fropexio'), ('fropexio.localhost', 'fropexio')
on conflict (domain) do nothing;

-- 244 random bits from the database's strong generator. gen_random_bytes would need pgcrypto, which an empty search_path cannot see.
create or replace function public.sauna_new_token()
returns text
language sql
volatile
security invoker
set search_path = ''
as $$
  select replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
$$;
revoke execute on function public.sauna_new_token() from public, anon, authenticated;
grant execute on function public.sauna_new_token() to service_role;

-- A person who books. Generic on purpose: other kinds of site can use it. Anonymizing clears the name and the number and keeps the row, so
-- bookings and payments stay without identifying anyone (docs/SAUNA.md §9, point 12).
create table if not exists public.customers (
  id uuid primary key default gen_random_uuid(),
  site_id text not null references public.sites (id),
  name text not null,
  -- International form, digits only (cleanWhatsapp in modules/sauna/domain/customer.ts).
  whatsapp text check (whatsapp ~ '^[0-9]{8,15}$'),
  anonymized_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (site_id, id),
  unique (site_id, whatsapp),
  check (
    (anonymized_at is null and whatsapp is not null and char_length(name) between 1 and 80)
    or (anonymized_at is not null and whatsapp is null and name = '')
  )
);
alter table public.customers enable row level security;
revoke all on public.customers from anon, authenticated;

-- A site is a working sauna only if it has this row: sauna_reserve refuses any other site.
create table if not exists public.sauna_settings (
  site_id text primary key references public.sites (id),
  deposit_percent integer not null default 50 check (deposit_percent between 0 and 100),
  min_lead_minutes integer not null default 60 check (min_lead_minutes >= 0),
  max_advance_days integer not null default 60 check (max_advance_days >= 1),
  mp_hold_minutes integer not null default 15 check (mp_hold_minutes >= 1),
  transfer_hold_hours integer not null default 12 check (transfer_hold_hours >= 1),
  terms_version text not null default '1' check (char_length(terms_version) between 1 and 40),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.sauna_settings enable row level security;
revoke all on public.sauna_settings from anon, authenticated;

create table if not exists public.sauna_rooms (
  id uuid primary key default gen_random_uuid(),
  site_id text not null references public.sites (id),
  name text not null check (char_length(name) between 1 and 80),
  capacity integer not null check (capacity >= 1),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (site_id, id)
);
alter table public.sauna_rooms enable row level security;
revoke all on public.sauna_rooms from anon, authenticated;

-- The weekly template. Prices live per entry, which is how a price varies by day or time. A price is required only for the modes the entry offers.
create table if not exists public.sauna_schedules (
  id uuid primary key default gen_random_uuid(),
  site_id text not null references public.sites (id),
  room_id uuid not null,
  -- 0 is Sunday, as extract(dow from …) gives it.
  weekday smallint not null check (weekday between 0 and 6),
  start_time time not null,
  duration_minutes integer not null check (duration_minutes >= 1),
  mode text not null check (mode in ('shared', 'private', 'either')),
  capacity integer not null check (capacity >= 1),
  price_cents bigint check (price_cents >= 0),
  private_price_cents bigint check (private_price_cents >= 0),
  -- Null means the site's value.
  deposit_percent integer check (deposit_percent between 0 and 100),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (site_id, id),
  unique (site_id, room_id, weekday, start_time),
  foreign key (site_id, room_id) references public.sauna_rooms (site_id, id),
  check (mode = 'private' or price_cents is not null),
  check (mode = 'shared' or private_price_cents is not null)
);
alter table public.sauna_schedules enable row level security;
revoke all on public.sauna_schedules from anon, authenticated;

-- Holidays, closures and "no more turns today". No room means every room. A closure stops new bookings and never cancels the ones already made.
create table if not exists public.sauna_closures (
  id uuid primary key default gen_random_uuid(),
  site_id text not null references public.sites (id),
  room_id uuid,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  reason text not null default '' check (char_length(reason) <= 200),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (site_id, room_id) references public.sauna_rooms (site_id, id),
  check (ends_at > starts_at)
);
create index if not exists sauna_closures_site on public.sauna_closures (site_id, starts_at, ends_at);
alter table public.sauna_closures enable row level security;
revoke all on public.sauna_closures from anon, authenticated;

-- A concrete turn. Created on first use, copying the template: later changes to the template do not alter a turn that already exists.
-- Its row is what sauna_reserve locks.
create table if not exists public.sauna_slots (
  id uuid primary key default gen_random_uuid(),
  site_id text not null references public.sites (id),
  room_id uuid not null,
  schedule_id uuid,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  mode text not null check (mode in ('shared', 'private', 'either')),
  capacity integer not null check (capacity >= 1),
  price_cents bigint check (price_cents >= 0),
  private_price_cents bigint check (private_price_cents >= 0),
  deposit_percent integer not null check (deposit_percent between 0 and 100),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (site_id, id),
  unique (site_id, room_id, starts_at),
  foreign key (site_id, room_id) references public.sauna_rooms (site_id, id),
  foreign key (site_id, schedule_id) references public.sauna_schedules (site_id, id),
  check (ends_at > starts_at),
  check (mode = 'private' or price_cents is not null),
  check (mode = 'shared' or private_price_cents is not null)
);
create index if not exists sauna_slots_time on public.sauna_slots (site_id, starts_at);
alter table public.sauna_slots enable row level security;
revoke all on public.sauna_slots from anon, authenticated;

create table if not exists public.discount_codes (
  id uuid primary key default gen_random_uuid(),
  site_id text not null references public.sites (id),
  code text not null check (char_length(code) between 1 and 40 and code = btrim(code)),
  type text not null check (type in ('percent', 'fixed', 'no_deposit', 'free')),
  -- A percentage for "percent", cents for "fixed", zero otherwise.
  value bigint not null default 0,
  max_uses integer check (max_uses >= 1),
  max_uses_per_customer integer check (max_uses_per_customer >= 1),
  room_id uuid,
  schedule_id uuid,
  valid_from timestamptz,
  valid_until timestamptz,
  active boolean not null default true,
  note text not null default '' check (char_length(note) <= 200),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (site_id, id),
  foreign key (site_id, room_id) references public.sauna_rooms (site_id, id),
  foreign key (site_id, schedule_id) references public.sauna_schedules (site_id, id),
  check (case type when 'percent' then value between 1 and 100 when 'fixed' then value >= 1 else value = 0 end),
  check (type <> 'free' or max_uses is not null)
);
create unique index if not exists discount_codes_text on public.discount_codes (site_id, lower(code));
alter table public.discount_codes enable row level security;
revoke all on public.discount_codes from anon, authenticated;

-- `rules` is the list of tiers of docs/SAUNA.md §7. Bookings keep a copy, so changing a policy never alters what was already promised.
create table if not exists public.cancellation_policies (
  id uuid primary key default gen_random_uuid(),
  site_id text not null references public.sites (id),
  name text not null check (char_length(name) between 1 and 80),
  rules jsonb not null check (jsonb_typeof(rules) = 'array' and jsonb_array_length(rules) >= 1),
  active boolean not null default true,
  is_default boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists cancellation_policies_site on public.cancellation_policies (site_id);
create unique index if not exists cancellation_policies_default on public.cancellation_policies (site_id) where is_default;
alter table public.cancellation_policies enable row level security;
revoke all on public.cancellation_policies from anon, authenticated;

create table if not exists public.sauna_pack_plans (
  id uuid primary key default gen_random_uuid(),
  site_id text not null references public.sites (id),
  name text not null check (char_length(name) between 1 and 80),
  sessions integer not null check (sessions >= 1),
  price_cents bigint not null check (price_cents >= 0),
  valid_days integer not null check (valid_days >= 1),
  max_per_week integer not null check (max_per_week >= 1),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (site_id, id)
);
alter table public.sauna_pack_plans enable row level security;
revoke all on public.sauna_pack_plans from anon, authenticated;

-- A bought pack keeps its own copy of the plan's conditions, valid_days included: valid_until is only fixed when the payment is confirmed.
create table if not exists public.sauna_pack_purchases (
  id uuid primary key default gen_random_uuid(),
  site_id text not null references public.sites (id),
  plan_id uuid not null,
  customer_id uuid not null,
  status text not null check (status in ('held', 'pending_transfer', 'active', 'expired', 'cancelled')),
  sessions integer not null check (sessions >= 1),
  price_cents bigint not null check (price_cents >= 0),
  valid_days integer not null check (valid_days >= 1),
  valid_until timestamptz,
  max_per_week integer not null check (max_per_week >= 1),
  policy_snapshot jsonb not null,
  terms_version text not null,
  terms_accepted_at timestamptz not null,
  token text not null unique default public.sauna_new_token(),
  expires_at timestamptz,
  needs_refund boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (site_id, id),
  foreign key (site_id, plan_id) references public.sauna_pack_plans (site_id, id),
  foreign key (site_id, customer_id) references public.customers (site_id, id),
  check (status <> 'active' or valid_until is not null),
  check (status not in ('held', 'pending_transfer') or expires_at is not null)
);
create index if not exists sauna_pack_purchases_customer on public.sauna_pack_purchases (site_id, customer_id);
alter table public.sauna_pack_purchases enable row level security;
revoke all on public.sauna_pack_purchases from anon, authenticated;

create table if not exists public.sauna_bookings (
  id uuid primary key default gen_random_uuid(),
  site_id text not null references public.sites (id),
  slot_id uuid not null,
  customer_id uuid not null,
  seats integer not null check (seats >= 1),
  kind text not null check (kind in ('shared', 'private')),
  status text not null check (status in ('held', 'pending_transfer', 'confirmed', 'cancelled', 'expired', 'completed', 'no_show')),
  -- A copy of what applied when booking (docs/PATTERNS.md, pattern 13). price_cents is before the discount.
  price_cents bigint not null check (price_cents >= 0),
  discount_cents bigint not null default 0 check (discount_cents >= 0),
  deposit_cents bigint not null default 0 check (deposit_cents >= 0),
  code_id uuid,
  pack_purchase_id uuid,
  pack_session_returned boolean not null default false,
  policy_snapshot jsonb not null,
  terms_version text not null,
  terms_accepted_at timestamptz not null,
  token text not null unique default public.sauna_new_token(),
  expires_at timestamptz,
  -- Money arrived with nothing to apply it to (a late payment with no seat, a wrong amount, a second payment). The panel lists it to return it by hand.
  needs_refund boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (site_id, id),
  foreign key (site_id, slot_id) references public.sauna_slots (site_id, id),
  foreign key (site_id, customer_id) references public.customers (site_id, id),
  foreign key (site_id, code_id) references public.discount_codes (site_id, id),
  foreign key (site_id, pack_purchase_id) references public.sauna_pack_purchases (site_id, id),
  check (discount_cents <= price_cents),
  check (deposit_cents <= price_cents - discount_cents),
  check (status not in ('held', 'pending_transfer') or expires_at is not null),
  check (code_id is null or pack_purchase_id is null),
  check (pack_purchase_id is not null or not pack_session_returned)
);
create index if not exists sauna_bookings_slot on public.sauna_bookings (site_id, slot_id, status);
create index if not exists sauna_bookings_customer on public.sauna_bookings (site_id, customer_id);
create index if not exists sauna_bookings_code on public.sauna_bookings (site_id, code_id) where code_id is not null;
create index if not exists sauna_bookings_pack on public.sauna_bookings (site_id, pack_purchase_id) where pack_purchase_id is not null;
create index if not exists sauna_bookings_refund on public.sauna_bookings (site_id) where needs_refund;
alter table public.sauna_bookings enable row level security;
revoke all on public.sauna_bookings from anon, authenticated;

-- Every status change of a booking or a pack: who, when, from what to what. from_status is null when it is created.
create table if not exists public.booking_events (
  id uuid primary key default gen_random_uuid(),
  site_id text not null references public.sites (id),
  booking_id uuid,
  pack_purchase_id uuid,
  from_status text,
  to_status text not null,
  actor text not null check (char_length(actor) between 1 and 80),
  note text not null default '' check (char_length(note) <= 500),
  created_at timestamptz not null default now(),
  foreign key (site_id, booking_id) references public.sauna_bookings (site_id, id),
  foreign key (site_id, pack_purchase_id) references public.sauna_pack_purchases (site_id, id),
  check (num_nonnulls(booking_id, pack_purchase_id) = 1)
);
create index if not exists booking_events_booking on public.booking_events (site_id, booking_id, created_at) where booking_id is not null;
create index if not exists booking_events_pack on public.booking_events (site_id, pack_purchase_id, created_at) where pack_purchase_id is not null;
alter table public.booking_events enable row level security;
revoke all on public.booking_events from anon, authenticated;

-- The ledger (docs/PATTERNS.md, pattern 15): only money that really moved, always positive, `kind` says which way. No stored balance and no
-- editing, so a rejected payment is simply not a row. provider_ref makes a repeated notice a no-op; cash movements have none.
create table if not exists public.payments (
  id uuid primary key default gen_random_uuid(),
  site_id text not null references public.sites (id),
  booking_id uuid,
  pack_purchase_id uuid,
  method text not null check (method in ('mercadopago', 'transfer', 'cash')),
  kind text not null check (kind in ('deposit', 'balance', 'pack', 'refund')),
  amount_cents bigint not null check (amount_cents >= 1),
  provider_ref text check (char_length(provider_ref) between 1 and 200),
  actor text not null check (char_length(actor) between 1 and 80),
  note text not null default '' check (char_length(note) <= 500),
  raw jsonb,
  created_at timestamptz not null default now(),
  unique (site_id, provider_ref),
  foreign key (site_id, booking_id) references public.sauna_bookings (site_id, id),
  foreign key (site_id, pack_purchase_id) references public.sauna_pack_purchases (site_id, id),
  check (num_nonnulls(booking_id, pack_purchase_id) = 1),
  check (kind not in ('deposit', 'balance') or booking_id is not null),
  check (kind <> 'pack' or pack_purchase_id is not null)
);
create index if not exists payments_booking on public.payments (site_id, booking_id) where booking_id is not null;
create index if not exists payments_pack on public.payments (site_id, pack_purchase_id) where pack_purchase_id is not null;
alter table public.payments enable row level security;
revoke all on public.payments from anon, authenticated;

-- Amounts cannot be changed or erased, not even by a bug. Only what can identify a person may change, because anonymizing has to clear it.
create or replace function public.sauna_payments_append_only()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' or (to_jsonb(new) - 'raw' - 'note') is distinct from (to_jsonb(old) - 'raw' - 'note') then
    raise exception 'payments es un libro de movimientos: se agregan filas, no se editan ni se borran';
  end if;
  return new;
end $$;
revoke execute on function public.sauna_payments_append_only() from public, anon, authenticated;
drop trigger if exists payments_append_only on public.payments;
create trigger payments_append_only before update or delete on public.payments
  for each row execute function public.sauna_payments_append_only();

create or replace function public.sauna_touch_updated_at()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end $$;
revoke execute on function public.sauna_touch_updated_at() from public, anon, authenticated;
do $$
declare t text;
begin
  foreach t in array array['customers', 'sauna_settings', 'sauna_rooms', 'sauna_schedules', 'sauna_closures', 'sauna_slots', 'discount_codes',
                           'cancellation_policies', 'sauna_pack_plans', 'sauna_pack_purchases', 'sauna_bookings'] loop
    execute format('drop trigger if exists %I on public.%I', t || '_updated_at', t);
    execute format('create trigger %I before update on public.%I for each row execute function public.sauna_touch_updated_at()', t || '_updated_at', t);
  end loop;
end $$;

-- What Fropexio needs to work once it is activated. `do nothing` and the guard below: running this again never overwrites what the panel changed.
-- The deposit and the tiers are starting values the client replaces from the panel.
insert into public.sauna_settings (site_id) values ('fropexio') on conflict (site_id) do nothing;
insert into public.cancellation_policies (site_id, name, rules, is_default)
select 'fropexio', 'Política general',
       '[{"hoursBefore":48,"refundPercent":100},{"hoursBefore":24,"refundPercent":50},{"hoursBefore":0,"refundPercent":0}]'::jsonb, true
 where not exists (select 1 from public.cancellation_policies where site_id = 'fropexio');

-- The one rounding rule, the same integer formula as percentOf in platform/money/index.ts: exact halves round up.
create or replace function public.sauna_percent_of(p_cents bigint, p_percent integer)
returns bigint
language sql
immutable
security invoker
set search_path = ''
as $$
  select (p_cents * p_percent + 50) / 100;
$$;

-- Whether a booking still takes up its seats and its use of a code (isCurrent in modules/sauna/domain/booking.ts).
create or replace function public.sauna_is_current(p_status text, p_expires_at timestamptz)
returns boolean
language sql
stable
security invoker
set search_path = ''
as $$
  select p_status in ('confirmed', 'completed', 'no_show')
      or (p_status in ('held', 'pending_transfer') and p_expires_at > now());
$$;

create or replace function public.sauna_is_closed(p_site text, p_room uuid, p_starts_at timestamptz, p_ends_at timestamptz)
returns boolean
language sql
stable
security invoker
set search_path = ''
as $$
  select exists (
    select 1 from public.sauna_closures c
     where c.site_id = p_site and (c.room_id is null or c.room_id = p_room)
       and c.starts_at < p_ends_at and c.ends_at > p_starts_at
  );
$$;

create or replace function public.sauna_reject(p_reason text)
returns jsonb
language sql
immutable
security invoker
set search_path = ''
as $$
  select jsonb_build_object('ok', false, 'reason', p_reason);
$$;

-- Adds a refund to the ledger. Refunds are manual: this records money that was already returned outside the system. Partial refunds add up and can
-- never pass what was charged. p_ref is optional and makes a repeated request a no-op. Any status is valid: a payment with no seat stays expired.
create or replace function public.sauna_record_refund(
  p_site text,
  p_booking uuid,
  p_amount_cents bigint,
  p_method text,
  p_ref text,
  p_actor text,
  p_note text default ''
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_booking public.sauna_bookings;
  v_deposits bigint;
  v_charged bigint;
  v_refunded bigint;
begin
  if p_amount_cents is null or p_amount_cents < 1 or p_method is null or p_method not in ('mercadopago', 'transfer', 'cash')
     or p_actor is null or p_actor = '' then
    return public.sauna_reject('invalid_request');
  end if;
  select * into v_booking from public.sauna_bookings b where b.site_id = p_site and b.id = p_booking for update;
  if not found then return public.sauna_reject('not_found'); end if;
  if p_ref is not null and exists (select 1 from public.payments p where p.site_id = p_site and p.provider_ref = p_ref) then
    return jsonb_build_object('ok', true, 'outcome', 'duplicate', 'booking', to_jsonb(v_booking));
  end if;

  select coalesce(sum(p.amount_cents) filter (where p.kind = 'deposit'), 0)::bigint,
         coalesce(sum(p.amount_cents) filter (where p.kind <> 'refund'), 0)::bigint,
         coalesce(sum(p.amount_cents) filter (where p.kind = 'refund'), 0)::bigint
    into v_deposits, v_charged, v_refunded
    from public.payments p where p.site_id = p_site and p.booking_id = p_booking;
  if v_refunded + p_amount_cents > v_charged then return public.sauna_reject('refund_too_high'); end if;

  insert into public.payments (site_id, booking_id, method, kind, amount_cents, provider_ref, actor, note)
  values (p_site, p_booking, p_method, 'refund', p_amount_cents, p_ref, p_actor, coalesce(p_note, ''));

  -- The flag goes away once the money that had nothing to apply to is back: all of it, or what exceeds the deposit of a confirmed booking.
  update public.sauna_bookings b
     set needs_refund = false
   where b.site_id = p_site and b.id = p_booking and b.needs_refund
     and v_deposits - (v_refunded + p_amount_cents) <= case when b.status in ('confirmed', 'completed', 'no_show') then b.deposit_cents else 0 end
  returning * into v_booking;
  if not found then
    select * into v_booking from public.sauna_bookings b where b.site_id = p_site and b.id = p_booking;
  end if;

  return jsonb_build_object('ok', true, 'outcome', 'recorded', 'booking', to_jsonb(v_booking));
end $$;

-- Cancels a booking, which frees its seats and its use of a code just by no longer counting. Always done by the person attending (docs/SAUNA.md §7):
-- the refund and whether a pack session comes back are their decision, and the panel only proposes them.
create or replace function public.sauna_cancel(
  p_site text,
  p_booking uuid,
  p_refund_cents bigint,
  p_refund_method text,
  p_return_session boolean,
  p_note text,
  p_actor text
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_booking public.sauna_bookings;
  v_refund jsonb;
begin
  if p_actor is null or p_actor = '' or coalesce(p_refund_cents, 0) < 0 then return public.sauna_reject('invalid_request'); end if;
  select * into v_booking from public.sauna_bookings b where b.site_id = p_site and b.id = p_booking for update;
  if not found then return public.sauna_reject('not_found'); end if;
  if v_booking.status not in ('held', 'pending_transfer', 'confirmed') then return public.sauna_reject('invalid_status'); end if;
  if p_return_session is true and v_booking.pack_purchase_id is null then return public.sauna_reject('invalid_request'); end if;

  -- First, because it can refuse the amount, and then nothing must have changed.
  if coalesce(p_refund_cents, 0) > 0 then
    v_refund := public.sauna_record_refund(p_site, p_booking, p_refund_cents, p_refund_method, null, p_actor, coalesce(p_note, ''));
    if not (v_refund ->> 'ok')::boolean then return v_refund; end if;
  end if;

  insert into public.booking_events (site_id, booking_id, from_status, to_status, actor, note)
  values (p_site, p_booking, v_booking.status, 'cancelled', p_actor, coalesce(p_note, ''));

  update public.sauna_bookings
     set status = 'cancelled', pack_session_returned = p_return_session is true
   where site_id = p_site and id = p_booking
  returning * into v_booking;

  return jsonb_build_object('ok', true, 'booking', to_jsonb(v_booking));
end $$;

-- docs/SAUNA.md §9, point 12: clears who the person is and keeps what happened. Also the free text and the provider's answers tied to them, which can name
-- or identify them. Running it twice changes nothing more.
create or replace function public.sauna_anonymize_customer(p_site text, p_customer uuid)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
begin
  update public.customers
     set name = '', whatsapp = null, anonymized_at = coalesce(anonymized_at, now())
   where site_id = p_site and id = p_customer;
  if not found then return public.sauna_reject('not_found'); end if;

  update public.booking_events e
     set note = ''
   where e.site_id = p_site and e.note <> ''
     and (e.booking_id in (select b.id from public.sauna_bookings b where b.site_id = p_site and b.customer_id = p_customer)
       or e.pack_purchase_id in (select u.id from public.sauna_pack_purchases u where u.site_id = p_site and u.customer_id = p_customer));

  update public.payments m
     set note = '', raw = null
   where m.site_id = p_site and (m.note <> '' or m.raw is not null)
     and (m.booking_id in (select b.id from public.sauna_bookings b where b.site_id = p_site and b.customer_id = p_customer)
       or m.pack_purchase_id in (select u.id from public.sauna_pack_purchases u where u.site_id = p_site and u.customer_id = p_customer));

  update public.sauna_bookings b
     set origin_hash = ''
   where b.site_id = p_site and b.customer_id = p_customer and b.origin_hash <> '';

  return jsonb_build_object('ok', true);
end $$;

revoke execute on function public.sauna_percent_of(bigint, integer) from public, anon, authenticated;
revoke execute on function public.sauna_is_current(text, timestamptz) from public, anon, authenticated;
revoke execute on function public.sauna_is_closed(text, uuid, timestamptz, timestamptz) from public, anon, authenticated;
revoke execute on function public.sauna_reject(text) from public, anon, authenticated;
revoke execute on function public.sauna_record_refund(text, uuid, bigint, text, text, text, text) from public, anon, authenticated;
revoke execute on function public.sauna_cancel(text, uuid, bigint, text, boolean, text, text) from public, anon, authenticated;
revoke execute on function public.sauna_anonymize_customer(text, uuid) from public, anon, authenticated;
grant execute on function public.sauna_percent_of(bigint, integer) to service_role;
grant execute on function public.sauna_is_current(text, timestamptz) to service_role;
grant execute on function public.sauna_is_closed(text, uuid, timestamptz, timestamptz) to service_role;
grant execute on function public.sauna_reject(text) to service_role;
grant execute on function public.sauna_record_refund(text, uuid, bigint, text, text, text, text) to service_role;
grant execute on function public.sauna_cancel(text, uuid, bigint, text, boolean, text, text) to service_role;
grant execute on function public.sauna_anonymize_customer(text, uuid) to service_role;

-- Sauna, phase S2: what the panel and the public booking flow need on top of the model.
-- The number people write to from their booking page, and the optimistic revision of what two people can edit at once (docs/PATTERNS.md, pattern 4).
alter table public.sauna_settings add column if not exists contact_whatsapp text check (contact_whatsapp ~ '^[0-9]{8,15}$');
alter table public.sauna_settings add column if not exists revision integer not null default 1;
alter table public.sauna_rooms add column if not exists revision integer not null default 1;
alter table public.sauna_schedules add column if not exists revision integer not null default 1;
-- Keyed hash of the visitor's address (never the address), to limit how many bookings one origin can create. Anonymizing clears it.
alter table public.sauna_bookings add column if not exists origin_hash text not null default '';
create index if not exists sauna_bookings_origin on public.sauna_bookings (site_id, origin_hash, created_at) where origin_hash <> '';

-- The changes of status that move no money, made by whoever attends: confirming a hold by hand and marking attendance. A lapsed hold has lost its seat, so it
-- cannot be confirmed from here: only a payment brings it back, under the rule for late payments. Returns { ok: true, booking } or { ok: false, reason }.
create or replace function public.sauna_set_status(p_site text, p_booking uuid, p_to text, p_note text, p_actor text)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_booking public.sauna_bookings;
  v_starts timestamptz;
begin
  if p_to is null or p_to not in ('confirmed', 'completed', 'no_show') or p_actor is null or p_actor = '' then
    return public.sauna_reject('invalid_request');
  end if;
  select * into v_booking from public.sauna_bookings b where b.site_id = p_site and b.id = p_booking for update;
  if not found then return public.sauna_reject('not_found'); end if;

  if p_to = 'confirmed' then
    if v_booking.status not in ('held', 'pending_transfer') or v_booking.expires_at <= now() then
      return public.sauna_reject('invalid_status');
    end if;
  else
    if v_booking.status <> 'confirmed' then return public.sauna_reject('invalid_status'); end if;
    select s.starts_at into v_starts from public.sauna_slots s where s.site_id = p_site and s.id = v_booking.slot_id;
    if v_starts > now() then return public.sauna_reject('not_started'); end if;
  end if;

  insert into public.booking_events (site_id, booking_id, from_status, to_status, actor, note)
  values (p_site, p_booking, v_booking.status, p_to, p_actor, coalesce(p_note, ''));

  update public.sauna_bookings b
     set status = p_to
   where b.site_id = p_site and b.id = p_booking
  returning * into v_booking;

  return jsonb_build_object('ok', true, 'booking', to_jsonb(v_booking));
end $$;
revoke execute on function public.sauna_set_status(text, uuid, text, text, text) from public, anon, authenticated;
grant execute on function public.sauna_set_status(text, uuid, text, text, text) to service_role;

-- Sauna: turn types and time bands. A day has any number of bands, and each band offers one or more turn types (45 minutes, 60 minutes, each with its prices),
-- so a person can pick either at the same hour. Those turns overlap, which is why seats are counted by overlap under the lock of the room, not of the turn.
-- sauna_schedules, which held one row per turn, stays only as history: nothing reads it any more.
alter table public.sauna_settings add column if not exists start_step_minutes integer not null default 30 check (start_step_minutes between 5 and 240);

create table if not exists public.sauna_turn_types (
  id uuid primary key default gen_random_uuid(),
  site_id text not null references public.sites (id),
  name text not null check (char_length(name) between 1 and 40),
  duration_minutes integer not null check (duration_minutes between 5 and 600),
  -- A null price means this type does not offer that kind of booking.
  price_cents bigint check (price_cents >= 0),
  private_price_cents bigint check (private_price_cents >= 0),
  -- Null means the site's value.
  deposit_percent integer check (deposit_percent between 0 and 100),
  active boolean not null default true,
  revision integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (site_id, id),
  check (num_nonnulls(price_cents, private_price_cents) >= 1)
);
alter table public.sauna_turn_types enable row level security;
revoke all on public.sauna_turn_types from anon, authenticated;

create table if not exists public.sauna_time_bands (
  id uuid primary key default gen_random_uuid(),
  site_id text not null references public.sites (id),
  room_id uuid not null,
  -- 0 is Sunday, as extract(dow from …) gives it.
  weekday smallint not null check (weekday between 0 and 6),
  start_time time not null,
  end_time time not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (site_id, id),
  foreign key (site_id, room_id) references public.sauna_rooms (site_id, id),
  check (end_time > start_time)
);
create index if not exists sauna_time_bands_day on public.sauna_time_bands (site_id, weekday, start_time);
alter table public.sauna_time_bands enable row level security;
revoke all on public.sauna_time_bands from anon, authenticated;

create table if not exists public.sauna_band_types (
  site_id text not null references public.sites (id),
  band_id uuid not null,
  turn_type_id uuid not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (site_id, band_id, turn_type_id),
  foreign key (site_id, band_id) references public.sauna_time_bands (site_id, id) on delete cascade,
  foreign key (site_id, turn_type_id) references public.sauna_turn_types (site_id, id)
);
alter table public.sauna_band_types enable row level security;
revoke all on public.sauna_band_types from anon, authenticated;

do $$
declare t text;
begin
  foreach t in array array['sauna_turn_types', 'sauna_time_bands', 'sauna_band_types'] loop
    execute format('drop trigger if exists %I on public.%I', t || '_updated_at', t);
    execute format('create trigger %I before update on public.%I for each row execute function public.sauna_touch_updated_at()', t || '_updated_at', t);
  end loop;
end $$;

-- A turn is now a room, a start and a type: 45 and 60 minutes can begin at the same hour.
alter table public.sauna_slots add column if not exists turn_type_id uuid;
alter table public.sauna_slots drop constraint if exists sauna_slots_site_id_room_id_starts_at_key;
create unique index if not exists sauna_slots_turn on public.sauna_slots (site_id, room_id, starts_at, turn_type_id);
create index if not exists sauna_slots_overlap on public.sauna_slots (site_id, room_id, starts_at, ends_at);
-- Codes are restricted by type of turn from now on; schedule_id stops being read.
alter table public.discount_codes add column if not exists turn_type_id uuid;
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'sauna_slots_turn_type_fk') then
    alter table public.sauna_slots add constraint sauna_slots_turn_type_fk foreign key (site_id, turn_type_id) references public.sauna_turn_types (site_id, id);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'discount_codes_turn_type_fk') then
    alter table public.discount_codes add constraint discount_codes_turn_type_fk foreign key (site_id, turn_type_id) references public.sauna_turn_types (site_id, id);
  end if;
end $$;

-- One-time move of what was loaded with the old screen: one type per distinct duration and prices, and one band per day and room. A site that already has types is left alone,
-- so running this again changes nothing.
do $$
declare
  v_site text;
  v_row record;
  v_day record;
  v_type uuid;
  v_band uuid;
  v_step integer;
begin
  for v_site in select distinct s.site_id from public.sauna_schedules s where s.active
                 and not exists (select 1 from public.sauna_turn_types t where t.site_id = s.site_id) loop
    for v_row in select distinct s.duration_minutes, s.price_cents, s.private_price_cents, s.deposit_percent
                   from public.sauna_schedules s where s.site_id = v_site and s.active loop
      insert into public.sauna_turn_types (site_id, name, duration_minutes, price_cents, private_price_cents, deposit_percent)
      values (v_site, 'Turno ' || v_row.duration_minutes || ' min', v_row.duration_minutes, v_row.price_cents, v_row.private_price_cents, v_row.deposit_percent)
      returning id into v_type;
      for v_day in select s.room_id, s.weekday, min(s.start_time) as first_start, max(s.start_time + make_interval(mins => s.duration_minutes)) as last_end
                     from public.sauna_schedules s
                    where s.site_id = v_site and s.active and s.duration_minutes = v_row.duration_minutes
                      and s.price_cents is not distinct from v_row.price_cents and s.private_price_cents is not distinct from v_row.private_price_cents
                      and s.deposit_percent is not distinct from v_row.deposit_percent
                    group by s.room_id, s.weekday loop
        insert into public.sauna_time_bands (site_id, room_id, weekday, start_time, end_time)
        values (v_site, v_day.room_id, v_day.weekday, v_day.first_start, v_day.last_end)
        returning id into v_band;
        insert into public.sauna_band_types (site_id, band_id, turn_type_id) values (v_site, v_band, v_type);
      end loop;
    end loop;
    -- Turns keep starting where they did: one after the other.
    select min(s.duration_minutes) into v_step from public.sauna_schedules s where s.site_id = v_site and s.active;
    update public.sauna_settings set start_step_minutes = least(greatest(v_step, 5), 240) where site_id = v_site;
  end loop;
end $$;

-- The seats a new booking has to fit next to, between two times, in a room. The room is too small to put strangers together, so one booking of any kind fills it: any booking
-- still in force that overlaps counts as every seat. Reserving, a late payment and the turns on offer all read this, which is what keeps the rule in one place.
-- Only trustworthy under the lock of the room's row.
drop function if exists public.sauna_seats_taken(text, uuid);
create or replace function public.sauna_peak_seats(p_site text, p_room uuid, p_from timestamptz, p_to timestamptz)
returns bigint
language sql
stable
security invoker
set search_path = ''
as $$
  select case when exists (
    select 1
      from public.sauna_bookings b
      join public.sauna_slots s on s.site_id = b.site_id and s.id = b.slot_id
     where b.site_id = p_site and s.room_id = p_room and s.starts_at < p_to and s.ends_at > p_from
       and public.sauna_is_current(b.status, b.expires_at)
  ) then (select r.capacity::bigint from public.sauna_rooms r where r.site_id = p_site and r.id = p_room) else 0::bigint end;
$$;

-- Saves the whole week at once, or nothing: bands are replaced, so a failure in the middle cannot leave half a week. The revision of the settings is checked in the same
-- transaction that writes (docs/PATTERNS.md, pattern 4). A site without a room gets one here. p_bands is [{ weekday, from, to, typeIds }].
create or replace function public.sauna_save_week(p_site text, p_revision integer, p_capacity integer, p_step integer, p_bands jsonb)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_room uuid;
  v_band jsonb;
  v_band_id uuid;
  v_type text;
begin
  update public.sauna_settings
     set start_step_minutes = p_step, revision = revision + 1
   where site_id = p_site and revision = p_revision;
  if not found then return public.sauna_reject('conflict'); end if;

  select r.id into v_room from public.sauna_rooms r where r.site_id = p_site and r.active order by r.created_at, r.id limit 1 for update;
  if v_room is null then
    insert into public.sauna_rooms (site_id, name, capacity) values (p_site, 'Sala', p_capacity) returning id into v_room;
  else
    update public.sauna_rooms r set capacity = p_capacity where r.site_id = p_site and r.id = v_room;
  end if;

  delete from public.sauna_time_bands b where b.site_id = p_site;
  for v_band in select value from jsonb_array_elements(p_bands) loop
    insert into public.sauna_time_bands (site_id, room_id, weekday, start_time, end_time)
    values (p_site, v_room, (v_band ->> 'weekday')::smallint, (v_band ->> 'from')::time, (v_band ->> 'to')::time)
    returning id into v_band_id;
    for v_type in select value from jsonb_array_elements_text(v_band -> 'typeIds') loop
      insert into public.sauna_band_types (site_id, band_id, turn_type_id) values (p_site, v_band_id, v_type::uuid);
    end loop;
  end loop;
  return jsonb_build_object('ok', true);
end $$;

-- Takes the seats of a turn: everything is decided here, under lock, and the browser only says what it wants (docs/PATTERNS.md, patterns 11 and 12).
-- With p_pack_token the person, the terms and the policy come from the purchase, and p_name, p_whatsapp and p_terms_accepted are ignored.
-- Returns { ok: true, booking } or { ok: false, reason }, with the reasons of modules/sauna/domain/rejections.ts.
drop function if exists public.sauna_reserve(text, uuid, timestamptz, text, integer, text, text, text, text, boolean);
create or replace function public.sauna_reserve(
  p_site text,
  p_room uuid,
  p_starts_at timestamptz,
  p_turn_type uuid,
  p_kind text,
  p_seats integer,
  p_name text,
  p_whatsapp text,
  p_code text,
  p_pack_token text,
  p_terms_accepted boolean
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_tz constant text := 'America/Argentina/Buenos_Aires';
  v_local timestamp := p_starts_at at time zone v_tz;
  v_start_minute integer := (extract(hour from v_local) * 60 + extract(minute from v_local))::integer;
  v_code_text text := nullif(btrim(coalesce(p_code, '')), '');
  v_name text := btrim(coalesce(p_name, ''));
  v_settings public.sauna_settings;
  v_room public.sauna_rooms;
  v_type public.sauna_turn_types;
  v_slot public.sauna_slots;
  v_code public.discount_codes;
  v_pack public.sauna_pack_purchases;
  v_booking public.sauna_bookings;
  v_ends timestamptz;
  v_deposit_percent integer;
  v_mode text;
  v_policy jsonb;
  v_terms_version text;
  v_terms_at timestamptz := now();
  v_customer uuid;
  v_seats integer;
  v_taken bigint;
  v_uses bigint;
  v_price bigint;
  v_discount bigint := 0;
  v_deposit bigint := 0;
  v_status text;
  v_expires timestamptz;
begin
  select * into v_settings from public.sauna_settings where site_id = p_site;
  if not found then return public.sauna_reject('not_configured'); end if;
  if p_kind is null or p_kind not in ('shared', 'private') or p_room is null or p_starts_at is null or p_turn_type is null then
    return public.sauna_reject('invalid_request');
  end if;

  if p_pack_token is not null then
    select * into v_pack from public.sauna_pack_purchases where site_id = p_site and token = p_pack_token for update;
    if not found then return public.sauna_reject('pack_not_found'); end if;
    if v_pack.status <> 'active' then return public.sauna_reject('pack_not_active'); end if;
    if v_code_text is not null then return public.sauna_reject('pack_with_code'); end if;
    if p_kind <> 'shared' or p_seats is distinct from 1 then return public.sauna_reject('pack_shared_only'); end if;
    if p_starts_at >= v_pack.valid_until then return public.sauna_reject('pack_expired'); end if;
    -- A session is spent unless it was given back: a no-show spends it, and so does a cancellation that kept it.
    if (select count(*) from public.sauna_bookings b
         where b.site_id = p_site and b.pack_purchase_id = v_pack.id and not b.pack_session_returned) >= v_pack.sessions then
      return public.sauna_reject('pack_no_sessions');
    end if;
    if (select count(*) from public.sauna_bookings b
          join public.sauna_slots s on s.site_id = b.site_id and s.id = b.slot_id
         where b.site_id = p_site and b.pack_purchase_id = v_pack.id and b.status not in ('cancelled', 'expired')
           and date_trunc('week', s.starts_at at time zone v_tz) = date_trunc('week', v_local)) >= v_pack.max_per_week then
      return public.sauna_reject('pack_week_limit');
    end if;
    v_customer := v_pack.customer_id;
    v_policy := v_pack.policy_snapshot;
    v_terms_version := v_pack.terms_version;
    v_terms_at := v_pack.terms_accepted_at;
  else
    if p_terms_accepted is not true then return public.sauna_reject('terms_not_accepted'); end if;
    if char_length(v_name) not between 1 and 80 or p_whatsapp is null or p_whatsapp !~ '^[0-9]{8,15}$' then
      return public.sauna_reject('invalid_customer');
    end if;
    select jsonb_build_object('name', c.name, 'rules', c.rules) into v_policy
      from public.cancellation_policies c
     where c.site_id = p_site and c.is_default and c.active;
    if v_policy is null then return public.sauna_reject('no_policy'); end if;
    v_terms_version := v_settings.terms_version;
    select c.id into v_customer from public.customers c where c.site_id = p_site and c.whatsapp = p_whatsapp;
  end if;

  if p_starts_at < now() + make_interval(mins => v_settings.min_lead_minutes) then return public.sauna_reject('too_soon'); end if;
  if p_starts_at > now() + make_interval(hours => v_settings.max_advance_days * 24) then return public.sauna_reject('too_far'); end if;

  -- Turns of different types overlap, so the lock that serializes who gets a seat is the room's.
  select * into v_room from public.sauna_rooms r where r.site_id = p_site and r.id = p_room and r.active for update;
  if not found then return public.sauna_reject('no_slot'); end if;

  -- The turn has to be one the week offers right now: that type, in a band of that day where it fits whole, at one of its starts.
  select * into v_type from public.sauna_turn_types t where t.site_id = p_site and t.id = p_turn_type and t.active;
  if not found then return public.sauna_reject('no_slot'); end if;
  if not exists (
    select 1 from public.sauna_time_bands b
      join public.sauna_band_types bt on bt.site_id = b.site_id and bt.band_id = b.id
     where b.site_id = p_site and b.room_id = p_room and bt.turn_type_id = p_turn_type
       and b.weekday = extract(dow from v_local)::smallint
       and extract(second from v_local) = 0
       and v_start_minute >= (extract(hour from b.start_time) * 60 + extract(minute from b.start_time))::integer
       and v_start_minute + v_type.duration_minutes <= (extract(hour from b.end_time) * 60 + extract(minute from b.end_time))::integer
       and (v_start_minute - (extract(hour from b.start_time) * 60 + extract(minute from b.start_time))::integer) % v_settings.start_step_minutes = 0
  ) then
    return public.sauna_reject('no_slot');
  end if;

  v_ends := p_starts_at + make_interval(mins => v_type.duration_minutes);
  if public.sauna_is_closed(p_site, p_room, p_starts_at, v_ends) then return public.sauna_reject('closed'); end if;
  if (p_kind = 'shared' and v_type.price_cents is null) or (p_kind = 'private' and v_type.private_price_cents is null) then
    return public.sauna_reject('kind_not_offered');
  end if;

  v_taken := public.sauna_peak_seats(p_site, p_room, p_starts_at, v_ends);
  if p_kind = 'private' then
    if v_taken > 0 then return public.sauna_reject('not_empty'); end if;
    v_seats := v_room.capacity; -- taking every seat is what keeps shared bookings out of this time
    v_price := v_type.private_price_cents;
  else
    if p_seats is null or p_seats < 1 then return public.sauna_reject('invalid_seats'); end if;
    if v_taken + p_seats > v_room.capacity then return public.sauna_reject('full'); end if;
    v_seats := p_seats;
    v_price := v_type.price_cents * p_seats;
  end if;

  v_deposit_percent := coalesce(v_type.deposit_percent, v_settings.deposit_percent);
  if v_pack.id is not null then
    v_price := 0; -- a session was paid with the pack: no charge and no deposit
  else
    if v_code_text is not null then
      select * into v_code from public.discount_codes c
       where c.site_id = p_site and lower(c.code) = lower(v_code_text) for update;
      if not found then return public.sauna_reject('code_not_found'); end if;
      if not v_code.active then return public.sauna_reject('code_inactive'); end if;
      if v_code.valid_from is not null and now() < v_code.valid_from then return public.sauna_reject('code_not_started'); end if;
      if v_code.valid_until is not null and now() > v_code.valid_until then return public.sauna_reject('code_expired'); end if;
      if v_code.room_id is not null and v_code.room_id <> p_room then return public.sauna_reject('code_wrong_slot'); end if;
      if v_code.turn_type_id is not null and v_code.turn_type_id <> p_turn_type then return public.sauna_reject('code_wrong_slot'); end if;
      if v_code.max_uses is not null then
        select count(*) into v_uses from public.sauna_bookings b
         where b.site_id = p_site and b.code_id = v_code.id and public.sauna_is_current(b.status, b.expires_at);
        if v_uses >= v_code.max_uses then return public.sauna_reject('code_exhausted'); end if;
      end if;
      if v_code.max_uses_per_customer is not null and v_customer is not null then
        select count(*) into v_uses from public.sauna_bookings b
         where b.site_id = p_site and b.code_id = v_code.id and b.customer_id = v_customer and public.sauna_is_current(b.status, b.expires_at);
        if v_uses >= v_code.max_uses_per_customer then return public.sauna_reject('code_customer_limit'); end if;
      end if;
      v_discount := case v_code.type
        when 'percent' then public.sauna_percent_of(v_price, v_code.value::integer)
        when 'fixed' then least(v_code.value, v_price)
        when 'free' then v_price
        else 0
      end;
    end if;
    -- The deposit comes from the discounted price. "no_deposit" keeps the price and charges nothing now.
    if v_code.type is distinct from 'no_deposit' then
      v_deposit := public.sauna_percent_of(v_price - v_discount, v_deposit_percent);
    end if;
  end if;

  -- The row of this turn, created on first use. The booking keeps its own copy of the amounts, so the prices here are only a record.
  v_mode := case when v_type.price_cents is null then 'private' when v_type.private_price_cents is null then 'shared' else 'either' end;
  insert into public.sauna_slots (site_id, room_id, turn_type_id, starts_at, ends_at, mode, capacity, price_cents, private_price_cents, deposit_percent)
  values (p_site, p_room, p_turn_type, p_starts_at, v_ends, v_mode, v_room.capacity, v_type.price_cents, v_type.private_price_cents, v_deposit_percent)
  on conflict (site_id, room_id, starts_at, turn_type_id) do nothing;
  select * into v_slot from public.sauna_slots s where s.site_id = p_site and s.room_id = p_room and s.starts_at = p_starts_at and s.turn_type_id = p_turn_type;

  -- Only now, so a refused request leaves no personal data behind. An existing person keeps their name: the number is not verified, so someone
  -- else's request must not rename them.
  if v_customer is null then
    insert into public.customers (site_id, name, whatsapp) values (p_site, v_name, p_whatsapp)
    on conflict (site_id, whatsapp) do nothing
    returning id into v_customer;
    if v_customer is null then
      select c.id into v_customer from public.customers c where c.site_id = p_site and c.whatsapp = p_whatsapp;
    end if;
  end if;

  if v_deposit = 0 then
    v_status := 'confirmed';
  else
    v_status := 'held';
    v_expires := least(now() + make_interval(mins => v_settings.mp_hold_minutes), p_starts_at);
  end if;

  insert into public.sauna_bookings (site_id, slot_id, customer_id, seats, kind, status, price_cents, discount_cents, deposit_cents,
                                     code_id, pack_purchase_id, policy_snapshot, terms_version, terms_accepted_at, expires_at)
  values (p_site, v_slot.id, v_customer, v_seats, p_kind, v_status, v_price, v_discount, v_deposit,
          v_code.id, v_pack.id, v_policy, v_terms_version, v_terms_at, v_expires)
  returning * into v_booking;

  insert into public.booking_events (site_id, booking_id, from_status, to_status, actor)
  values (p_site, v_booking.id, null, v_status, 'sitio');

  return jsonb_build_object('ok', true, 'booking', to_jsonb(v_booking));
end $$;

-- Records a payment of the deposit and applies it, in the order of settlePayment (modules/sauna/domain/payments.ts). The money is written first
-- because it did arrive; the same provider_ref again changes nothing. Returns { ok: true, outcome, booking } or { ok: false, reason }.
create or replace function public.sauna_confirm_payment(
  p_site text,
  p_booking uuid,
  p_provider_ref text,
  p_amount_cents bigint,
  p_method text,
  p_actor text,
  p_raw jsonb default null
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_slot public.sauna_slots;
  v_room public.sauna_rooms;
  v_booking public.sauna_bookings;
  v_paid uuid;
  v_lapsed boolean;
  v_outcome text;
  v_to text;
begin
  if p_provider_ref is null or p_provider_ref = '' or p_amount_cents is null or p_amount_cents < 1
     or p_method is null or p_method not in ('mercadopago', 'transfer', 'cash') or p_actor is null or p_actor = '' then
    return public.sauna_reject('invalid_request');
  end if;

  -- The room is locked before the booking, as in sauna_reserve: a late payment competes for its seat with new bookings.
  select s.* into v_slot from public.sauna_bookings b join public.sauna_slots s on s.site_id = b.site_id and s.id = b.slot_id where b.site_id = p_site and b.id = p_booking;
  if not found then return public.sauna_reject('not_found'); end if;
  select * into v_room from public.sauna_rooms r where r.site_id = p_site and r.id = v_slot.room_id for update;
  select * into v_booking from public.sauna_bookings b where b.site_id = p_site and b.id = p_booking for update;

  insert into public.payments (site_id, booking_id, method, kind, amount_cents, provider_ref, actor, raw)
  values (p_site, p_booking, p_method, 'deposit', p_amount_cents, p_provider_ref, p_actor, p_raw)
  on conflict (site_id, provider_ref) do nothing
  returning id into v_paid;
  if v_paid is null then
    return jsonb_build_object('ok', true, 'outcome', 'duplicate', 'booking', to_jsonb(v_booking));
  end if;

  if v_booking.status not in ('held', 'pending_transfer', 'expired') then
    v_outcome := 'unapplied';
  elsif p_amount_cents <> v_booking.deposit_cents then
    v_outcome := 'amount_mismatch';
  else
    v_lapsed := v_booking.status = 'expired' or v_booking.expires_at <= now();
    if not v_lapsed then
      v_outcome := 'confirmed';
    elsif v_slot.starts_at > now()
      and not public.sauna_is_closed(p_site, v_slot.room_id, v_slot.starts_at, v_slot.ends_at)
      and public.sauna_peak_seats(p_site, v_slot.room_id, v_slot.starts_at, v_slot.ends_at) + v_booking.seats <= v_room.capacity then
      v_outcome := 'late_confirmed'; -- keeps the stored price even if its code has run out since
    else
      v_outcome := 'no_seat';
    end if;
  end if;

  v_to := case
    when v_outcome in ('confirmed', 'late_confirmed') then 'confirmed'
    when v_outcome = 'no_seat' then 'expired'
    else v_booking.status
  end;
  if v_to <> v_booking.status then
    insert into public.booking_events (site_id, booking_id, from_status, to_status, actor, note)
    values (p_site, p_booking, v_booking.status, v_to, p_actor, v_outcome);
  end if;

  update public.sauna_bookings
     set status = v_to,
         needs_refund = needs_refund or v_outcome in ('no_seat', 'amount_mismatch', 'unapplied')
   where site_id = p_site and id = p_booking
  returning * into v_booking;

  return jsonb_build_object('ok', true, 'outcome', v_outcome, 'booking', to_jsonb(v_booking));
end $$;

-- Every turn the week offers in a date range (Buenos Aires days, at most 93): one row per start and type. Read-only and without locks: what it says is a preview, and
-- sauna_reserve decides again.
drop function if exists public.sauna_availability(text, date, date);
create or replace function public.sauna_availability(p_site text, p_from date, p_to date)
returns table (
  room_id uuid,
  turn_type_id uuid,
  type_name text,
  starts_at timestamptz,
  ends_at timestamptz,
  capacity integer,
  free_seats integer,
  price_cents bigint,
  private_price_cents bigint,
  deposit_percent integer,
  closed boolean,
  bookable boolean
)
language sql
stable
security invoker
set search_path = ''
as $$
  with config as (
    select st.deposit_percent, st.min_lead_minutes, st.max_advance_days, st.start_step_minutes, least(p_to, p_from + 92) as last_day
      from public.sauna_settings st where st.site_id = p_site
  ),
  turns as (
    select r.id as room_id, r.capacity, t.id as turn_type_id, t.name as type_name, t.price_cents, t.private_price_cents,
           coalesce(t.deposit_percent, c.deposit_percent) as deposit_percent, t.duration_minutes,
           (series.moment at time zone 'America/Argentina/Buenos_Aires') as starts_at
      from config c
      cross join lateral generate_series(p_from::timestamp, c.last_day::timestamp, interval '1 day') as dates(day)
      join public.sauna_time_bands b on b.site_id = p_site and b.weekday = extract(dow from dates.day)::smallint
      join public.sauna_rooms r on r.site_id = b.site_id and r.id = b.room_id and r.active
      join public.sauna_band_types bt on bt.site_id = b.site_id and bt.band_id = b.id
      join public.sauna_turn_types t on t.site_id = bt.site_id and t.id = bt.turn_type_id and t.active
      cross join lateral generate_series(
        dates.day::date + b.start_time,
        dates.day::date + b.end_time - make_interval(mins => t.duration_minutes),
        make_interval(mins => c.start_step_minutes)
      ) as series(moment)
  ),
  counted as (
    select u.*, u.starts_at + make_interval(mins => u.duration_minutes) as ends_at,
           greatest(u.capacity - public.sauna_peak_seats(p_site, u.room_id, u.starts_at, u.starts_at + make_interval(mins => u.duration_minutes)), 0)::integer as free_seats,
           public.sauna_is_closed(p_site, u.room_id, u.starts_at, u.starts_at + make_interval(mins => u.duration_minutes)) as closed
      from turns u
  )
  select n.room_id, n.turn_type_id, n.type_name, n.starts_at, n.ends_at, n.capacity, n.free_seats,
         n.price_cents, n.private_price_cents, n.deposit_percent, n.closed,
         not n.closed and n.free_seats > 0
           and n.starts_at >= now() + make_interval(mins => c.min_lead_minutes)
           and n.starts_at <= now() + make_interval(hours => c.max_advance_days * 24) as bookable
    from counted n, config c
   order by n.starts_at, n.duration_minutes;
$$;

revoke execute on function public.sauna_peak_seats(text, uuid, timestamptz, timestamptz) from public, anon, authenticated;
revoke execute on function public.sauna_save_week(text, integer, integer, integer, jsonb) from public, anon, authenticated;
revoke execute on function public.sauna_reserve(text, uuid, timestamptz, uuid, text, integer, text, text, text, text, boolean) from public, anon, authenticated;
revoke execute on function public.sauna_confirm_payment(text, uuid, text, bigint, text, text, jsonb) from public, anon, authenticated;
revoke execute on function public.sauna_availability(text, date, date) from public, anon, authenticated;
grant execute on function public.sauna_peak_seats(text, uuid, timestamptz, timestamptz) to service_role;
grant execute on function public.sauna_save_week(text, integer, integer, integer, jsonb) to service_role;
grant execute on function public.sauna_reserve(text, uuid, timestamptz, uuid, text, integer, text, text, text, text, boolean) to service_role;
grant execute on function public.sauna_confirm_payment(text, uuid, text, bigint, text, text, jsonb) to service_role;
grant execute on function public.sauna_availability(text, date, date) to service_role;


-- The first Buenos Aires day the public site takes bookings (docs/SAUNA.md §1). Null: from today. The panel's manual bookings ignore it.
-- Before the functions below, because sauna_availability_core is plain SQL and checks its columns when it is created.
alter table public.sauna_settings add column if not exists opens_on date;

-- S2d: manual booking. No customer acceptance is inferred from an operator's action.
alter table public.sauna_bookings add column if not exists origin text not null default 'public';
alter table public.sauna_bookings add column if not exists manual_request_id uuid;
alter table public.sauna_bookings alter column terms_accepted_at drop not null;
do $$ begin
  if not exists (select 1 from pg_constraint where conrelid = 'public.sauna_bookings'::regclass and conname = 'sauna_bookings_origin_terms') then
    alter table public.sauna_bookings add constraint sauna_bookings_origin_terms check (
      (origin = 'public' and terms_accepted_at is not null and manual_request_id is null)
      or (origin = 'panel' and terms_accepted_at is null and manual_request_id is not null)
    ) not valid;
  end if;
end $$;
create unique index if not exists sauna_bookings_manual_request on public.sauna_bookings (site_id, manual_request_id) where manual_request_id is not null;

-- Shared rules. Only the server's two wrappers decide whether the caller is public or panel.
create or replace function public.sauna_reserve_core(
  p_site text,
  p_room uuid,
  p_starts_at timestamptz,
  p_turn_type uuid,
  p_kind text,
  p_seats integer,
  p_name text,
  p_whatsapp text,
  p_code text,
  p_pack_token text,
  p_terms_accepted boolean,
  p_manual boolean,
  p_request_id uuid,
  p_expected_price bigint
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_tz constant text := 'America/Argentina/Buenos_Aires';
  v_local timestamp := p_starts_at at time zone v_tz;
  v_start_minute integer := (extract(hour from v_local) * 60 + extract(minute from v_local))::integer;
  v_code_text text := nullif(btrim(coalesce(p_code, '')), '');
  v_name text := btrim(coalesce(p_name, ''));
  v_settings public.sauna_settings;
  v_room public.sauna_rooms;
  v_type public.sauna_turn_types;
  v_slot public.sauna_slots;
  v_code public.discount_codes;
  v_pack public.sauna_pack_purchases;
  v_booking public.sauna_bookings;
  v_ends timestamptz;
  v_deposit_percent integer;
  v_mode text;
  v_policy jsonb;
  v_terms_version text;
  v_terms_at timestamptz := case when p_manual then null else now() end;
  v_customer uuid;
  v_seats integer;
  v_taken bigint;
  v_uses bigint;
  v_price bigint;
  v_discount bigint := 0;
  v_deposit bigint := 0;
  v_status text;
  v_expires timestamptz;
begin
  if p_manual is null or (p_manual and (p_request_id is null or p_expected_price is null or p_expected_price < 0
    or p_pack_token is not null or v_code_text is not null or p_seats is distinct from 1 or p_terms_accepted is distinct from false)) then
    return public.sauna_reject('invalid_request');
  end if;
  select * into v_settings from public.sauna_settings where site_id = p_site for share;
  if not found then return public.sauna_reject('not_configured'); end if;
  if p_kind is null or p_kind not in ('shared', 'private') or p_room is null or p_starts_at is null or p_turn_type is null then
    return public.sauna_reject('invalid_request');
  end if;

  if p_pack_token is not null then
    select * into v_pack from public.sauna_pack_purchases where site_id = p_site and token = p_pack_token for update;
    if not found then return public.sauna_reject('pack_not_found'); end if;
    if v_pack.status <> 'active' then return public.sauna_reject('pack_not_active'); end if;
    if v_code_text is not null then return public.sauna_reject('pack_with_code'); end if;
    if p_kind <> 'shared' or p_seats is distinct from 1 then return public.sauna_reject('pack_shared_only'); end if;
    if p_starts_at >= v_pack.valid_until then return public.sauna_reject('pack_expired'); end if;
    -- A session is spent unless it was given back: a no-show spends it, and so does a cancellation that kept it.
    if (select count(*) from public.sauna_bookings b
         where b.site_id = p_site and b.pack_purchase_id = v_pack.id and not b.pack_session_returned) >= v_pack.sessions then
      return public.sauna_reject('pack_no_sessions');
    end if;
    if (select count(*) from public.sauna_bookings b
          join public.sauna_slots s on s.site_id = b.site_id and s.id = b.slot_id
         where b.site_id = p_site and b.pack_purchase_id = v_pack.id and b.status not in ('cancelled', 'expired')
           and date_trunc('week', s.starts_at at time zone v_tz) = date_trunc('week', v_local)) >= v_pack.max_per_week then
      return public.sauna_reject('pack_week_limit');
    end if;
    v_customer := v_pack.customer_id;
    v_policy := v_pack.policy_snapshot;
    v_terms_version := v_pack.terms_version;
    v_terms_at := v_pack.terms_accepted_at;
  else
    if not p_manual and p_terms_accepted is not true then return public.sauna_reject('terms_not_accepted'); end if;
    if (p_manual and p_whatsapp !~ '^549[0-9]{10}$') or char_length(v_name) not between 1 and 80 or p_whatsapp is null or p_whatsapp !~ '^[0-9]{8,15}$' then
      return public.sauna_reject('invalid_customer');
    end if;
    select jsonb_build_object('name', c.name, 'rules', c.rules) into v_policy
      from public.cancellation_policies c
     where c.site_id = p_site and c.is_default and c.active;
    if v_policy is null then return public.sauna_reject('no_policy'); end if;
    v_terms_version := v_settings.terms_version;
    select c.id into v_customer from public.customers c where c.site_id = p_site and c.whatsapp = p_whatsapp;
  end if;

  if (p_manual and p_starts_at <= now()) or (not p_manual and p_starts_at < now() + make_interval(mins => v_settings.min_lead_minutes)) then return public.sauna_reject('too_soon'); end if;
  if p_starts_at > now() + make_interval(hours => v_settings.max_advance_days * 24) then return public.sauna_reject('too_far'); end if;
  if not p_manual and v_settings.opens_on is not null and v_local::date < v_settings.opens_on then return public.sauna_reject('not_open_yet'); end if;

  -- Turns of different types overlap, so the lock that serializes who gets a seat is the room's.
  select * into v_room from public.sauna_rooms r where r.site_id = p_site and r.id = p_room and r.active for update;
  if not found then return public.sauna_reject('no_slot'); end if;

  -- The turn has to be one the week offers right now: that type, in a band of that day where it fits whole, at one of its starts.
  select * into v_type from public.sauna_turn_types t where t.site_id = p_site and t.id = p_turn_type and t.active for share;
  if not found then return public.sauna_reject('no_slot'); end if;
  if not exists (
    select 1 from public.sauna_time_bands b
      join public.sauna_band_types bt on bt.site_id = b.site_id and bt.band_id = b.id
     where b.site_id = p_site and b.room_id = p_room and bt.turn_type_id = p_turn_type
       and b.weekday = extract(dow from v_local)::smallint
       and extract(second from v_local) = 0
       and v_start_minute >= (extract(hour from b.start_time) * 60 + extract(minute from b.start_time))::integer
       and v_start_minute + v_type.duration_minutes <= (extract(hour from b.end_time) * 60 + extract(minute from b.end_time))::integer
       and (v_start_minute - (extract(hour from b.start_time) * 60 + extract(minute from b.start_time))::integer) % v_settings.start_step_minutes = 0
  ) then
    return public.sauna_reject('no_slot');
  end if;

  v_ends := p_starts_at + make_interval(mins => v_type.duration_minutes);
  if public.sauna_is_closed(p_site, p_room, p_starts_at, v_ends) then return public.sauna_reject('closed'); end if;
  if (p_kind = 'shared' and v_type.price_cents is null) or (p_kind = 'private' and v_type.private_price_cents is null) then
    return public.sauna_reject('kind_not_offered');
  end if;

  v_taken := public.sauna_peak_seats(p_site, p_room, p_starts_at, v_ends);
  if p_kind = 'private' then
    if v_taken > 0 then return public.sauna_reject('not_empty'); end if;
    v_seats := v_room.capacity; -- taking every seat is what keeps shared bookings out of this time
    v_price := v_type.private_price_cents;
  else
    if p_seats is null or p_seats < 1 then return public.sauna_reject('invalid_seats'); end if;
    if v_taken + p_seats > v_room.capacity then return public.sauna_reject('full'); end if;
    v_seats := p_seats;
    v_price := v_type.price_cents * p_seats;
  end if;

  v_deposit_percent := coalesce(v_type.deposit_percent, v_settings.deposit_percent);
  if v_pack.id is not null then
    v_price := 0; -- a session was paid with the pack: no charge and no deposit
  else
    if v_code_text is not null then
      select * into v_code from public.discount_codes c
       where c.site_id = p_site and lower(c.code) = lower(v_code_text) for update;
      if not found then return public.sauna_reject('code_not_found'); end if;
      if not v_code.active then return public.sauna_reject('code_inactive'); end if;
      if v_code.valid_from is not null and now() < v_code.valid_from then return public.sauna_reject('code_not_started'); end if;
      if v_code.valid_until is not null and now() > v_code.valid_until then return public.sauna_reject('code_expired'); end if;
      if v_code.room_id is not null and v_code.room_id <> p_room then return public.sauna_reject('code_wrong_slot'); end if;
      if v_code.turn_type_id is not null and v_code.turn_type_id <> p_turn_type then return public.sauna_reject('code_wrong_slot'); end if;
      -- A plan that used the code is one use however many of its turns carry it (sauna_reserve_plan).
      if v_code.max_uses is not null then
        select count(distinct coalesce(b.plan_purchase_id, b.id)) into v_uses from public.sauna_bookings b
         where b.site_id = p_site and b.code_id = v_code.id and public.sauna_is_current(b.status, b.expires_at);
        if v_uses >= v_code.max_uses then return public.sauna_reject('code_exhausted'); end if;
      end if;
      if v_code.max_uses_per_customer is not null and v_customer is not null then
        select count(distinct coalesce(b.plan_purchase_id, b.id)) into v_uses from public.sauna_bookings b
         where b.site_id = p_site and b.code_id = v_code.id and b.customer_id = v_customer and public.sauna_is_current(b.status, b.expires_at);
        if v_uses >= v_code.max_uses_per_customer then return public.sauna_reject('code_customer_limit'); end if;
      end if;
      v_discount := case v_code.type
        when 'percent' then public.sauna_percent_of(v_price, v_code.value::integer)
        when 'fixed' then least(v_code.value, v_price)
        when 'free' then v_price
        else 0
      end;
    end if;
    -- The deposit comes from the discounted price. "no_deposit" keeps the price and charges nothing now.
    if not p_manual and v_code.type is distinct from 'no_deposit' then
      v_deposit := public.sauna_percent_of(v_price - v_discount, v_deposit_percent);
    end if;
  end if;

  if p_manual and p_starts_at <= clock_timestamp() then return public.sauna_reject('too_soon'); end if;
  if p_manual and v_price is distinct from p_expected_price then return public.sauna_reject('invalid_request'); end if;

  -- The row of this turn, created on first use. The booking keeps its own copy of the amounts, so the prices here are only a record.
  v_mode := case when v_type.price_cents is null then 'private' when v_type.private_price_cents is null then 'shared' else 'either' end;
  insert into public.sauna_slots (site_id, room_id, turn_type_id, starts_at, ends_at, mode, capacity, price_cents, private_price_cents, deposit_percent)
  values (p_site, p_room, p_turn_type, p_starts_at, v_ends, v_mode, v_room.capacity, v_type.price_cents, v_type.private_price_cents, v_deposit_percent)
  on conflict (site_id, room_id, starts_at, turn_type_id) do nothing;
  select * into v_slot from public.sauna_slots s where s.site_id = p_site and s.room_id = p_room and s.starts_at = p_starts_at and s.turn_type_id = p_turn_type;

  -- Only now, so a refused request leaves no personal data behind. An existing person keeps their name: the number is not verified, so someone
  -- else's request must not rename them.
  if v_customer is null then
    insert into public.customers (site_id, name, whatsapp) values (p_site, v_name, p_whatsapp)
    on conflict (site_id, whatsapp) do nothing
    returning id into v_customer;
    if v_customer is null then
      select c.id into v_customer from public.customers c where c.site_id = p_site and c.whatsapp = p_whatsapp;
    end if;
  end if;

  if v_deposit = 0 then
    v_status := 'confirmed';
  else
    v_status := 'held';
    v_expires := least(now() + make_interval(mins => v_settings.mp_hold_minutes), p_starts_at);
  end if;

  insert into public.sauna_bookings (site_id, slot_id, customer_id, seats, kind, status, price_cents, discount_cents, deposit_cents,
                                     code_id, pack_purchase_id, policy_snapshot, terms_version, terms_accepted_at, expires_at, origin, manual_request_id)
  values (p_site, v_slot.id, v_customer, v_seats, p_kind, v_status, v_price, v_discount, v_deposit,
          v_code.id, v_pack.id, v_policy, v_terms_version, v_terms_at, v_expires, case when p_manual then 'panel' else 'public' end, case when p_manual then p_request_id end)
  returning * into v_booking;

  insert into public.booking_events (site_id, booking_id, from_status, to_status, actor, note)
  values (p_site, v_booking.id, null, v_status, case when p_manual then 'panel' else 'sitio' end,
          case when p_manual then 'Manual booking; customer terms acceptance pending' else '' end);

  return jsonb_build_object('ok', true, 'booking', to_jsonb(v_booking));
end $$;

create or replace function public.sauna_reserve(
  p_site text,
  p_room uuid,
  p_starts_at timestamptz,
  p_turn_type uuid,
  p_kind text,
  p_seats integer,
  p_name text,
  p_whatsapp text,
  p_code text,
  p_pack_token text,
  p_terms_accepted boolean
)
returns jsonb
language sql
security invoker
set search_path = ''
as $$
  select public.sauna_reserve_core(p_site, p_room, p_starts_at, p_turn_type, p_kind, p_seats, p_name, p_whatsapp, p_code, p_pack_token, p_terms_accepted, false, null, null);
$$;

-- A transaction-scoped request lock serializes retries, even if a changed payload names another room.
-- It precedes the room lock and is never taken by the public reservation flow.
create or replace function public.sauna_reserve_manual(
  p_site text, p_room uuid, p_starts_at timestamptz, p_turn_type uuid, p_kind text,
  p_name text, p_whatsapp text, p_request_id uuid, p_expected_price bigint
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_booking public.sauna_bookings;
begin
  if p_site is null or p_request_id is null or p_expected_price is null or p_expected_price < 0 then
    return public.sauna_reject('invalid_request');
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_site || ':' || p_request_id::text, 0));
  select * into v_booking from public.sauna_bookings b where b.site_id = p_site and b.manual_request_id = p_request_id;
  if found then
    if v_booking.origin = 'panel' and v_booking.status = 'confirmed' and v_booking.kind = p_kind and v_booking.price_cents = p_expected_price
      and exists (select 1 from public.sauna_slots s where s.site_id = p_site and s.id = v_booking.slot_id
                    and s.room_id = p_room and s.starts_at = p_starts_at and s.turn_type_id = p_turn_type)
      and exists (select 1 from public.customers c where c.site_id = p_site and c.id = v_booking.customer_id and c.whatsapp = p_whatsapp) then
      return jsonb_build_object('ok', true, 'booking', to_jsonb(v_booking));
    end if;
    return public.sauna_reject('invalid_request');
  end if;
  return public.sauna_reserve_core(p_site, p_room, p_starts_at, p_turn_type, p_kind, 1, p_name, p_whatsapp, null, null, false, true, p_request_id, p_expected_price);
end $$;

create or replace function public.sauna_availability_core(p_site text, p_from date, p_to date, p_manual boolean)
returns table (
  room_id uuid,
  turn_type_id uuid,
  type_name text,
  starts_at timestamptz,
  ends_at timestamptz,
  capacity integer,
  free_seats integer,
  price_cents bigint,
  private_price_cents bigint,
  deposit_percent integer,
  closed boolean,
  bookable boolean
)
language sql
stable
security invoker
set search_path = ''
as $$
  with config as (
    select st.deposit_percent, st.min_lead_minutes, st.max_advance_days, st.start_step_minutes, st.opens_on, least(p_to, p_from + 92) as last_day
      from public.sauna_settings st where st.site_id = p_site
  ),
  turns as (
    select r.id as room_id, r.capacity, t.id as turn_type_id, t.name as type_name, t.price_cents, t.private_price_cents,
           coalesce(t.deposit_percent, c.deposit_percent) as deposit_percent, t.duration_minutes,
           (series.moment at time zone 'America/Argentina/Buenos_Aires') as starts_at
      from config c
      cross join lateral generate_series(p_from::timestamp, c.last_day::timestamp, interval '1 day') as dates(day)
      join public.sauna_time_bands b on b.site_id = p_site and b.weekday = extract(dow from dates.day)::smallint
      join public.sauna_rooms r on r.site_id = b.site_id and r.id = b.room_id and r.active
      join public.sauna_band_types bt on bt.site_id = b.site_id and bt.band_id = b.id
      join public.sauna_turn_types t on t.site_id = bt.site_id and t.id = bt.turn_type_id and t.active
      cross join lateral generate_series(
        dates.day::date + b.start_time,
        dates.day::date + b.end_time - make_interval(mins => t.duration_minutes),
        make_interval(mins => c.start_step_minutes)
      ) as series(moment)
  ),
  counted as (
    select u.*, u.starts_at + make_interval(mins => u.duration_minutes) as ends_at,
           greatest(u.capacity - public.sauna_peak_seats(p_site, u.room_id, u.starts_at, u.starts_at + make_interval(mins => u.duration_minutes)), 0)::integer as free_seats,
           public.sauna_is_closed(p_site, u.room_id, u.starts_at, u.starts_at + make_interval(mins => u.duration_minutes)) as closed
      from turns u
  )
  select n.room_id, n.turn_type_id, n.type_name, n.starts_at, n.ends_at, n.capacity, n.free_seats,
         n.price_cents, n.private_price_cents, n.deposit_percent, n.closed,
         not n.closed and n.free_seats > 0
           and ((p_manual and n.starts_at > now()) or (not p_manual and n.starts_at >= now() + make_interval(mins => c.min_lead_minutes)))
           and n.starts_at <= now() + make_interval(hours => c.max_advance_days * 24)
           and (p_manual or c.opens_on is null or (n.starts_at at time zone 'America/Argentina/Buenos_Aires')::date >= c.opens_on) as bookable
    from counted n, config c
   order by n.starts_at, n.duration_minutes;
$$;

create or replace function public.sauna_availability(p_site text, p_from date, p_to date)
returns table (
  room_id uuid,
  turn_type_id uuid,
  type_name text,
  starts_at timestamptz,
  ends_at timestamptz,
  capacity integer,
  free_seats integer,
  price_cents bigint,
  private_price_cents bigint,
  deposit_percent integer,
  closed boolean,
  bookable boolean
)
language sql
stable
security invoker
set search_path = ''
as $$
  select * from public.sauna_availability_core(p_site, p_from, p_to, false);
$$;

create or replace function public.sauna_manual_availability(p_site text, p_from date, p_to date)
returns table (
  room_id uuid,
  turn_type_id uuid,
  type_name text,
  starts_at timestamptz,
  ends_at timestamptz,
  capacity integer,
  free_seats integer,
  price_cents bigint,
  private_price_cents bigint,
  deposit_percent integer,
  closed boolean,
  bookable boolean
)
language sql
stable
security invoker
set search_path = ''
as $$
  select * from public.sauna_availability_core(p_site, p_from, p_to, true);
$$;

revoke execute on function public.sauna_reserve_core(text, uuid, timestamptz, uuid, text, integer, text, text, text, text, boolean, boolean, uuid, bigint) from public, anon, authenticated;
revoke execute on function public.sauna_reserve_manual(text, uuid, timestamptz, uuid, text, text, text, uuid, bigint) from public, anon, authenticated;
revoke execute on function public.sauna_availability_core(text, date, date, boolean) from public, anon, authenticated;
revoke execute on function public.sauna_manual_availability(text, date, date) from public, anon, authenticated;
grant execute on function public.sauna_reserve_core(text, uuid, timestamptz, uuid, text, integer, text, text, text, text, boolean, boolean, uuid, bigint) to service_role;
grant execute on function public.sauna_reserve_manual(text, uuid, timestamptz, uuid, text, text, text, uuid, bigint) to service_role;
grant execute on function public.sauna_availability_core(text, date, date, boolean) to service_role;
grant execute on function public.sauna_manual_availability(text, date, date) to service_role;

-- Sauna, phase S3: payments (docs/SAUNA.md §6). The account the transfers go to, filled in from the panel. Transfer is offered only when an alias or a
-- CBU/CVU and the holder are there. Mercado Pago needs nothing here: its credentials are server secrets per site (docs/ARCHITECTURE.md §9).
alter table public.sauna_settings add column if not exists transfer_alias text check (transfer_alias ~ '^[A-Za-z0-9.-]{6,20}$');
alter table public.sauna_settings add column if not exists transfer_cbu text check (transfer_cbu ~ '^[0-9]{22}$');
alter table public.sauna_settings add column if not exists transfer_holder text check (char_length(transfer_holder) between 1 and 80);

-- The person chose to pay by transfer: a current hold becomes pending_transfer and keeps its seat for transfer_hold_hours, never past the start of the turn
-- and never less than it already had. The room is locked first, as in sauna_reserve and sauna_confirm_payment: a hold about to lapse competes for its
-- seat with new bookings, so it is extended only while it still holds it. Repeating the request on a pending transfer changes nothing.
create or replace function public.sauna_choose_transfer(p_site text, p_booking uuid, p_actor text)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_settings public.sauna_settings;
  v_slot public.sauna_slots;
  v_booking public.sauna_bookings;
  v_expires timestamptz;
begin
  if p_actor is null or p_actor = '' then return public.sauna_reject('invalid_request'); end if;
  select * into v_settings from public.sauna_settings s where s.site_id = p_site;
  if not found or v_settings.transfer_holder is null or (v_settings.transfer_alias is null and v_settings.transfer_cbu is null) then
    return public.sauna_reject('transfer_unavailable');
  end if;

  select s.* into v_slot from public.sauna_bookings b join public.sauna_slots s on s.site_id = b.site_id and s.id = b.slot_id where b.site_id = p_site and b.id = p_booking;
  if not found then return public.sauna_reject('not_found'); end if;
  perform 1 from public.sauna_rooms r where r.site_id = p_site and r.id = v_slot.room_id for update;
  select * into v_booking from public.sauna_bookings b where b.site_id = p_site and b.id = p_booking for update;

  if v_booking.status = 'pending_transfer' and v_booking.expires_at > now() then
    return jsonb_build_object('ok', true, 'booking', to_jsonb(v_booking));
  end if;
  if v_booking.status <> 'held' or v_booking.expires_at <= now() or v_booking.deposit_cents < 1 then
    return public.sauna_reject('invalid_status');
  end if;

  v_expires := greatest(least(now() + make_interval(hours => v_settings.transfer_hold_hours), v_slot.starts_at), v_booking.expires_at);

  insert into public.booking_events (site_id, booking_id, from_status, to_status, actor, note)
  values (p_site, p_booking, v_booking.status, 'pending_transfer', p_actor, '');

  update public.sauna_bookings b
     set status = 'pending_transfer', expires_at = v_expires
   where b.site_id = p_site and b.id = p_booking
  returning * into v_booking;

  return jsonb_build_object('ok', true, 'booking', to_jsonb(v_booking));
end $$;
revoke execute on function public.sauna_choose_transfer(text, uuid, text) from public, anon, authenticated;
grant execute on function public.sauna_choose_transfer(text, uuid, text) to service_role;

-- Sauna, phase S4: codes (docs/SAUNA.md §4). Failed attempts at a code, from the booking form or from a reservation, so nobody can guess codes by trying
-- them one after another. Only a keyed hash of the visitor's address, never the address, and no code text. Rows older than a day are deleted as new ones arrive.
create table if not exists public.sauna_code_attempts (
  id uuid primary key default gen_random_uuid(),
  site_id text not null references public.sites (id),
  origin_hash text not null check (char_length(origin_hash) between 1 and 64),
  created_at timestamptz not null default now()
);
create index if not exists sauna_code_attempts_origin on public.sauna_code_attempts (site_id, origin_hash, created_at);
alter table public.sauna_code_attempts enable row level security;
revoke all on public.sauna_code_attempts from anon, authenticated;

-- Sauna: the Mercado Pago account each site charges into, connected from the panel with OAuth (docs/SAUNA.md §6). One per site: connecting another
-- account replaces it. The tokens are encrypted by the server (AES-256-GCM, modules/sauna/data/mercadopago-account.ts) before they reach this table,
-- so a copy of the database alone does not let anyone charge or read payments.
create table if not exists public.sauna_mercadopago_accounts (
  site_id text primary key references public.sites (id),
  user_id text not null check (user_id ~ '^[0-9]{1,20}$'),
  nickname text not null default '' check (char_length(nickname) <= 120),
  access_token text not null check (char_length(access_token) between 1 and 2000),
  refresh_token text not null check (char_length(refresh_token) between 1 and 2000),
  expires_at timestamptz not null,
  live_mode boolean not null default true,
  connected_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.sauna_mercadopago_accounts enable row level security;
revoke all on public.sauna_mercadopago_accounts from anon, authenticated;

-- Sauna: plans (docs/SAUNA.md §11). They replace the packs of the first design, whose tables stay unused. A plan is a fixed price for a number of turns
-- that the person chooses at once, one per day and all within a window of days. Booking one creates a booking per turn, linked to the purchase; the
-- deposit is the site's percent of the plan's price, split across those bookings, and one payment pays all of it.
create table if not exists public.sauna_plans (
  id uuid primary key default gen_random_uuid(),
  site_id text not null references public.sites (id),
  name text not null check (char_length(name) between 1 and 80),
  description text not null default '' check (char_length(description) <= 300),
  turns integer not null check (turns between 2 and 12),
  price_cents bigint not null check (price_cents >= 100),
  window_days integer not null check (window_days between 1 and 365),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (site_id, id),
  check (price_cents >= turns * 100)
);
alter table public.sauna_plans enable row level security;
revoke all on public.sauna_plans from anon, authenticated;
-- Added on 2026-11-10. The length of every turn of the plan: only turn types that last this long are offered. Null, for the plans saved before, takes
-- any length. And whether a discount code applies to the plan's whole price.
alter table public.sauna_plans add column if not exists duration_minutes integer check (duration_minutes between 5 and 600);
alter table public.sauna_plans add column if not exists allows_codes boolean not null default false;

-- A purchase keeps its own copy of the plan's name, turns and amounts: changing the plan later does not change what someone already booked.
create table if not exists public.sauna_plan_purchases (
  id uuid primary key default gen_random_uuid(),
  site_id text not null references public.sites (id),
  plan_id uuid not null,
  customer_id uuid not null,
  name text not null check (char_length(name) between 1 and 80),
  turns integer not null check (turns >= 2),
  price_cents bigint not null check (price_cents >= 0),
  deposit_cents bigint not null check (deposit_cents >= 0),
  token text not null unique default public.sauna_new_token(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (site_id, id),
  foreign key (site_id, plan_id) references public.sauna_plans (site_id, id),
  foreign key (site_id, customer_id) references public.customers (site_id, id)
);
alter table public.sauna_plan_purchases enable row level security;
revoke all on public.sauna_plan_purchases from anon, authenticated;
-- Added on 2026-11-10: what a code took off the plan's price. price_cents stays the plan's price before it.
alter table public.sauna_plan_purchases add column if not exists discount_cents bigint not null default 0 check (discount_cents >= 0);

drop trigger if exists sauna_plans_updated_at on public.sauna_plans;
create trigger sauna_plans_updated_at before update on public.sauna_plans for each row execute function public.sauna_touch_updated_at();
drop trigger if exists sauna_plan_purchases_updated_at on public.sauna_plan_purchases;
create trigger sauna_plan_purchases_updated_at before update on public.sauna_plan_purchases for each row execute function public.sauna_touch_updated_at();

alter table public.sauna_bookings add column if not exists plan_purchase_id uuid;
do $$ begin
  if not exists (select 1 from pg_constraint where conrelid = 'public.sauna_bookings'::regclass and conname = 'sauna_bookings_plan_purchase') then
    alter table public.sauna_bookings add constraint sauna_bookings_plan_purchase
      foreign key (site_id, plan_purchase_id) references public.sauna_plan_purchases (site_id, id);
  end if;
end $$;
create index if not exists sauna_bookings_plan on public.sauna_bookings (site_id, plan_purchase_id) where plan_purchase_id is not null;

-- Books every turn of a plan or none. Each turn goes through sauna_reserve_core, so each one is checked and locked as a single booking would be; a
-- refusal undoes the turns already taken. p_turns is [{room_id, turn_type_id, starts_at}]. Returns { ok: true, token } or { ok: false, reason }.
-- A code, if the plan takes one, is checked as sauna_reserve_core checks it (on every turn for its room and type, after the room locks, as there) and
-- applies to the plan's whole price: every turn carries it, and the plan counts as one use.
drop function if exists public.sauna_reserve_plan(text, uuid, jsonb, text, text, boolean);
create or replace function public.sauna_reserve_plan(
  p_site text,
  p_plan uuid,
  p_turns jsonb,
  p_name text,
  p_whatsapp text,
  p_terms_accepted boolean,
  p_code text
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_tz constant text := 'America/Argentina/Buenos_Aires';
  v_code_text text := nullif(btrim(coalesce(p_code, '')), '');
  v_settings public.sauna_settings;
  v_plan public.sauna_plans;
  v_purchase public.sauna_plan_purchases;
  v_code public.discount_codes;
  v_turn record;
  v_result jsonb;
  v_ids uuid[] := '{}';
  v_customer uuid;
  v_uses bigint;
  v_discount bigint := 0;
  v_deposit bigint;
  v_index integer;
  v_price_from bigint := 0;
  v_price_to bigint;
  v_discount_from bigint := 0;
  v_discount_to bigint;
  v_deposit_from bigint := 0;
  v_deposit_to bigint;
  v_status text;
  v_first timestamptz;
  v_count integer;
  v_days integer;
  v_span integer;
begin
  if p_turns is null or jsonb_typeof(p_turns) <> 'array' then return public.sauna_reject('invalid_request'); end if;
  select * into v_settings from public.sauna_settings s where s.site_id = p_site;
  if not found then return public.sauna_reject('not_configured'); end if;
  select * into v_plan from public.sauna_plans p where p.site_id = p_site and p.id = p_plan and p.active;
  if not found then return public.sauna_reject('plan_not_found'); end if;
  if jsonb_array_length(p_turns) <> v_plan.turns then return public.sauna_reject('plan_turn_count'); end if;
  if v_code_text is not null and not v_plan.allows_codes then return public.sauna_reject('plan_no_code'); end if;

  -- One turn per day and all within the window, in Buenos Aires days.
  select count(*), count(distinct (t.starts_at at time zone v_tz)::date),
         max((t.starts_at at time zone v_tz)::date) - min((t.starts_at at time zone v_tz)::date), min(t.starts_at)
    into v_count, v_days, v_span, v_first
    from jsonb_to_recordset(p_turns) as t(room_id uuid, turn_type_id uuid, starts_at timestamptz);
  if v_days <> v_count then return public.sauna_reject('plan_same_day'); end if;
  if v_span >= v_plan.window_days then return public.sauna_reject('plan_window'); end if;
  -- Every turn of the plan's length. A type that does not exist is left to sauna_reserve_core, which refuses it.
  if v_plan.duration_minutes is not null and exists (
    select 1 from jsonb_to_recordset(p_turns) as t(room_id uuid, turn_type_id uuid, starts_at timestamptz)
      join public.sauna_turn_types y on y.site_id = p_site and y.id = t.turn_type_id
     where y.duration_minutes <> v_plan.duration_minutes
  ) then
    return public.sauna_reject('plan_wrong_duration');
  end if;

  begin
    -- In room order, as every other path takes the room locks.
    for v_turn in select t.* from jsonb_to_recordset(p_turns) as t(room_id uuid, turn_type_id uuid, starts_at timestamptz) order by t.room_id, t.starts_at loop
      v_result := public.sauna_reserve_core(p_site, v_turn.room_id, v_turn.starts_at, v_turn.turn_type_id, 'shared', 1, p_name, p_whatsapp, null, null, p_terms_accepted, false, null, null);
      if not coalesce((v_result ->> 'ok')::boolean, false) then
        raise exception using errcode = 'SP001', message = coalesce(v_result ->> 'reason', 'invalid_request');
      end if;
      v_ids := v_ids || (v_result -> 'booking' ->> 'id')::uuid;
    end loop;
    select b.customer_id into v_customer from public.sauna_bookings b where b.site_id = p_site and b.id = v_ids[1];

    -- The code, under its lock and after the rooms', in the order of sauna_reserve_core. Its uses are counted as there; this plan's bookings do not
    -- carry it yet. A refusal undoes the turns already taken.
    if v_code_text is not null then
      select * into v_code from public.discount_codes c
       where c.site_id = p_site and lower(c.code) = lower(v_code_text) for update;
      if not found then raise exception using errcode = 'SP001', message = 'code_not_found'; end if;
      if not v_code.active then raise exception using errcode = 'SP001', message = 'code_inactive'; end if;
      if v_code.valid_from is not null and now() < v_code.valid_from then raise exception using errcode = 'SP001', message = 'code_not_started'; end if;
      if v_code.valid_until is not null and now() > v_code.valid_until then raise exception using errcode = 'SP001', message = 'code_expired'; end if;
      if exists (select 1 from jsonb_to_recordset(p_turns) as t(room_id uuid, turn_type_id uuid, starts_at timestamptz)
                  where (v_code.room_id is not null and t.room_id <> v_code.room_id) or (v_code.turn_type_id is not null and t.turn_type_id <> v_code.turn_type_id)) then
        raise exception using errcode = 'SP001', message = 'code_wrong_slot';
      end if;
      if v_code.max_uses is not null then
        select count(distinct coalesce(b.plan_purchase_id, b.id)) into v_uses from public.sauna_bookings b
         where b.site_id = p_site and b.code_id = v_code.id and public.sauna_is_current(b.status, b.expires_at);
        if v_uses >= v_code.max_uses then raise exception using errcode = 'SP001', message = 'code_exhausted'; end if;
      end if;
      if v_code.max_uses_per_customer is not null then
        select count(distinct coalesce(b.plan_purchase_id, b.id)) into v_uses from public.sauna_bookings b
         where b.site_id = p_site and b.code_id = v_code.id and b.customer_id = v_customer and public.sauna_is_current(b.status, b.expires_at);
        if v_uses >= v_code.max_uses_per_customer then raise exception using errcode = 'SP001', message = 'code_customer_limit'; end if;
      end if;
      v_discount := case v_code.type
        when 'percent' then public.sauna_percent_of(v_plan.price_cents, v_code.value::integer)
        when 'fixed' then least(v_code.value, v_plan.price_cents)
        when 'free' then v_plan.price_cents
        else 0
      end;
    end if;
  exception when sqlstate 'SP001' then
    return public.sauna_reject(sqlerrm);
  end;

  -- As for a single booking: the deposit comes from the discounted price, and "no_deposit" keeps the price and charges nothing now.
  v_deposit := case when v_code.type = 'no_deposit' then 0 else public.sauna_percent_of(v_plan.price_cents - v_discount, v_settings.deposit_percent) end;
  v_status := case when v_deposit = 0 then 'confirmed' else 'held' end;
  insert into public.sauna_plan_purchases (site_id, plan_id, customer_id, name, turns, price_cents, discount_cents, deposit_cents)
  values (p_site, v_plan.id, v_customer, v_plan.name, v_plan.turns, v_plan.price_cents, v_discount, v_deposit)
  returning * into v_purchase;

  insert into public.booking_events (site_id, booking_id, from_status, to_status, actor, note)
  select p_site, b.id, b.status, v_status, 'sitio', 'plan'
    from public.sauna_bookings b where b.site_id = p_site and b.id = any (v_ids) and b.status <> v_status;

  -- The plan's price, discount and deposit, split across its turns in whole cents, as splitPlan in domain/plans.ts does. The price evenly, the first
  -- turn taking what does not divide; the discount in proportion to each price and the deposit to what each turn costs after it, both by running
  -- totals rounded down (bigint division of amounts that are never negative), so no turn takes a discount above its price or a deposit above what
  -- it costs. Every turn shares one hold, which ends when the earliest turn starts at the latest.
  for v_index in 1 .. array_length(v_ids, 1) loop
    v_price_to := (v_plan.price_cents / v_plan.turns) * v_index + v_plan.price_cents % v_plan.turns;
    v_discount_to := v_discount * v_price_to / v_plan.price_cents;
    v_deposit_to := case when v_plan.price_cents = v_discount then 0
      else v_deposit * (v_price_to - v_discount_to) / (v_plan.price_cents - v_discount) end;
    update public.sauna_bookings b
       set plan_purchase_id = v_purchase.id,
           price_cents = v_price_to - v_price_from,
           discount_cents = v_discount_to - v_discount_from,
           deposit_cents = v_deposit_to - v_deposit_from,
           code_id = v_code.id,
           status = v_status,
           expires_at = case when v_deposit = 0 then null else least(now() + make_interval(mins => v_settings.mp_hold_minutes), v_first) end
     where b.site_id = p_site and b.id = v_ids[v_index];
    v_price_from := v_price_to;
    v_discount_from := v_discount_to;
    v_deposit_from := v_deposit_to;
  end loop;

  return jsonb_build_object('ok', true, 'token', v_purchase.token);
end $$;
revoke execute on function public.sauna_reserve_plan(text, uuid, jsonb, text, text, boolean, text) from public, anon, authenticated;
grant execute on function public.sauna_reserve_plan(text, uuid, jsonb, text, text, boolean, text) to service_role;

-- The person chose to pay a plan by transfer: every turn waits for it, or none does.
create or replace function public.sauna_plan_choose_transfer(p_site text, p_purchase uuid, p_actor text)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_booking record;
  v_result jsonb;
begin
  if not exists (select 1 from public.sauna_bookings b where b.site_id = p_site and b.plan_purchase_id = p_purchase) then
    return public.sauna_reject('not_found');
  end if;
  begin
    for v_booking in select b.id from public.sauna_bookings b join public.sauna_slots s on s.site_id = b.site_id and s.id = b.slot_id
                      where b.site_id = p_site and b.plan_purchase_id = p_purchase order by s.room_id, s.starts_at loop
      v_result := public.sauna_choose_transfer(p_site, v_booking.id, p_actor);
      if not coalesce((v_result ->> 'ok')::boolean, false) then
        raise exception using errcode = 'SP001', message = coalesce(v_result ->> 'reason', 'invalid_request');
      end if;
    end loop;
  exception when sqlstate 'SP001' then
    return public.sauna_reject(sqlerrm);
  end;
  return jsonb_build_object('ok', true);
end $$;
revoke execute on function public.sauna_plan_choose_transfer(text, uuid, text) from public, anon, authenticated;
grant execute on function public.sauna_plan_choose_transfer(text, uuid, text) to service_role;

-- One payment for a whole plan. With the exact total, each turn records its own share under its own reference through sauna_confirm_payment, so each
-- one follows the rules of a single payment, the late payment rule included. Any other amount is recorded whole on the first turn, which flags it for
-- a refund. Returns { ok: true, outcome }: the first outcome that is not a plain confirmation, if there is one.
create or replace function public.sauna_confirm_plan_payment(
  p_site text,
  p_purchase uuid,
  p_provider_ref text,
  p_amount_cents bigint,
  p_method text,
  p_actor text,
  p_raw jsonb default null
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_total bigint;
  v_first uuid;
  v_booking record;
  v_result jsonb;
  v_each text;
  v_outcome text;
begin
  if p_provider_ref is null or p_provider_ref = '' then return public.sauna_reject('invalid_request'); end if;
  select b.id into v_first from public.sauna_bookings b join public.sauna_slots s on s.site_id = b.site_id and s.id = b.slot_id
   where b.site_id = p_site and b.plan_purchase_id = p_purchase order by s.room_id, s.starts_at limit 1;
  if v_first is null then return public.sauna_reject('not_found'); end if;
  select sum(b.deposit_cents) into v_total from public.sauna_bookings b where b.site_id = p_site and b.plan_purchase_id = p_purchase;
  if p_amount_cents is distinct from v_total then
    return public.sauna_confirm_payment(p_site, v_first, p_provider_ref, p_amount_cents, p_method, p_actor, p_raw);
  end if;

  for v_booking in select b.id, b.deposit_cents from public.sauna_bookings b join public.sauna_slots s on s.site_id = b.site_id and s.id = b.slot_id
                    where b.site_id = p_site and b.plan_purchase_id = p_purchase order by s.room_id, s.starts_at loop
    v_result := public.sauna_confirm_payment(p_site, v_booking.id, p_provider_ref || ':' || v_booking.id::text, v_booking.deposit_cents, p_method, p_actor, p_raw);
    if not coalesce((v_result ->> 'ok')::boolean, false) then
      -- Undoes the shares already recorded: the payment is applied whole or not at all, and the caller retries.
      raise exception 'sauna_confirm_plan_payment: %', coalesce(v_result ->> 'reason', 'unknown');
    end if;
    v_each := v_result ->> 'outcome';
    if v_outcome is null or (v_outcome in ('confirmed', 'duplicate') and v_each not in ('confirmed', 'duplicate')) then v_outcome := v_each; end if;
  end loop;
  return jsonb_build_object('ok', true, 'outcome', v_outcome);
end $$;
revoke execute on function public.sauna_confirm_plan_payment(text, uuid, text, bigint, text, text, jsonb) from public, anon, authenticated;
grant execute on function public.sauna_confirm_plan_payment(text, uuid, text, bigint, text, text, jsonb) to service_role;

-- Validated catalogue snapshots are supplied only by the server, never by a public database client.
-- Both the reservation and its herb are committed in the same transaction.
create or replace function public.sauna_reserve_with_herb(
  p_site text, p_room uuid, p_starts_at timestamptz, p_turn_type uuid, p_kind text,
  p_seats integer, p_name text, p_whatsapp text, p_code text, p_pack_token text,
  p_terms_accepted boolean, p_herb jsonb
) returns jsonb language plpgsql security invoker set search_path = '' as $$
declare v_result jsonb;
begin
  v_result := public.sauna_reserve(p_site, p_room, p_starts_at, p_turn_type, p_kind,
    p_seats, p_name, p_whatsapp, p_code, p_pack_token, p_terms_accepted);
  if (v_result->>'ok')::boolean then
    update public.sauna_bookings
      set policy_snapshot = policy_snapshot || jsonb_build_object('herb', p_herb)
      where site_id = p_site and id = (v_result->'booking'->>'id')::uuid;
  end if;
  return v_result;
end;
$$;
revoke execute on function public.sauna_reserve_with_herb(text, uuid, timestamptz, uuid, text, integer, text, text, text, text, boolean, jsonb) from public, anon, authenticated;
grant execute on function public.sauna_reserve_with_herb(text, uuid, timestamptz, uuid, text, integer, text, text, text, text, boolean, jsonb) to service_role;

create or replace function public.sauna_reserve_plan_with_herbs(
  p_site text, p_plan uuid, p_turns jsonb, p_name text, p_whatsapp text,
  p_terms_accepted boolean, p_code text
) returns jsonb language plpgsql security invoker set search_path = '' as $$
declare v_result jsonb;
begin
  v_result := public.sauna_reserve_plan(p_site, p_plan, p_turns, p_name, p_whatsapp, p_terms_accepted, p_code);
  if (v_result->>'ok')::boolean then
    update public.sauna_bookings b
      set policy_snapshot = b.policy_snapshot || jsonb_build_object('herb', t.value->'herb')
      from public.sauna_plan_purchases purchase, public.sauna_slots slot, jsonb_array_elements(p_turns) t
      where purchase.site_id = p_site and purchase.token = v_result->>'token'
        and b.site_id = p_site and b.plan_purchase_id = purchase.id
        and slot.site_id = p_site and slot.id = b.slot_id
        and slot.room_id = (t.value->>'room_id')::uuid
        and slot.starts_at = (t.value->>'starts_at')::timestamptz;
  end if;
  return v_result;
end;
$$;
revoke execute on function public.sauna_reserve_plan_with_herbs(text, uuid, jsonb, text, text, boolean, text) from public, anon, authenticated;
grant execute on function public.sauna_reserve_plan_with_herbs(text, uuid, jsonb, text, text, boolean, text) to service_role;

-- Advice of the day (modules/advice). The book lives in app_data as `advice:<site>`; this option gives the site its panel section ("Zanshei").
-- Already-created databases: turn it on for Yakuchil without touching anything else of its options.
update public.sites set options = options || '{"advice":{"chapterName":"Zanshei"}}'::jsonb
  where id = 'yakuchil' and not (options ? 'advice');

-- Yakuchil's home page in the news layout (modules/voices). Already-created databases: add it without touching the rest of its options.
update public.sites set options = options || '{"landing":"news"}'::jsonb
  where id = 'yakuchil' and not (options ? 'landing');

-- Voces sagradas (modules/voices): reader comments and own metrics of the sites with the news home page. The voices themselves live in app_data
-- (`products:<site>`), so voice_id is their id as text, without a foreign key; the site has one, like every table of a site.
create table if not exists public.voice_comments (
  id uuid primary key default gen_random_uuid(),
  site_id text not null references public.sites (id),
  voice_id text not null check (char_length(voice_id) between 1 and 100),
  name text not null check (char_length(name) between 1 and 60),
  body text not null check (char_length(body) between 2 and 1000),
  status text not null default 'pending' check (status in ('pending', 'approved', 'hidden')),
  ip_hash text not null default '',
  created_at timestamptz not null default now()
);
create index if not exists voice_comments_voice on public.voice_comments (site_id, voice_id, status, created_at);
create index if not exists voice_comments_site on public.voice_comments (site_id, status, created_at desc);
create index if not exists voice_comments_ip on public.voice_comments (site_id, ip_hash, created_at desc);
alter table public.voice_comments enable row level security;
revoke all on public.voice_comments from anon, authenticated;

-- One counter per site, kind, voice, search term and day (it grows with voices and distinct searches, not with visits).
-- page_view: a visit to any page; voice_view: a voice's own page (voice_id); search: a search typed on the home page (term, normalized).
create table if not exists public.voice_metrics (
  site_id text not null references public.sites (id),
  kind text not null check (kind in ('page_view', 'voice_view', 'search')),
  voice_id text not null default '' check (char_length(voice_id) <= 100),
  term text not null default '' check (char_length(term) <= 60),
  day date not null,
  count integer not null default 0,
  primary key (site_id, kind, voice_id, term, day)
);
create index if not exists voice_metrics_day on public.voice_metrics (site_id, day desc);
alter table public.voice_metrics enable row level security;
revoke all on public.voice_metrics from anon, authenticated;

-- Adds one to today's counter (Argentina's day), creating it the first time, in a single statement.
create or replace function public.voice_track(p_site text, p_kind text, p_voice text, p_term text)
returns void
language sql
security invoker
set search_path = ''
as $$
  insert into public.voice_metrics as m (site_id, kind, voice_id, term, day, count)
  values (p_site, p_kind, coalesce(p_voice, ''), coalesce(p_term, ''), (now() at time zone 'America/Argentina/Buenos_Aires')::date, 1)
  on conflict (site_id, kind, voice_id, term, day) do update set count = m.count + 1;
$$;

-- Everything the panel's Métricas of a voices site shows for the last p_days days (today included), in one call.
create or replace function public.voice_metrics_report(p_site text, p_days integer)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  with bounds as (
    select (now() at time zone 'America/Argentina/Buenos_Aires')::date as today, greatest(1, least(coalesce(p_days, 30), 365)) as days
  ),
  win as (
    select m.* from public.voice_metrics m, bounds b where m.site_id = p_site and m.day > b.today - b.days
  )
  select jsonb_build_object(
    'today', (select today from bounds),
    'days', (select days from bounds),
    'totals', jsonb_build_object(
      'pageViews', coalesce((select sum(count) from win where kind = 'page_view'), 0),
      'voiceViews', coalesce((select sum(count) from win where kind = 'voice_view'), 0),
      'searches', coalesce((select sum(count) from win where kind = 'search'), 0)),
    'daily', coalesce((select jsonb_agg(jsonb_build_object('day', d.day, 'pageViews', d.pv, 'voiceViews', d.vv, 'searches', d.se) order by d.day)
      from (select day,
                   coalesce(sum(count) filter (where kind = 'page_view'), 0) as pv,
                   coalesce(sum(count) filter (where kind = 'voice_view'), 0) as vv,
                   coalesce(sum(count) filter (where kind = 'search'), 0) as se
              from win group by day) d), '[]'::jsonb),
    'voices', coalesce((select jsonb_agg(jsonb_build_object('id', v.voice_id, 'views', v.n) order by v.n desc)
      from (select voice_id, sum(count) as n from win where kind = 'voice_view' group by voice_id order by n desc limit 300) v), '[]'::jsonb),
    'searches', coalesce((select jsonb_agg(jsonb_build_object('term', t.term, 'count', t.n) order by t.n desc)
      from (select term, sum(count) as n from win where kind = 'search' group by term order by n desc limit 50) t), '[]'::jsonb)
  );
$$;

revoke execute on function public.voice_track(text, text, text, text) from public, anon, authenticated;
revoke execute on function public.voice_metrics_report(text, integer) from public, anon, authenticated;
grant execute on function public.voice_track(text, text, text, text) to service_role;
grant execute on function public.voice_metrics_report(text, integer) to service_role;

-- Yakuchil's accent: old gold instead of green (5.9:1 on white). Only replaces the old green, so a colour chosen later is kept.
update public.sites set options = jsonb_set(options, '{accent}', '"#8a5a12"')
  where id = 'yakuchil' and options->>'accent' = '#1f6f50';

-- Yakuchil's logo as tab and app icon and as social card, and the installed app in black. Already-created databases: only adds what is
-- missing, so an icon, card or colour chosen later is kept.
update public.sites set options = jsonb_build_object(
    'icon', jsonb_build_object('any', '/yakuchil-icon.png', 'maskable', '/yakuchil-icon-maskable.png'),
    'appColor', '#000000',
    'og', '/icons/yakuchil-og.jpg'
  ) || options
  where id = 'yakuchil';
-- And its icon in the panel's site switcher, unless one was set already.
update public.sites set panel_icon = '/icons/yakuchil-icon-64.png' where id = 'yakuchil' and panel_icon is null;

-- Katawmgil (modules/strategies): strategies people follow when they do things wrong, each linked to the voz sagrada of Yakuchil that solves it.
-- The list lives in the app_data document `strategies:katawmgil`, so no table is needed. Born inactive, like Fropexio: the panel manages it and
-- the public cannot reach it until `update public.sites set active = true where id = 'katawmgil';`. Left out of lib/sites.ts on purpose.
insert into public.sites (id, kind, name, url, catalog_key, panel_icon, options, active, position) values
  ('katawmgil', 'estrategias', 'Katawmgil', 'https://katawmgil.vercel.app', null, '/icons/katawmgil-icon-64.png',
    '{"accent":"#4338ca","solutionSite":"yakuchil","icon":{"any":"/katawmgil-icon.png","maskable":"/katawmgil-icon-maskable.png"},"og":"/icons/katawmgil-og.jpg","backdrop":"/zakiel.jpeg"}', false, 5)
on conflict (id) do nothing;
insert into public.site_domains (domain, site_id) values
  ('katawmgil.vercel.app', 'katawmgil'), ('katawmgil.localhost', 'katawmgil')
on conflict (domain) do nothing;

-- Katawmgil's logo (public/zakiel-logo.jpeg) as tab and app icon, as social card and in the panel's site switcher, and its picture without
-- the title (public/zakiel.jpeg) behind every page, with parallax. Already-created databases: only adds what is missing, so an icon, card or
-- backdrop chosen later is kept.
update public.sites set options = jsonb_build_object(
    'icon', jsonb_build_object('any', '/katawmgil-icon.png', 'maskable', '/katawmgil-icon-maskable.png'),
    'og', '/icons/katawmgil-og.jpg',
    'backdrop', '/zakiel.jpeg'
  ) || options
  where id = 'katawmgil';
update public.sites set panel_icon = '/icons/katawmgil-icon-64.png' where id = 'katawmgil' and panel_icon is null;

-- Votos de las estrategias (modules/strategies): on each strategy's page a reader says «Me identifiqué» (self) or «Identifiqué» (other).
-- One row per site, strategy and browser (voter: a keyed hash of a random cookie), so a vote can be changed or taken back and never counts
-- twice. The strategies live in app_data, so strategy_id is their id as text, without a foreign key. ip_hash limits votes per address.
create table if not exists public.strategy_votes (
  site_id text not null references public.sites (id),
  strategy_id text not null check (char_length(strategy_id) between 1 and 100),
  voter text not null check (char_length(voter) = 32),
  kind text not null check (kind in ('self', 'other')),
  ip_hash text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (site_id, strategy_id, voter)
);
create index if not exists strategy_votes_ip on public.strategy_votes (site_id, ip_hash, updated_at desc);
alter table public.strategy_votes enable row level security;
revoke all on public.strategy_votes from anon, authenticated;

-- One strategy's counts, and what this voter chose (null: nothing).
create or replace function public.strategy_vote_counts(p_site text, p_strategy text, p_voter text)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  select jsonb_build_object(
    'self', count(*) filter (where v.kind = 'self'),
    'other', count(*) filter (where v.kind = 'other'),
    'mine', max(v.kind) filter (where v.voter = p_voter))
  from public.strategy_votes v where v.site_id = p_site and v.strategy_id = p_strategy;
$$;

-- Casts, changes (p_kind) or takes back (p_kind null) this voter's vote, and answers the new counts.
create or replace function public.strategy_vote(p_site text, p_strategy text, p_voter text, p_kind text, p_ip text)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if p_kind is null then
    delete from public.strategy_votes v where v.site_id = p_site and v.strategy_id = p_strategy and v.voter = p_voter;
  else
    insert into public.strategy_votes as v (site_id, strategy_id, voter, kind, ip_hash)
      values (p_site, p_strategy, p_voter, p_kind, coalesce(p_ip, ''))
      on conflict (site_id, strategy_id, voter) do update set kind = excluded.kind, ip_hash = excluded.ip_hash, updated_at = now()
      where v.site_id = p_site;
  end if;
  return public.strategy_vote_counts(p_site, p_strategy, p_voter);
end;
$$;

-- The panel's counts of every strategy of the site: { "<id>": { "self": n, "other": n } }.
create or replace function public.strategy_vote_totals(p_site text)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  select coalesce(jsonb_object_agg(t.strategy_id, jsonb_build_object('self', t.s, 'other', t.o)), '{}'::jsonb)
  from (select v.strategy_id, count(*) filter (where v.kind = 'self') as s, count(*) filter (where v.kind = 'other') as o
          from public.strategy_votes v where v.site_id = p_site group by v.strategy_id) t;
$$;

revoke execute on function public.strategy_vote_counts(text, text, text) from public, anon, authenticated;
revoke execute on function public.strategy_vote(text, text, text, text, text) from public, anon, authenticated;
revoke execute on function public.strategy_vote_totals(text) from public, anon, authenticated;
grant execute on function public.strategy_vote_counts(text, text, text) to service_role;
grant execute on function public.strategy_vote(text, text, text, text, text) to service_role;
grant execute on function public.strategy_vote_totals(text) to service_role;
-- Fin de los votos de las estrategias.


-- ---------------------------------------------------------------------------------------------------------------------
-- Visitors' accounts (docs/ROADMAP.md, C1–C4; platform/accounts/). One account for every public site, so these tables have no site_id on purpose:
-- they belong to the platform, like the panel's. What a site keeps about a person (bookings, votes, comments) keeps its own site_id and points here.
-- Signing in happens only on the panel's host; the sites receive the account through a one-time handoff (C2), never through a shared cookie.

create table if not exists public.accounts (
  id uuid primary key default gen_random_uuid(),
  email text not null unique check (email = lower(email) and char_length(email) between 3 and 254),
  name text not null default '' check (char_length(name) <= 80),
  google_sub text unique check (char_length(google_sub) between 1 and 255),
  role text not null default 'visitor' check (role in ('visitor', 'admin')),
  password_hash text check (password_hash ~ '^scrypt\$'),
  email_verified boolean not null default false,
  adult_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  anonymized_at timestamptz
);
alter table public.accounts enable row level security;
revoke all on public.accounts from anon, authenticated;
-- The role: 'admin' opens the panel from /ingresar. Nobody becomes one by signing in: it is set here, by hand, until the operators of P1–P5
-- (update public.accounts set role = 'admin' where email = '<correo>';). Already-created databases get the column with everybody a visitor.
alter table public.accounts add column if not exists role text not null default 'visitor' check (role in ('visitor', 'admin'));
-- A password of its own, for people who register with email (only its scrypt hash). email_verified: Google vouched for the email. An account
-- registered with a password is not verified (no email is sent yet), so the first Google sign-in with that email takes it over and drops the
-- password: whoever registered someone else's email loses it. adult_at: when the person confirmed being over 21 on a site that asks it.
alter table public.accounts add column if not exists password_hash text check (password_hash ~ '^scrypt\$');
alter table public.accounts add column if not exists email_verified boolean not null default false;
alter table public.accounts add column if not exists adult_at timestamptz;

-- A session: only the SHA-256 of its token, so a copy of the table cannot sign anybody in. site_id is empty for the central session (the panel's
-- host) and names the site for a site's own session (C2). Ending one marks revoked_at; erasing the account takes its sessions with it.
create table if not exists public.account_sessions (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references public.accounts (id) on delete cascade,
  token_hash text not null unique check (token_hash ~ '^[0-9a-f]{64}$'),
  site_id text references public.sites (id),
  created_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  expires_at timestamptz not null,
  revoked_at timestamptz
);
create index if not exists account_sessions_account on public.account_sessions (account_id);
alter table public.account_sessions enable row level security;
revoke all on public.account_sessions from anon, authenticated;

-- The one-time code that carries a signed-in person from the panel's host to a site (C2): only its SHA-256, tied to the site and its host, valid
-- for a minute and used once. The site turns it into its own session (account_sessions with its site_id).
create table if not exists public.account_handoffs (
  id uuid primary key default gen_random_uuid(),
  code_hash text not null unique check (code_hash ~ '^[0-9a-f]{64}$'),
  account_id uuid not null references public.accounts (id) on delete cascade,
  site_id text not null references public.sites (id),
  host text not null check (char_length(host) between 1 and 253),
  expires_at timestamptz not null,
  used_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists account_handoffs_created on public.account_handoffs (created_at);
alter table public.account_handoffs enable row level security;
revoke all on public.account_handoffs from anon, authenticated;

-- A strategy vote cast while signed in remembers the account, so the person's profile can list it. Erasing the account leaves the vote anonymous.
alter table public.strategy_votes add column if not exists account_id uuid references public.accounts (id) on delete set null;
create index if not exists strategy_votes_account on public.strategy_votes (account_id) where account_id is not null;

-- Signing in with Google: the account of that Google user, found by its id or else by its email (Google answers only verified emails, and the
-- server refuses the others), or a new one. An account found by email keeps the Google id it already had: a different one is refused instead of
-- being replaced, so a second Google user can never take over the account. The name is kept once set; only an empty one is filled in.
create or replace function public.account_sign_in_google(p_sub text, p_email text, p_name text)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_id uuid;
  v_sub text;
begin
  select a.id into v_id from public.accounts a where a.google_sub = p_sub and a.anonymized_at is null;
  if v_id is not null then
    update public.accounts a set name = case when a.name = '' then left(coalesce(p_name, ''), 80) else a.name end, updated_at = now()
      where a.id = v_id;
    return v_id;
  end if;
  insert into public.accounts as a (email, name, google_sub, email_verified)
    values (lower(p_email), left(coalesce(p_name, ''), 80), p_sub, true)
    on conflict (email) do update
      set google_sub = coalesce(a.google_sub, excluded.google_sub),
          name = case when a.name = '' then excluded.name else a.name end,
          -- Google proves the email is theirs: a password set by whoever registered it before, unverified, stops working.
          password_hash = case when a.email_verified then a.password_hash else null end,
          email_verified = true,
          updated_at = now()
    returning a.id, a.google_sub into v_id, v_sub;
  if v_sub is distinct from p_sub then raise exception 'account_google_mismatch'; end if;
  return v_id;
end;
$$;

revoke execute on function public.account_sign_in_google(text, text, text) from public, anon, authenticated;
grant execute on function public.account_sign_in_google(text, text, text) to service_role;
-- The person's Google photo, for the sites' person icon: saved at every Google sign-in, only an address of Google's own.
alter table public.accounts add column if not exists picture text
  check (picture is null or (char_length(picture) <= 500 and picture ~ '^https://[a-z0-9-]+\.googleusercontent\.com/'));
-- Fin de las cuentas de visitantes.

-- Iqusion (modules/dictionary): translator and dictionary from Spanish and other languages to yhwhnez. Phase I1 of docs/ROADMAP.md: this step
-- only registers the site; the words get their own table in the next step. Born inactive, like Katawmgil: the panel manages it and the public
-- cannot reach it until it is switched on in the panel (Aplicaciones). Left out of lib/sites.ts on purpose.
insert into public.sites (id, kind, name, url, catalog_key, panel_icon, options, active, position) values
  ('iqusion', 'diccionario', 'Iqusion', 'https://iqusion.vercel.app', null, null, '{"accent":"#0f766e"}', false, 6)
on conflict (id) do nothing;
insert into public.site_domains (domain, site_id) values
  ('iqusion.vercel.app', 'iqusion'), ('iqusion.localhost', 'iqusion')
on conflict (domain) do nothing;
-- Fin de Iqusion (registro del sitio).

-- Diccionario de Iqusion (modules/dictionary). Phase I1, step 2 of docs/ROADMAP.md: one row per entry, a word in yhwhnez with its meaning in
-- Spanish and its kind. A table and not an app_data document: entries are many, are edited one at a time by several people, and a duplicate must
-- be refused by the base. The final kind constraint below follows `wordKinds` of modules/dictionary/domain/entry.ts.
create table if not exists public.dictionary_entries (
  id uuid primary key default gen_random_uuid(),
  site_id text not null references public.sites (id),
  word text not null check (char_length(word) between 0 and 120),
  meaning text not null check (char_length(meaning) between 1 and 300),
  kind text not null check (kind in ('sustantivo', 'verbo', 'adjetivo', 'adverbio', 'pronombre', 'preposicion', 'conjuncion', 'articulo', 'interjeccion', 'numero', 'frase')),
  note text not null default '' check (char_length(note) <= 1000),
  -- Optimistic version (docs/PATTERNS.md, pattern 4): a save only applies over the revision it read.
  revision integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.dictionary_entries enable row level security;
revoke all on public.dictionary_entries from anon, authenticated;
-- The same word with the same meaning only once per site, whatever the case. The same word with two meanings is two entries.
create unique index if not exists dictionary_entries_unique on public.dictionary_entries (site_id, lower(word), lower(meaning));
create index if not exists dictionary_entries_site_kind on public.dictionary_entries (site_id, kind);
-- Drafts: a meaning in Spanish still waiting for its word in yhwhnez is stored with an empty word. The panel lists them as «Por traducir» and
-- the public site leaves them out. Tables created before allowed no empty word: their check is replaced (Postgres named it after the column).
alter table public.dictionary_entries drop constraint if exists dictionary_entries_word_check;
alter table public.dictionary_entries add constraint dictionary_entries_word_check check (char_length(word) between 0 and 120);
-- Fin del diccionario.

-- Whether the apps page of the panel's host (app/central) lists the site, apart from whether it is active: Ñekurel and Purificación stay
-- reachable on their own hosts without being listed (the owner's decision of 2026-11-30, until then a list in the code). Switched in the
-- panel's Aplicaciones. The two hidden sites are set only when the column is created, so running this again keeps what the panel chose.
do $$
begin
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'sites' and column_name = 'listed') then
    alter table public.sites add column listed boolean not null default true;
    update public.sites set listed = false where id in ('nekurel', 'purificacion');
  end if;
end;
$$;
-- Fin de «listed».

-- Iqusion's logo (public/iqusion-logo.jpeg): tab and app icon, social card, top of the home page and the panel's site switcher. Only adds what is
-- missing, so an icon or card chosen later is kept.
update public.sites set options = jsonb_build_object(
    'icon', jsonb_build_object('any', '/iqusion-icon.png', 'maskable', '/iqusion-icon-maskable.png'),
    'og', '/icons/iqusion-og.jpg',
    'logo', '/iqusion-logo.jpeg'
  ) || options
  where id = 'iqusion';
update public.sites set panel_icon = '/icons/iqusion-icon-64.png' where id = 'iqusion' and panel_icon is null;
-- The owner's look of 2026-12-02: accent #25769B (5:1 with white text) and public/iqusion-fondo.jpeg behind every page, with parallax.
update public.sites set options = options || '{"accent": "#25769B", "backdrop": "/iqusion-fondo.jpeg"}'::jsonb where id = 'iqusion';
-- The backdrop sways in depth (shared/ui/depth-picture.tsx) after its depth map, made with scripts/make-depth-map.mjs.
update public.sites set options = options || '{"backdropDepth": "/iqusion-fondo-depth.webp"}'::jsonb where id = 'iqusion';

-- Hāzsheiel (modules/music): the owner's own music, to listen to, with favourites, listening history and karaoke lyrics. Phase M1 of
-- docs/ROADMAP.md: this step only registers the site; albums, songs and the audio bucket come in step 2. Born inactive, like Iqusion: the panel
-- manages it and the public cannot reach it until it is switched on in the panel (Aplicaciones). Left out of lib/sites.ts on purpose.
-- Accent #798bf1, the owner's choice: 6.3:1 against the dark ground, so it is used as text there, and buttons filled with it carry dark text
-- (white on it would only reach 3.1:1).
insert into public.sites (id, kind, name, url, catalog_key, panel_icon, options, active, position) values
  ('expresion', 'musica', 'Hāzsheiel', 'https://hazsheiel.vercel.app', null, null, '{"accent":"#798bf1"}', false, 7)
on conflict (id) do nothing;
insert into public.site_domains (domain, site_id) values
  ('hazsheiel.vercel.app', 'expresion'), ('hazsheiel.localhost', 'expresion')
on conflict (domain) do nothing;
-- A database that already ran this section with the first, provisional accent gets the owner's.
update public.sites set options = options || '{"accent":"#798bf1"}'::jsonb where id = 'expresion' and options->>'accent' = '#7c3aed';
-- The site was first called «Expresión» (decided on 2026-12-07): a database that already has it takes the new name and the new address,
-- hazsheiel.vercel.app (and hazsheiel.localhost), and loses the old ones, which were never public (the site was born inactive). The id keeps
-- «expresion»: the audio files live in that folder of the bucket.
update public.sites set name = 'Hāzsheiel' where id = 'expresion' and name = 'Expresión';
update public.sites set url = 'https://hazsheiel.vercel.app' where id = 'expresion' and url = 'https://expresion.vercel.app';
delete from public.site_domains where site_id = 'expresion' and domain in ('expresion.vercel.app', 'expresion.localhost');
-- Fin de Hāzsheiel (registro del sitio).

-- Catálogo de Hāzsheiel (modules/music). Phase M1, step 2 of docs/ROADMAP.md: artists, albums, categories and songs, each row of one site. Artist
-- and album are stored even while there is one of each (the owner's decision, 2026-12-07). A song can be in several categories from the start.
-- The limits repeat musicLimits of modules/music/domain/catalog.ts (a test keeps them equal). Only the server (secret key) reads and writes.
create table if not exists public.music_artists (
  id uuid primary key default gen_random_uuid(),
  site_id text not null references public.sites (id),
  name text not null check (char_length(name) between 1 and 80),
  slug text not null check (slug ~ '^[a-z0-9-]{1,60}$'),
  revision integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.music_artists enable row level security;
revoke all on public.music_artists from anon, authenticated;
create unique index if not exists music_artists_name on public.music_artists (site_id, lower(name));
create unique index if not exists music_artists_slug on public.music_artists (site_id, slug);

create table if not exists public.music_albums (
  id uuid primary key default gen_random_uuid(),
  site_id text not null references public.sites (id),
  artist_id uuid not null references public.music_artists (id) on delete restrict,
  title text not null check (char_length(title) between 1 and 120),
  slug text not null check (slug ~ '^[a-z0-9-]{1,60}$'),
  cover text not null default '',
  year integer check (year between 1900 and 2100),
  position integer not null default 0,
  revision integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.music_albums enable row level security;
revoke all on public.music_albums from anon, authenticated;
create unique index if not exists music_albums_title on public.music_albums (site_id, artist_id, lower(title));
create unique index if not exists music_albums_slug on public.music_albums (site_id, slug);

create table if not exists public.music_categories (
  id uuid primary key default gen_random_uuid(),
  site_id text not null references public.sites (id),
  name text not null check (char_length(name) between 1 and 80),
  slug text not null check (slug ~ '^[a-z0-9-]{1,60}$'),
  position integer not null default 0,
  revision integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.music_categories enable row level security;
revoke all on public.music_categories from anon, authenticated;
create unique index if not exists music_categories_name on public.music_categories (site_id, lower(name));
create unique index if not exists music_categories_slug on public.music_categories (site_id, slug);

-- A published song has its audio (the private bucket «audio», below) and its duration; a draft may wait for them. The lyrics, in LRC with
-- times, come in step 6 of the phase.
create table if not exists public.music_tracks (
  id uuid primary key default gen_random_uuid(),
  site_id text not null references public.sites (id),
  album_id uuid not null references public.music_albums (id) on delete restrict,
  track_number integer check (track_number between 1 and 999),
  title text not null check (char_length(title) between 1 and 120),
  slug text not null check (slug ~ '^[a-z0-9-]{1,60}$'),
  duration_seconds integer check (duration_seconds between 1 and 7200),
  audio_path text check (audio_path ~ '^[a-z0-9-]+/[0-9a-f-]{36}\.(mp3|m4a)$'),
  lyrics text not null default '' check (char_length(lyrics) <= 20000),
  published boolean not null default false,
  revision integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint music_tracks_published_audio check (not published or (audio_path is not null and duration_seconds is not null))
);
alter table public.music_tracks enable row level security;
revoke all on public.music_tracks from anon, authenticated;
create unique index if not exists music_tracks_slug on public.music_tracks (site_id, slug);
create index if not exists music_tracks_album on public.music_tracks (album_id);

create table if not exists public.music_track_categories (
  site_id text not null references public.sites (id),
  track_id uuid not null references public.music_tracks (id) on delete cascade,
  category_id uuid not null references public.music_categories (id) on delete cascade,
  primary key (track_id, category_id)
);
alter table public.music_track_categories enable row level security;
revoke all on public.music_track_categories from anon, authenticated;
create index if not exists music_track_categories_category on public.music_track_categories (category_id);

-- Private bucket for the songs (decision of 2026-12-07): the panel uploads straight to it with a signed upload URL (a Vercel function takes no
-- body over 4.5 MB), and the public site plays each song with a signed URL that expires. Up to 30 MB, MP3 or M4A only.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('audio', 'audio', false, 31457280, array['audio/mpeg', 'audio/mp4'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;
-- Fin del catálogo de Hāzsheiel.

-- ---------------------------------------------------------------------------------------------------------------------
-- Escuchas y favoritas de Hāzsheiel (modules/music; docs/ROADMAP.md, M1 pasos 3 y 4). The browser never gets a song's address from the catalogue:
-- it asks the server for each song (music_stream_grant), which notes the request and answers a signed URL. A play counts only on top of one of those
-- requests (music_record_play), so nothing the browser sends can inflate the counter.

-- A song's own cover; empty uses its album's.
alter table public.music_tracks add column if not exists cover text not null default '' check (cover = '' or cover ~ '^/api/images/[a-z0-9/-]+\.webp$');

create table if not exists public.music_favorites (
  site_id text not null references public.sites (id),
  account_id uuid not null references public.accounts (id) on delete cascade,
  track_id uuid not null references public.music_tracks (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (site_id, account_id, track_id)
);
alter table public.music_favorites enable row level security;
revoke all on public.music_favorites from anon, authenticated;
create index if not exists music_favorites_track on public.music_favorites (track_id);

-- Each signed URL handed out, by listener (a keyed hash of the account or of the address): the limit per hour and the proof that a play was heard.
create table if not exists public.music_stream_grants (
  id bigint generated always as identity primary key,
  site_id text not null references public.sites (id),
  track_id uuid not null references public.music_tracks (id) on delete cascade,
  listener text not null check (char_length(listener) = 32),
  created_at timestamptz not null default now()
);
alter table public.music_stream_grants enable row level security;
revoke all on public.music_stream_grants from anon, authenticated;
create index if not exists music_stream_grants_listener on public.music_stream_grants (site_id, listener, created_at desc);

create table if not exists public.music_plays (
  id bigint generated always as identity primary key,
  site_id text not null references public.sites (id),
  track_id uuid not null references public.music_tracks (id) on delete cascade,
  account_id uuid references public.accounts (id) on delete set null,
  listener text not null check (char_length(listener) = 32),
  played_at timestamptz not null default now()
);
alter table public.music_plays enable row level security;
revoke all on public.music_plays from anon, authenticated;
create index if not exists music_plays_site on public.music_plays (site_id, played_at desc);
create index if not exists music_plays_listener on public.music_plays (site_id, listener, track_id, played_at desc);

-- Hands out one song to a listener: 'missing' when it is not published with its audio, 'limit' past p_limit requests in the last hour, else 'ok'
-- with the audio's path (the server signs it), its length and its lyrics. A listener's requests older than a day are dropped on the way.
create or replace function public.music_stream_grant(p_site text, p_track uuid, p_listener text, p_limit integer)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  song record;
begin
  select t.audio_path, t.duration_seconds, t.lyrics into song
    from public.music_tracks t where t.site_id = p_site and t.id = p_track and t.published and t.audio_path is not null;
  if not found then return jsonb_build_object('status', 'missing'); end if;
  delete from public.music_stream_grants g where g.site_id = p_site and g.listener = p_listener and g.created_at < now() - interval '1 day';
  if (select count(*) from (select 1 from public.music_stream_grants g
        where g.site_id = p_site and g.listener = p_listener and g.created_at > now() - interval '1 hour' limit p_limit) recent) >= p_limit then
    return jsonb_build_object('status', 'limit');
  end if;
  insert into public.music_stream_grants (site_id, track_id, listener) values (p_site, p_track, p_listener);
  return jsonb_build_object('status', 'ok', 'audio_path', song.audio_path, 'duration', song.duration_seconds, 'lyrics', song.lyrics);
end;
$$;

-- Counts a play when the listener asked for the song at least 30 seconds ago (half of a shorter one) and no longer than its length plus ten
-- minutes ago, and that request has not counted yet: one play per request, whatever the browser sends.
create or replace function public.music_record_play(p_site text, p_track uuid, p_listener text, p_account uuid)
returns boolean
language plpgsql
security invoker
set search_path = ''
as $$
declare
  length_seconds integer;
  granted timestamptz;
begin
  select t.duration_seconds into length_seconds from public.music_tracks t where t.site_id = p_site and t.id = p_track and t.published;
  if length_seconds is null then return false; end if;
  select max(g.created_at) into granted from public.music_stream_grants g
    where g.site_id = p_site and g.listener = p_listener and g.track_id = p_track
      and g.created_at <= now() - make_interval(secs => least(30, length_seconds / 2.0))
      and g.created_at >= now() - make_interval(secs => length_seconds + 600);
  if granted is null then return false; end if;
  if exists (select 1 from public.music_plays p
      where p.site_id = p_site and p.listener = p_listener and p.track_id = p_track and p.played_at >= granted) then
    return false;
  end if;
  insert into public.music_plays (site_id, track_id, account_id, listener) values (p_site, p_track, p_account, p_listener);
  return true;
end;
$$;

-- The most played songs of the last p_days: [{ "track_id": "…", "plays": n }], the most played first.
create or replace function public.music_top_tracks(p_site text, p_days integer, p_limit integer)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object('track_id', t.track_id, 'plays', t.plays) order by t.plays desc), '[]'::jsonb)
  from (select p.track_id, count(*) as plays from public.music_plays p
          where p.site_id = p_site and p.played_at > now() - make_interval(days => p_days)
          group by p.track_id order by count(*) desc limit p_limit) t;
$$;

revoke execute on function public.music_stream_grant(text, uuid, text, integer) from public, anon, authenticated;
revoke execute on function public.music_record_play(text, uuid, text, uuid) from public, anon, authenticated;
revoke execute on function public.music_top_tracks(text, integer, integer) from public, anon, authenticated;
grant execute on function public.music_stream_grant(text, uuid, text, integer) to service_role;
grant execute on function public.music_record_play(text, uuid, text, uuid) to service_role;
grant execute on function public.music_top_tracks(text, integer, integer) to service_role;
-- Fin de las escuchas y favoritas de Hāzsheiel.

-- Métricas de Hāzsheiel (modules/music; docs/ROADMAP.md, M1 paso 7). The plays already say which songs, albums and categories are heard. What
-- they cannot say is how the 20-second demo works (a play counts at 30 seconds, so a demo never does): that is music_demo_events, one row per
-- listener, song, kind and day, so a repeat on the same day counts once. demo: a person without an account was handed a song (the server, on its
-- own request); invite: the demo reached its end and the invitation to sign up opened (counted only on top of a demo handed out in the last ten
-- minutes); signup or signin: someone came back from that invitation with an account, once per account ever, and the account's age (not the
-- browser) decides whether it was new.
create table if not exists public.music_demo_events (
  site_id text not null references public.sites (id),
  track_id uuid not null references public.music_tracks (id) on delete cascade,
  listener text not null check (char_length(listener) = 32),
  kind text not null check (kind in ('demo', 'invite', 'signup', 'signin')),
  day date not null,
  created_at timestamptz not null default now(),
  primary key (site_id, kind, listener, track_id, day)
);
alter table public.music_demo_events enable row level security;
revoke all on public.music_demo_events from anon, authenticated;
create index if not exists music_demo_events_day on public.music_demo_events (site_id, day desc);

-- Notes a demo ('demo') or its invitation ('invite') for one listener and song, today (Argentina's day). Answers whether it was new.
create or replace function public.music_demo_mark(p_site text, p_track uuid, p_listener text, p_kind text)
returns boolean
language plpgsql
security invoker
set search_path = ''
as $$
declare
  added integer;
begin
  if p_kind not in ('demo', 'invite') then return false; end if;
  if p_kind = 'invite' and not exists (select 1 from public.music_stream_grants g
      where g.site_id = p_site and g.listener = p_listener and g.track_id = p_track and g.created_at >= now() - interval '10 minutes') then
    return false;
  end if;
  insert into public.music_demo_events (site_id, track_id, listener, kind, day)
    select p_site, t.id, p_listener, p_kind, (now() at time zone 'America/Argentina/Buenos_Aires')::date
      from public.music_tracks t where t.site_id = p_site and t.id = p_track and t.published
  on conflict do nothing;
  get diagnostics added = row_count;
  return added > 0;
end;
$$;

-- Someone came back from the demo's invitation signed in: 'signup' when the account is at most two hours old, else 'signin'. Once per account
-- (its listener) on the site, whatever the song. Answers the kind noted, or null when it was not.
create or replace function public.music_demo_conversion(p_site text, p_track uuid, p_account uuid, p_listener text)
returns text
language plpgsql
security invoker
set search_path = ''
as $$
declare
  born timestamptz;
  noted text;
begin
  select a.created_at into born from public.accounts a where a.id = p_account and a.anonymized_at is null;
  if born is null then return null; end if;
  if exists (select 1 from public.music_demo_events e where e.site_id = p_site and e.listener = p_listener and e.kind in ('signup', 'signin')) then
    return null;
  end if;
  noted := case when born >= now() - interval '2 hours' then 'signup' else 'signin' end;
  insert into public.music_demo_events (site_id, track_id, listener, kind, day)
    select p_site, t.id, p_listener, noted, (now() at time zone 'America/Argentina/Buenos_Aires')::date
      from public.music_tracks t where t.site_id = p_site and t.id = p_track and t.published
  on conflict do nothing;
  return case when found then noted else null end;
end;
$$;

-- Everything the panel's Métricas of a music site shows for the last p_days days (today included, Argentina's days), in one call. Listeners are
-- the keyed hashes of music_plays: a person with an account counts once wherever they listen; without one, once per address.
create or replace function public.music_metrics_report(p_site text, p_days integer)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  with bounds as (
    select today, days, ((today - days + 1)::timestamp at time zone 'America/Argentina/Buenos_Aires') as since
      from (select (now() at time zone 'America/Argentina/Buenos_Aires')::date as today, greatest(1, least(coalesce(p_days, 30), 365)) as days) b
  ),
  win as (
    select p.track_id, p.listener, p.account_id, (p.played_at at time zone 'America/Argentina/Buenos_Aires')::date as day
      from public.music_plays p, bounds b where p.site_id = p_site and p.played_at >= b.since
  ),
  demo as (
    select e.* from public.music_demo_events e, bounds b where e.site_id = p_site and e.day > b.today - b.days
  )
  select jsonb_build_object(
    'today', (select today from bounds),
    'days', (select days from bounds),
    'totals', jsonb_build_object(
      'plays', (select count(*) from win),
      'listeners', (select count(distinct listener) from win),
      'accounts', (select count(distinct account_id) from win),
      'newFavorites', (select count(*) from public.music_favorites f, bounds b where f.site_id = p_site and f.created_at >= b.since),
      'favorites', (select count(*) from public.music_favorites f where f.site_id = p_site)),
    'daily', coalesce((select jsonb_agg(jsonb_build_object('day', d.day, 'plays', d.plays, 'listeners', d.listeners) order by d.day)
      from (select day, count(*) as plays, count(distinct listener) as listeners from win group by day) d), '[]'::jsonb),
    'tracks', coalesce((select jsonb_agg(jsonb_build_object('id', t.id, 'plays', coalesce(w.plays, 0), 'listeners', coalesce(w.listeners, 0),
        'allTime', coalesce(a.plays, 0), 'favorites', coalesce(f.n, 0)))
      from public.music_tracks t
      left join (select track_id, count(*) as plays, count(distinct listener) as listeners from win group by track_id) w on w.track_id = t.id
      left join (select track_id, count(*) as plays from public.music_plays where site_id = p_site group by track_id) a on a.track_id = t.id
      left join (select track_id, count(*) as n from public.music_favorites where site_id = p_site group by track_id) f on f.track_id = t.id
      where t.site_id = p_site), '[]'::jsonb),
    'albums', coalesce((select jsonb_agg(jsonb_build_object('id', x.album_id, 'plays', x.plays, 'listeners', x.listeners))
      from (select t.album_id, count(*) as plays, count(distinct w.listener) as listeners
              from win w join public.music_tracks t on t.id = w.track_id and t.site_id = p_site group by t.album_id) x), '[]'::jsonb),
    'categories', coalesce((select jsonb_agg(jsonb_build_object('id', x.category_id, 'plays', x.plays, 'listeners', x.listeners))
      from (select c.category_id, count(*) as plays, count(distinct w.listener) as listeners
              from win w join public.music_track_categories c on c.track_id = w.track_id and c.site_id = p_site group by c.category_id) x), '[]'::jsonb),
    'demo', jsonb_build_object(
      'demos', (select count(*) from demo where kind = 'demo'),
      'invites', (select count(*) from demo where kind = 'invite'),
      'signups', (select count(*) from demo where kind = 'signup'),
      'signins', (select count(*) from demo where kind = 'signin'),
      'tracks', coalesce((select jsonb_agg(jsonb_build_object('id', x.track_id, 'demos', x.demos, 'invites', x.invites, 'accounts', x.accounts))
        from (select track_id, count(*) filter (where kind = 'demo') as demos, count(*) filter (where kind = 'invite') as invites,
                     count(*) filter (where kind in ('signup', 'signin')) as accounts
                from demo group by track_id) x), '[]'::jsonb))
  );
$$;

revoke execute on function public.music_demo_mark(text, uuid, text, text) from public, anon, authenticated;
revoke execute on function public.music_demo_conversion(text, uuid, uuid, text) from public, anon, authenticated;
revoke execute on function public.music_metrics_report(text, integer) from public, anon, authenticated;
grant execute on function public.music_demo_mark(text, uuid, text, text) to service_role;
grant execute on function public.music_demo_conversion(text, uuid, uuid, text) to service_role;
grant execute on function public.music_metrics_report(text, integer) to service_role;
-- Fin de las métricas de Hāzsheiel.

-- Yakuchil: una selección pública diaria y las suscripciones privadas del navegador.
create table if not exists public.advice_daily_cards (
  site_id text not null references public.sites (id) on delete cascade,
  day date not null,
  label text not null,
  text text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (site_id, day)
);

create table if not exists public.advice_push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  site_id text not null references public.sites (id) on delete cascade,
  endpoint text not null,
  p256dh text not null,
  auth text not null,
  last_attempt_day date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (site_id, endpoint)
);

create index if not exists advice_push_subscriptions_site_cursor_idx
  on public.advice_push_subscriptions (site_id, id);

alter table public.advice_daily_cards enable row level security;
alter table public.advice_push_subscriptions enable row level security;
revoke all on public.advice_daily_cards, public.advice_push_subscriptions from anon, authenticated;
grant select, insert, update, delete on public.advice_daily_cards, public.advice_push_subscriptions to service_role;

-- Replace the previous kind check on existing Iqusion tables as well as fresh ones.
alter table public.dictionary_entries
  drop constraint if exists dictionary_entries_kind_check,
  add constraint dictionary_entries_kind_check check (kind in ('sustantivo', 'verbo', 'adjetivo', 'adverbio', 'pronombre', 'preposicion', 'conjuncion', 'conector', 'articulo', 'interjeccion', 'numero', 'frase')) not valid;
alter table public.dictionary_entries validate constraint dictionary_entries_kind_check;
