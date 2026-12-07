import assert from "node:assert/strict";
import { test } from "node:test";
import {
  activeLine, albumOrder, greeting, nextOnEnd, nextOnSkip, nextRepeat, parseLyrics, playThreshold, previousOnSkip, relatedTracks, searchTracks,
  shuffled, type PublicTrack,
} from "./player.ts";

const song = (over: Partial<PublicTrack>): PublicTrack => ({
  id: "x", slug: "cancion", title: "Canción", artist: "Autor", album: "Primero", albumId: "a1", trackNumber: null, cover: "", durationSeconds: 180, categoryIds: [], ...over,
});

test("la letra con tiempos se ordena y se sincroniza; sin tiempos queda como texto", () => {
  const lrc = parseLyrics("[ar:Autor]\n[00:12.50]Primera\n[00:05]Antes\n[00:20.00][00:40.00]Coro\n[00:30.1]\n");
  assert.equal(lrc.synced, true);
  assert.deepEqual(lrc.lines.map(line => [line.time, line.text]), [[5, "Antes"], [12.5, "Primera"], [20, "Coro"], [30.1, ""], [40, "Coro"]]);
  assert.equal(activeLine(lrc.lines, 0), -1);
  assert.equal(activeLine(lrc.lines, 12.45), 1, "una décima antes ya marca la línea");
  assert.equal(activeLine(lrc.lines, 35), 3);
  assert.equal(activeLine(lrc.lines, 99), 4);
  const plain = parseLyrics("\n\nGloria a Dios\n\nAleluya\n\n");
  assert.equal(plain.synced, false);
  assert.deepEqual(plain.lines.map(line => line.text), ["Gloria a Dios", "", "Aleluya"]);
  assert.deepEqual(parseLyrics("").lines, []);
});

test("la cola: al terminar, saltar, volver y repetir", () => {
  assert.equal(nextOnEnd(3, 0, "off"), 1);
  assert.equal(nextOnEnd(3, 2, "off"), null);
  assert.equal(nextOnEnd(3, 2, "all"), 0);
  assert.equal(nextOnEnd(3, 1, "one"), 1);
  assert.equal(nextOnEnd(0, 0, "all"), null);
  assert.equal(nextOnSkip(3, 2), 0);
  assert.deepEqual(previousOnSkip(3, 1, 10), { index: 1, restart: true });
  assert.deepEqual(previousOnSkip(3, 0, 1), { index: 2, restart: false });
  assert.deepEqual([nextRepeat("off"), nextRepeat("all"), nextRepeat("one")], ["all", "one", "off"]);
});

test("aleatorio mantiene todas las canciones y empieza por la elegida", () => {
  const ids = ["a", "b", "c", "d", "e"];
  const mixed = shuffled(ids, "c", () => 0);
  assert.equal(mixed[0], "c");
  assert.deepEqual([...mixed].sort(), ids);
  assert.deepEqual([...shuffled(ids)].sort(), ids);
  assert.deepEqual(shuffled(ids, "z", () => 0).length, 5);
});

test("una escucha cuenta a los 30 segundos o a la mitad de una canción corta", () => {
  assert.equal(playThreshold(240), 30);
  assert.equal(playThreshold(40), 20);
  assert.equal(playThreshold(1), 1);
});

test("relacionadas, búsqueda y orden", () => {
  const seed = song({ id: "s", categoryIds: ["himnos"] });
  const tracks = [seed,
    song({ id: "1", title: "Otro álbum", albumId: "a2", categoryIds: ["himnos", "trad"] }),
    song({ id: "2", title: "Mismo álbum", categoryIds: [] }),
    song({ id: "3", title: "Nada que ver", albumId: "a2", categoryIds: ["trad"] }),
  ];
  assert.deepEqual(relatedTracks(seed, tracks).map(track => track.id), ["1", "2"]);
  assert.deepEqual(relatedTracks(undefined, tracks), []);
  const categories = [{ id: "trad", name: "Traducciones", slug: "traducciones" }];
  assert.deepEqual(searchTracks(tracks, categories, "álbum").map(track => track.id), ["1", "2"]);
  assert.deepEqual(searchTracks(tracks, categories, "traduc").map(track => track.id), ["1", "3"]);
  assert.deepEqual(searchTracks(tracks, categories, "  "), []);
  assert.deepEqual(albumOrder([song({ id: "b", trackNumber: 2 }), song({ id: "n" }), song({ id: "a", trackNumber: 1 })]).map(track => track.id), ["a", "b", "n"]);
  assert.deepEqual([greeting(8), greeting(15), greeting(23), greeting(3)], ["Buen día", "Buenas tardes", "Buenas noches", "Buenas noches"]);
});

test("sin cuenta, la demo dura 20 segundos (una canción más corta suena entera)", async () => {
  const { demoLimit } = await import("./player.ts");
  assert.equal(demoLimit(180), 20);
  assert.equal(demoLimit(20), null);
  assert.equal(demoLimit(12), null);
});

test("karaoke: cada palabra se llena en su parte del renglón", async () => {
  const { lineWords, wordFill } = await import("./player.ts");
  const lines = parseLyrics("[00:10.00]I need someone\n[00:13.00]to hold me").lines;
  const words = lineWords(lines, 0);
  assert.deepEqual(words.map(word => word.text), ["I", "need", "someone"]);
  assert.equal(words[0].start, 10);
  assert.ok(Math.abs(words[2].end - 12.85) < 1e-9, "el renglón se canta hasta poco antes del siguiente");
  assert.ok(words[1].end - words[1].start < words[2].end - words[2].start, "una palabra más larga dura más");
  assert.equal(wordFill(words[0], 9), 0);
  assert.equal(wordFill(words[2], 20), 1);
  assert.ok(wordFill(words[1], (words[1].start + words[1].end) / 2) > 0.49);
  const long = parseLyrics("[00:00.00]Corto\n[00:30.00]Después del solo").lines;
  assert.ok(lineWords(long, 0)[0].end < 3, "antes de un instrumental largo la línea no se estira");
  assert.deepEqual(lineWords(parseLyrics("[00:05.00]\n[00:09.00]x").lines, 0), [], "una pausa no tiene palabras");
});

test("la letra se guarda en LRC y se edita sin tiempos", async () => {
  const { formatLrc, lrcStamp, plainLyrics } = await import("./player.ts");
  assert.equal(lrcStamp(83.456), "[01:23.46]");
  assert.equal(lrcStamp(59.999), "[01:00.00]");
  assert.equal(formatLrc([{ time: 5, text: "Dos" }, { time: 1.5, text: "Uno" }, { time: null, text: "Sin marcar" }, { time: 9, text: "" }]), "[00:01.50]Uno\n[00:05.00]Dos\n[00:09.00]");
  assert.equal(plainLyrics("[00:01.00]Gloria\n[00:04.00]a Dios\n[00:08.00]\n[00:10.00]Aleluya"), "Gloria\na Dios\n\nAleluya");
  assert.equal(plainLyrics("Gloria\n\n\n\nAleluya"), "Gloria\n\nAleluya");
});

test("herramienta de sincronizar: renglones, edición y lo que se guarda", async () => {
  const { editRows, lyricsValue, markRow, syncRows } = await import("./player.ts");
  assert.deepEqual(syncRows("\nUno\n\n\n\nDos\n\n").map(row => row.text), ["Uno", "", "Dos"], "un solo renglón vacío entre estrofas y ninguno en los bordes");
  const lrc = syncRows("[00:01.00]Uno\n[00:04.00]\n[00:06.50]Dos");
  assert.deepEqual(lrc, [{ time: 1, text: "Uno" }, { time: 4, text: "" }, { time: 6.5, text: "Dos" }]);
  assert.deepEqual(editRows("Uno\n\nDos corregido", lrc).map(row => row.time), [1, 4, 6.5], "corregir una palabra no borra los tiempos");
  assert.ok(editRows("Uno\nNuevo\n\nDos", lrc).every(row => row.time === null), "agregar un renglón obliga a sincronizar de nuevo");
  assert.equal(lyricsValue(lrc), "[00:01.00]Uno\n[00:04.00]\n[00:06.50]Dos");
  const half = markRow(syncRows("Uno\nDos\nTres"), 0, 2.004);
  assert.equal(half[0].time, 2);
  assert.equal(lyricsValue(half), "Uno\nDos\nTres", "a medio sincronizar se guardan solo las palabras");
  const redo = markRow(markRow(markRow(half, 1, 5), 2, 8), 1, 4.5);
  assert.deepEqual(redo.map(row => row.time), [2, 4.5, null], "marcar desde un renglón deja esperando los que siguen");
});
