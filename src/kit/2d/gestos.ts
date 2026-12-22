// El motor de gestos que mueve cualquier herramienta o cursor: se escribe como un guion corto de pasos con SEGUNDOS de señal
// y PUNTOS de destino (nunca curvas sueltas); toda curva sale de las recetas medidas de ../vida.ts.
//   entra    → "aterrizaje" (0,48 s con desaceleración, sin rebote) desde fuera de pantalla hasta flotar sobre un punto
//   apoya    → "inmersión" (0,3 s, o 0,5 s si es suave) de flotar a tocar
//   levanta  → vuelve a flotar
//   mueve    → a otro punto: flotando, o un "deslizar" (entrada y salida suaves, empieza 0,05 s antes) si está tocando
//   toca     → un toque cuyo contacto cae EXACTAMENTE en la señal (flotando: baja y vuelve; tocando: "toquecito")
//   presiona → "presión en la palabra clave" (la yema se aplasta más durante 0,3 s)
//   frota    → "frotar en bucle" (±7 px, seno de 0,6 s) entre dos señales
//   sale     → "salida" (aceleración al irse) en una dirección
// Entre pasos la herramienta nunca queda quieta: flotando deriva ("reposo vivo"); tocando, el punto de contacto se queda fijo
// (regla de realismo 4: lo que toca no se mueve respecto de su contacto) y solo el ángulo oscila en torno a la yema.
// La causa física de un clic o un toque es siempre un cursor o un toque sobre una pantalla: nunca se dibujan manos ni dedos.
import {useCurrentFrame, useVideoConfig} from "remotion";
import {clamp01, curva, deriva, frotarBucle, lerp, llegadaEase, presion as presionVida, reposoVivo, salidaEase} from "../vida";
import {Punto, rotar, sumar, Toque, ToqueEn} from "./contacto";

export type Paso =
  | {en: "entra"; s: number; a: Punto; desde: Punto; alto?: number; dur?: number}
  | {en: "apoya"; s: number; suave?: boolean}
  | {en: "levanta"; s: number; alto?: number; dur?: number}
  | {en: "mueve"; s: number; a: Punto; dur?: number}
  | {en: "toca"; s: number}
  | {en: "presiona"; s: number; fuerza?: number}
  | {en: "frota"; s: number; hasta: number; px?: number; eje?: number}
  | {en: "sale"; s: number; hacia: Punto; dist?: number; dur?: number};

/** Constantes por herramienta, medidas sobre reels de referencia. */
export type Perfil = {
  alto: number; // altura de flotación (px sobre la superficie)
  reposo: number; // deriva viva al flotar (toque ancho ±3 px, punta fina ±8 px)
  vel: number; // velocidad de la deriva (ciclos por segundo)
  giro: number; // oscilación en grados mientras toca (pivota sobre la yema)
  salida: {dist: number; dur: number};
  tap: {baja: number; queda: number; sube: number}; // segundos: bajar, quedarse sobre la superficie, subir
  seed: number;
};
export const PERFIL_TOQUE: Perfil = {alto: 34, reposo: 3, vel: 0.22, giro: 0.9, salida: {dist: 900, dur: 0.47}, tap: {baja: 0.1, queda: 0.05, sube: 0.18}, seed: 1};
// la punta fina flota 16 px en 120 frames y vuelve, toca más rápido y se va a ≈45 px/frame de media
export const PERFIL_PUNTA: Perfil = {alto: 46, reposo: 8, vel: 0.2, giro: 0.5, salida: {dist: 1500, dur: 0.55}, tap: {baja: 0.08, queda: 0.034, sube: 0.13}, seed: 5};

export type Estado = {
  p: Punto; // el punto de acción (la yema de un toque, la punta de un lápiz): está SOBRE la superficie cuando alto = 0
  alto: number; // px sobre la superficie
  presion: number; // 0…1, solo mientras toca
  giro: number; // rotación extra (grados) en torno a p
  visible: boolean;
  tocando: boolean;
};

// ---- un canal es una cadena de transiciones: cada una parte de donde esté la anterior en su instante de inicio
type Ev<T> = {s: number; dur: number; ease: (x: number) => number; a: (desde: T) => T};
const cadena = <T>(evs: Ev<T>[], ini: T, t: number, mezcla: (a: T, b: T, e: number) => T): T => {
  let st = ini;
  for (let k = 0; k < evs.length; k++) {
    const ev = evs[k];
    if (t < ev.s) break;
    const sig = evs[k + 1];
    const tt = sig && t >= sig.s ? sig.s : t;
    st = mezcla(st, ev.a(st), ev.ease(clamp01((tt - ev.s) / Math.max(1e-6, ev.dur))));
  }
  return st;
};
const mezclaP = (a: Punto, b: Punto, e: number): Punto => ({x: lerp(a.x, b.x, e), y: lerp(a.y, b.y, e)});

const canales = (pasos: Paso[], perfil: Perfil) => {
  const orden = [...pasos].sort((a, b) => a.s - b.s);
  const entra = orden.find((p) => p.en === "entra") as Extract<Paso, {en: "entra"}> | undefined;
  const pos: Ev<Punto>[] = [];
  const alt: Ev<number>[] = [];
  const altoBase = entra?.alto ?? perfil.alto;
  for (const p of orden) {
    if (p.en === "entra") {
      pos.push({s: p.s, dur: p.dur ?? 0.48, ease: llegadaEase, a: () => p.a});
      alt.push({s: p.s, dur: 0.01, ease: (x) => x, a: () => altoBase});
    } else if (p.en === "mueve") pos.push({s: p.s, dur: p.dur ?? 0.8, ease: curva, a: () => p.a});
    else if (p.en === "sale") {
      const d = p.dist ?? perfil.salida.dist;
      const n = Math.hypot(p.hacia.x, p.hacia.y) || 1;
      pos.push({s: p.s, dur: p.dur ?? perfil.salida.dur, ease: salidaEase, a: (q) => sumar(q, {x: p.hacia.x / n, y: p.hacia.y / n}, d)});
      alt.push({s: p.s, dur: p.dur ?? perfil.salida.dur, ease: salidaEase, a: (h) => h + 90});
    } else if (p.en === "apoya") alt.push({s: p.s, dur: p.suave ? 0.5 : 0.3, ease: curva, a: () => 0});
    else if (p.en === "levanta") alt.push({s: p.s, dur: p.dur ?? 0.26, ease: curva, a: () => p.alto ?? altoBase});
  }
  return {orden, entra, pos, alt, altoBase};
};

/** El estado de la herramienta en un frame. Puro: mismas entradas, misma salida (Remotion renderiza los frames fuera de orden). */
export const estadoGesto = (pasos: Paso[], perfil: Perfil, frame: number, fps: number): Estado => {
  const s = frame / fps;
  const {orden, entra, pos, alt} = canales(pasos, perfil);
  const ini = entra?.desde ?? {x: 0, y: 0};
  let p = cadena(pos, ini, s, mezclaP);
  const altoEn = (t: number) => cadena(alt, entra?.alto ?? perfil.alto, t, lerp);
  let alto = altoEn(s);
  let presion = 0;
  let visible = !!entra && s >= entra.s;
  for (const q of orden) {
    if (q.en === "toca") {
      const base = altoEn(q.s);
      if (base < 0.5) {
        // tocando: "toquecito": sube 25 px y baja en 0,2 s, aterrizando en la señal
        const u = clamp01((s - (q.s - 0.2)) / 0.2);
        if (u > 0 && u < 1) alto += 25 * Math.sin(Math.PI * u);
      } else {
        // flotando: baja (con aceleración, llega a la superficie con velocidad), se queda, sube (con desaceleración)
        const {baja, queda, sube} = perfil.tap;
        let m = 1;
        if (s >= q.s - baja && s < q.s) m = 1 - Math.pow((s - (q.s - baja)) / baja, 2);
        else if (s >= q.s && s < q.s + queda) m = 0;
        else if (s >= q.s + queda && s < q.s + queda + sube) m = llegadaEase((s - q.s - queda) / sube);
        alto *= m;
      }
    } else if (q.en === "presiona") presion += (q.fuerza ?? 0.7) * presionVida(frame, fps, q.s).k;
    else if (q.en === "frota" && s >= q.s && s < q.hasta + 0.12) {
      const env = clamp01((s - q.s) / 0.08) * (1 - clamp01((s - q.hasta) / 0.12));
      p = sumar(p, rotar({x: frotarBucle(frame, fps, q.s, q.px ?? 7), y: 0}, q.eje ?? 0), env);
    } else if (q.en === "sale" && s > q.s + (q.dur ?? perfil.salida.dur) + 0.02) visible = false;
  }
  if (alto < 0.5) alto = 0;
  // reposo vivo: flotando deriva; tocando, el punto se queda y el ángulo oscila en torno a él
  const vivo = clamp01(alto / 10);
  const rv = reposoVivo(frame, fps, perfil.reposo, perfil.seed, perfil.vel);
  p = {x: p.x + rv.x * vivo, y: p.y + rv.y * vivo};
  const giro = vivo * rv.rot * 2 + (1 - vivo) * perfil.giro * deriva(s, perfil.seed + 11, 0.18);
  const tocando = visible && alto === 0;
  if (tocando) presion = clamp01(0.3 + 0.06 * deriva(s, perfil.seed + 3, 0.5) + presion);
  else presion = 0;
  return {p, alto, presion, giro, visible, tocando};
};

/** Registro de contactos a partir de una función de estado: cuánto lleva el contacto actual y cuándo terminó el último. */
export const toqueDe = (estadoEn: (f: number) => Estado, frame: number): Toque => {
  const e = estadoEn(frame);
  if (e.tocando) {
    let f = frame;
    while (f > 0 && f > frame - 1800 && estadoEn(f - 1).tocando) f--;
    return {punto: e.p, tocando: true, desde: frame - f, suelta: -1, edad: frame - f, inicio: estadoEn(f).p, presion: e.presion};
  }
  let f = frame - 1;
  while (f >= 0 && f > frame - 240 && !estadoEn(f).tocando) f--;
  if (f < 0 || f <= frame - 240) return {punto: e.p, tocando: false, desde: -1, suelta: -1, edad: -1, inicio: e.p, presion: 0};
  let g = f;
  while (g > 0 && g > f - 1800 && estadoEn(g - 1).tocando) g--;
  return {punto: e.p, tocando: false, desde: -1, suelta: frame - f, edad: frame - g, inicio: estadoEn(g).p, presion: 0};
};

export type Gesto = {estado: Estado; toque: Toque; toqueEn: ToqueEn; estadoEn: (f: number) => Estado};

/** Hook: evalúa un guion para el frame actual. Las consultas por frame se guardan en caché en cada render, así que los recorridos hacia
 *  atrás del registro de contactos (y primerToque en las piezas que reaccionan) siguen siendo baratos. */
export const useGesto = (pasos: Paso[], perfil: Perfil): Gesto => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  return gestoEn(pasos, perfil, frame, fps);
};
export const gestoEn = (pasos: Paso[], perfil: Perfil, frame: number, fps: number): Gesto => {
  const cacheE = new Map<number, Estado>();
  const cacheT = new Map<number, Toque>();
  const estadoEn = (f: number) => {
    let v = cacheE.get(f);
    if (!v) cacheE.set(f, (v = estadoGesto(pasos, perfil, f, fps)));
    return v;
  };
  const toqueEn = (f: number) => {
    let v = cacheT.get(f);
    if (!v) cacheT.set(f, (v = toqueDe(estadoEn, f)));
    return v;
  };
  return {estado: estadoEn(frame), toque: toqueEn(frame), toqueEn, estadoEn};
};

