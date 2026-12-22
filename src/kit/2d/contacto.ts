// Geometría de contacto del kit 2D, con las reglas de realismo físico 10-13:
//  10. una herramienta se coloca DESDE la pieza sobre la que actúa (si la pieza se mueve, la herramienta la sigue);
//  12. la causa toca su efecto (nada cambia de estado salvo que algo lo toque en ese frame);
//  13. un contacto se mide como la distancia del punto de acción de la herramienta a su objetivo, no como "casi toca".
// Todo aquí es matemática pura sobre coordenadas del mundo (el lienzo de Camara2D), así que es exacto por frame.
import {createContext, useContext} from "react";

export type Punto = {x: number; y: number};
/** Un marco de coordenadas local colocado en el mundo: p local → mundo = (x, y) + R(rot)·(k·p). rot en grados. */
export type Marco = {x: number; y: number; rot: number; k: number};
export const IDENTIDAD: Marco = {x: 0, y: 0, rot: 0, k: 1};

const RAD = Math.PI / 180;
export const rotar = (p: Punto, deg: number): Punto => {
  const c = Math.cos(deg * RAD);
  const s = Math.sin(deg * RAD);
  return {x: p.x * c - p.y * s, y: p.x * s + p.y * c};
};
export const sumar = (a: Punto, b: Punto, k = 1): Punto => ({x: a.x + b.x * k, y: a.y + b.y * k});
export const distancia = (a: Punto, b: Punto) => Math.hypot(a.x - b.x, a.y - b.y);
/** Vector unitario que apunta a `deg` (0 = derecha, 90 = abajo: sentido de giro de SVG/CSS). */
export const direccion = (deg: number): Punto => ({x: Math.cos(deg * RAD), y: Math.sin(deg * RAD)});

export const aMundo = (m: Marco, p: Punto): Punto => sumar({x: m.x, y: m.y}, rotar({x: p.x * m.k, y: p.y * m.k}, m.rot));
export const aLocal = (m: Marco, p: Punto): Punto => {
  const d = rotar({x: p.x - m.x, y: p.y - m.y}, -m.rot);
  return {x: d.x / m.k, y: d.y / m.k};
};
/** `hijo` viene en las coordenadas de `padre`; lo devuelve como marco del mundo. */
export const componer = (padre: Marco, hijo: Marco): Marco => {
  const o = aMundo(padre, hijo);
  return {x: o.x, y: o.y, rot: padre.rot + hijo.rot, k: padre.k * hijo.k};
};

/** El marco del mundo del espacio local en el que se dibuja (una pantalla de teléfono, una ventana de chat...). Las piezas que reaccionan
 *  a un toque (Boton, Deslizador, VentanaChat) lo leen para llevar el punto de contacto de la herramienta a sus propias coordenadas. */
export const MarcoCtx = createContext<Marco>(IDENTIDAD);
export const useMarco = () => useContext(MarcoCtx);

/** Dónde debe ir el origen de una herramienta para que su punta (desplazamiento `punta` en el marco de la herramienta, dibujada
 *  rotada `ang` grados y escalada `k`) caiga exactamente sobre `objetivo` (regla 10: se coloca desde la pieza sobre la que actúa). */
export const colocarPunta = (objetivo: Punto, punta: Punto, ang: number, k = 1): Punto => sumar(objetivo, rotar({x: punta.x * k, y: punta.y * k}, ang), -1);

/** Rectángulo redondeado alineado a los ejes en algún marco local (x, y = esquina superior izquierda). */
export type Rect = {x: number; y: number; w: number; h: number; r?: number};
export const centro = (rc: Rect): Punto => ({x: rc.x + rc.w / 2, y: rc.y + rc.h / 2});
export const dentro = (p: Punto, rc: Rect, margen = 0) => {
  const r = Math.min(rc.r ?? 0, rc.w / 2, rc.h / 2);
  const x0 = rc.x - margen, y0 = rc.y - margen, x1 = rc.x + rc.w + margen, y1 = rc.y + rc.h + margen;
  if (p.x < x0 || p.x > x1 || p.y < y0 || p.y > y1) return false;
  // esquinas: dentro de los cuartos de círculo
  const cx = Math.min(Math.max(p.x, x0 + r), x1 - r);
  const cy = Math.min(Math.max(p.y, y0 + r), y1 - r);
  return Math.hypot(p.x - cx, p.y - cy) <= r + 1e-6;
};

/** El contacto de una herramienta en un frame (ver gestos.ts). Frames, no segundos. `desde`: frames desde que empezó este contacto (−1 si
 *  no toca). `suelta`: frames desde la última liberación (−1 mientras toca o si no tocó en la ventana hacia atrás).
 *  `edad`: frames desde que empezó el contacto actual o el último (−1 si no hubo ninguno en la ventana hacia atrás): mueve ondas que sobreviven al contacto.
 *  `inicio`: punto del mundo donde empezó el contacto actual o el último. `presion`: 0…1 (aplastamiento de la yema). */
export type Toque = {punto: Punto; tocando: boolean; desde: number; suelta: number; edad: number; inicio: Punto; presion: number};
export type ToqueEn = (frame: number) => Toque;
export const SIN_TOQUE: Toque = {punto: {x: -1e6, y: -1e6}, tocando: false, desde: -1, suelta: -1, edad: -1, inicio: {x: -1e6, y: -1e6}, presion: 0};

/** El mismo contacto expresado en un marco local (se transforman los puntos; los tiempos no cambian). */
export const toqueLocal = (t: Toque, m: Marco): Toque => ({...t, punto: aLocal(m, t.punto), inicio: aLocal(m, t.inicio)});

/** Primer frame en [f0, f1] donde un contacto EMPIEZA dentro de `rc` (local a `m`), o −1. Sirve para disparar un cambio de estado en el
 *  frame exacto en que la yema aterriza (regla 12) en vez de usar una señal escrita a mano. */
export const primerToque = (toqueEn: ToqueEn, m: Marco, rc: Rect, f0: number, f1: number, margen = 0) => {
  for (let f = Math.max(0, Math.floor(f0)); f <= f1; f++) {
    const t = toqueEn(f);
    if (t.tocando && t.desde === 0 && dentro(aLocal(m, t.punto), rc, margen)) return f;
  }
  return -1;
};

