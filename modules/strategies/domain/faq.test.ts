import assert from "node:assert/strict";
import { test } from "node:test";
import { faq, severityScale } from "./faq.ts";
import { cleanStrategyList, severities } from "./strategy.ts";

test("las preguntas tienen ancla propia y respuesta", () => {
  assert.equal(new Set(faq.map(entry => entry.id)).size, faq.length);
  for (const entry of faq) assert.ok(entry.question.endsWith("?") && entry.answer.length > 0, entry.id);
  assert.ok(faq.some(entry => entry.id === "dificultad"), "el filtro enlaza a #dificultad");
});

test("la respuesta de la dificultad explica los tres niveles, en el orden de la escala", () => {
  assert.deepEqual(severityScale.map(level => level.severity), [...severities]);
  for (const level of severityScale) assert.ok(level.meaning.length > 0, level.severity);
});

test("ninguna estrategia puede tomar la dirección de las preguntas", () => {
  const list = cleanStrategyList({ revision: 0, severityScale: 2, strategies: [{ id: "a", name: "Preguntas", severity: "leve", published: false }] });
  assert.equal(list.strategies[0].slug, "preguntas-2");
});
