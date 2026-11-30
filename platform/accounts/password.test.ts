import assert from "node:assert/strict";
import { test } from "node:test";
import { hashPassword, passwordProblem, verifyPassword } from "./password.ts";

test("la contraseña se guarda como hash con sal propia y se verifica", async () => {
  const stored = await hashPassword("una clave larga");
  assert.match(stored, /^scrypt\$16384\$8\$1\$[\w-]+\$[\w-]+$/);
  assert.doesNotMatch(stored, /una clave larga/);
  assert.notEqual(stored, await hashPassword("una clave larga"));
  assert.equal(await verifyPassword("una clave larga", stored), true);
  assert.equal(await verifyPassword("otra clave", stored), false);
});

test("un hash mal formado o con parámetros fuera de rango nunca coincide", async () => {
  assert.equal(await verifyPassword("x", "texto"), false);
  assert.equal(await verifyPassword("x", ["scrypt", 9999999, 8, 1, "abc", "def"].join("$")), false);
  assert.equal(await verifyPassword("x", ["scrypt", 16384, 8, 1, "abc", "corto"].join("$")), false);
});

test("una contraseña nueva tiene entre 8 y 200 caracteres", () => {
  assert.match(passwordProblem("corta") ?? "", /al menos 8/);
  assert.equal(passwordProblem("suficiente"), null);
  assert.match(passwordProblem("a".repeat(201)) ?? "", /hasta 200/);
});
