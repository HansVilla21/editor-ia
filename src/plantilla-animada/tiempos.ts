/**
 * Los datos de datos.ts pasados a cuadros, con el redondeo compartido f = round(s * FPS).
 *
 * Los videos animados van a 60 fps: el movimiento fino (un objeto que se asienta, un número que
 * corre) se ve más limpio que a 30. Todo el sistema lee FPS de acá.
 */
import { COLA, ESCENAS, VOZ_SEGUNDOS } from "./datos";
import type { Escena } from "./tipos";

export const FPS = 60;
export const ANCHO = 1080;
export const ALTO = 1920;

export const f = (segundos: number) => Math.round(segundos * FPS);

export const DURACION = Math.max(1, Math.ceil((VOZ_SEGUNDOS + COLA) * FPS));

export type EscenaEnCuadros = Escena & { indice: number; desdeF: number; hastaF: number };

/** Las escenas pegadas: cada una termina donde empieza la siguiente, y la última llega al final. */
export const ESCENAS_F: EscenaEnCuadros[] = [...ESCENAS]
  .sort((a, b) => a.desde - b.desde)
  .map((e, i, todas) => ({
    ...e,
    indice: i,
    desdeF: i === 0 ? 0 : f(e.desde),
    hastaF: todas[i + 1] ? f(todas[i + 1].desde) : DURACION,
  }));

export const escenaEn = (cuadro: number) =>
  ESCENAS_F.find((e) => cuadro >= e.desdeF && cuadro < e.hastaF) ?? ESCENAS_F[ESCENAS_F.length - 1];

/** Cuántos cuadros dura la transición de un mundo a otro (el disco que crece). */
export const TRANSICION = Math.round(0.5 * FPS);
