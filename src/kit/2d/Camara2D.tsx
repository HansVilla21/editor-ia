// Cámara 2D de lienzo, generalizada: un mundo plano que la cámara solo escala, rota y traslada
// (pantalla = centro + R(r)·z·(mundo − cámara)). Valores medidos sobre reels de referencia:
//  - los vuelos usan la curva de entrada y salida del kit (vida.curva = cubic-bezier(.45,0,.55,1)), con el zoom interpolado en
//    escala LOGARÍTMICA (velocidad percibida constante), un retroceso opcional a mitad de vuelo ("hondo") y un poco de giro;
//  - entre vuelos nunca se congela: un empuje lento (≈1 %/s), un zoom que respira (±3 %) y una deriva suave de posición y
//    giro (vida "Cámara": sigue derivando 0,03-0,3 % de escala por frame). La deriva arranca durante el último 40 % de cada
//    vuelo (el vuelo aterriza sobre un destino que ya deriva), así que el aterrizaje nunca llega a un freno seco;
//  - los hijos se ubican en coordenadas de MUNDO (px absolutos); <Cercano> crea una capa cercana a la lente (un cursor, por ejemplo) que escala como z^0.7.
// <Asienta> es el asentamiento amortiguado para piezas que aterrizan (15-37 frames después del movimiento principal).
import React, {createContext, useContext} from "react";
import {AbsoluteFill, useCurrentFrame, useVideoConfig} from "remotion";
import {useMarca} from "../MarcaKit";
import {clamp01, curva, deriva, lerp} from "../vida";
import {Punto, rotar} from "./contacto";

export type Cam = {x: number; y: number; z: number; r: number};
export type Vuelo = {s: number; dur: number; a: Cam | string; hondo?: number; giro?: number};
export type DerivaCam = {empuje?: number; respira?: number; px?: number; giro?: number; vel?: number};
const DERIVA: Required<DerivaCam> = {empuje: 0.01, respira: 0.03, px: 10, giro: 0.4, vel: 0.14};
const SOLAPE = 0.4; // fracción de un vuelo durante la cual ya corre la deriva de reposo siguiente

const resolver = (a: Cam | string, est: Record<string, Cam>): Cam => (typeof a === "string" ? est[a] : a);
const suave = (x: number) => x * x * (3 - 2 * x);

const reposo = (c: Cam, llegada: number, s: number, d: Required<DerivaCam>): Cam => {
  const t = Math.max(0, s - llegada);
  const ramp = suave(clamp01(t / 0.9)); // la deriva entra gradualmente: sin quiebre de velocidad
  const dx = d.px * (deriva(s, 41, d.vel) - deriva(llegada, 41, d.vel)) * ramp;
  const dy = d.px * (deriva(s, 43, d.vel) - deriva(llegada, 43, d.vel)) * ramp;
  const dr = d.giro * (deriva(s, 47, d.vel * 0.8) - deriva(llegada, 47, d.vel * 0.8)) * ramp;
  // empuje: integral de una tasa con rampa, para que la velocidad del zoom también parta de 0
  const empuje = d.empuje * (t < 0.9 ? (t * t) / 1.8 : t - 0.45);
  const respira = d.respira * (deriva(s, 53, d.vel * 1.1) - deriva(llegada, 53, d.vel * 1.1)) * ramp;
  return {x: c.x + dx / c.z, y: c.y + dy / c.z, z: c.z * (1 + empuje) * (1 + respira), r: c.r + dr};
};

/** La cámara en el segundo `s` (pura). Antes del primer vuelo está sobre el destino de ese vuelo. */
export const camaraEn = (s: number, vuelos: Vuelo[], estaciones: Record<string, Cam> = {}, deriva: DerivaCam = {}): Cam => {
  const d = {...DERIVA, ...deriva};
  const vs = [...vuelos].sort((a, b) => a.s - b.s);
  let k = 0;
  while (k + 1 < vs.length && s >= vs[k + 1].s) k++;
  const v = vs[k];
  const deriva0 = (q: Vuelo) => q.s + (1 - SOLAPE) * q.dur; // cuándo empieza la deriva de reposo del vuelo q
  const destino = reposo(resolver(v.a, estaciones), k === 0 ? Math.min(s, v.s + v.dur) : deriva0(v), s, d);
  if (k === 0 || s >= v.s + v.dur) return destino;
  const prev = vs[k - 1];
  const desde = reposo(resolver(prev.a, estaciones), deriva0(prev), v.s, d);
  const e = curva(clamp01((s - v.s) / v.dur));
  const zlog = lerp(Math.log(desde.z), Math.log(destino.z), e);
  const dip = 1 - (v.hondo ?? 0) * Math.sin(Math.PI * e);
  return {x: lerp(desde.x, destino.x, e), y: lerp(desde.y, destino.y, e), z: Math.exp(zlog) * dip, r: lerp(desde.r, destino.r, e) + (v.giro ?? 0) * Math.sin(Math.PI * e)};
};

/** Punto del mundo → px de pantalla para una cámara (cuadro de W×H). */
export const aPantalla = (c: Cam, p: Punto, W = 1080, H = 1920): Punto => {
  const q = rotar({x: (p.x - c.x) * c.z, y: (p.y - c.y) * c.z}, c.r);
  return {x: W / 2 + q.x, y: H / 2 + q.y};
};

export const CamCtx = createContext<Cam>({x: 0, y: 0, z: 1, r: 0});
export const useCamara = () => useContext(CamCtx);

export type Camara2DProps = {
  vuelos: Vuelo[];
  estaciones?: Record<string, Cam>;
  deriva?: DerivaCam;
  fondo?: React.ReactNode; // espacio de pantalla, debajo del mundo (lee la cámara del contexto: paralaje)
  encima?: React.ReactNode; // espacio de pantalla, sobre el mundo (subtítulos)
  children: React.ReactNode; // espacio del mundo
};

export const Camara2D: React.FC<Camara2DProps> = ({vuelos, estaciones = {}, deriva = {}, fondo, encima, children}) => {
  const frame = useCurrentFrame();
  const {fps, width, height} = useVideoConfig();
  const m = useMarca();
  const c = camaraEn(frame / fps, vuelos, estaciones, deriva);
  const mundo = `translate(${width / 2}px, ${height / 2}px) rotate(${c.r}deg) scale(${c.z}) translate(${-c.x}px, ${-c.y}px)`;
  return (
    <AbsoluteFill style={{overflow: "hidden", background: m.ground}}>
      <CamCtx.Provider value={c}>
        {fondo}
        <div style={{position: "absolute", left: 0, top: 0, width: 0, height: 0, transform: mundo, transformOrigin: "0 0"}}>{children}</div>
        {encima}
      </CamCtx.Provider>
    </AbsoluteFill>
  );
};

/** Una capa más cercana a la lente que el lienzo (un cursor o un objeto en primer plano): escala como z^exp en torno a `ancla` (mundo). */
export const Cercano: React.FC<{ancla: Punto; exp?: number; children: React.ReactNode}> = ({ancla, exp = 0.7, children}) => {
  const c = useCamara();
  const k = Math.pow(c.z, exp - 1);
  return (
    <div style={{position: "absolute", left: 0, top: 0, width: 0, height: 0, transformOrigin: "0 0", transform: `translate(${ancla.x}px, ${ancla.y}px) scale(${k}) translate(${-ancla.x}px, ${-ancla.y}px)`}}>
      {children}
    </div>
  );
};

/** Asentamiento amortiguado de una pieza que aterriza en el segundo `s`: sube 46 px, se frena en 0,28 s, oscila un poco y reposa. */
export const asienta = (frame: number, fps: number, s: number, px = 46) => {
  const t = frame / fps - s;
  if (t < 0) return {o: 0, y: px, rot: 0, k: 0.9};
  const e = 1 - Math.pow(1 - clamp01(t / 0.28), 3);
  const wob = Math.exp(-t / 0.22) * Math.sin(t * 22);
  return {o: clamp01(t / 0.12), y: px * (1 - e), rot: 2.2 * wob, k: 0.9 + 0.1 * e + 0.015 * wob};
};
export const Asienta: React.FC<{s: number; px?: number; children: React.ReactNode; style?: React.CSSProperties}> = ({s, px, children, style}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const a = asienta(frame, fps, s, px);
  return <div style={{opacity: a.o, transform: `translateY(${a.y}px) rotate(${a.rot}deg) scale(${a.k})`, ...style}}>{children}</div>;
};
