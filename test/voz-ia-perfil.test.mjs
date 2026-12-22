/**
 * perfil-voz.mjs: el prompt estructurado de Google se arma solo con lo que la persona pide,
 * sin acento ni voz fijos. muestras-voz.mjs: una muestra por voz, sin gastar con --simular.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { armarPerfil, EJEMPLOS_ACENTO } from "../.claude/skills/editar-reel-animado/scripts/voz/_perfil.mjs";
import { leerWav } from "../.claude/skills/editar-reel-animado/scripts/voz/_sonido.mjs";

const DIR = fileURLToPath(new URL("../.claude/skills/editar-reel-animado/scripts/voz/", import.meta.url));
const correr = (script, args, env = {}) =>
  spawnSync(process.execPath, [join(DIR, script), ...args], { encoding: "utf8", env: { ...process.env, ...env } });

test("el perfil trae las cuatro secciones de Google en orden", () => {
  const p = armarPerfil({
    perfil: "Una divulgadora de tecnología",
    escena: "Un reel para dueños de negocio",
    estilo: "natural y cercano",
    ritmo: "ágil",
    acento: "español de México, entonación pareja",
  });
  const lineas = p.trimEnd().split("\n");
  assert.equal(lineas[0], "# AUDIO PROFILE: Una divulgadora de tecnología");
  assert.equal(lineas[1], "## THE SCENE: Un reel para dueños de negocio");
  assert.equal(lineas[2], "### DIRECTOR'S NOTES");
  assert.deepEqual(lineas.slice(3), [
    "Style: natural y cercano",
    "Pace: ágil",
    "Accent: español de México, entonación pareja",
    "#### TRANSCRIPT",
  ]);
  assert.ok(p.endsWith("#### TRANSCRIPT\n"), "el texto lo pega tts-gemini después");
});

test("sin --acento el perfil no dice nada de acento, ni de voz, ni de un país", () => {
  const p = armarPerfil({ estilo: "calmado" });
  assert.ok(!/accent/i.test(p), p);
  for (const palabra of ["Costa Rica", "tico", "Argentin", "Puck", "plana", "cantito", "sh"]) {
    assert.ok(!p.includes(palabra), `no debería nombrar "${palabra}": ${p}`);
  }
  assert.match(p, /^# AUDIO PROFILE: .+\n## THE SCENE: .+\n### DIRECTOR'S NOTES\nStyle: calmado\n#### TRANSCRIPT\n$/);
  // Con nada de nada sale un perfil mínimo válido.
  assert.match(armarPerfil(), /^# AUDIO PROFILE: .+\n## THE SCENE: .+\n### DIRECTOR'S NOTES\n#### TRANSCRIPT\n$/);
});

test("lo que pide la persona entra tal cual, en una sola línea, sin líneas sueltas fuera de la estructura", () => {
  const acento = "español de Costa Rica.\nMelodía plana, sin cantito;  las «s» completas.";
  const p = armarPerfil({ acento, extra: "respiraciones cortas" });
  assert.ok(p.includes("Accent: español de Costa Rica. Melodía plana, sin cantito; las «s» completas."));
  assert.ok(p.includes("Notes: respiraciones cortas"));
  // Toda línea es una sección del perfil o una nota con su etiqueta: nada suelto que se lea en voz alta.
  for (const linea of p.trimEnd().split("\n")) {
    assert.match(linea, /^(#{1,4} |(Style|Pace|Accent|Notes): )/);
  }
});

test("los ejemplos documentados cubren varios países y no son el valor por defecto", () => {
  assert.ok(EJEMPLOS_ACENTO.length >= 5);
  const todo = EJEMPLOS_ACENTO.map((e) => e.acento).join(" ");
  for (const lugar of ["Costa Rica", "México", "Buenos Aires", "España", "neutro"]) assert.ok(todo.includes(lugar), lugar);
  assert.ok(!armarPerfil({ perfil: "x" }).includes("Costa Rica"));
});

test("perfil-voz.mjs escribe el archivo y --ejemplos lista los acentos", () => {
  const carpeta = mkdtempSync(join(tmpdir(), "voz-ia-perfil-"));
  const salida = join(carpeta, "nuevo", "perfil.txt");
  const r = correr("perfil-voz.mjs", ["--salida", salida, "--acento", "español neutro", "--ritmo", "calmado"]);
  assert.equal(r.status, 0, r.stderr);
  assert.equal(readFileSync(salida, "utf8"), armarPerfil({ acento: "español neutro", ritmo: "calmado" }));

  const sin = correr("perfil-voz.mjs", ["--salida", join(carpeta, "sin.txt")]);
  assert.match(sin.stdout, /no pide ningún acento/);

  const ej = correr("perfil-voz.mjs", ["--ejemplos"]);
  assert.equal(ej.status, 0);
  assert.match(ej.stdout, /Costa Rica[\s\S]*México[\s\S]*Buenos Aires[\s\S]*España/);
  assert.equal(correr("perfil-voz.mjs", ["--ayuda"]).status, 0);
  assert.equal(correr("perfil-voz.mjs", []).status, 1);
});

test("muestras-voz.mjs --simular avisa del gasto y deja una muestra por voz sin llamar a la API", () => {
  const carpeta = mkdtempSync(join(tmpdir(), "voz-ia-muestras-"));
  const salida = join(carpeta, "muestras");
  // Sin clave y con un servidor que no existe: si llamara a la API, fallaría.
  const r = correr(
    "muestras-voz.mjs",
    ["--frase", "Hola, esta es una frase de prueba para elegir la voz.", "--voces", "Puck,Kore,Charon", "--salida", salida, "--simular"],
    { GEMINI_API_KEY: "", GEMINI_BASE_URL: "http://127.0.0.1:1" },
  );
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /3 muestras/);
  assert.match(r.stdout, /centavos/);
  assert.match(r.stdout, /simul/i);
  for (const voz of ["Puck", "Kore", "Charon"]) {
    const ruta = join(salida, `muestra-${voz}.wav`);
    assert.ok(existsSync(ruta), ruta);
    assert.equal(leerWav(ruta).frecuencia, 24000);
  }
});

test("muestras-voz.mjs sin voces o sin frase da un error claro", () => {
  assert.equal(correr("muestras-voz.mjs", ["--frase", "Hola.", "--salida", tmpdir()]).status, 1);
  assert.match(correr("muestras-voz.mjs", []).stderr, /Faltan/);
  assert.equal(correr("muestras-voz.mjs", ["--ayuda"]).status, 0);
});
