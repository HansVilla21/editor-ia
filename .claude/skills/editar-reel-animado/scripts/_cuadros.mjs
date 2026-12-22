/**
 * Lo que comparten los controles de calidad del reel animado (quieto, eventos, diseno,
 * fondo-vivo): leer los cuadros de un video como bytes crudos con el ffmpeg del proyecto,
 * las franjas que no cuentan (subtítulos), los rangos de tiempo, las rachas y los números
 * con coma decimal.
 *
 * Ninguna de estas herramientas usa Python ni OpenCV: todo corre con Node y con el ffmpeg
 * que viene en node_modules. Los cuadros pasan de a uno (un generador asíncrono): un video
 * largo no se acumula en memoria.
 *
 * Código de salida de las herramientas: 0 = PASA, 1 = NO PASA, 2 = error de uso. Así una
 * puerta automática puede parar en el primer fallo.
 */
import os from "node:os";
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";

import { FFMPEG, FFPROBE, correr, ultimasLineas } from "../../editar-video/scripts/_comun.mjs";

// Prioridad baja: estas mediciones recorren cada cuadro y no tienen que congelar la máquina.
// Los procesos hijos (ffmpeg) heredan la prioridad. Si el sistema no la deja cambiar, se sigue igual.
try {
  os.setPriority(0, os.constants.priority.PRIORITY_BELOW_NORMAL);
} catch {
  /* sin permiso: no pasa nada */
}

export const ANCHO_LIENZO = 1080;
export const ALTO_LIENZO = 1920;
// Lienzo de análisis: la mitad del de 1080x1920.
export const W2 = 540;
export const H2 = 960;

/** Número con coma decimal, para los textos de la consola. */
export function c(x, d = 1) {
  if (x === null || x === undefined || Number.isNaN(x)) return "n/d";
  return Number(x).toFixed(d).replace(".", ",");
}

/** Error de uso: mensaje claro en español y código de salida 2. */
export function falla(mensaje) {
  console.error(`ERROR: ${mensaje}`);
  process.exit(2);
}

/** Un número de la línea de comandos: si no se entiende, error de uso con el nombre de la opción. */
export function numeroOpcion(opciones, nombre, porDefecto) {
  const v = opciones[nombre];
  if (v === undefined) return porDefecto;
  const n = Number(v);
  if (v === true || v === "" || !Number.isFinite(n)) falla(`--${nombre} tiene que ser un número (recibí "${v}").`);
  return n;
}

// ---------------------------------------------------------------- el video

/** Cuadros por segundo, cantidad de cuadros, tamaño, duración y si tiene audio. */
export async function info(ruta) {
  if (!ruta) falla("falta el video. Probá con --ayuda.");
  if (!existsSync(ruta)) falla(`no encuentro el archivo ${ruta}`);
  const r = await correr(FFPROBE, [
    "-hide_banner",
    "-v",
    "error",
    "-show_entries",
    "stream=codec_type,width,height,r_frame_rate,nb_frames,duration:format=duration",
    "-of",
    "json",
    ruta,
  ]);
  if (r.codigo !== 0) falla(`no puedo leer ${ruta}: ${ultimasLineas(r.error, 4)}`);
  const d = JSON.parse(r.texto);
  const v = (d.streams ?? []).find((s) => s.codec_type === "video");
  if (!v) falla(`${ruta} no tiene video`);
  const [a, b] = String(v.r_frame_rate).split("/").map(Number);
  const fps = b ? a / b : a;
  const dur = Number(v.duration ?? d.format?.duration);
  const n = /^\d+$/.test(String(v.nb_frames ?? "")) ? Number(v.nb_frames) : Math.round(dur * fps);
  const audio = (d.streams ?? []).some((s) => s.codec_type === "audio");
  return { fps, n, w: Number(v.width), h: Number(v.height), dur, audio };
}

/**
 * Entrega los cuadros uno por uno, escalados a ancho x alto, a los cuadros por segundo del propio
 * archivo (o a otros si el `filtro` lo cambia, por ejemplo "fps=2").
 * `color: false` da un byte por píxel (gris); `color: true` da R, G, B por píxel.
 * `hasta` corta después de esa cantidad de cuadros. Cada cuadro es un Uint8Array nuevo.
 * `cadaCuadros` toma un cuadro cada tantos cuadros del archivo (puede ser fraccionario): se entregan
 * los cuadros número round(j · cadaCuadros), los mismos que daría buscarlos de a uno por su posición.
 */
export async function* leer(ruta, { ancho = W2, alto = H2, color = false, hasta = null, filtro = null, cadaCuadros = null } = {}) {
  const partes = [];
  if (filtro) partes.push(filtro);
  if (cadaCuadros) partes.push(`select=eq(round(round(n/${cadaCuadros})*${cadaCuadros})\\,n)`);
  partes.push(`scale=${ancho}:${alto}`);
  const args = ["-v", "error", "-i", ruta, "-vf", partes.join(","), "-f", "rawvideo", "-pix_fmt", color ? "rgb24" : "gray"];
  if (cadaCuadros) args.push("-fps_mode", "passthrough");
  if (hasta !== null) args.push("-frames:v", String(Math.max(1, Math.trunc(hasta))));
  args.push("-");
  const proc = spawn(FFMPEG, ["-hide_banner", ...args], { windowsHide: true, stdio: ["ignore", "pipe", "pipe"] });
  const errores = [];
  proc.stderr.on("data", (b) => errores.push(b));
  const cierre = new Promise((cumplir) => proc.on("close", cumplir));
  const tam = ancho * alto * (color ? 3 : 1);
  let cuadro = new Uint8Array(tam);
  let lleno = 0;
  let entregados = 0;
  try {
    for await (const trozo of proc.stdout) {
      let pos = 0;
      while (pos < trozo.length) {
        const n = Math.min(tam - lleno, trozo.length - pos);
        cuadro.set(trozo.subarray(pos, pos + n), lleno);
        lleno += n;
        pos += n;
        if (lleno === tam) {
          entregados += 1;
          const listo = cuadro;
          cuadro = new Uint8Array(tam);
          lleno = 0;
          yield listo;
        }
      }
    }
    const codigo = await cierre;
    if (codigo !== 0 && entregados === 0) {
      falla(`ffmpeg no pudo leer ${ruta}:\n${ultimasLineas(Buffer.concat(errores).toString("utf8"), 6)}`);
    }
  } finally {
    if (proc.exitCode === null) proc.kill();
  }
}

// ---------------------------------------------------------------- franjas y rangos

/** '280:520,1700:1920' -> [[280, 520], [1700, 1920]] en el lienzo de 1080x1920. */
export function bandas(texto) {
  const salida = [];
  for (const t of String(texto ?? "").split(",")) {
    if (!t.trim()) continue;
    const partes = t.split(":");
    const a = Number(partes[0]);
    const b = Number(partes[1]);
    if (partes.length !== 2 || !Number.isFinite(a) || !Number.isFinite(b)) {
      falla(`la franja "${t}" está mal escrita: se espera y0:y1 en el lienzo de 1080x1920, por ejemplo 280:520`);
    }
    salida.push([Math.trunc(a), Math.trunc(b)]);
  }
  return salida;
}

/** Máscara de lo que cuenta (1) y lo que no (0): las franjas quedan en 0. Alto y ancho del lienzo de análisis. */
export function visible(franjas, w = W2, h = H2) {
  const m = new Uint8Array(w * h).fill(1);
  for (const [y0, y1] of franjas) {
    const a = Math.max(0, Math.trunc((y0 * h) / ALTO_LIENZO));
    const b = Math.min(h, Math.trunc((y1 * h) / ALTO_LIENZO));
    if (b > a) m.fill(0, a * w, b * w);
  }
  return m;
}

/**
 * 'intro=f0-214,f215-410,3.5-6' -> [{nombre, f0, f1}] en cuadros (inclusive).
 * Los números sueltos son segundos; con la f adelante son cuadros.
 */
export function rangos(texto, fps) {
  const salida = [];
  String(texto ?? "")
    .split(",")
    .forEach((t, i) => {
      t = t.trim();
      if (!t) return;
      const igual = t.lastIndexOf("=");
      const nombre = igual >= 0 ? t.slice(0, igual) : "";
      const rango = igual >= 0 ? t.slice(igual + 1) : t;
      const [a, b] = rango.split("-");
      let f0;
      let f1;
      if (a !== undefined && a.startsWith("f")) {
        f0 = Number.parseInt(a.slice(1), 10);
        f1 = Number.parseInt((b ?? "").replace(/^f+/, ""), 10);
      } else {
        f0 = Math.round(Number(a) * fps);
        f1 = Math.round(Number(b) * fps) - 1;
      }
      if (!Number.isFinite(f0) || !Number.isFinite(f1)) {
        falla(`el rango "${t}" está mal escrito: se espera f0-214 (cuadros) o 3.5-6 (segundos)`);
      }
      salida.push({ nombre: nombre || `escena ${i + 1}`, f0, f1 });
    });
  return salida;
}

// ---------------------------------------------------------------- rachas

/**
 * Rachas de verdaderos de `minimo` elementos o más: [[inicio, fin]] inclusivos.
 * Un hueco de `unir` falsos o menos dentro de una racha se puentea.
 */
export function ventanas(b, minimo, unir = 0) {
  const salida = [];
  const n = b.length;
  let i = 0;
  while (i < n) {
    if (!b[i]) {
      i += 1;
      continue;
    }
    let j = i;
    while (j + 1 < n && (b[j + 1] || (unir > 0 && hayVerdadero(b, j + 2, j + 2 + unir)))) j += 1;
    if (j - i + 1 >= minimo) salida.push([i, j]);
    i = j + 1;
  }
  return salida;
}

function hayVerdadero(b, desde, hasta) {
  for (let k = desde; k < Math.min(hasta, b.length); k++) if (b[k]) return true;
  return false;
}

// ---------------------------------------------------------------- estadística

export const media = (v) => (v.length ? v.reduce((s, x) => s + x, 0) / v.length : NaN);

export function mediana(v) {
  if (!v.length) return NaN;
  const o = [...v].sort((a, b) => a - b);
  const m = Math.floor(o.length / 2);
  return o.length % 2 ? o[m] : (o[m - 1] + o[m]) / 2;
}

/** Desvío estándar de la población (como numpy.std). */
export function desvio(v) {
  if (!v.length) return NaN;
  const m = media(v);
  return Math.sqrt(v.reduce((s, x) => s + (x - m) * (x - m), 0) / v.length);
}

