import assert from "node:assert/strict";
import test from "node:test";
import { cleanReport, guessKind, maxReportWords, reportDrafts, reportNote } from "./report.ts";

test("solo se piden palabras sueltas en español, en minúscula y sin repetir", () => {
  assert.deepEqual(cleanReport({ words: [" Perro ", "perro", "Ñandú", "corre-caminos"] }), ["perro", "ñandú", "corre-caminos"]);
  for (const bad of [null, {}, { words: [] }, { words: "perro" }, { words: ["dos palabras"] }, { words: ["perro1"] }, { words: ["<b>"] }, { words: [7] }, { words: ["a".repeat(41)] }]) {
    assert.throws(() => cleanReport(bad));
  }
  assert.throws(() => cleanReport({ words: Array.from({ length: maxReportWords + 1 }, (_, n) => `palabra${"a".repeat(n)}`.replace(/\d/g, "")) }), /hasta/);
});

test("un pedido se vuelve borrador solo si ninguna palabra ya tiene ese significado", () => {
  const existing = [{ meaning: "Agua" }, { meaning: "Caminar, andar" }, { meaning: "Luna" }];
  const drafts = reportDrafts(["agua", "andar", "perro", "correr"], existing);
  assert.deepEqual(drafts.map(d => d.meaning), ["perro", "correr"]);
  assert.ok(drafts.every(d => d.word === "" && d.note === reportNote));
  assert.equal(guessKind("correr"), "verbo");
  assert.equal(guessKind("perro"), "sustantivo");
  assert.equal(guessKind("mar"), "sustantivo");
});
