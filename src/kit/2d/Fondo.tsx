// El fondo del kit con la marca de la pieza (useMarca): el color de base, un resplandor de acento que respira despacio, una rejilla
// tenue que deriva y sigue a la cámara a media profundidad, y motas que titilan en tres profundidades con paralaje real respecto de
// Camara2D (las cercanas siguen a la cámara, las lejanas se rezagan).
// Regla: el cuadro nunca queda del todo quieto: incluso en un plano sostenido la rejilla avanza (~4 px/s) y las motas titilan
// (vida.titileo: ±15 % de opacidad remuestreada cada 3 frames) y derivan.
import React from "react";
import {AbsoluteFill, useCurrentFrame, useVideoConfig} from "remotion";
import {rgba} from "../marca";
import {useMarca} from "../MarcaKit";
import {deriva, titileo} from "../vida";
import {useCamara} from "./Camara2D";
import {rotar} from "./contacto";

const H = (n: number) => {
  const x = Math.sin(n * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
};
const TESELA = 2600; // las motas se repiten cada TESELA px de mundo de su capa, así que el campo nunca se acaba

export type FondoProps = {motas?: number; rejilla?: boolean; resplandor?: string; paso?: number}; // resplandor: por defecto accentDeep al 30 %

export const Fondo: React.FC<FondoProps> = ({motas = 140, rejilla = true, resplandor, paso = 72}) => {
  const m = useMarca();
  const frame = useCurrentFrame();
  const {fps, width: W, height: Hh} = useVideoConfig();
  const c = useCamara();
  const s = frame / fps;
  // resplandor de acento: deriva unas decenas de px y respira ±8 %
  const gx = 50 + 6 * deriva(s, 3, 0.05);
  const gy = 46 + 5 * deriva(s, 5, 0.05);
  const ga = 1 + 0.08 * deriva(s, 9, 0.11);
  // rejilla a media profundidad: escala z^0.5, se desplaza con la mitad de la cámara, más su propio avance lento
  const zg = Math.pow(c.z, 0.5);
  const pg = paso * zg;
  const ox = (((-c.x * 0.5 * zg + s * 2.5) % pg) + pg) % pg;
  const oy = (((-c.y * 0.5 * zg + s * 4) % pg) + pg) % pg;
  return (
    <AbsoluteFill style={{background: m.ground, overflow: "hidden"}}>
      <AbsoluteFill style={{background: `radial-gradient(ellipse 75% 48% at ${gx}% ${gy}%, ${resplandor ?? rgba(m.accentDeep, 0.3)}, ${rgba(m.ground, 0)} 72%)`, opacity: ga}} />
      {rejilla ? (
        <div style={{position: "absolute", left: -W, top: -Hh, width: W * 3, height: Hh * 3, transform: `rotate(${c.r * 0.5}deg)`,
          backgroundImage: "linear-gradient(rgba(255,255,255,0.035) 2px, transparent 2px), linear-gradient(90deg, rgba(255,255,255,0.035) 2px, transparent 2px)",
          backgroundSize: `${pg}px ${pg}px`, backgroundPosition: `${ox}px ${oy}px`,
          WebkitMaskImage: `radial-gradient(ellipse 30% 30% at 50% 50%, #000 30%, transparent 100%)`}} />
      ) : null}
      {Array.from({length: motas}, (_, i) => {
        const prof = 0.3 + 0.7 * H(i * 3 + 1); // 0,3 lejos … 1 cerca
        const zl = Math.pow(c.z, prof);
        // deriva lenta propia (sube, se mece) y luego se envuelve el desfase de la capa en una teselas alrededor de la cámara
        const mx = H(i * 3 + 2) * TESELA + 18 * deriva(s, i, 0.07);
        const my = H(i * 3 + 3) * TESELA - s * (6 + 10 * H(i * 7));
        const wx = ((((mx - c.x * prof) % TESELA) + TESELA * 1.5) % TESELA) - TESELA / 2;
        const wy = ((((my - c.y * prof) % TESELA) + TESELA * 1.5) % TESELA) - TESELA / 2;
        const q = rotar({x: wx * zl, y: wy * zl}, c.r * prof);
        const x = W / 2 + q.x;
        const y = Hh / 2 + q.y;
        if (x < -20 || x > W + 20 || y < -20 || y > Hh + 20) return null;
        const tam = (2.5 + 4 * H(i * 5 + 4)) * (0.5 + 0.6 * prof);
        const tw = 0.25 + 0.55 * (0.5 + 0.5 * Math.sin(s * (1.2 + 1.6 * H(i * 11)) + i)); // titileo lento
        return (
          <div key={i} style={{position: "absolute", left: x - tam / 2, top: y - tam / 2, width: tam, height: tam, borderRadius: "50%",
            background: i % 4 ? "#DCE3FF" : m.accent, opacity: Math.min(1, tw * titileo(frame, i, 0.15) * (0.35 + 0.65 * prof)),
            boxShadow: prof > 0.8 ? `0 0 ${tam * 2}px ${i % 4 ? "rgba(220,227,255,0.5)" : rgba(m.accent, 0.6)}` : undefined}} />
        );
      })}
    </AbsoluteFill>
  );
};
