import assert from "node:assert/strict";
import test from "node:test";
import { columnsOf, importTemplate, maxImportRows, parseDelimited, parseKind, planCounts, planImport, planSent, rowsToSend } from "./bulk.ts";
import { DictionaryValidationError, type Entry } from "./entry.ts";

const stored: Entry[] = [
  { id: "0b4b2b7e-1d9a-4c3e-9a51-6c2f0e4d8a11", word: "iqusa", meaning: "agua", kind: "sustantivo", note: "Del río.", revision: 2 },
  { id: "1b4b2b7e-1d9a-4c3e-9a51-6c2f0e4d8a11", word: "helun", meaning: "caminar", kind: "verbo", note: "", revision: 1 },
];

test("lee punto y coma, coma y lo pegado desde una planilla, con comillas y saltos dentro de una celda", () => {
  assert.deepEqual(parseDelimited("a;b;c\nd;e;f").map(r => r.cells), [["a", "b", "c"], ["d", "e", "f"]]);
  assert.deepEqual(parseDelimited("a,b\r\nc,d").map(r => r.cells), [["a", "b"], ["c", "d"]]);
  assert.deepEqual(parseDelimited("a\tb, c\td").map(r => r.cells), [["a", "b, c", "d"]]);
  const quoted = parseDelimited('x;"uno; dos";"dice ""hola""\ny chau"\nz;w');
  assert.deepEqual(quoted.map(r => r.cells), [["x", "uno; dos", 'dice "hola"\ny chau'], ["z", "w"]]);
  assert.deepEqual(quoted.map(r => r.line), [1, 3], "la fila de abajo de una celda con salto cuenta las dos líneas");
});

test("se saltean las filas vacías y la marca BOM de Excel", () => {
  assert.deepEqual(parseDelimited(`${importTemplate}\n;;;\nb;c`).map(r => [r.line, r.cells[0]]), [[1, "palabra"], [4, "b"]]);
});

test("reconoce el encabezado en cualquier orden y sin tildes; sin palabra y significado no es encabezado", () => {
  assert.deepEqual(columnsOf(["Tipo", "Español", "Yhwhnez", "Otra"]), ["kind", "meaning", "word", null]);
  assert.equal(columnsOf(["iqusa", "agua", "sustantivo"]), null);
});

test("entiende el tipo escrito de varias formas", () => {
  assert.equal(parseKind("Sustantivo"), "sustantivo");
  assert.equal(parseKind("VERBOS"), "verbo");
  assert.equal(parseKind("preposición"), "preposicion");
  assert.equal(parseKind("Conector"), "conector");
  assert.equal(parseKind("CONECTORES"), "conector");
  assert.equal(parseKind("adj."), "adjetivo");
  assert.equal(parseKind("loc"), "frase");
  assert.equal(parseKind("cosa"), null);
});

test("el plan separa lo nuevo, lo que cambia, lo que ya está y lo que tiene errores", () => {
  const text = [
    "significado;palabra;tipo;nota",
    "agua;IQUSA;sustantivo;",          // already there: an empty note does not erase the stored one
    "caminar;helun;verbo;Ir a pie.",    // same pair with a new note: changes
    "sol;mor;sust.;",                   // new
    "luna;;sustantivo;",                // no word: a draft
    "fuego;ignis;cosa;",                // unknown kind
    "Sol;MOR;s;",                       // repeats line 4
    "noche;nox;;",                      // new without kind: error
  ].join("\n");
  const plan = planImport(text, stored);
  assert.equal(plan.header, true);
  assert.deepEqual(plan.rows.map(r => [r.line, r.status]), [[2, "same"], [3, "change"], [4, "new"], [5, "new"], [6, "error"], [7, "error"], [8, "error"]]);
  assert.deepEqual(planCounts(plan), { new: 2, change: 1, same: 1, error: 3 });
  const errors = plan.rows.filter(r => r.status === "error").map(r => r.status === "error" && r.message);
  assert.deepEqual(errors, ["No conocemos el tipo «cosa».", "Repite la palabra y el significado de la fila 4.", "Elegí el tipo de palabra."]);
  assert.deepEqual(rowsToSend(plan), [{ word: "helun", meaning: "caminar", kind: "verbo", note: "Ir a pie." }, { word: "mor", meaning: "sol", kind: "sustantivo", note: "" }, { word: "", meaning: "luna", kind: "sustantivo", note: "" }]);
});

test("sin encabezado, las columnas van en el orden palabra, significado, tipo, nota; sin tipo, una existente conserva el suyo", () => {
  const plan = planImport("iqusa\tagua\t\tAgua dulce.\nvaha\tbuenos días\tfrase", stored);
  assert.equal(plan.header, false);
  assert.deepEqual(plan.rows.map(r => r.status), ["change", "new"]);
  assert.ok(plan.rows[0].status === "change" && plan.rows[0].input.kind === "sustantivo" && plan.rows[0].input.note === "Agua dulce.");
});

test("el servidor vuelve a armar el plan con las filas como datos: una palabra llamada «palabra» no se toma por encabezado", () => {
  const rows = planSent([{ word: "palabra", meaning: "significado", kind: "sustantivo" }, { word: "helun", meaning: "caminar", kind: "verbo", note: "" }], stored);
  assert.deepEqual(rows.map(r => r.status), ["new", "same"]);
  assert.throws(() => planSent("nada", stored), DictionaryValidationError);
  assert.throws(() => planSent(Array.from({ length: maxImportRows + 1 }, () => ({})), stored), DictionaryValidationError);
});

test("más filas que el máximo se avisan y se cortan", () => {
  const text = Array.from({ length: maxImportRows + 2 }, (_, n) => `w${n};m${n};verbo`).join("\n");
  const plan = planImport(text, []);
  assert.equal(plan.tooMany, true);
  assert.equal(plan.rows.length, maxImportRows);
});

test("una fila con palabra completa el borrador de ese significado; una segunda palabra para él entra aparte", () => {
  const draft: Entry = { id: "2b4b2b7e-1d9a-4c3e-9a51-6c2f0e4d8a11", word: "", meaning: "luna", kind: "sustantivo", note: "", revision: 1 };
  const plan = planImport("palabra;significado;tipo\nselen;Luna;\nmenna;luna;sustantivo\n;luna;sustantivo", [...stored, draft]);
  const [fill, second, again] = plan.rows;
  assert.equal(fill.status, "change");
  assert.equal(fill.status === "change" && fill.existing.id, draft.id);
  assert.equal(fill.status === "change" && fill.input.kind, "sustantivo", "sin tipo, conserva el del borrador");
  assert.equal(second.status, "new");
  assert.equal(again.status, "same", "el borrador sin palabra ya está");
});
