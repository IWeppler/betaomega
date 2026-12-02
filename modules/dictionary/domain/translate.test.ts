import assert from "node:assert/strict";
import test from "node:test";
import type { EntryInput } from "./entry.ts";
import { buildIndex, meaningKeys, missingWords, resultText, segment, translate } from "./translate.ts";

const entry = (word: string, meaning: string, kind: EntryInput["kind"] = "sustantivo"): EntryInput => ({ word, meaning, kind, note: "" });
const dictionary = [
  entry("iqusa", "agua"),
  entry("helun", "caminar, andar", "verbo"),
  entry("mor", "sol (el astro)"),
  entry("ta", "el", "articulo"),
  entry("vaha", "buenos días", "frase"),
  entry("buen", "bueno", "adjetivo"),
  entry("lux", "luz"),
  entry("kan", "canción"),
];
const toYh = buildIndex(dictionary, "es-yh");

test("un significado se busca por cada una de sus formas, sin lo que va entre paréntesis", () => {
  assert.deepEqual(meaningKeys("Caminar, andar; ir / marchar"), ["caminar", "andar", "ir", "marchar"]);
  assert.deepEqual(meaningKeys("sol (el astro)"), ["sol"]);
  assert.deepEqual(meaningKeys("¡Buenos días!"), ["buenos dias"]);
});

test("traduce palabra por palabra y deja los espacios y la puntuación", () => {
  const pieces = translate("El sol, el agua.", toYh);
  assert.equal(resultText(pieces), "ta mor, ta iqusa.");
  assert.deepEqual(missingWords(pieces), []);
});

test("una frase cargada como una sola entrada gana a sus palabras sueltas", () => {
  const pieces = translate("Buenos días, sol", toYh);
  assert.equal(resultText(pieces), "vaha, mor");
  assert.equal(pieces[0].kind === "match" && pieces[0].source, "Buenos días");
});

test("una frase no cruza la puntuación", () => {
  // Without the phrase, «Buenos» is found as the plural of «bueno» and «Días» is missing.
  const pieces = translate("Buenos. Días", toYh);
  assert.equal(resultText(pieces), "buen. Días");
  assert.deepEqual(missingWords(pieces), ["días"]);
});

test("lo que falta queda como está y se lista una vez", () => {
  const pieces = translate("El perro y el perro", toYh);
  assert.equal(resultText(pieces), "ta perro y ta perro");
  assert.deepEqual(missingWords(pieces), ["perro", "y"]);
});

test("sin tildes ni mayúsculas, y los plurales se encuentran como aproximados", () => {
  const pieces = translate("CANCIÓN aguas luces canciones", toYh).filter(p => p.kind === "match");
  assert.deepEqual(pieces.map(p => p.kind === "match" && [p.target, p.approximate]), [["kan", false], ["iqusa", true], ["lux", true], ["kan", true]]);
});

test("cualquiera de las formas de un significado traduce", () => {
  assert.equal(resultText(translate("caminar y andar", toYh)), "helun y helun");
});

test("del yhwhnez al español lee las palabras", () => {
  const toEs = buildIndex(dictionary, "yh-es");
  assert.equal(resultText(translate("Ta iqusa vaha", toEs)), "el agua buenos días");
});

test("con dos palabras para el mismo significado usa la primera en orden alfabético y guarda las otras", () => {
  const index = buildIndex([entry("zul", "agua"), entry("aqa", "agua")], "es-yh");
  const [piece] = translate("agua", index);
  assert.ok(piece.kind === "match");
  assert.equal(piece.target, "aqa");
  assert.deepEqual(piece.entries.map(e => e.word), ["aqa", "zul"]);
});

test("el chino se corta en palabras aunque no tenga espacios", () => {
  const words = segment("我喜欢水", "zh").filter(part => part.word).map(part => part.text);
  assert.ok(words.length >= 2, `se esperaban varias palabras: ${words.join("|")}`);
  assert.equal(words.join(""), "我喜欢水");
});
