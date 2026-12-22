/**
 * fondo-vivo.mjs: un degradé que se anima pasa; un color plano no.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { join } from "node:path";

import { carpetaDePrueba, correr, generarVideo, leerJson } from "./qa-videos.mjs";

const carpeta = carpetaDePrueba("qa-fondo");
// Degradé horizontal de 100 niveles con una ondulación lenta que se desplaza: tiene luz y cambia en el tiempo (un cambio de 10 niveles en 1 s ya sería un corte de escena).
const degrade = generarVideo(
  join(carpeta, "degrade.mp4"),
  "nullsrc=s=270x480:r=10:d=3,format=gray,geq=lum='80+100*X/270+4*sin(T*1.5+Y/60)'",
  10,
);
const plano = generarVideo(join(carpeta, "plano.mp4"), "color=c=0x3366CC:s=270x480:r=10:d=3", 10);

test("fondo-vivo.mjs: un degradé animado PASA", () => {
  const json = join(carpeta, "degrade.json");
  const r = correr("fondo-vivo.mjs", [json, `vivo=${degrade}:0:0`, "--puerta"]);
  assert.equal(r.status, 0, r.todo);
  assert.match(r.stdout, /vivo: fondo \d+ % del cuadro/);
  assert.match(r.stdout, /-> PASA/);
  const { vivo } = leerJson(json);
  assert.ok(vivo.resumen.luz > 5, `luz ${vivo.resumen.luz}`);
  assert.ok(vivo.resumen.vida > 0.3, `vida ${vivo.resumen.vida}`);
  assert.equal(vivo.resumen.pct_segundos_con_luz, 100);
  assert.ok(vivo.filas.length >= 3);
});

test("fondo-vivo.mjs: un color plano NO PASA (sin luz y sin vida)", () => {
  const json = join(carpeta, "plano.json");
  const r = correr("fondo-vivo.mjs", [json, `plano=${plano}:0:0`, "--puerta"]);
  assert.equal(r.status, 1, r.todo);
  assert.match(r.stdout, /-> NO PASA/);
  const { plano: datos } = leerJson(json);
  assert.ok(datos.resumen.luz < 1, `luz ${datos.resumen.luz}`);
  assert.equal(datos.resumen.pct_segundos_con_luz, 0);
  assert.equal(datos.resumen.pct_segundos_vivos, 0);
});

test("fondo-vivo.mjs: sin --puerta el código de salida es 0 aunque no pase", () => {
  const r = correr("fondo-vivo.mjs", [join(carpeta, "sin-puerta.json"), `plano=${plano}:0:0`]);
  assert.equal(r.status, 0, r.todo);
  assert.match(r.stdout, /-> NO PASA/);
});

test("fondo-vivo.mjs: errores de uso con código 2 y mensaje claro", () => {
  assert.equal(correr("fondo-vivo.mjs", []).status, 2);
  const mal = correr("fondo-vivo.mjs", [join(carpeta, "x.json"), "sin-nombre.mp4"]);
  assert.equal(mal.status, 2);
  assert.match(mal.stderr, /nombre=video\.mp4:y0:y1/);
});

test("fondo-vivo.mjs --ayuda explica qué mide", () => {
  const r = correr("fondo-vivo.mjs", ["--ayuda"]);
  assert.equal(r.status, 0);
  assert.match(r.stdout, /luz/);
  assert.match(r.stdout, /vida/);
  assert.match(r.stdout, /--puerta/);
});
