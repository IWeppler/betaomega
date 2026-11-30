import assert from "node:assert/strict";
import { test } from "node:test";
import { pickSpanishVoice, speechPieces, strategySpeech } from "./speech.ts";

test("un texto corto queda en una sola pieza y sin espacios de más", () => {
  assert.deepEqual(speechPieces("  Hola.   Chau.  "), ["Hola. Chau."]);
  assert.deepEqual(speechPieces("   "), []);
});

test("un texto largo se corta al final de una oración y ninguna pieza pasa el máximo", () => {
  const text = "Primera oración bastante larga. Segunda oración también larga. Tercera.";
  const pieces = speechPieces(text, 40);
  assert.deepEqual(pieces, ["Primera oración bastante larga.", "Segunda oración también larga. Tercera."]);
  for (const piece of speechPieces("palabra ".repeat(200), 50)) assert.ok(piece.length <= 50);
});

test("una oración larga se corta por comas y una palabra enorme por su largo", () => {
  assert.deepEqual(speechPieces("uno dos tres, cuatro cinco seis, siete", 15), ["uno dos tres,", "cuatro cinco", "seis, siete"]);
  assert.deepEqual(speechPieces("a".repeat(25), 10), ["a".repeat(10), "a".repeat(10), "a".repeat(5)]);
});

test("se lee todo lo que muestra la página, en su orden y cada parte aparte, y lo vacío no se lee", () => {
  const strategy = { name: "Postergar", description: "Se pospone lo importante.", examples: ["Estudiar a último momento"], solutionText: "Hacerlo hoy.", witnessSolutionText: "" };
  assert.deepEqual(strategySpeech(strategy), [
    "Postergar.", "Descripción.", "Se pospone lo importante.", "Ejemplos.", "Ejemplo 1. Estudiar a último momento",
    "Solución para uno mismo (si yo poseo el enemigo estratégico).", "Hacerlo hoy.",
  ]);
  assert.deepEqual(strategySpeech({ ...strategy, description: "", examples: [], solutionText: "" }), ["Postergar."]);
});

test("se elige una voz de Argentina, si no una latinoamericana, si no cualquier español", () => {
  const voice = (lang: string) => ({ lang });
  assert.equal(pickSpanishVoice([voice("en-US"), voice("es-ES"), voice("es-AR")])?.lang, "es-AR");
  assert.equal(pickSpanishVoice([voice("es-ES"), voice("es_MX")])?.lang, "es_MX");
  assert.equal(pickSpanishVoice([voice("es-ES")])?.lang, "es-ES");
  assert.equal(pickSpanishVoice([voice("en-US"), voice("pt-BR")]), null);
});
