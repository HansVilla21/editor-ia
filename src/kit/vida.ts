// El núcleo del kit: movimiento que mantiene las cosas VIVAS, con recetas medidas sobre reels de referencia (tiempos
// en frames a 60 fps, que cada función convierte al fps de la composición). Todas las funciones son puras y dependen
// solo del frame (deterministas para Remotion): se les pasa el frame actual y el fps, y devuelven un número.
// Regla general: nada en pantalla se queda quieto más de ~0,3 s salvo que el guion pida una pausa. Los detalles
// pequeños son los que hacen la diferencia.
import {Easing} from "remotion";

export const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
// Curva de entrada y salida medida (movimientos, vuelos, deslizamientos): simétrica, velocidad máxima al centro, sin rebasar.
export const curva = Easing.bezier(0.45, 0, 0.55, 1);
export const salidaEase = (x: number) => x * x; // aceleración cuadrática (salidas)
export const llegadaEase = (x: number) => 1 - Math.pow(1 - x, 3); // desaceleración cúbica (aterrizajes, sin rebote)

/** Progreso 0→1 de un tramo que empieza en el frame f0 y dura `frames`, con una curva de easing. */
export const tramo = (frame: number, f0: number, frames: number, ease: (x: number) => number = curva) => ease(clamp01((frame - f0) / frames));

// ---- ruido determinista (sin Math.random): deriva suave y no periódica a partir de unos pocos senos inconmensurables
const H = (n: number) => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};
/** Deriva suave en [-1, 1], sin período. `seed` separa los objetos; `vel` ≈ ciclos por segundo. */
export const deriva = (t: number, seed = 0, vel = 0.25) => {
  const a = Math.sin(t * vel * 6.283 + H(seed) * 6.283);
  const b = Math.sin(t * vel * 6.283 * 1.618 + H(seed + 1) * 6.283);
  const c = Math.sin(t * vel * 6.283 * 2.414 + H(seed + 2) * 6.283);
  return (a * 0.55 + b * 0.3 + c * 0.15);
};
/** Vibración por frame en [-1, 1], remuestreada cada `cada` frames y suavizada (autocorrelación ≈ 2 frames). */
export const parpadeo = (frame: number, seed = 0, cada = 1) => {
  const k = Math.floor(frame / cada);
  const u = (frame / cada) - k;
  const v0 = H(k * 13.37 + seed) * 2 - 1;
  const v1 = H((k + 1) * 13.37 + seed) * 2 - 1;
  return lerp(v0, v1, u * u * (3 - 2 * u));
};

// ---- los patrones medidos (frames al fps de la composición; los tiempos dados en segundos se convierten)
const fr = (s: number, fps: number) => s * fps;

/** "Aterrizaje": llega en 28-30 frames a 60 fps (≈0,48 s), con desaceleración y sin rebote. Devuelve 0→1. */
export const aterrizaje = (frame: number, fps: number, s0: number, dur = 0.48) => tramo(frame, fr(s0, fps), fr(dur, fps), llegadaEase);

/** "Reposo vivo": los objetos en reposo derivan despacio y nunca quedan en 0 exacto (puntero ±3 px, lápiz ±8 px). Devuelve el desplazamiento en px. */
export const reposoVivo = (frame: number, fps: number, amp = 3, seed = 0, vel = 0.22) => {
  const t = frame / fps;
  return {x: amp * deriva(t, seed, vel), y: amp * 0.8 * deriva(t, seed + 7, vel * 0.9), rot: 0.35 * deriva(t, seed + 13, vel * 0.7)};
};

/** "Deslizar en el verbo" (roce, frotar, mover): 72 px en 48 frames a 60 fps, entrada y salida suaves, empezando ~3 frames antes de la palabra. */
export const deslizar = (frame: number, fps: number, sPalabra: number, dist = 72, dur = 0.8) => dist * tramo(frame, fr(sPalabra, fps) - fr(0.05, fps), fr(dur, fps));

/** "Presión en la palabra clave": +14 px hacia la superficie en 6 frames a 60 fps y vuelta en 12. Devuelve 0→1→0 (y los px). */
export const presion = (frame: number, fps: number, sPalabra: number, px = 14) => {
  const f0 = fr(sPalabra, fps);
  const baja = tramo(frame, f0, fr(0.1, fps), llegadaEase);
  const sube = tramo(frame, f0 + fr(0.1, fps), fr(0.2, fps), curva);
  const k = baja * (1 - sube);
  return {k, px: px * k};
};

/** "Toquecito": sube 25 px y baja en 12 frames a 60 fps, justo antes de la palabra fuerte. Devuelve px (negativo = arriba). */
export const toquecito = (frame: number, fps: number, sPalabra: number, px = 25) => {
  const f0 = fr(sPalabra, fps) - fr(0.2, fps);
  const u = clamp01((frame - f0) / fr(0.2, fps));
  return -px * Math.sin(Math.PI * u);
};

/** "Inmersión": de flotar a tocar en 18 frames a 60 fps (0,3 s), o 30 si es suave. Devuelve 0→1. */
export const inmersion = (frame: number, fps: number, s0: number, suave = false) => tramo(frame, fr(s0, fps), fr(suave ? 0.5 : 0.3, fps), curva);

/** "Salida": aceleración al irse; ≈13 px/frame a 60 fps para un puntero, ≈45 px/frame para un lápiz. Devuelve los px recorridos en la dirección de salida. */
export const salida = (frame: number, fps: number, s0: number, dist = 900, dur = 0.47) => dist * tramo(frame, fr(s0, fps), fr(dur, fps), salidaEase);

/** "Frotar en bucle" (el gesto que no funciona): x ±7 px, seno de 36 frames a 60 fps (0,6 s). */
export const frotarBucle = (frame: number, fps: number, s0: number, px = 7) => (frame < fr(s0, fps) ? 0 : px * Math.sin(((frame - fr(s0, fps)) / fr(0.6, fps)) * 2 * Math.PI));

/** "Titileo en reposo": opacidad ±15 %, remuestreada cada 3 frames a 60 fps. Devuelve un multiplicador cercano a 1. */
export const titileo = (frame: number, seed = 0, amp = 0.15, cada = 3) => 1 + amp * parpadeo(frame, seed, cada);

/** "Parpadeo de lo que reacciona" (mientras dura un contacto): más fuerte, remuestreado en cada frame. Multiplicador cercano a 1. */
export const reaccion = (frame: number, seed = 0, amp = 0.3) => 1 + amp * parpadeo(frame, seed, 1);

/** "Temblor" de una pieza suelta que traquetea: impulsos en los frames dados, cada uno una oscilación amortiguada. */
export const temblor = (frame: number, golpes: number[], amp = 1, decae = 6, periodo = 5) => {
  let v = 0;
  for (const g of golpes) {
    const t = frame - g;
    if (t < 0 || t > decae * 6) continue;
    v += amp * Math.exp(-t / decae) * Math.sin((t / periodo) * Math.PI * 2);
  }
  return v;
};

/** "Zoom continuo bajo la voz": ×k durante un tramo, con entrada y salida suaves en escala LOGARÍTMICA, nunca quieto. Devuelve la escala. */
export const zoomContinuo = (frame: number, fps: number, s0: number, dur: number, desde = 1, hasta = 2.1) => {
  const e = tramo(frame, fr(s0, fps), fr(dur, fps), curva);
  return Math.exp(Math.log(desde) + (Math.log(hasta) - Math.log(desde)) * e);
};

/** "Cámara" entre movimientos: sigue derivando 0,03-0,3 % de escala por frame. Devuelve un multiplicador de escala. */
export const derivaCamara = (frame: number, fps: number, pct = 0.06) => 1 + (pct / 100) * frame * (60 / fps);

export type Particula = {x: number; y: number; a: number; tam: number};
/** "Ráfaga de cargas" en un impacto: n partículas en abanico con un salto parabólico (55-165 px, más alto cerca del contacto),
 *  cima a los 8-11 frames a 60 fps y caída en ~20 más. Origen en (0,0); devuelve las posiciones para este frame. */
export const rafaga = (frame: number, fps: number, s0: number, n = 26, ancho: [number, number] = [-180, 330], seed = 0): Particula[] => {
  const t = (frame - fr(s0, fps)) * (60 / fps); // en frames a 60 fps
  if (t < 0 || t > 40) return [];
  return Array.from({length: n}, (_, k) => {
    const u = H(seed + k * 3.1);
    const x = lerp(ancho[0], ancho[1], u);
    const alto = lerp(165, 55, Math.min(1, Math.abs(x) / Math.max(Math.abs(ancho[0]), ancho[1])));
    const cima = lerp(8, 11, H(seed + k * 5.3));
    const vida = cima + 20;
    const p = clamp01(t / vida);
    const y = -alto * (4 * p * (1 - p)) * (vida / (2 * cima)) ** 0; // parábola con la cima a mitad de vida
    return {x: x * clamp01(t / cima), y, a: 1 - Math.max(0, (t - vida * 0.8) / (vida * 0.2)), tam: 3 + 4 * H(seed + k * 7.7)};
  });
};
