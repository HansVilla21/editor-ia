/**
 * La paleta del kit: una sola forma que leen todas las piezas (useMarca), nunca colores sueltos.
 *
 * No trae una marca propia: sale de src/plantilla/marca.ts, el mismo archivo donde la persona
 * carga sus colores (MI_MARCA) cuando completa la skill `mi-marca`. Así hay una sola fuente: si
 * cambia el acento ahí, cambian los videos normales y los animados.
 *
 * Para una pieza con otra paleta se envuelve en <MarcaKit marca={{...PALETA_BASE, accent: "#..."}}>
 * (kit/MarcaKit.tsx). Los ayudantes sin React reciben la paleta por parámetro: paleta().
 */
import { colores } from "../plantilla/marca";

export type Paleta = {
  /** Fondo de la escena. */
  ground: string;
  /** Tarjetas y ventanas. */
  surface: string;
  /** Un escalón más claro que `surface`: filas, burbujas, campos. */
  surface2: string;
  /** Texto principal. */
  ink: string;
  inkSoft: string;
  inkFaint: string;
  /** Hilo de borde y borde marcado. */
  line: string;
  lineStrong: string;
  /** Acento claro: brillos, luz de borde, cursor. */
  accent: string;
  /** Acento saturado: botones rellenos (con texto blanco encima) y resplandor del fondo. */
  accentDeep: string;
  /** Solo significado: bien, atención, error. Nunca decoración. */
  ok: string;
  warn: string;
  danger: string;
  /** El dato que se resalta, poco: una palabra clave, un número. */
  highlight: string;
  /** Tres o cuatro tonos del acento, de hondo a claro, para degradados. */
  gradiente: string[];
};

/** "#RRGGBB" más transparencia a "rgba(r,g,b,a)": brillos y velos armados desde un color de la paleta. */
export const rgba = (hex: string, a: number) => {
  const n = parseInt(hex.slice(1, 7), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
};

/** Mezcla dos colores #RRGGBB (t = 0 da `a`, t = 1 da `b`). */
export const mezclar = (a: string, b: string, t: number) => {
  const p = (hex: string) => {
    const n = parseInt(hex.slice(1, 7), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  };
  const [ra, ga, ba] = p(a);
  const [rb, gb, bb] = p(b);
  const c = (x: number, y: number) => Math.round(x + (y - x) * t);
  return `#${[c(ra, rb), c(ga, gb), c(ba, bb)].map((v) => v.toString(16).padStart(2, "0")).join("")}`;
};

/** La paleta que sale de la marca de la persona (src/plantilla/marca.ts). Es la que usan las piezas si nadie dice otra. */
export const PALETA_BASE: Paleta = {
  ground: colores.fondo,
  surface: colores.fondoPanel,
  surface2: mezclar(colores.fondoPanel, "#FFFFFF", 0.06),
  ink: colores.texto,
  inkSoft: colores.textoSuave,
  inkFaint: mezclar(colores.textoSuave, colores.fondo, 0.4),
  line: colores.borde,
  lineStrong: mezclar(colores.borde, "#FFFFFF", 0.14),
  accent: mezclar(colores.acento, "#FFFFFF", 0.25),
  accentDeep: colores.acento,
  ok: colores.bien,
  warn: colores.atencion,
  danger: colores.error,
  highlight: colores.acento,
  gradiente: [mezclar(colores.acento, "#000000", 0.45), colores.acento, mezclar(colores.acento, "#FFFFFF", 0.3), mezclar(colores.acento, "#FFFFFF", 0.65)],
};

/** La paleta de una marca ya armada, o la base si no se pasa nada. */
export const paleta = (marca: Paleta = PALETA_BASE): Paleta => marca;
