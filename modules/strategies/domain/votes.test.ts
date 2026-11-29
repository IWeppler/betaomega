import assert from "node:assert/strict";
import { test } from "node:test";
import { cleanVote, cleanVoteCounts, cleanVoteTotals, nextVote, withVote } from "./votes.ts";

test("un voto válido trae la estrategia y una de las dos opciones, o null para quitarlo", () => {
  assert.deepEqual(cleanVote({ strategyId: "abc-1", kind: "self" }), { strategyId: "abc-1", kind: "self" });
  assert.deepEqual(cleanVote({ strategyId: "abc-1", kind: "other" }), { strategyId: "abc-1", kind: "other" });
  assert.deepEqual(cleanVote({ strategyId: "abc-1", kind: null }), { strategyId: "abc-1", kind: null });
});

test("un voto con otra opción, sin opción o con una estrategia rara se rechaza", () => {
  assert.throws(() => cleanVote({ strategyId: "abc", kind: "both" }));
  assert.throws(() => cleanVote({ strategyId: "abc" }));
  assert.throws(() => cleanVote({ strategyId: "../otra", kind: "self" }));
  assert.throws(() => cleanVote({ strategyId: "x".repeat(101), kind: "self" }));
  assert.throws(() => cleanVote(null));
  assert.throws(() => cleanVote([]));
});

test("los conteos raros de la base cuentan como cero y una elección desconocida como ninguna", () => {
  assert.deepEqual(cleanVoteCounts({ self: 3, other: 1, mine: "other" }), { self: 3, other: 1, mine: "other" });
  assert.deepEqual(cleanVoteCounts({ self: -2, other: "5", mine: "both" }), { self: 0, other: 0, mine: null });
  assert.deepEqual(cleanVoteCounts(null), { self: 0, other: 0, mine: null });
  assert.deepEqual(cleanVoteTotals({ a: { self: 2, other: 0 }, b: { self: "x" } }), { a: { self: 2, other: 0 }, b: { self: 0, other: 0 } });
  assert.deepEqual(cleanVoteTotals([]), {});
});

test("apretar la opción elegida la quita y apretar la otra la cambia", () => {
  assert.equal(nextVote(null, "self"), "self");
  assert.equal(nextVote("self", "self"), null);
  assert.equal(nextVote("self", "other"), "other");
});

test("el conteo previo suma el voto nuevo y resta el anterior, sin bajar de cero", () => {
  assert.deepEqual(withVote({ self: 4, other: 2, mine: null }, "self"), { self: 5, other: 2, mine: "self" });
  assert.deepEqual(withVote({ self: 5, other: 2, mine: "self" }, "other"), { self: 4, other: 3, mine: "other" });
  assert.deepEqual(withVote({ self: 4, other: 3, mine: "other" }, null), { self: 4, other: 2, mine: null });
  assert.deepEqual(withVote({ self: 0, other: 0, mine: "self" }, null), { self: 0, other: 0, mine: null });
});
