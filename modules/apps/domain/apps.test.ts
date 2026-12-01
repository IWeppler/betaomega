import assert from "node:assert/strict";
import test from "node:test";
import { AppValidationError, parseAppSwitch, switchedMessage } from "./apps.ts";

test("un cambio lleva la aplicación y uno solo de los dos interruptores", () => {
  assert.deepEqual(parseAppSwitch({ id: "iqusion", active: true }), { id: "iqusion", switch: "active", on: true });
  assert.deepEqual(parseAppSwitch({ id: "nekurel", listed: false, extra: 1 }), { id: "nekurel", switch: "listed", on: false });
});

test("un cambio sin id válido, sin interruptor, con los dos o sin estado se rechaza", () => {
  for (const body of [null, {}, { id: "IQ", active: true }, { id: "../sites", active: true }, { id: "iqusion" }, { id: "iqusion", active: "true" }, { id: "iqusion", active: true, listed: true }]) {
    assert.throws(() => parseAppSwitch(body), AppValidationError);
  }
});

test("el aviso dice qué pasó", () => {
  assert.match(switchedMessage("Iqusion", "active", true), /publicada/);
  assert.match(switchedMessage("Iqusion", "active", false), /ya no puede entrar/);
  assert.match(switchedMessage("Ñekurel", "listed", false), /sigue funcionando/);
  assert.match(switchedMessage("Ñekurel", "listed", true), /aparece en la página de apps/);
});
