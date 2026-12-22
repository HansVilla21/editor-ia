/**
 * Si una entrada de Remotion dibuja 3D (ThreeCanvas), el render tiene que llevar --gl=angle.
 *
 * Sin esa opción el 3D sale vacío y el render no falla: el video queda con el fondo y nada más, y se
 * descubre al mirarlo. Por eso render.mjs lo agrega solo cuando algo de lo que importa la entrada
 * (a cualquier profundidad) usa @remotion/three.
 */
import { existsSync, readFileSync, statSync } from "node:fs";
import { dirname, resolve } from "node:path";

// Solo cuenta el código: un import de @remotion/three o un <ThreeCanvas> dibujado. Un comentario que
// nombre ThreeCanvas no activa nada.
const MARCAS_3D = [/from\s*["']@remotion\/three["']/, /import\s*\(?\s*["']@remotion\/three["']/, /<ThreeCanvas[\s>]/];
const sinComentarios = (texto) => texto.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/.*$/gm, "$1");
const EXTENSIONES = ["", ".ts", ".tsx", "/index.ts", "/index.tsx"];

/** El archivo al que apunta un import relativo, o null si no es relativo o no existe como código. */
function archivoDe(desde, especificador) {
  if (!especificador.startsWith(".")) return null;
  const base = resolve(dirname(desde), especificador);
  for (const ext of EXTENSIONES) {
    const ruta = base + ext;
    if (existsSync(ruta) && statSync(ruta).isFile() && /\.tsx?$/.test(ruta)) return ruta;
  }
  return null;
}

/** ¿La entrada, o algo que importa en cualquier nivel, usa 3D? */
export function usaTresD(entrada) {
  if (!existsSync(entrada)) return false;
  const vistos = new Set();
  const pendientes = [resolve(entrada)];
  while (pendientes.length) {
    const archivo = pendientes.pop();
    if (vistos.has(archivo)) continue;
    vistos.add(archivo);
    const texto = sinComentarios(readFileSync(archivo, "utf8"));
    if (MARCAS_3D.some((m) => m.test(texto))) return true;
    for (const m of texto.matchAll(/(?:from|import)\s*\(?\s*["']([^"']+)["']/g)) {
      const destino = archivoDe(archivo, m[1]);
      if (destino) pendientes.push(destino);
    }
  }
  return false;
}

/** Las opciones de Remotion con --gl=angle puesto si hace falta y la persona no eligió otro. */
export function conAngleSiHaceFalta(entrada, opciones) {
  const eligio = opciones.some((o) => o === "--gl" || o.startsWith("--gl="));
  if (eligio || !usaTresD(entrada)) return { opciones, agregado: false };
  return { opciones: [...opciones, "--gl=angle"], agregado: true };
}
