import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { audioFormats, maxAudioBytes, musicLimits } from "./domain/catalog.ts";

// No test database (docs/ROADMAP.md §5): this reads Hāzsheiel's section of supabase/schema.sql as text.
const schema = readFileSync(new URL("../../supabase/schema.sql", import.meta.url), "utf8");
const start = schema.indexOf("-- Hāzsheiel (modules/music)");
const end = schema.indexOf("-- Fin de Hāzsheiel (registro del sitio).");
assert.ok(start !== -1 && end > start, "falta la sección de Hāzsheiel en schema.sql");
const section = schema.slice(start, end);

test("Hāzsheiel nace inactivo, como sitio de música, con su dirección y la local", () => {
  assert.match(section, /\('expresion', 'musica', 'Hāzsheiel', 'https:\/\/hazsheiel\.vercel\.app', null, null, '\{"accent":"#798bf1"\}', false, \d+\)/);
  assert.match(section, /on conflict \(id\) do nothing;/);
  assert.ok(section.includes("('hazsheiel.vercel.app', 'expresion'), ('hazsheiel.localhost', 'expresion')"));
  assert.ok(section.includes("delete from public.site_domains where site_id = 'expresion' and domain in ('expresion.vercel.app', 'expresion.localhost');"), "una base vieja pierde la dirección provisoria");
  assert.match(section, /on conflict \(domain\) do nothing;/);
});

const catalogStart = schema.indexOf("-- Catálogo de Hāzsheiel (modules/music)");
const catalogEnd = schema.indexOf("-- Fin del catálogo de Hāzsheiel.");
const catalog = schema.slice(catalogStart, catalogEnd);
const tables = [...catalog.matchAll(/create table if not exists public\.(\w+) \(([\s\S]*?)\n\);/g)].map(([, name, body]) => ({ name, body }));

test("el catálogo tiene sus cinco tablas, cada una de un sitio y solo para el servidor", () => {
  assert.ok(catalogStart !== -1 && catalogEnd > catalogStart, "falta el catálogo de Hāzsheiel en schema.sql");
  assert.deepEqual(tables.map(item => item.name), ["music_artists", "music_albums", "music_categories", "music_tracks", "music_track_categories"]);
  for (const { name, body } of tables) {
    assert.match(body, /site_id text not null references public\.sites \(id\)/, `${name}: site_id`);
    assert.ok(catalog.includes(`alter table public.${name} enable row level security;`), `${name}: RLS`);
    assert.ok(catalog.includes(`revoke all on public.${name} from anon, authenticated;`), `${name}: revoke`);
  }
});

test("la base acepta los mismos largos y rangos que el dominio", () => {
  const body = (name: string) => tables.find(item => item.name === name)!.body;
  assert.ok(body("music_artists").includes(`char_length(name) between 1 and ${musicLimits.name}`));
  assert.ok(body("music_categories").includes(`char_length(name) between 1 and ${musicLimits.name}`));
  assert.ok(body("music_albums").includes(`char_length(title) between 1 and ${musicLimits.title}`));
  assert.ok(body("music_albums").includes(`year between ${musicLimits.minYear} and ${musicLimits.maxYear}`));
  assert.ok(body("music_tracks").includes(`char_length(title) between 1 and ${musicLimits.title}`));
  assert.ok(body("music_tracks").includes(`track_number between 1 and ${musicLimits.trackNumber}`));
  assert.ok(body("music_tracks").includes(`duration_seconds between 1 and ${musicLimits.duration}`));
  assert.ok(body("music_tracks").includes("check (not published or (audio_path is not null and duration_seconds is not null))"));
});

test("el bucket de audio es privado, de hasta 30 MB y solo con los formatos del dominio", () => {
  assert.ok(catalog.includes(`values ('audio', 'audio', false, ${maxAudioBytes}, array[${audioFormats.map(format => `'${format.type}'`).join(", ")}])`));
  assert.ok(catalog.includes("do update set public = false"));
});

const listeningStart = schema.indexOf("-- Escuchas y favoritas de Hāzsheiel (modules/music");
const listeningEnd = schema.indexOf("-- Fin de las escuchas y favoritas de Hāzsheiel.");
const listening = schema.slice(listeningStart, listeningEnd);

test("favoritas, pedidos de audio y escuchas son de un sitio, solo para el servidor, y sus funciones también", () => {
  assert.ok(listeningStart !== -1 && listeningEnd > listeningStart, "faltan las escuchas de Hāzsheiel en schema.sql");
  const names = [...listening.matchAll(/create table if not exists public\.(\w+) \(([\s\S]*?)\n\);/g)].map(([, name, body]) => ({ name, body }));
  assert.deepEqual(names.map(item => item.name), ["music_favorites", "music_stream_grants", "music_plays"]);
  for (const { name, body } of names) {
    assert.match(body, /site_id text not null references public\.sites \(id\)/, `${name}: site_id`);
    assert.match(body, /track_id uuid not null references public\.music_tracks \(id\) on delete cascade/, `${name}: canción`);
    assert.ok(listening.includes(`alter table public.${name} enable row level security;`), `${name}: RLS`);
    assert.ok(listening.includes(`revoke all on public.${name} from anon, authenticated;`), `${name}: revoke`);
  }
  for (const fn of ["music_stream_grant(text, uuid, text, integer)", "music_record_play(text, uuid, text, uuid)", "music_top_tracks(text, integer, integer)"]) {
    assert.ok(listening.includes(`revoke execute on function public.${fn} from public, anon, authenticated;`), `${fn}: revoke`);
    assert.ok(listening.includes(`grant execute on function public.${fn} to service_role;`), `${fn}: grant`);
  }
  assert.equal((listening.match(/set search_path = ''/g) ?? []).length, 3);
});

test("una escucha cuenta una vez por pedido de audio, a los 30 segundos o a la mitad", () => {
  assert.ok(listening.includes("least(30, length_seconds / 2.0)"));
  assert.ok(listening.includes("make_interval(secs => length_seconds + 600)"));
  assert.ok(listening.includes("p.played_at >= granted"));
  assert.ok(listening.includes("where t.site_id = p_site and t.id = p_track and t.published and t.audio_path is not null"));
});

const metricsStart = schema.indexOf("-- Métricas de Hāzsheiel (modules/music");
const metricsEnd = schema.indexOf("-- Fin de las métricas de Hāzsheiel.");
const metrics = schema.slice(metricsStart, metricsEnd);

test("las métricas de la demo son de un sitio, solo para el servidor, y sus funciones también", () => {
  assert.ok(metricsStart !== -1 && metricsEnd > metricsStart, "faltan las métricas de Hāzsheiel en schema.sql");
  assert.match(metrics, /create table if not exists public\.music_demo_events \([\s\S]*?site_id text not null references public\.sites \(id\)/);
  assert.ok(metrics.includes("alter table public.music_demo_events enable row level security;"));
  assert.ok(metrics.includes("revoke all on public.music_demo_events from anon, authenticated;"));
  for (const fn of ["music_demo_mark(text, uuid, text, text)", "music_demo_conversion(text, uuid, uuid, text)", "music_metrics_report(text, integer)"]) {
    assert.ok(metrics.includes(`revoke execute on function public.${fn} from public, anon, authenticated;`), `${fn}: revoke`);
    assert.ok(metrics.includes(`grant execute on function public.${fn} to service_role;`), `${fn}: grant`);
  }
  assert.equal((metrics.match(/set search_path = ''/g) ?? []).length, 3);
  assert.equal((metrics.match(/security invoker/g) ?? []).length, 3);
});

test("cada persona cuenta una vez por canción y día en la demo, una invitación necesita una demo reciente y la base decide si la cuenta es nueva", () => {
  assert.ok(metrics.includes("primary key (site_id, kind, listener, track_id, day)"));
  assert.ok(metrics.includes("g.created_at >= now() - interval '10 minutes'"));
  assert.ok(metrics.includes("when born >= now() - interval '2 hours' then 'signup' else 'signin'"));
  assert.ok(metrics.includes("e.kind in ('signup', 'signin')"), "una cuenta vuelve de la invitación una sola vez");
});
