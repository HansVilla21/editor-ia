// La cámara 3D del kit, pura (entra el frame, sale la pose): claves de órbita, cortes ocultos en barridos de desenfoque, giro,
// zoom en escala logarítmica y nunca un freno seco. Tres ideas:
// - REPOSO: entre dos claves separadas ≥ 40 frames la cámara avanza linealmente en escala logarítmica (velocidad percibida
//   constante, así que nunca se frena hasta congelarse) más una flotación lenta: entre movimientos la cámara sigue derivando.
// - MOVIMIENTO RÁPIDO: las claves separadas < 40 frames usan la curva de entrada y salida del kit (vida.curva), simétrica, sin rebasar.
// - DESENFOQUE: desenfoque CSS solo en la capa 3D (los subtítulos quedan nítidos), según la velocidad en pantalla de la cámara.
//   La relación entre desenfoque y velocidad se calibró contra un video de referencia (r = 0,78 sobre 1833 frames):
//     v = velocidad máxima en pantalla del sujeto (px/frame a 1080 de ancho) en [f−6, f+4]   (el desenfoque empieza antes del movimiento)
//     σ = min(tope, 0.5 · log2(1 + max(0, v − 2) / 0.5))                                     (≈ 1,4 px con 5, 2,2 con 10, 2,9 con 30)
//   Los cortes (`corte`) llevan su barrido medido: ~4 frames hasta el pico, el salto en el pico y ~6 frames de bajada.
import * as THREE from "three";
import {clamp01, curva, deriva, lerp} from "../vida";

export type V3 = [number, number, number];
export type Clave = {
  f: number;
  mira: V3; // punto al que mira
  az: number; // azimut (grados) desde +z hacia +x
  el: number; // elevación (grados)
  d: number; // distancia (interpolada en escala logarítmica)
  fov?: number; // se hereda de la última clave que lo fijó
  giro?: number; // giro (grados)
  ease?: (x: number) => number; // reemplaza la curva por defecto de reposo o movimiento en el tramo que TERMINA en esta clave
  corte?: boolean; // salto aquí (se oculta en el barrido de desenfoque)
};
export type Desenfoque = {a: number; b: number; v0: number; tope: number; antes: number; despues: number; barrido: number};
/** Perfiles de desenfoque. "marcado": la relación medida sobre el video de referencia (hasta ~5 px, barridos de 7 px).
 *  "nitido": casi sin desenfoque (recomendado, ≤ 1,5 px, para que no se vea como papilla). "ninguno": 0. */
export const DESENFOQUE: Record<"marcado" | "nitido" | "ninguno", Desenfoque> = {
  marcado: {a: 0.5, b: 0.5, v0: 2, tope: 5, antes: 6, despues: 4, barrido: 7},
  nitido: {a: 0.5, b: 0.5, v0: 2, tope: 1.5, antes: 6, despues: 4, barrido: 3},
  ninguno: {a: 0, b: 1, v0: 0, tope: 0, antes: 0, despues: 0, barrido: 0},
};
export type Rig = {
  claves: Clave[];
  W?: number;
  H?: number;
  flota?: number; // amplitud de la flotación como fracción de la distancia (por defecto 0.004)
  semilla?: number;
  desenfoque?: Desenfoque;
  fps?: number;
};
export type Pose = {pos: V3; mira: V3; fov: number; giro: number};

const REPOSO = 40; // los tramos de esta duración o más son reposos (lineales en escala logarítmica); los más cortos son movimientos rápidos
const lineal = (x: number) => x;
// barrido medido alrededor de un corte (normalizado a su pico de 8 px), frames c−5 … c+6
const BARRIDO = [0.28, 0.56, 0.64, 0.8, 0.93, 1, 0.98, 0.98, 0.96, 0.98, 0.88, 0.58];

const fovDe = (c: Clave[], i: number) => {
  for (let j = i; j >= 0; j--) if (c[j].fov) return c[j].fov!;
  return 30;
};

/** La pose según las claves en un frame (sin flotación). */
export const claveEn = (frame: number, rig: Rig) => {
  const c = rig.claves;
  let i = 0;
  while (i < c.length - 1 && c[i + 1].f <= frame) i++;
  const a = c[i];
  const b = c[Math.min(i + 1, c.length - 1)];
  if (b === a || b.corte || frame <= a.f) return {mira: a.mira, az: a.az, el: a.el, d: a.d, fov: fovDe(c, i), giro: a.giro ?? 0};
  const ease = b.ease ?? (b.f - a.f >= REPOSO ? lineal : curva);
  const t = ease(clamp01((frame - a.f) / (b.f - a.f)));
  return {
    mira: [lerp(a.mira[0], b.mira[0], t), lerp(a.mira[1], b.mira[1], t), lerp(a.mira[2], b.mira[2], t)] as V3,
    az: lerp(a.az, b.az, t),
    el: lerp(a.el, b.el, t),
    d: Math.exp(lerp(Math.log(a.d), Math.log(b.d), t)),
    fov: lerp(fovDe(c, i), fovDe(c, i + 1), t),
    giro: lerp(a.giro ?? 0, b.giro ?? 0, t),
  };
};

/** La cámara en un frame: la pose de las claves más la flotación lenta que mantiene vivos los reposos (determinista, vida.deriva). */
export const poseEn = (frame: number, rig: Rig): Pose => {
  const k = claveEn(frame, rig);
  const fps = rig.fps ?? 60;
  const s = frame / fps;
  const seed = rig.semilla ?? 3;
  const fl = (rig.flota ?? 0.004) * k.d;
  const az = THREE.MathUtils.degToRad(k.az + 0.35 * deriva(s, seed + 1, 0.11));
  const el = THREE.MathUtils.degToRad(k.el + 0.25 * deriva(s, seed + 2, 0.09));
  const mira: V3 = [k.mira[0] + fl * deriva(s, seed + 3, 0.13), k.mira[1] + fl * deriva(s, seed + 4, 0.1), k.mira[2] + fl * deriva(s, seed + 5, 0.12)];
  const pos: V3 = [mira[0] + k.d * Math.cos(el) * Math.sin(az), mira[1] + k.d * Math.sin(el), mira[2] + k.d * Math.cos(el) * Math.cos(az)];
  return {pos, mira, fov: k.fov, giro: k.giro + 0.15 * deriva(s, seed + 6, 0.08)};
};

/** Aplica una pose a una cámara de three (la usan Camara3D y proyectar, así las capas 3D y 2D nunca discrepan). */
export const aplicarPose = (cam: THREE.PerspectiveCamera, p: Pose) => {
  cam.fov = p.fov;
  cam.updateProjectionMatrix();
  cam.position.set(...p.pos);
  cam.up.set(0, 1, 0);
  cam.lookAt(...p.mira);
  cam.rotateZ(THREE.MathUtils.degToRad(p.giro)); // giro
  cam.updateMatrixWorld();
};

const camProy = new THREE.PerspectiveCamera(30, 1080 / 1920, 0.05, 200);
const v = new THREE.Vector3();
/** Posición en pantalla (px) de un punto del mundo en un frame, con exactamente la cámara de la capa 3D: para rótulos 2D que acompañan a objetos 3D. */
export const proyectar = (frame: number, p: V3, rig: Rig) => {
  const W = rig.W ?? 1080;
  const H = rig.H ?? 1920;
  camProy.aspect = W / H;
  aplicarPose(camProy, poseEn(frame, rig));
  v.set(...p).project(camProy);
  return {x: ((v.x + 1) / 2) * W, y: ((1 - v.y) / 2) * H, delante: v.z < 1, dist: camProy.position.distanceTo(new THREE.Vector3(...p))};
};
/** Unidades del mundo → px en un punto (para tamaños medidos en px, p. ej. un contacto medido en radios). */
export const pxPorUnidad = (frame: number, p: V3, rig: Rig) => {
  const H = rig.H ?? 1920;
  const pose = poseEn(frame, rig);
  const d = Math.hypot(pose.pos[0] - p[0], pose.pos[1] - p[1], pose.pos[2] - p[2]);
  return H / 2 / Math.tan(THREE.MathUtils.degToRad(pose.fov / 2)) / d;
};

// sujeto = un cubo de 27 puntos alrededor del punto de mira, con tamaño proporcional a la distancia (así la velocidad es relativa al encuadre)
const velocidadPantalla = (frame: number, rig: Rig) => {
  const k = claveEn(frame, rig);
  const r = 0.1 * k.d;
  let suma = 0;
  let n = 0;
  for (const dx of [-r, 0, r])
    for (const dy of [-r, 0, r])
      for (const dz of [-r, 0, r]) {
        const p: V3 = [k.mira[0] + dx, k.mira[1] + dy, k.mira[2] + dz];
        const a = proyectar(frame, p, rig);
        const b = proyectar(frame + 1, p, rig);
        suma += Math.hypot(b.x - a.x, b.y - a.y) * (1080 / (rig.W ?? 1080));
        n++;
      }
  return suma / n;
};

/** Desenfoque (px CSS) de la capa 3D en un frame: la relación calibrada con la velocidad, más el barrido medido en cada corte. */
export const desenfoqueEn = (frame: number, rig: Rig) => {
  const m = rig.desenfoque ?? DESENFOQUE.marcado;
  if (m.tope <= 0 && m.barrido <= 0) return 0;
  let vmax = 0;
  for (let k = -m.antes; k <= m.despues; k++) {
    const f = frame + k;
    if (rig.claves.some((c) => c.corte && c.f === f + 1)) continue; // el salto en sí es trabajo del barrido
    vmax = Math.max(vmax, velocidadPantalla(f, rig));
  }
  let s = Math.min(m.tope, m.a * Math.log2(1 + Math.max(0, vmax - m.v0) / m.b));
  for (const c of rig.claves) {
    if (!c.corte) continue;
    const i = frame - c.f + 5;
    if (i >= 0 && i < BARRIDO.length) s = Math.max(s, m.barrido * BARRIDO[i]);
  }
  return s;
};
