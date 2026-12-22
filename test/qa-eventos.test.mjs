/**
 * eventos.mjs: un evento grande desde el segundo 0 pasa la puerta; un gancho que arranca vacío no.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { join } from "node:path";

import { carpetaDePrueba, correr, generarVideo, cajaQueSeMueve, leerJson } from "./qa-videos.mjs";

const carpeta = carpetaDePrueba("qa-eventos");
// Una caja grande va y viene desde el cuadro 0.
const conEvento = generarVideo(join(carpeta, "evento.mp4"), cajaQueSeMueve(4, 30), 30);
// Negro durante 2 s y recién ahí aparece la caja.
const arrancaVacio = generarVideo(join(carpeta, "vacio.mp4"), cajaQueSeMueve(4, 30, { desde: 2 }), 30);

test("eventos.mjs: un evento grande en el primer instante PASA", () => {
  const json = join(carpeta, "evento.json");
  const r = correr("eventos.mjs", [conEvento, "--json", json]);
  assert.equal(r.status, 0, r.todo);
  assert.match(r.stdout, /1\) Primer evento: 0,\d\d s \(meta <= 0,5 s\) -> PASA/);
  assert.match(r.stdout, /2\) Hueco más largo en el gancho[^\n]*-> PASA/);
  assert.match(r.stdout, /EVENTO/);
  assert.match(r.stdout, /\n-> PASA\n/);
  const datos = leerJson(json);
  assert.equal(datos.pasa, true);
  assert.ok(datos.primero <= 0.5);
  assert.ok(datos.serie.length > 50);
});

test("eventos.mjs: un video que arranca vacío NO PASA y dice cuándo llegó el primer evento", () => {
  const r = correr("eventos.mjs", [arrancaVacio]);
  assert.equal(r.status, 1, r.todo);
  assert.match(r.stdout, /1\) Primer evento: 2,\d\d s[^\n]*-> NO PASA/);
  assert.match(r.stdout, /2\) Hueco más largo en el gancho \(0-3,0 s\): 0,00-2,\d\d s[^\n]*-> NO PASA/);
  assert.match(r.stdout, /\n-> NO PASA\n/);
});

test("eventos.mjs: --primero más generoso deja pasar el arranque vacío si el hueco también se acepta", () => {
  const r = correr("eventos.mjs", [arrancaVacio, "--primero", "2.5", "--hueco", "2.5"]);
  assert.equal(r.status, 0, r.todo);
  assert.match(r.stdout, /meta <= 2,5 s\) -> PASA/);
});

test("eventos.mjs: un video sin ningún evento dice 'ninguno'", () => {
  const vacio = generarVideo(join(carpeta, "nada.mp4"), "color=c=black:s=270x480:r=30:d=3", 30);
  const r = correr("eventos.mjs", [vacio]);
  assert.equal(r.status, 1, r.todo);
  assert.match(r.stdout, /Primer evento: ninguno/);
});

test("eventos.mjs: errores de uso con código 2 y mensaje claro", () => {
  assert.equal(correr("eventos.mjs", []).status, 2);
  const mal = correr("eventos.mjs", [conEvento, "--umbral", "poco"]);
  assert.equal(mal.status, 2);
  assert.match(mal.stderr, /--umbral tiene que ser un número/);
});

test("eventos.mjs --ayuda explica qué mide", () => {
  const r = correr("eventos.mjs", ["--ayuda"]);
  assert.equal(r.status, 0);
  assert.match(r.stdout, /--primero/);
  assert.match(r.stdout, /--hueco/);
  assert.match(r.stdout, /0 = PASA, 1 = NO PASA, 2 = error de uso/);
});
