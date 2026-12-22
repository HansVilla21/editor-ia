// Texto y distribución de VentanaChat como matemática pura, para que las partes de la ventana tengan rectángulos CONOCIDOS: el
// cursor puede apuntar al botón de enviar o a una palabra de la respuesta, y la ventana puede comprobar el toque con exactitud
// (sin medir el DOM). Las líneas se parten aquí con un ancho de glifo promedio de Plus Jakarta Sans y se dibujan como líneas explícitas.
import {Punto, Rect} from "./contacto";

export type Palabra = {t: string; b: boolean}; // b = negrita (de **…**)
export const palabras = (txt: string): Palabra[] => {
  const out: Palabra[] = [];
  txt.split(/(\*\*[^*]+\*\*)/).forEach((seg) => {
    const b = seg.startsWith("**");
    seg.replace(/\*\*/g, "").split(/\s+/).filter(Boolean).forEach((t) => out.push({t, b}));
  });
  return out;
};

/** Partición voraz por palabras: devuelve las líneas como rangos de índices sobre `ps`. */
export const envolver = (ps: Palabra[], ancho: number, tam: number) => {
  const w = (p: Palabra) => p.t.length * tam * (p.b ? 0.575 : 0.545);
  const esp = tam * 0.27;
  const lineas: {desde: number; hasta: number}[] = [];
  let ini = 0, x = 0;
  ps.forEach((p, i) => {
    const pw = w(p);
    if (i > ini && x + esp + pw > ancho) {
      lineas.push({desde: ini, hasta: i});
      ini = i;
      x = pw;
    } else x += (i > ini ? esp : 0) + pw;
  });
  if (ps.length) lineas.push({desde: ini, hasta: ps.length});
  return {lineas, ancho: (k: number) => ps.slice(lineas[k].desde, lineas[k].hasta).reduce((a, p, j) => a + w(p) + (j ? esp : 0), 0)};
};

/** Tecleo humano irregular: el segundo en que aparece cada carácter (con pausas tras espacios y puntuación). */
export const horarioTecleo = (txt: string, s0: number, cps: number) => {
  const H = (n: number) => {
    const x = Math.sin(n * 91.7 + 13.1) * 43758.5453;
    return x - Math.floor(x);
  };
  const t: number[] = [];
  let s = s0;
  for (let k = 0; k < txt.length; k++) {
    const ch = txt[k - 1] ?? "";
    s += (1 / cps) * (0.55 + 0.9 * H(k)) * (ch === " " ? 1.35 : /[,.?¿!]/.test(ch) ? 2.2 : 1);
    t.push(s);
  }
  return t;
};

export type GeoChat = {
  e: number; // escala: todo está diseñado para w = 880
  tam: number; // tamaño del texto del cuerpo
  cabecera: number;
  burbuja: Rect; // burbuja del usuario (local)
  lineasP: {desde: number; hasta: number}[];
  respuesta: Rect; // bloque de texto de la respuesta (local)
  lineasR: {desde: number; hasta: number}[];
  anchoLineaR: (k: number) => number;
  barra: Rect; // barra de entrada (crece según las líneas tecleadas)
  enviar: Rect; // botón de enviar (local)
  lineaR: (k: number, u?: number) => Punto; // un punto de la línea k de la respuesta a la fracción u de su ancho (objetivo del cursor)
};

export const geometriaChat = (w: number, h: number, pregunta: string, respuesta: string): GeoChat => {
  const e = w / 880;
  const tam = 34 * e;
  const cabecera = 104 * e;
  const pp = palabras(pregunta);
  const maxB = w * 0.74 - 64 * e;
  const wp = envolver(pp, maxB, tam);
  const anchoB = Math.min(maxB, Math.max(...wp.lineas.map((_, k) => wp.ancho(k)))) + 64 * e;
  const altoB = wp.lineas.length * tam * 1.35 + 52 * e;
  const burbuja = {x: w - 34 * e - anchoB, y: cabecera + 46 * e, w: anchoB, h: altoB, r: 30 * e};
  const xR = 96 * e;
  const anchoR = w - xR - 52 * e;
  const wr = envolver(palabras(respuesta), anchoR, tam);
  const respuesta_ = {x: xR, y: burbuja.y + altoB + 48 * e, w: anchoR, h: wr.lineas.length * tam * 1.45, r: 14 * e};
  // barra de entrada: crece una línea para una pregunta de dos líneas (como las apps reales)
  const lineasEntrada = envolver(pp, w - 60 * e - 200 * e, tam).lineas.length;
  const altoBarra = 108 * e + Math.min(2, lineasEntrada - 1) * tam * 1.3;
  const barra = {x: 30 * e, y: h - 34 * e - altoBarra, w: w - 60 * e, h: altoBarra, r: 54 * e};
  const d = 76 * e;
  const enviar = {x: barra.x + barra.w - 16 * e - d, y: barra.y + barra.h - 16 * e - d, w: d, h: d, r: d / 2};
  return {
    e, tam, cabecera, burbuja, lineasP: wp.lineas, respuesta: respuesta_, lineasR: wr.lineas, anchoLineaR: wr.ancho, barra, enviar,
    lineaR: (k, u = 0.5) => ({x: xR + wr.ancho(k) * u, y: respuesta_.y + (k + 0.55) * tam * 1.45}),
  };
};
