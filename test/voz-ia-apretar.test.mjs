/**
 * apretar-voz.mjs con una señal sintética: tonos (palabras) separados por silencios.
 * Se acortan las pausas largas, se recorta el inicio y se corta la ráfaga final.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { apretar } from "../.claude/skills/editar-reel-animado/scripts/voz/apretar-voz.mjs";
import { aPcm16, escribirWav, leerWav } from "../.claude/skills/editar-reel-animado/scripts/voz/_sonido.mjs";

const SCRIPT = fileURLToPath(new URL("../.claude/skills/editar-reel-animado/scripts/voz/apretar-voz.mjs", import.meta.url));
const SR = 24000;

const silencio = (s) => new Float32Array(Math.round(s * SR));
const tono = (s, amp = 0.3) => {
  const m = new Float32Array(Math.round(s * SR));
  for (let i = 0; i < m.length; i++) m[i] = amp * Math.sin((2 * Math.PI * 220 * i) / SR);
  return m;
};
/** Ruido que simula la ráfaga de estática del final (a todo volumen). */
const rafaga = (s) => {
  const m = new Float32Array(Math.round(s * SR));
  let a = 12345;
  for (let i = 0; i < m.length; i++) {
    a = (a * 1103515245 + 12345) & 0x7fffffff;
    m[i] = 0.8 * (a / 0x7fffffff - 0.5) * 2;
  }
  return m;
};
const unir = (...partes) => {
  const x = new Float32Array(partes.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of partes) (x.set(p, o), (o += p.length));
  return x;
};
const rms = (x, desde, hasta) => {
  let s = 0;
  for (let i = desde; i < hasta; i++) s += x[i] * x[i];
  return Math.sqrt(s / Math.max(1, hasta - desde));
};

// 0,30 de silencio, tono 0,5, pausa 1,0, tono 0,5, pausa 0,6, tono 0,5, pausa 0,5 y una ráfaga de 0,16.
const original = () => unir(silencio(0.3), tono(0.5), silencio(1.0), tono(0.5), silencio(0.6), tono(0.5), silencio(0.5), rafaga(0.16));

test("recorta el inicio, acorta las pausas largas y corta la ráfaga final", () => {
  const x = original();
  const r = apretar(x, SR);
  assert.ok(Math.abs(r.inicio - 0.3) < 0.03, `inicio ${r.inicio}`);
  assert.ok(Math.abs(r.fin - 3.4) < 0.03, `fin ${r.fin}: es el final del último tono, no de la ráfaga`);

  // Quedan 0,06 de aire + 3 tonos + 2 pausas de 0,28 + 0,12 de cola.
  const esperado = 0.06 + 1.5 + 2 * 0.28 + 0.12;
  const dur = r.salida.length / SR;
  assert.ok(Math.abs(dur - esperado) < 0.08, `dura ${dur.toFixed(3)} y debía durar ${esperado.toFixed(3)}`);
  assert.ok(dur < x.length / SR - 1.5, "salió bastante más corta que la entrada");
  assert.ok(Math.abs(r.quitado - (1.0 - 0.28 + 0.6 - 0.28)) < 0.08, `quitado ${r.quitado}`);

  // Ni el aire del inicio ni la estática del final: los últimos 50 ms son una cola apagada.
  const n = Math.round(0.05 * SR);
  assert.ok(rms(r.salida, r.salida.length - n, r.salida.length) < 0.02, "la ráfaga final quedó afuera");
  assert.ok(rms(r.salida, 0, Math.round(0.05 * SR)) < 0.001, "el inicio arranca en silencio, sin el aire largo");
  assert.ok(rms(r.salida, Math.round(0.1 * SR), Math.round(0.4 * SR)) > 0.15, "y enseguida viene el primer tono");
});

test("una palabra final corta tras una pausa breve cuenta como habla", () => {
  const x = unir(silencio(0.1), tono(0.8), silencio(0.2), tono(0.1), silencio(0.8), rafaga(0.2));
  const r = apretar(x, SR);
  assert.ok(r.fin > 1.15, `fin ${r.fin}: el tono corto del final no se corta`);
  assert.ok(r.fin < 1.3, `fin ${r.fin}: pero la estática, que viene más lejos, queda afuera`);
});

test("una pausa pegada al final no se acorta, y --fin fuerza el corte", () => {
  const x = unir(tono(0.5), silencio(0.9), tono(0.5));
  const r = apretar(x, SR, { pausaMax: 0.34, pausaDeja: 0.28 });
  assert.ok(Math.abs(r.quitado - 0.62) < 0.06, `quitado ${r.quitado}`);
  const forzado = apretar(x, SR, { fin: 0.9 });
  assert.equal(forzado.fin, 0.9);
});

test("una voz sin habla da un error claro", () => {
  assert.throws(() => apretar(silencio(1), SR), /No encontré habla/);
});

test("la línea de comandos lee un WAV y escribe otro más corto", () => {
  const carpeta = mkdtempSync(join(tmpdir(), "voz-ia-apretar-"));
  const entrada = join(carpeta, "voz.wav");
  const salida = join(carpeta, "nueva", "apretada.wav");
  const x = original();
  escribirWav(entrada, aPcm16(x), SR);
  const r = spawnSync(process.execPath, [SCRIPT, entrada, salida, "--pausa-max", "0.34", "--pausa-deja", "0.28"], { encoding: "utf8" });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /inicio 0\.[23]\d  fin del habla 3\.[34]\d/);
  const y = leerWav(salida);
  assert.equal(y.frecuencia, SR);
  assert.ok(y.muestras.length < x.length - SR * 1.5);
  assert.equal(spawnSync(process.execPath, [SCRIPT, "--ayuda"]).status, 0);
  assert.equal(spawnSync(process.execPath, [SCRIPT, entrada]).status, 1);
});
