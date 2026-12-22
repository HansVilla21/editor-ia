/**
 * La alineación del guion con Whisper (_alinear.mjs, alinear-guion.mjs, tiempos-de-voz.mjs) con
 * captions simulados: una palabra que Whisper se come, otra que une dos, acentos distintos, el ancla
 * al fin de la pausa y los cuadros a distintos fps.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import {
  normalizar,
  palabrasDelGuion,
  lcs,
  alinearPalabras,
  anclar,
  alinearGuion,
} from "../.claude/skills/editar-reel-animado/scripts/voz/_alinear.mjs";
import { aPcm16, escribirWav } from "../.claude/skills/editar-reel-animado/scripts/voz/_sonido.mjs";

const DIR = fileURLToPath(new URL("../.claude/skills/editar-reel-animado/scripts/voz/", import.meta.url));
const correr = (script, args) => spawnSync(process.execPath, [join(DIR, script), ...args], { encoding: "utf8" });

/** Tokens como los que escribe transcribir.mjs: cada palabra con su espacio delante. */
const tokens = (lista) => lista.map(([texto, ini, fin]) => ({ text: ` ${texto}`, startMs: Math.round(ini * 1000), endMs: Math.round(fin * 1000) }));
const palabrasW = (lista) => lista.map(([texto, inicio, fin]) => ({ texto, inicio, fin }));

test("normalizar quita acentos, mayúsculas y signos", () => {
  assert.equal(normalizar("¡Déjanlos,"), "dejanlos");
  assert.equal(normalizar("—"), "");
  assert.deepEqual(palabrasDelGuion("Hola — mundo.\nSí,  claro"), ["Hola", "mundo.", "Sí,", "claro"]);
});

test("lcs encuentra la subsecuencia común más larga", () => {
  assert.deepEqual(lcs(["a", "b", "c", "d"], ["a", "c", "d", "e"]), [[0, 0], [2, 1], [3, 2]]);
  assert.deepEqual(lcs(["a"], ["b"]), []);
});

test("el texto sale del guion y el tiempo de Whisper, aunque difieran los acentos", () => {
  const g = "Hola, ¿cómo estás? Esto sí funciona.";
  const w = palabrasW([["hola", 0.1, 0.4], ["como", 0.5, 0.7], ["estas", 0.7, 1.0], ["esto", 1.5, 1.7], ["si", 1.7, 1.9], ["funciona", 1.9, 2.4]]);
  const { palabras, repartidas, conTiempoDeWhisper } = alinearGuion({ palabrasWhisper: w, guion: g });
  assert.deepEqual(palabras.map((p) => p.texto), ["Hola,", "¿cómo", "estás?", "Esto", "sí", "funciona."]);
  assert.deepEqual(palabras.map((p) => p.inicio), [0.1, 0.5, 0.7, 1.5, 1.7, 1.9]);
  assert.deepEqual(repartidas, []);
  assert.equal(conTiempoDeWhisper, 6);
  assert.equal(palabras[5].fin, 2.4);
});

test("una palabra que Whisper se come recibe un tiempo entre sus vecinas y se lista", () => {
  const g = "Aprende los trucos del oficio";
  const w = palabrasW([["aprende", 1.0, 1.4], ["trucos", 2.0, 2.4], ["del", 2.4, 2.6], ["oficio", 2.6, 3.0]]);
  const r = alinearGuion({ palabrasWhisper: w, guion: g });
  assert.deepEqual(r.repartidas, ["los"]);
  const los = r.palabras[1];
  assert.equal(los.texto, "los");
  assert.ok(los.inicio > 1.0 && los.inicio < 2.0, `los empieza en ${los.inicio}`);
  assert.equal(r.palabras[2].inicio, 2.0);
  assert.equal(r.conTiempoDeWhisper, 4);
});

test("una palabra de Whisper que une dos del guion reparte el tiempo entre las dos", () => {
  const g = "Por favor déjalo ir";
  const w = palabrasW([["por", 0.0, 0.2], ["favor", 0.2, 0.5], ["dejalo", 0.8, 1.2], ["ir", 1.2, 1.4]]);
  // Whisper oyó «dejalo» como una sola palabra, y el guion tiene «déjalo» (igual normalizado): casan.
  const igual = alinearGuion({ palabrasWhisper: w, guion: g });
  assert.deepEqual(igual.repartidas, []);

  const g2 = "Por favor deja lo ir";
  const r = alinearGuion({ palabrasWhisper: w, guion: g2 });
  assert.deepEqual(r.palabras.map((p) => p.texto), ["Por", "favor", "deja", "lo", "ir"]);
  assert.deepEqual(r.repartidas, ["deja", "lo"]);
  assert.equal(r.palabras[2].inicio, 0.8);
  assert.equal(r.palabras[3].inicio, 1.0);
  assert.equal(r.palabras[3].fin, 1.2);
  assert.equal(r.palabras[4].inicio, 1.2);
});

test("palabras de más en el guion al principio y al final también se reparten", () => {
  const w = palabrasW([["hola", 1.0, 1.3], ["amigos", 1.3, 1.8]]);
  const r = alinearGuion({ palabrasWhisper: w, guion: "Oye hola amigos gracias" });
  assert.deepEqual(r.repartidas, ["Oye", "gracias"]);
  const t = r.palabras.map((p) => p.inicio);
  assert.ok(t[0] < 1.0 && t[0] >= 0, `Oye en ${t[0]}`);
  assert.ok(t[3] >= 1.8, `gracias en ${t[3]}`);
  assert.ok(t.every((x, i) => i === 0 || x > t[i - 1]), "los inicios son crecientes");
});

test("los cuadros usan el redondeo compartido a los fps pedidos", () => {
  const w = palabrasW([["uno", 0.5, 0.9], ["dos", 1.01, 1.5]]);
  const a30 = alinearGuion({ palabrasWhisper: w, guion: "uno dos" }).palabras;
  assert.deepEqual([a30[0].cuadroInicio, a30[0].cuadroFin, a30[1].cuadroInicio, a30[1].cuadroFin], [15, 27, 30, 45]);
  const a60 = alinearGuion({ palabrasWhisper: w, guion: "uno dos", fps: 60 }).palabras;
  assert.deepEqual([a60[0].cuadroInicio, a60[0].cuadroFin, a60[1].cuadroInicio, a60[1].cuadroFin], [30, 54, 61, 90]);
  assert.deepEqual(Object.keys(a30[0]), ["texto", "inicio", "fin", "cuadroInicio", "cuadroFin"]);
});

test("el ancla lleva el inicio de la frase al fin de la pausa real", () => {
  // Whisper pone «Segunda» a 2.0 s, adentro del silencio que va de 1.5 a 2.4 s.
  const S = ["Primera", "frase.", "Segunda", "frase."];
  const T1 = [0.2, 0.8, 2.0, 2.8];
  const T2 = anclar(T1, S, [[1.5, 2.4]]);
  assert.ok(Math.abs(T2[2] - 2.4) < 1e-9, `Segunda quedó en ${T2[2]}`);
  assert.equal(T2[0], 0.2);
  assert.ok(T2[1] > T2[0] && T2[1] < 1.5, `frase. quedó en ${T2[1]}`);
  assert.ok(T2[3] > T2[2]);
  // Sin signo de puntuación antes, no es inicio de frase: no se ancla.
  assert.deepEqual(anclar(T1, ["a", "b", "c", "d"], [[1.5, 2.4]]).slice(0, 2), [0.2, 0.8]);
  // Sin silencios, nada cambia.
  assert.deepEqual(anclar(T1, S, []), T1);
});

test("alinearGuion con silencios ancla la primera palabra después de la pausa", () => {
  const w = palabrasW([["primera", 0.2, 0.7], ["frase", 0.7, 1.2], ["segunda", 2.0, 2.4], ["frase", 2.4, 3.0]]);
  const sin = alinearGuion({ palabrasWhisper: w, guion: "Primera frase. Segunda frase." });
  assert.equal(sin.palabras[2].inicio, 2.0);
  const con = alinearGuion({ palabrasWhisper: w, guion: "Primera frase. Segunda frase.", silencios: [[1.5, 2.4]] });
  assert.equal(con.palabras[2].inicio, 2.4);
  assert.ok(con.palabras.every((p, i, a) => p.fin >= p.inicio && (i === 0 || p.inicio > a[i - 1].inicio)));
  assert.ok(con.palabras[1].fin <= con.palabras[2].inicio);
});

test("guion vacío o Whisper vacío dan un error claro", () => {
  assert.throws(() => alinearGuion({ palabrasWhisper: palabrasW([["a", 0, 1]]), guion: "  — " }), /no tiene palabras/);
  assert.throws(() => alinearGuion({ palabrasWhisper: [], guion: "hola" }), /no oyó ninguna palabra/);
  assert.deepEqual(alinearPalabras(["hola"], palabrasW([["hola", 0, 1]])).repartidas, []);
});

test("alinear-guion.mjs y tiempos-de-voz.mjs --captions escriben el mismo palabras.json, con una voz real para el ancla", () => {
  const carpeta = mkdtempSync(join(tmpdir(), "voz-ia-alinear-"));
  const captions = join(carpeta, "captions.json");
  const guion = join(carpeta, "guion.txt");
  writeFileSync(captions, JSON.stringify(tokens([["Primera", 0.2, 0.7], ["frase", 0.7, 1.2], ["segunda", 2.0, 2.4], ["frase", 2.4, 3.0]])));
  writeFileSync(guion, "Primera frase.\nSegunda frase.\n");

  // Una voz sintética: tono 0.2-1.2, silencio 1.2-2.4, tono 2.4-3.2.
  const SR = 24000;
  const x = new Float32Array(Math.round(3.2 * SR));
  for (let i = 0; i < x.length; i++) {
    const t = i / SR;
    if ((t >= 0.2 && t < 1.2) || t >= 2.4) x[i] = 0.3 * Math.sin(2 * Math.PI * 220 * t);
  }
  const voz = join(carpeta, "voz.wav");
  escribirWav(voz, aPcm16(x), SR);

  const a = join(carpeta, "a.json");
  const ra = correr("alinear-guion.mjs", ["--captions", captions, "--guion", guion, "--salida", a, "--voz", voz, "--fps", "60"]);
  assert.equal(ra.status, 0, ra.stdout + ra.stderr);
  const palabras = JSON.parse(readFileSync(a, "utf8"));
  assert.equal(palabras.length, 4);
  assert.ok(Math.abs(palabras[2].inicio - 2.4) < 0.05, `Segunda en ${palabras[2].inicio}: se ancla al fin de la pausa`);
  assert.equal(palabras[2].cuadroInicio, Math.round(palabras[2].inicio * 60));
  assert.match(ra.stdout, /4 palabras del guion; 4 con tiempo de Whisper/);

  const b = join(carpeta, "b.json");
  const rb = correr("tiempos-de-voz.mjs", ["--voz", voz, "--guion", guion, "--salida", b, "--captions", captions, "--fps", "60"]);
  assert.equal(rb.status, 0, rb.stdout + rb.stderr);
  assert.deepEqual(JSON.parse(readFileSync(b, "utf8")), palabras);
});

test("las herramientas dan ayuda y errores claros", () => {
  for (const s of ["alinear-guion.mjs", "tiempos-de-voz.mjs"]) {
    assert.equal(correr(s, ["--ayuda"]).status, 0);
    const r = correr(s, []);
    assert.equal(r.status, 1);
    assert.match(r.stderr, /Faltan/);
  }
  const carpeta = mkdtempSync(join(tmpdir(), "voz-ia-alinear-"));
  writeFileSync(join(carpeta, "c.json"), JSON.stringify([{ text: "hola" }]));
  writeFileSync(join(carpeta, "g.txt"), "hola");
  const r = correr("alinear-guion.mjs", ["--captions", join(carpeta, "c.json"), "--guion", join(carpeta, "g.txt"), "--salida", join(carpeta, "s.json")]);
  assert.equal(r.status, 1);
  assert.match(r.stderr, /milisegundos/);
});

test("tiempos-de-voz.mjs sin Whisper instalado manda a npm run whisper", () => {
  const carpeta = mkdtempSync(join(tmpdir(), "voz-ia-sinwhisper-"));
  writeFileSync(join(carpeta, "g.txt"), "hola");
  const SR = 16000;
  escribirWav(join(carpeta, "v.wav"), aPcm16(new Float32Array(SR)), SR);
  const r = correr("tiempos-de-voz.mjs", ["--voz", join(carpeta, "v.wav"), "--guion", join(carpeta, "g.txt"), "--salida", join(carpeta, "s.json"), "--whisper", join(carpeta, "no-existe")]);
  assert.equal(r.status, 1);
  assert.match(r.stderr, /npm run whisper/);
});
