import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { voteKinds } from "./domain/votes.ts";

// No test database (docs/ROADMAP.md §5): these read the strategy votes' section of supabase/schema.sql as text and guard the conventions of
// docs/CONVENTIONS.md §6 and the agreements with the domain.
const schema = readFileSync(new URL("../../supabase/schema.sql", import.meta.url), "utf8");
const start = schema.indexOf("-- Votos de las estrategias (modules/strategies)");
const end = schema.indexOf("-- Fin de los votos de las estrategias.");
assert.ok(start !== -1 && end > start, "falta la sección de los votos en schema.sql");
const votes = schema.slice(start, end);
const tables = [...votes.matchAll(/create table if not exists public\.(\w+) \(([\s\S]*?)\n\);/g)].map(([, name, body]) => ({ name, body }));
const functions = [...votes.matchAll(/create or replace function public\.(\w+)\(([^)]*)\)[\s\S]*?as \$\$([\s\S]*?)\$\$;/g)].map(([, name, params, body]) => ({ name, params, body }));

test("la tabla de votos es de un sitio y solo entra el servidor", () => {
  assert.deepEqual(tables.map(item => item.name), ["strategy_votes"]);
  for (const { name, body } of tables) {
    assert.match(body, /site_id text not null references public\.sites \(id\)/, `${name}: site_id`);
    assert.ok(votes.includes(`alter table public.${name} enable row level security;`), `${name}: RLS`);
    assert.ok(votes.includes(`revoke all on public.${name} from anon, authenticated;`), `${name}: revoke`);
  }
});

test("la base acepta las mismas dos opciones que el dominio", () => {
  assert.ok(tables[0].body.includes(`kind in (${voteKinds.map(kind => `'${kind.id}'`).join(", ")})`));
});

test("las funciones de votos reciben primero el sitio, leen solo el suyo y solo las llama el servidor", () => {
  assert.deepEqual(functions.map(fn => fn.name).sort(), ["strategy_vote", "strategy_vote_counts", "strategy_vote_totals"]);
  for (const { name, params, body } of functions) {
    assert.match(params, /^\s*p_site text/, `${name}: primer argumento`);
    if (/\bfrom public\./.test(body)) assert.match(body, /site_id = p_site/, `${name}: filtro por sitio`);
    assert.ok(votes.includes(`revoke execute on function public.${name}(`), `${name}: revoke`);
    assert.ok(votes.split("\n").some(line => line.startsWith(`grant execute on function public.${name}(`) && line.endsWith(") to service_role;")), `${name}: grant`);
  }
});

test("correr la sección de votos de nuevo no falla", () => {
  assert.doesNotMatch(votes, /create table public\./);
  assert.doesNotMatch(votes, /create (unique )?index (?!if not exists)/);
});
