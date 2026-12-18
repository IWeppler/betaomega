import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { entryLimits, wordKindIds } from "./domain/entry.ts";

// No test database (docs/ROADMAP.md §5): these read the dictionary's section of supabase/schema.sql as text and guard the conventions of
// docs/CONVENTIONS.md §6 and the agreements with the domain.
const schema = readFileSync(new URL("../../supabase/schema.sql", import.meta.url), "utf8");
const start = schema.indexOf("-- Diccionario de Iqusion (modules/dictionary)");
const end = schema.indexOf("-- Fin del diccionario.");
assert.ok(start !== -1 && end > start, "falta la sección del diccionario en schema.sql");
const section = schema.slice(start, end);
const tables = [...section.matchAll(/create table if not exists public\.(\w+) \(([\s\S]*?)\n\);/g)].map(([, name, body]) => ({ name, body }));

test("la tabla del diccionario es de un sitio y solo entra el servidor", () => {
  assert.deepEqual(tables.map(item => item.name), ["dictionary_entries"]);
  for (const { name, body } of tables) {
    assert.match(body, /site_id text not null references public\.sites \(id\)/, `${name}: site_id`);
    assert.ok(section.includes(`alter table public.${name} enable row level security;`), `${name}: RLS`);
    assert.ok(section.includes(`revoke all on public.${name} from anon, authenticated;`), `${name}: revoke`);
  }
});

test("la base acepta los mismos tipos de palabra y los mismos largos que el dominio", () => {
  const body = tables[0].body;
  const kinds = wordKindIds.map(kind => `'${kind}'`).join(", ");
  assert.ok(schema.slice(end).includes(`alter table public.dictionary_entries
  drop constraint if exists dictionary_entries_kind_check,
  add constraint dictionary_entries_kind_check check (kind in (${kinds})) not valid;
alter table public.dictionary_entries validate constraint dictionary_entries_kind_check;`));
  assert.ok(body.includes(`char_length(word) between 0 and ${entryLimits.word}`));
  assert.ok(body.includes(`char_length(meaning) between 1 and ${entryLimits.meaning}`));
  assert.ok(body.includes(`char_length(note) <= ${entryLimits.note}`));
});

test("una misma palabra con el mismo significado entra una sola vez por sitio", () => {
  assert.match(section, /create unique index if not exists \w+ on public\.dictionary_entries \(site_id, lower\(word\), lower\(meaning\)\);/);
});

test("un borrador (significado sin palabra en yhwhnez) entra también en las tablas ya creadas", () => {
  assert.ok(section.includes("alter table public.dictionary_entries drop constraint if exists dictionary_entries_word_check;"));
  assert.ok(section.includes(`add constraint dictionary_entries_word_check check (char_length(word) between 0 and ${entryLimits.word});`));
});
