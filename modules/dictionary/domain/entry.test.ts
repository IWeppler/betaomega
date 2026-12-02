import assert from "node:assert/strict";
import test from "node:test";
import { byWord, cleanEntries, cleanEntryInput, DictionaryValidationError, displayWord, entryName, filterEntries, isDraft, isRequested, kindCounts, requestedNote, searchKey, wordKindIds, type EntryInput } from "./entry.ts";

const entry = (word: string, meaning: string, kind: EntryInput["kind"] = "sustantivo"): EntryInput => ({ word, meaning, kind, note: "" });

test("una entrada se limpia: sin espacios de más y en una sola línea la palabra y el significado", () => {
  assert.deepEqual(cleanEntryInput({ word: "  iq   usa ", meaning: "\tagua\n clara ", kind: "sustantivo", note: " nota \n" }),
    { word: "iq usa", meaning: "agua clara", kind: "sustantivo", note: "nota" });
});

test("una entrada sin significado, sin tipo válido o demasiado larga se rechaza", () => {
  const good = { word: "iq", meaning: "agua", kind: "verbo", note: "" };
  for (const bad of [null, { ...good, meaning: "" }, { ...good, kind: "otro" }, { ...good, word: "a".repeat(121) }, { ...good, meaning: "a".repeat(301) }, { ...good, note: "a".repeat(1001) }]) {
    assert.throws(() => cleanEntryInput(bad), DictionaryValidationError);
  }
});

test("la búsqueda no distingue tildes ni mayúsculas", () => {
  assert.equal(searchKey("  Canción "), "cancion");
});

test("se busca en los dos idiomas: primero lo exacto, después lo que empieza igual y al final lo que lo contiene", () => {
  const list = [entry("zaqua", "agua salada"), entry("aqu", "agua"), entry("hel", "paraguas"), entry("mor", "sol")];
  assert.deepEqual(filterEntries(list, { query: "agua" }).map(e => e.word), ["aqu", "zaqua", "hel"]);
  assert.deepEqual(filterEntries(list, { query: "MOR" }).map(e => e.word), ["mor"]);
  assert.deepEqual(filterEntries(list, { query: "xyz" }), []);
});

test("sin búsqueda, la lista va en orden alfabético; con un tipo, solo ese tipo", () => {
  const list = [entry("zeta", "z", "verbo"), entry("Ábaco", "a"), entry("beta", "b", "verbo")];
  assert.deepEqual(filterEntries(list, {}).map(e => e.word), ["Ábaco", "beta", "zeta"]);
  assert.deepEqual(filterEntries(list, { kind: "verbo" }).map(e => e.word), ["beta", "zeta"]);
  assert.deepEqual(filterEntries(list, { kind: "verbo", query: "z" }).map(e => e.word), ["zeta"]);
});

test("se cuentan las entradas de cada tipo, con cero en los que no tienen", () => {
  const counts = kindCounts([entry("a", "a"), entry("b", "b"), entry("c", "c", "frase")]);
  assert.equal(counts.sustantivo, 2);
  assert.equal(counts.frase, 1);
  assert.equal(counts.verbo, 0);
  assert.deepEqual(Object.keys(counts), wordKindIds);
});

test("lo que llega mal formado del servidor se descarta", () => {
  const id = "0b4b2b7e-1d9a-4c3e-9a51-6c2f0e4d8a11";
  assert.deepEqual(cleanEntries([{ id, word: "iq", meaning: "agua", kind: "verbo", revision: 3 }, { id: "x", word: "a", meaning: "b", kind: "verbo" }, null]),
    [{ id, word: "iq", meaning: "agua", kind: "verbo", note: "", revision: 3 }]);
  assert.deepEqual(cleanEntries("nada"), []);
});

test("sin palabra en yhwhnez es un borrador: va al final de la lista y se filtra aparte", () => {
  const draft = cleanEntryInput({ word: " ", meaning: "luna", kind: "sustantivo" });
  assert.equal(draft.word, "");
  assert.ok(isDraft(draft));
  assert.equal(entryName(draft), "luna");
  const all = [draft, entry("zor", "sol"), entry("abu", "agua")];
  assert.deepEqual([...all].sort(byWord).map(e => e.meaning), ["agua", "sol", "luna"]);
  assert.deepEqual(filterEntries(all, { status: "drafts" }).map(e => e.meaning), ["luna"]);
  assert.deepEqual(filterEntries(all, { status: "done" }).map(e => e.meaning), ["agua", "sol"]);
  assert.deepEqual(filterEntries(all, { query: "lun" }).map(e => e.meaning), ["luna"]);
});

test("las pedidas en el traductor son borradores con su nota, y tienen su filtro", () => {
  const asked = { ...entry("", "perro"), note: requestedNote };
  const loaded = entry("", "gato");
  const done = { ...entry("iqusa", "agua"), note: requestedNote };
  assert.ok(isRequested(asked));
  assert.ok(!isRequested(loaded));
  assert.ok(!isRequested(done));
  assert.deepEqual(filterEntries([asked, loaded, done], { status: "requested" }).map(item => item.meaning), ["perro"]);
  assert.equal(filterEntries([asked, loaded, done], { status: "drafts" }).length, 2);
});

test("displayWord leaves only the first letter in capitals", () => {
  assert.equal(displayWord("HAKUNA"), "Hakuna");
  assert.equal(displayWord("ÑANDÚ RÁPIDO"), "Ñandú rápido");
  assert.equal(displayWord("kawa"), "Kawa");
  assert.equal(displayWord(""), "");
});
