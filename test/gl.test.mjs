/**
 * render.mjs agrega --gl=angle solo cuando la entrada dibuja 3D: sin eso el 3D sale vacío y nadie avisa.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { conAngleSiHaceFalta, usaTresD } from "../scripts/gl.mjs";

function proyecto() {
  const raiz = mkdtempSync(join(tmpdir(), "gl-"));
  mkdirSync(join(raiz, "src", "entries"), { recursive: true });
  mkdirSync(join(raiz, "src", "kit", "3d"), { recursive: true });
  mkdirSync(join(raiz, "src", "video-plano"), { recursive: true });
  mkdirSync(join(raiz, "src", "video-3d"), { recursive: true });
  writeFileSync(join(raiz, "src", "kit", "3d", "Escena.tsx"), 'import { ThreeCanvas } from "@remotion/three";\nexport const Escena = () => null;\n');
  writeFileSync(join(raiz, "src", "video-plano", "Reel.tsx"), 'import React from "react";\nexport const Reel = () => null;\n');
  writeFileSync(join(raiz, "src", "video-3d", "Reel.tsx"), 'import { Escena } from "../kit/3d/Escena";\nexport const Reel = () => null;\n');
  writeFileSync(join(raiz, "src", "entries", "plano.tsx"), 'import { Reel } from "../video-plano/Reel";\n');
  writeFileSync(join(raiz, "src", "entries", "tres.tsx"), 'import { Reel } from "../video-3d/Reel";\n');
  return raiz;
}

test("una entrada sin 3D no cambia las opciones", () => {
  const raiz = proyecto();
  const r = conAngleSiHaceFalta(join(raiz, "src", "entries", "plano.tsx"), ["Reel", "salida.mp4", "--concurrency=2"]);
  assert.equal(r.agregado, false);
  assert.deepEqual(r.opciones, ["Reel", "salida.mp4", "--concurrency=2"]);
});

test("una entrada que llega al 3D por otra carpeta agrega --gl=angle", () => {
  const raiz = proyecto();
  const entrada = join(raiz, "src", "entries", "tres.tsx");
  assert.equal(usaTresD(entrada), true);
  const r = conAngleSiHaceFalta(entrada, ["Reel", "salida.mp4"]);
  assert.equal(r.agregado, true);
  assert.ok(r.opciones.includes("--gl=angle"));
});

test("si la persona ya eligió un --gl, se respeta", () => {
  const raiz = proyecto();
  const entrada = join(raiz, "src", "entries", "tres.tsx");
  for (const eleccion of [["--gl=swangle"], ["--gl", "swangle"]]) {
    const r = conAngleSiHaceFalta(entrada, ["Reel", "s.mp4", ...eleccion]);
    assert.equal(r.agregado, false);
    assert.ok(!r.opciones.includes("--gl=angle"));
  }
});

test("una entrada que no existe no rompe: no usa 3D", () => {
  assert.equal(usaTresD(join(tmpdir(), "no-existe-gl", "x.tsx")), false);
});
