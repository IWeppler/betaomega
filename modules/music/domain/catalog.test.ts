import assert from "node:assert/strict";
import { test } from "node:test";
import {
  audioFormatOf, audioPathFor, canonicalName, cleanAlbumInput, cleanCategoryInput, cleanTrackInput, distinctNames, filterTracks, formatDuration,
  isAudioPathOf, MusicValidationError, nameKey, slugify, sortCategories, tracksPerCategory, uniqueSlug, type Track,
} from "./catalog.ts";

const id = "0b7c2f8e-3a41-4c55-9f2e-1d2a3b4c5d6e";
const path = audioPathFor("expresion", id, "mp3");
const track = (over: Partial<Track>): Track => ({ id, albumId: "a", trackNumber: null, title: "Canción", slug: "cancion", durationSeconds: 180, audioPath: path, categoryIds: [], cover: "", lyrics: "", published: true, revision: 1, ...over });

test("los nombres se comparan sin mayúsculas, acentos ni espacios de más", () => {
  assert.equal(nameKey("  Traducción   Libre "), "traduccion libre");
  assert.equal(canonicalName("himnos", ["Himnos", "Traducciones"]), "Himnos");
  assert.equal(canonicalName("  Alabanzas  nuevas ", ["Himnos"]), "Alabanzas nuevas");
  assert.deepEqual(distinctNames(["Himnos", "himnos ", "", "Traducción", "TRADUCCION"]), ["Himnos", "Traducción"]);
});

test("la dirección de un nombre no lleva acentos ni signos, y no se repite", () => {
  assert.equal(slugify("¿Quién es Él? — Versión ñandú"), "quien-es-el-version-nandu");
  assert.equal(slugify("¡¡!!"), "cancion");
  assert.equal(slugify("!!", "album"), "album");
  assert.equal(uniqueSlug("himno", new Set(["himno", "himno-2"])), "himno-3");
  assert.equal(uniqueSlug("nuevo", new Set(["himno"])), "nuevo");
});

test("solo se aceptan MP3 y M4A, por tipo o, sin tipo, por nombre", () => {
  assert.equal(audioFormatOf({ name: "a.mp3", type: "audio/mpeg" })?.type, "audio/mpeg");
  assert.equal(audioFormatOf({ name: "a.m4a", type: "audio/x-m4a" })?.type, "audio/mp4");
  assert.equal(audioFormatOf({ name: "a.M4A", type: "" })?.extension, "m4a");
  assert.equal(audioFormatOf({ name: "a.wav", type: "audio/wav" }), null);
  assert.equal(audioFormatOf({ name: "a.mp3", type: "video/mp4" }), null);
});

test("el audio de una canción está en la carpeta de su sitio", () => {
  assert.equal(path, `expresion/${id}.mp3`);
  assert.ok(isAudioPathOf("expresion", path));
  assert.ok(!isAudioPathOf("iqusion", path));
  assert.ok(!isAudioPathOf("expresion", "expresion/../otro.mp3"));
  assert.ok(!isAudioPathOf("expresion", `expresion/${id}.wav`));
});

test("una canción se limpia, y publicarla pide su audio", () => {
  const input = cleanTrackInput({ title: "  Gloria  ", artistName: "Autor", albumTitle: "Primero", trackNumber: "3", categoryNames: ["Himnos", "himnos", "Traducciones"], audioPath: path, durationSeconds: 200, published: true }, "expresion");
  assert.deepEqual(input, { title: "Gloria", artistName: "Autor", albumTitle: "Primero", trackNumber: 3, categoryNames: ["Himnos", "Traducciones"], audioPath: path, durationSeconds: 200, cover: "", lyrics: "", published: true });
  const withLyrics = cleanTrackInput({ title: "Gloria", artistName: "Autor", albumTitle: "Primero", lyrics: "\r\n[00:01.00]Gloria\r\n[00:04.00]a Dios\n\n", cover: "/api/images/expresion/x-1.webp" }, "expresion");
  assert.equal(withLyrics.lyrics, "[00:01.00]Gloria\n[00:04.00]a Dios");
  assert.equal(withLyrics.cover, "/api/images/expresion/x-1.webp");
  assert.throws(() => cleanTrackInput({ title: "Gloria", artistName: "Autor", albumTitle: "Primero", lyrics: "x".repeat(20001) }, "expresion"), /letra/);
  assert.throws(() => cleanTrackInput({ title: "Gloria", artistName: "Autor", albumTitle: "Primero", cover: "https://otro.com/x.webp" }, "expresion"), /portada/);
  const draft = cleanTrackInput({ title: "Gloria", artistName: "Autor", albumTitle: "Primero", trackNumber: "", durationSeconds: 99 }, "expresion");
  assert.equal(draft.trackNumber, null);
  assert.equal(draft.audioPath, null);
  assert.equal(draft.durationSeconds, null, "sin audio no hay duración");
  assert.equal(draft.published, false);
  assert.throws(() => cleanTrackInput({ title: "Gloria", artistName: "Autor", albumTitle: "Primero", published: true }, "expresion"), /subí su audio/);
  assert.throws(() => cleanTrackInput({ title: "", artistName: "Autor", albumTitle: "Primero" }, "expresion"), MusicValidationError);
  assert.throws(() => cleanTrackInput({ title: "Gloria", artistName: "Autor", albumTitle: "Primero", audioPath: path }, "iqusion"), /no es de este sitio/);
  assert.throws(() => cleanTrackInput({ title: "Gloria", artistName: "Autor", albumTitle: "Primero", trackNumber: 0 }, "expresion"), /número/);
});

test("un álbum y una categoría se limpian", () => {
  assert.deepEqual(cleanAlbumInput({ title: " Primero ", artistName: "Autor", year: "2026", cover: "/api/images/expresion/x-1.webp" }), { title: "Primero", artistName: "Autor", year: 2026, cover: "/api/images/expresion/x-1.webp" });
  assert.equal(cleanAlbumInput({ title: "Primero", artistName: "Autor", year: "" }).year, null);
  assert.throws(() => cleanAlbumInput({ title: "Primero", artistName: "Autor", cover: "https://otro.com/x.jpg" }), /portada/);
  assert.throws(() => cleanAlbumInput({ title: "Primero", artistName: "Autor", year: 1800 }), /año/);
  assert.deepEqual(cleanCategoryInput({ name: "  Himnos " }), { name: "Himnos" });
  assert.throws(() => cleanCategoryInput({ name: " " }), /Falta/);
});

test("conteos, orden y filtros del panel", () => {
  const categories = [{ id: "c1", name: "Traducciones", slug: "t", position: 2, revision: 1 }, { id: "c2", name: "Himnos", slug: "h", position: 1, revision: 1 }];
  const tracks = [track({ id: "1", title: "Gloria", categoryIds: ["c1", "c2"] }), track({ id: "2", title: "Aleluya", categoryIds: ["c2"] })];
  assert.deepEqual(tracksPerCategory({ categories, tracks }), { c1: 1, c2: 2 });
  assert.deepEqual(sortCategories(categories).map(c => c.name), ["Himnos", "Traducciones"]);
  assert.deepEqual(filterTracks(tracks, { query: "glo", categoryId: "" }).map(t => t.id), ["1"]);
  assert.deepEqual(filterTracks(tracks, { query: "", categoryId: "c1" }).map(t => t.id), ["1"]);
  assert.equal(formatDuration(185), "3:05");
  assert.equal(formatDuration(3727), "1:02:07");
  assert.equal(formatDuration(null), "—");
});
