/**
 * La única forma de renderizar en este proyecto: siempre por el bundle fijo de build/<entrada>/ (bundle-fijo.mjs), que
 * se rehace solo cuando algo cambió. Llamar `npx remotion render <entrada>` directo arma una copia nueva de public/ en la
 * carpeta temporal en cada llamada, y si el proceso se corta, queda ahí.
 *
 *   node scripts/render.mjs render <entrada.tsx> <Id> <salida.mp4> [opciones de remotion render]
 *   node scripts/render.mjs still  <entrada.tsx> <Id> <salida.png> [opciones de remotion still]
 *   node scripts/render.mjs bundle <entrada.tsx>      solo armar o poner al día el bundle
 *   node scripts/render.mjs borrar <entrada>           cuando el video queda aprobado
 *
 * Las opciones pasan tal cual a Remotion, sin consola de por medio (así --props '{"a":1}' llega como se escribió).
 */
import { spawnSync } from "node:child_process";
import os from "node:os";
import path from "node:path";
import { asegurarBundle, avisarTemporales, borrarBundle, RAIZ } from "./bundle-fijo.mjs";
import { conAngleSiHaceFalta } from "./gl.mjs";

// Un render usa toda la máquina durante minutos. En baja prioridad la compu sigue usable mientras renderiza, y
// Chrome y ffmpeg, que son hijos de este proceso, la heredan. EDITOR_PRIORIDAD_NORMAL=1 lo desactiva.
if (!process.env.EDITOR_PRIORIDAD_NORMAL) {
  try {
    os.setPriority(0, os.constants.priority.PRIORITY_BELOW_NORMAL);
  } catch {
    // Sin permiso para cambiarla no pasa nada: renderiza en prioridad normal.
  }
}

const [modo, entrada, ...resto] = process.argv.slice(2);
const MODOS = ["render", "still", "bundle", "borrar"];
if (!MODOS.includes(modo) || !entrada) {
  console.log("uso: node scripts/render.mjs render|still <entrada.tsx> <Id> <salida> [opciones] · bundle <entrada.tsx> · borrar <entrada>");
  process.exit(1);
}
if (modo === "borrar") {
  borrarBundle(entrada);
  process.exit(0);
}
const dir = await asegurarBundle(entrada);
avisarTemporales();
if (modo === "bundle") process.exit(0);

// El 3D sin --gl=angle sale vacío y el render no avisa: se agrega solo cuando la entrada dibuja 3D.
const { opciones, agregado } = modo === "render" || modo === "still" ? conAngleSiHaceFalta(path.resolve(entrada), resto) : { opciones: resto, agregado: false };
if (agregado) console.log("Esta entrada dibuja 3D: renderizo con --gl=angle.");

const cli = path.join(RAIZ, "node_modules/@remotion/cli/remotion-cli.js");
const r = spawnSync(process.execPath, [cli, modo, path.relative(process.cwd(), dir), ...opciones], { stdio: "inherit" });
avisarTemporales();
process.exit(r.status ?? 1);
