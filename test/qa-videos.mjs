/**
 * Videos sintéticos y ayudas para las pruebas de los controles de calidad del reel animado
 * (quieto, eventos, diseno, fondo-vivo). No tiene pruebas propias.
 *
 * Todo se genera con el ffmpeg del proyecto, a baja resolución (270x480, 10 a 30 cuadros por
 * segundo, 3 a 5 s): los controles escalan solos a su lienzo de análisis.
 */
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import ffmpegStatic from "ffmpeg-static";

const SCRIPTS = fileURLToPath(new URL("../.claude/skills/editar-reel-animado/scripts/", import.meta.url));

export const carpetaDePrueba = (prefijo) => mkdtempSync(join(tmpdir(), `${prefijo}-`));
export const leerJson = (ruta) => JSON.parse(readFileSync(ruta, "utf8"));

/** Corre una herramienta de la skill y devuelve { status, stdout, stderr, todo }. */
export function correr(script, args) {
  const r = spawnSync(process.execPath, [join(SCRIPTS, script), ...args], { encoding: "utf8" });
  return { status: r.status, stdout: r.stdout, stderr: r.stderr, todo: r.stdout + r.stderr };
}

/** Genera un video a partir de un grafo de filtros de lavfi, en H.264 casi sin pérdida. */
export function generarVideo(salida, grafo, fps) {
  const r = spawnSync(
    ffmpegStatic,
    [
      "-v", "error", "-y", "-f", "lavfi", "-i", grafo,
      "-c:v", "libx264", "-preset", "ultrafast", "-crf", "10", "-pix_fmt", "yuv420p", "-r", String(fps),
      salida,
    ],
    { encoding: "utf8" },
  );
  assert.equal(r.status, 0, String(r.stderr));
  return salida;
}

/** Una caja blanca de 90x90 que va y viene por una pantalla negra de 270x480 (movimiento grande y continuo). */
export const cajaQueSeMueve = (segundos, fps, { desde = 0 } = {}) =>
  `nullsrc=s=270x480:r=${fps}:d=${segundos},format=gray,` +
  `geq=lum='if(gte(T,${desde})*between(X,60+90*sin((T-${desde})*8),150+90*sin((T-${desde})*8))*between(Y,200,290),255,0)'`;
