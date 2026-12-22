/**
 * quieto.mjs: un video que se mueve pasa; uno completamente quieto no pasa, salvo que el guion pida la pausa.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { join } from "node:path";

import { carpetaDePrueba, correr, generarVideo, leerJson } from "./qa-videos.mjs";

const carpeta = carpetaDePrueba("qa-quieto");

// Una onda que recorre todo el cuadro: cada celda cambia en cada cuadro.
const movido = generarVideo(
  join(carpeta, "movido.mp4"),
  "nullsrc=s=270x480:r=30:d=3,format=gray,geq=lum='128+100*sin(X/10+T*8)'",
  30,
);
const quietoTotal = generarVideo(join(carpeta, "quieto.mp4"), "color=c=0x336699:s=270x480:r=30:d=3", 30);

test("quieto.mjs: un video que se mueve en todo el cuadro PASA", () => {
  const r = correr("quieto.mjs", [movido, "--min", "3"]);
  assert.equal(r.status, 0, r.todo);
  assert.match(r.stdout, /CUADRO ENTERO QUIETO[^\n]*: 0 /);
  assert.match(r.stdout, /-> PASA: 0 ventanas fuera de las pausas/);
  assert.match(r.stdout, /SIN MOVIMIENTO VISIBLE/);
  assert.match(r.stdout, /CELDAS: % del tiempo quietas/);
});

test("quieto.mjs: un video completamente quieto NO PASA y dice dónde", () => {
  const json = join(carpeta, "quieto.json");
  const r = correr("quieto.mjs", [quietoTotal, "--min", "3", "--json", json]);
  assert.equal(r.status, 1, r.todo);
  assert.match(r.stdout, /-> NO PASA: 1 ventanas fuera de las pausas/);
  assert.match(r.stdout, /f1-89/);
  const datos = leerJson(json);
  assert.equal(datos.pasa, false);
  assert.equal(datos.ventanas_quieto.length, 1);
  assert.equal(datos.ventanas_quieto[0].en_pausa, false);
  assert.ok(datos.cuadros_quietos_pct > 95);
  assert.equal(datos.celdas.length, 60);
  assert.ok(datos.tramos_sin_movimiento_visible.length >= 1);
});

test("quieto.mjs: una pausa del guion que cubre la ventana la deja pasar", () => {
  const r = correr("quieto.mjs", [quietoTotal, "--min", "3", "--pausas", "0-3"]);
  assert.equal(r.status, 0, r.todo);
  assert.match(r.stdout, /\[pausa del guion\]/);
  assert.match(r.stdout, /-> PASA: 0 ventanas fuera de las pausas/);
});

test("quieto.mjs: la franja tapada no cuenta (un movimiento solo en la franja no salva al video)", () => {
  // Una caja que se mueve solo en las filas 0 a 150 (de 480): se tapa con la franja 0:600 del lienzo de 1920.
  const soloArriba = generarVideo(
    join(carpeta, "arriba.mp4"),
    "nullsrc=s=270x480:r=30:d=3,format=gray,geq=lum='if(lt(Y,150),128+100*sin(X/10+T*8),40)'",
    30,
  );
  assert.equal(correr("quieto.mjs", [soloArriba, "--min", "3"]).status, 0);
  const r = correr("quieto.mjs", [soloArriba, "--min", "3", "--mascara", "0:600"]);
  assert.equal(r.status, 1, r.todo);
  assert.match(r.stdout, /franjas sin contar: 0:600/);
});

test("quieto.mjs: sin video, con un archivo que no existe y con opciones mal escritas da error de uso (2)", () => {
  assert.equal(correr("quieto.mjs", []).status, 2);
  const noExiste = correr("quieto.mjs", [join(carpeta, "no-existe.mp4")]);
  assert.equal(noExiste.status, 2);
  assert.match(noExiste.stderr, /no encuentro el archivo/);
  const malMin = correr("quieto.mjs", [movido, "--min", "mucho"]);
  assert.equal(malMin.status, 2);
  assert.match(malMin.stderr, /--min tiene que ser un número/);
  const malaFranja = correr("quieto.mjs", [movido, "--mascara", "280-520"]);
  assert.equal(malaFranja.status, 2);
  assert.match(malaFranja.stderr, /y0:y1/);
});

test("quieto.mjs --ayuda explica qué hace y sale con 0", () => {
  const r = correr("quieto.mjs", ["--ayuda"]);
  assert.equal(r.status, 0);
  assert.match(r.stdout, /quieto\.mjs/);
  assert.match(r.stdout, /--mascara/);
  assert.match(r.stdout, /0 = PASA, 1 = NO PASA .*2 = error de uso/);
});
