import assert from "node:assert/strict";
import { test } from "node:test";
import { convertPercentage, etherFrequency, findFrequencies, frequencies, frequencyCount, frequencyLabel } from "./conversion.ts";

const ether = frequencies[etherFrequency - 1];
const laar = frequencies[1];
const vation = frequencies[2];
const last = frequencies[frequencyCount - 1];

test("el catálogo asigna un nombre único a cada una de las 144 frecuencias en orden", () => {
  assert.equal(frequencies.length, 144);
  assert.equal(new Set(frequencies.map(frequency => frequency.name)).size, 144);
  for (const [index, frequency] of frequencies.entries()) {
    assert.equal(frequency.number, index + 1);
    assert.ok(frequency.name.trim());
  }
  assert.deepEqual(frequencies.slice(0, 9).map(frequency => frequency.name), [
    "ĖTER", "LAÅR", "VATIØN", "KÕVAK", "HYÖXZ", "IØVANNY", "VĒLLEZIEL", "LÏZIR", "ÎĒKEVELLEZIEL",
  ]);
  assert.equal(frequencyLabel(last), "YHWHREMZERGERSHAMURŪT · 144");
  assert.deepEqual(frequencies.filter(frequency => frequency.name.endsWith(" (?)")).map(frequency => frequency.number), [
    47, 48, 69, 77, 94, 99,
  ]);
});

test("el buscador encuentra frecuencias por número y por nombre con o sin caracteres especiales", () => {
  assert.deepEqual(findFrequencies("eter"), [ether]);
  assert.deepEqual(findFrequencies("vation"), [vation]);
  assert.deepEqual(findFrequencies(" IekeVelleziel "), [frequencies[8]]);
  assert.deepEqual(findFrequencies("velleziel"), [frequencies[6], frequencies[8]]);
  assert.deepEqual(findFrequencies("nokkotaeremaroquinamariselse"), [frequencies[11]]);
  assert.deepEqual(findFrequencies("CUARA$ZAI"), [frequencies[95]]);
  assert.deepEqual(findFrequencies("144"), [last]);
  assert.deepEqual(findFrequencies("145"), []);
});

test("cada salto hacia adelante divide el porcentaje por dos y cada salto hacia atrás lo duplica", () => {
  assert.equal(convertPercentage("100", ether, laar), 50);
  assert.equal(convertPercentage("100", laar, ether), 200);
  assert.equal(convertPercentage("100", laar, vation), 50);
  assert.equal(convertPercentage("100", ether, vation), 25);
  assert.equal(convertPercentage("100", vation, ether), 400);
});

test("cada frecuencia equivale al 100% de sí misma en las 144 combinaciones de la diagonal", () => {
  for (const frequency of frequencies) {
    assert.equal(convertPercentage("100", frequency, frequency), 100);
  }
  assert.equal(convertPercentage("42,5", ether, ether), 42.5);
  assert.equal(convertPercentage("0", last, ether), 0);
});

test("los 143 saltos entre ĖTER y la frecuencia 144 conservan un resultado calculable en ambos sentidos", () => {
  assert.equal(convertPercentage("100", ether, last), 100 / 2 ** 143);
  assert.equal(convertPercentage("100", last, ether), 100 * 2 ** 143);
});

test("el porcentaje admite coma o punto y distingue cero de una entrada inválida", () => {
  assert.equal(convertPercentage(",5", ether, laar), 0.25);
  assert.equal(convertPercentage(".5", laar, ether), 1);
  for (const value of ["", " ", "-", ".", "1,2,3", "2%", "1e10", "9".repeat(400)]) {
    assert.equal(convertPercentage(value, ether, last), null);
  }
});
