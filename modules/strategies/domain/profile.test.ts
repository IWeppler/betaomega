import assert from "node:assert/strict";
import { test } from "node:test";
import { profileVotes, voteTally } from "./profile.ts";
import type { Strategy } from "./strategy.ts";

const strategy = (id: string, over: Partial<Strategy> = {}): Strategy => ({
  id, slug: id, name: `Estrategia ${id}`, severity: "leve", description: "d", examples: ["e"], solutionText: `Para mí ${id}`,
  witnessSolutionText: `Al verla ${id}`, solutions: [], published: true, ...over,
});

test("cada voto trae la solución que le corresponde: para uno mismo o para cuando se presencia", () => {
  const [self, other] = profileVotes([{ strategyId: "a", kind: "self" }, { strategyId: "b", kind: "other" }], [strategy("a"), strategy("b")]);
  assert.equal(self.label, "Me identifiqué");
  assert.equal(self.solution?.text, "Para mí a");
  assert.match(self.solution?.heading ?? "", /^Solución para uno mismo/);
  assert.equal(other.label, "Identifiqué");
  assert.equal(other.solution?.text, "Al verla b");
  assert.match(other.solution?.heading ?? "", /^Solución para cuando presencias/);
});

test("una estrategia que ya no está publicada no aparece, y una solución vacía queda en null", () => {
  const votes = profileVotes([{ strategyId: "x", kind: "self" }, { strategyId: "a", kind: "other" }], [strategy("a", { witnessSolutionText: "  " })]);
  assert.equal(votes.length, 1);
  assert.equal(votes[0].solution, null);
});

test("el resumen del perfil cuenta los votos de cada tipo", () => {
  assert.deepEqual(voteTally([{ kind: "self" }, { kind: "other" }, { kind: "self" }]), { self: 2, other: 1, total: 3 });
  assert.deepEqual(voteTally([]), { self: 0, other: 0, total: 0 });
});
