import assert from "node:assert/strict";
import { test } from "node:test";
import { applyStrategyChange, blankStrategy, neighborsOf, bySeverity, cleanStrategyChange,cleanStrategyList, excerptOf, matchesQuery, searchKeyOf, psalmOf, sortStrategies, publishedStrategies, solutionsOf, stampPublished, StrategyValidationError, withoutStrategy, withStrategy, type Strategy } from "./strategy.ts";

const cover = "/api/images/katawmgil/0b4b2b7e-1d9a-4c3e-9a51-6c2f0e4d8a11.webp";
const hover = "/api/images/katawmgil/8f1d2c3b-4a5e-4f60-8b7c-9d0e1f2a3b4c.webp";
const complete = (over: Partial<Strategy> = {}): Strategy => ({
  id: "a", slug: "", name: "Postergar", cover, hover, severity: "grave",
  description: "Se pospone lo importante.", examples: ["Estudiar la noche anterior"], solutionText: "", witnessSolutionText: "", solutions: ["voz-1"], published: true, ...over,
});
const list = (...strategies: unknown[]) => cleanStrategyList({ revision: 0, severityScale: 2, strategies });

test("una estrategia completa se publica y recibe su dirección a partir del nombre", () => {
  const [strategy] = list(complete({ name: "Hacer  todo   a la vez" })).strategies;
  assert.equal(strategy.slug, "hacer-todo-a-la-vez");
  assert.equal(strategy.name, "Hacer todo a la vez");
});

test("una estrategia no puede tomar la dirección del listado", () => {
  assert.equal(list(complete({ name: "Enemigos" })).strategies[0].slug, "enemigos-2");
  assert.throws(() => list(complete({ slug: "enemigos" })), /Dirección inválida/);
});

test("dos estrategias con el mismo nombre reciben direcciones distintas", () => {
  const { strategies } = list(complete({ id: "a" }), complete({ id: "b" }));
  assert.deepEqual(strategies.map(s => s.slug), ["postergar", "postergar-2"]);
});

test("una dirección ya guardada se conserva aunque cambie el nombre", () => {
  assert.equal(list(complete({ slug: "postergar", name: "Postergar siempre" })).strategies[0].slug, "postergar");
});

test("para publicar hacen falta las dos imágenes, la descripción y un ejemplo", () => {
  assert.throws(() => list(complete({ hover: undefined, examples: [] })), (error: Error) =>
    error instanceof StrategyValidationError && /imagen al pasar el puntero y al menos un ejemplo\.$/.test(error.message));
});

test("la solución tiene texto y link, los dos opcionales, y una guardada antes del texto se lee con el texto vacío", () => {
  const [bare] = list(complete({ solutionText: "", solutions: [] })).strategies;
  assert.equal(bare.published, true);
  const [textOnly] = list(complete({ solutionText: "  Hacerlo hoy.  ", solutions: [] })).strategies;
  assert.equal(textOnly.solutionText, "Hacerlo hoy.");
  const old: Record<string, unknown> = { ...complete() };
  delete old.solutionText;
  assert.equal(list(old).strategies[0].solutionText, "");
  assert.throws(() => list(complete({ solutionText: "a".repeat(5001) })), /texto de la solución para uno mismo es demasiado largo/);
});

test("la tarjeta muestra el comienzo de la descripción, cortado en una palabra", () => {
  assert.equal(excerptOf("Corta.\n\nY sigue."), "Corta. Y sigue.");
  const cut = excerptOf("uno dos tres cuatro cinco seis", 16);
  assert.equal(cut, "uno dos tres…");
});

test("un borrador puede quedar incompleto", () => {
  const [draft] = list({ ...blankStrategy("x"), name: "Sin terminar" }).strategies;
  assert.equal(draft.published, false);
  assert.equal(draft.cover, undefined);
});

test("una lista de la escala vieja pasa a la nueva por posición, y al guardarse queda en la nueva", () => {
  const old = cleanStrategyList({ revision: 3, strategies: [complete({ id: "l", severity: "leve" }), complete({ id: "m", severity: "media" as Strategy["severity"] }), complete({ id: "g", severity: "grave" })] });
  assert.deepEqual(old.strategies.map(s => s.severity), ["leve", "grave", "extremo"]);
  assert.equal(old.severityScale, 2);
  // Read again (the panel sends back what it got): nothing moves a second time.
  assert.deepEqual(cleanStrategyList(old).strategies.map(s => s.severity), ["leve", "grave", "extremo"]);
  assert.throws(() => cleanStrategyList({ revision: 0, severityScale: 2, strategies: [complete({ severity: "media" as Strategy["severity"] })] }), /leve, grave o extremo/);
  assert.throws(() => cleanStrategyList({ revision: 0, severityScale: 9, strategies: [] }), /Lista inválida/);
});

test("la dificultad tiene que ser leve, grave o extremo", () => {
  assert.throws(() => list(complete({ severity: "terrible" as Strategy["severity"] })), StrategyValidationError);
});

test("una imagen que no salió del editor es un error", () => {
  assert.throws(() => list(complete({ cover: "https://otro.sitio/foto.jpg" })), /portada es inválida/);
});

test("los ejemplos vacíos y repetidos se descartan", () => {
  assert.deepEqual(list(complete({ examples: [" Uno ", "", "uno", "Dos"] })).strategies[0].examples, ["Uno", "Dos"]);
});

test("la fecha de publicación la decide el servidor y se conserva", () => {
  const now = new Date("2026-11-28T12:00:00Z");
  const sent = [complete({ id: "a", publishedAt: "2020-01-01T00:00:00.000Z" }), complete({ id: "b", published: false })];
  const stamped = stampPublished([{ id: "a", publishedAt: "2026-01-01T00:00:00.000Z" }], sent, now);
  assert.equal(stamped[0].publishedAt, "2026-01-01T00:00:00.000Z", "la que mandó el panel se ignora");
  assert.equal(stamped[1].publishedAt, undefined);
  assert.equal(stampPublished([], [complete({ id: "c" })], now)[0].publishedAt, now.toISOString());
});

test("el sitio muestra solo las publicadas, por orden alfabético y después por dificultad, y filtra por dificultad", () => {
  const all = [complete({ id: "a", name: "B", publishedAt: "2026-02-01T00:00:00Z" }), complete({ id: "b", name: "á", severity: "extremo", publishedAt: "2026-01-01T00:00:00Z" }), complete({ id: "c", published: false })];
  assert.deepEqual(publishedStrategies(all).map(s => s.id), ["b", "a"]);
  const twins = [complete({ id: "x", name: "Igual", severity: "extremo" }), complete({ id: "y", name: "igual", severity: "leve" })];
  assert.deepEqual(publishedStrategies(twins).map(s => s.id), ["y", "x"]);
  assert.deepEqual(bySeverity(all, "extremo").map(s => s.id), ["b"]);
  assert.equal(bySeverity(all, null).length, 3);
});

test("las soluciones muestran solo las voces que existen, en su orden", () => {
  const voices = [{ id: "voz-1", name: "Salmo 001", slug: "salmo-001", published: true }];
  assert.deepEqual(solutionsOf(complete(), voices).map(s => s.slug), ["salmo-001"]);
  assert.deepEqual(solutionsOf(complete({ solutions: ["voz-oculta"] }), voices), []);
});

test("guardar una nueva la pone primera y quitarla la saca", () => {
  const start = { revision: 3, strategies: [complete({ id: "a" })] };
  const added = withStrategy(start, complete({ id: "b" }));
  assert.deepEqual(added.strategies.map(s => s.id), ["b", "a"]);
  assert.equal(withStrategy(added, complete({ id: "a", name: "Otro" })).strategies[1].name, "Otro");
  assert.deepEqual(withoutStrategy(added, "a").strategies.map(s => s.id), ["b"]);
});

test("dos personas que editan estrategias distintas no se pisan", () => {
  const now = new Date("2026-11-29T12:00:00Z");
  const a = complete({ id: "a", slug: "a", name: "Uno" });
  const b = complete({ id: "b", slug: "b", name: "Dos" });
  const stored = cleanStrategyList({ revision: 4, severityScale: 2, strategies: [a, b] });
  // Somebody saved "a" after this person read the list; this person only sends "b", from the version they opened.
  const theirs = applyStrategyChange(stored, { id: "a", strategy: { ...a, name: "Uno editado" }, base: a }, now).list!;
  const mine = applyStrategyChange(theirs, { id: "b", strategy: { ...b, name: "Dos editado" }, base: b }, now).list!;
  assert.deepEqual(mine.strategies.map(s => s.name), ["Uno editado", "Dos editado"]);
  const added = applyStrategyChange(mine, { id: "c", strategy: complete({ id: "c", name: "Tres nueva" }), base: null }, now).list!;
  assert.equal(added.strategies[0].slug, "tres-nueva");
  assert.deepEqual(applyStrategyChange(added, { id: "c", strategy: null, base: added.strategies[0] }, now).list!.strategies.map(s => s.id), ["a", "b"]);
});

test("editar la misma estrategia que otra persona cambió avisa en vez de pisar", () => {
  const now = new Date("2026-11-29T12:00:00Z");
  const a = complete({ id: "a", slug: "a", name: "Uno" });
  const stored = cleanStrategyList({ revision: 1, severityScale: 2, strategies: [{ ...a, name: "Cambio de otra persona" }] });
  const result = applyStrategyChange(stored, { id: "a", strategy: { ...a, name: "Lo mío" }, base: a }, now);
  assert.equal(result.list, undefined);
  assert.equal(result.conflict?.name, "Cambio de otra persona");
  const forced = applyStrategyChange(stored, { id: "a", strategy: { ...a, name: "Lo mío", slug: "otra" }, base: a, force: true }, now).list!;
  assert.equal(forced.strategies[0].name, "Lo mío");
  assert.equal(forced.strategies[0].slug, "a", "la dirección guardada no cambia");
  // Deleted by somebody else: the conflict carries null.
  assert.deepEqual(applyStrategyChange(cleanStrategyList({ revision: 1, severityScale: 2, strategies: [] }), { id: "a", strategy: a, base: a }, now), { conflict: null });
  // The publication date is the server's: a base that only differs in it is the same version.
  const dated = cleanStrategyList({ revision: 1, severityScale: 2, strategies: [{ ...a, publishedAt: "2026-01-01T00:00:00.000Z" }] });
  assert.ok(applyStrategyChange(dated, { id: "a", strategy: a, base: a }, now).list);
});

test("un cambio del panel se valida y no puede apuntar a otra estrategia", () => {
  const a = complete({ id: "a" });
  assert.equal(cleanStrategyChange({ id: "a", strategy: a, base: null }).strategy?.id, "a");
  assert.equal(cleanStrategyChange({ id: "a", strategy: null, base: a }).strategy, null);
  assert.throws(() => cleanStrategyChange({ id: "b", strategy: a, base: null }), StrategyValidationError);
  assert.throws(() => cleanStrategyChange({ strategy: a }), StrategyValidationError);
});

test("el número de salmo sale del final del nombre de la voz", () => {
  assert.equal(psalmOf({ name: "Voz sagrada 026" }), 26);
  assert.equal(psalmOf({ name: "Salmo 119" }), 119);
  assert.equal(psalmOf({ name: "Sin número" }), null);
  assert.equal(psalmOf(null), null);
});

test("la tabla ordena por nombre sin mirar tildes ni mayúsculas, y al revés", () => {
  const rows = [complete({ id: "1", name: "Zándalo" }), complete({ id: "2", name: "ábalo" }), complete({ id: "3", name: "Bel" })];
  const none = () => null;
  assert.deepEqual(sortStrategies(rows, { key: "name", ascending: true }, none).map(r => r.name), ["ábalo", "Bel", "Zándalo"]);
  assert.deepEqual(sortStrategies(rows, { key: "name", ascending: false }, none).map(r => r.name), ["Zándalo", "Bel", "ábalo"]);
});

test("por salmo ordena por número y deja al final las que no tienen, en los dos sentidos", () => {
  const rows = [complete({ id: "a", name: "A" }), complete({ id: "b", name: "B" }), complete({ id: "c", name: "C" })];
  const psalms: Record<string, number | null> = { a: 91, b: null, c: 5 };
  const psalm = (row: Strategy) => psalms[row.id];
  assert.deepEqual(sortStrategies(rows, { key: "psalm", ascending: true }, psalm).map(r => r.id), ["c", "a", "b"]);
  assert.deepEqual(sortStrategies(rows, { key: "psalm", ascending: false }, psalm).map(r => r.id), ["a", "c", "b"]);
});

test("por dificultad va de leve a extremo y por estado las publicadas primero", () => {
  const rows = [complete({ id: "g", name: "G", severity: "extremo", published: false }), complete({ id: "l", name: "L", severity: "leve" }), complete({ id: "m", name: "M", severity: "grave" })];
  const none = () => null;
  assert.deepEqual(sortStrategies(rows, { key: "severity", ascending: true }, none).map(r => r.id), ["l", "m", "g"]);
  assert.deepEqual(sortStrategies(rows, { key: "published", ascending: true }, none).map(r => r.id), ["l", "m", "g"]);
  assert.deepEqual(sortStrategies(rows, { key: "published", ascending: false }, none).map(r => r.id), ["g", "l", "m"]);
});

test("una estrategia puede tener varias soluciones, sin repetir, y una guardada con una sola se lee como lista", () => {
  const voices = [{ id: "v1", name: "Voz sagrada 001", slug: "v-1", published: true }, { id: "v2", name: "Voz sagrada 093", slug: "v-93", published: true }];
  const [many] = list(complete({ solutions: ["v2", "v1", "v2", ""] })).strategies;
  assert.deepEqual(many.solutions, ["v2", "v1"]);
  assert.deepEqual(solutionsOf(many, voices).map(s => s.name), ["Voz sagrada 093", "Voz sagrada 001"]);
  const old = { ...complete(), solutions: undefined, solution: "v1" };
  assert.deepEqual(list(old).strategies[0].solutions, ["v1"]);
  assert.throws(() => list(complete({ solutions: Array.from({ length: 11 }, (_, n) => `v${n}`) })), /hasta 10 soluciones/);
});

test("el buscador encuentra por nombre o descripción sin tildes, con todas las palabras", () => {
  const key = searchKeyOf({ name: "Zándalo", description: "Multiplica tareas secundarias cuando tenés otra prioridad." });
  assert.ok(matchesQuery(key, "zandalo"));
  assert.ok(matchesQuery(key, "TAREAS  prioridad"));
  assert.ok(!matchesQuery(key, "tareas dinero"));
  assert.ok(matchesQuery(key, "  "));
  assert.equal(searchKeyOf({ name: "A", description: "b".repeat(1000) }).length, 600);
});

test("las dos soluciones se guardan aparte, y una ficha vieja sin la de presenciar la lee vacía", () => {
  const [both] = list(complete({ solutionText: " Para mí. ", witnessSolutionText: "  Para cuando lo veo.  " })).strategies;
  assert.equal(both.solutionText, "Para mí.");
  assert.equal(both.witnessSolutionText, "Para cuando lo veo.");
  const old: Record<string, unknown> = complete();
  delete old.witnessSolutionText;
  assert.equal(list(old).strategies[0].witnessSolutionText, "");
  assert.throws(() => list(complete({ witnessSolutionText: "a".repeat(5001) })), /solución para cuando se presencia es demasiado largo/);
  assert.throws(() => list({ ...complete(), witnessSolutionText: 3 }), /solución para cuando se presencia es inválido/);
});

test("la anterior y la siguiente siguen el orden público, y en los extremos no hay", () => {
  const order = [{ slug: "a" }, { slug: "b" }, { slug: "c" }];
  assert.deepEqual(neighborsOf(order, "b"), { previous: { slug: "a" }, next: { slug: "c" } });
  assert.deepEqual(neighborsOf(order, "a"), { previous: null, next: { slug: "b" } });
  assert.deepEqual(neighborsOf(order, "c"), { previous: { slug: "b" }, next: null });
  assert.deepEqual(neighborsOf([{ slug: "a" }], "a"), { previous: null, next: null });
  assert.deepEqual(neighborsOf(order, "x"), { previous: null, next: null });
});
