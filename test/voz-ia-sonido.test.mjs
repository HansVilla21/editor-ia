/**
 * _sonido.mjs: de lo que devuelve la voz de Google (un WAV con datos C2PA pegados al final)
 * se saca solo el sonido, y un PCM con marcas se rechaza.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import {
  soloSonido,
  traeBasura,
  escribirWav,
  leerWav,
  aPcm16,
  wavConC2pa,
} from "../.claude/skills/editar-reel-animado/scripts/voz/_sonido.mjs";

const tonoPcm = (segundos, frecuencia = 24000) => {
  const n = Math.round(segundos * frecuencia);
  const m = new Float32Array(n);
  for (let i = 0; i < n; i++) m[i] = 0.3 * Math.sin((2 * Math.PI * 220 * i) / frecuencia);
  return aPcm16(m);
};

test("de un WAV con un bloque c2pa al final se extrae solo el sonido", () => {
  const pcm = tonoPcm(0.5);
  const wav = wavConC2pa(pcm, 24000);
  assert.ok(wav.includes(Buffer.from("c2pa")), "el WAV de prueba trae el bloque c2pa");

  const r = soloSonido(wav);
  assert.equal(r.frecuencia, 24000);
  assert.equal(r.pcm.length, pcm.length);
  assert.ok(r.pcm.equals(pcm), "el sonido sale idéntico, sin cabecera ni datos de autenticidad");
  assert.equal(traeBasura(r.pcm), false);
});

test("un PCM suelto se devuelve tal cual y sin frecuencia", () => {
  const pcm = tonoPcm(0.1);
  const r = soloSonido(pcm);
  assert.equal(r.frecuencia, null);
  assert.ok(r.pcm.equals(pcm));
});

test("un PCM con marcas o con otra cabecera se rechaza", () => {
  const limpio = tonoPcm(0.2);
  assert.equal(traeBasura(limpio), false);
  assert.equal(traeBasura(Buffer.concat([limpio, Buffer.from("c2pa" + "x".repeat(40))])), true);
  assert.equal(traeBasura(Buffer.concat([limpio, Buffer.from("jumb")])), true);
  assert.equal(traeBasura(Buffer.concat([Buffer.from("RIFF"), limpio])), true);
  // Lo que pasaría si se guardara el WAV entero como si fuera PCM: la cabecera y el c2pa viajan adentro.
  assert.equal(traeBasura(wavConC2pa(limpio, 24000)), true);
});

test("un WAV que no es mono de 16 bits da un error claro", () => {
  const wav = Buffer.from(wavConC2pa(tonoPcm(0.1), 24000));
  wav.writeUInt16LE(2, 22); // dos canales
  assert.throws(() => soloSonido(wav), /formato no esperado/);
});

test("un WAV sin bloque de sonido da un error claro", () => {
  const cab = Buffer.from(wavConC2pa(tonoPcm(0.01), 24000)).subarray(0, 36); // RIFF + fmt, sin data
  assert.throws(() => soloSonido(cab), /sin bloque de sonido/);
});

test("escribirWav y leerWav dan la vuelta completa", () => {
  const carpeta = mkdtempSync(join(tmpdir(), "voz-ia-sonido-"));
  const ruta = join(carpeta, "sub", "voz.wav");
  const pcm = tonoPcm(0.25, 16000);
  escribirWav(ruta, pcm, 16000);

  const bytes = readFileSync(ruta);
  assert.equal(bytes.length, 44 + pcm.length);
  const { muestras, frecuencia } = leerWav(ruta);
  assert.equal(frecuencia, 16000);
  assert.equal(muestras.length, pcm.length / 2);
  assert.ok(Math.abs(Math.max(...muestras) - 0.3) < 0.01);
  assert.ok(soloSonido(bytes).pcm.equals(pcm));
});
