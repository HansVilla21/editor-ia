/**
 * El fondo de cada mundo: nunca un color plano y quieto. Cada uno lleva un degradé, tres manchas de
 * luz que derivan, una viñeta y grano; algo se mueve en cada segundo aunque la escena esté detenida.
 *
 * Entre dos mundos distintos, la escena nueva entra como un disco que crece desde el centro
 * (clip-path) sobre la vieja. Es una transición con forma, no un corte.
 */
import React from "react";
import { AbsoluteFill, useCurrentFrame } from "remotion";
import { PALETA_BASE, mezclar, rgba } from "../kit/marca";
import { useMarca } from "../kit/MarcaKit";
import { deriva, expSalida } from "./entradas";
import { escenaEn, ESCENAS_F, FPS, TRANSICION } from "./tiempos";
import type { Mundo } from "./tipos";

export type Tinta = { fondo: string; luz: string; texto: string; suave: string };

/** Los colores de un mundo, salidos de la paleta de la marca. */
export const tintaDe = (mundo: Mundo, p = PALETA_BASE): Tinta => {
  if (mundo === "claro") {
    return { fondo: mezclar("#FFFFFF", p.accent, 0.07), luz: p.accent, texto: p.ground, suave: mezclar(p.ground, "#FFFFFF", 0.45) };
  }
  if (mundo === "acento") {
    return { fondo: p.accentDeep, luz: p.accent, texto: "#FFFFFF", suave: "rgba(255,255,255,0.78)" };
  }
  return { fondo: p.ground, luz: p.accentDeep, texto: p.ink, suave: p.inkSoft };
};

const MANCHAS = [
  { x: 22, y: 24, r: 62, semilla: 1 },
  { x: 78, y: 52, r: 58, semilla: 2 },
  { x: 36, y: 84, r: 66, semilla: 3 },
];

/** Una pelusa de luz que sube despacio: posición, tamaño y velocidad salen solo de su número. */
const hash = (n: number) => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};
const MOTAS = Array.from({ length: 70 }, (_, i) => ({
  x: hash(i + 1) * 1080,
  y0: hash(i + 101) * 1920,
  tam: 9 + hash(i + 201) * 17,
  vel: 55 + hash(i + 301) * 95,
  vaiven: 12 + hash(i + 401) * 34,
  fase: hash(i + 501) * 6.283,
  alfa: 0.35 + hash(i + 601) * 0.4,
}));

/** Las motas cruzan todo el cuadro: ninguna zona de la pantalla se queda sin movimiento. */
const Motas: React.FC<{ color: string; segundos: number }> = ({ color, segundos }) => (
  <svg width={1080} height={1920} viewBox="0 0 1080 1920" style={{ position: "absolute", inset: 0 }}>
    {MOTAS.map((m, i) => {
      const y = (((m.y0 - m.vel * segundos) % 2000) + 2000) % 2000 - 40;
      const x = m.x + Math.sin(segundos * 0.9 + m.fase) * m.vaiven;
      const titila = 0.75 + 0.25 * Math.sin(segundos * 3 + m.fase * 2);
      return <circle key={i} cx={x} cy={y} r={m.tam / 2} fill={color} opacity={m.alfa * titila} />;
    })}
  </svg>
);

const FondoDe: React.FC<{ mundo: Mundo }> = ({ mundo }) => {
  const cuadro = useCurrentFrame();
  const m = useMarca();
  const t = tintaDe(mundo, m);
  const s = cuadro / FPS;
  const alfa = mundo === "claro" ? 0.34 : mundo === "acento" ? 0.4 : 0.42;
  return (
    <AbsoluteFill style={{ background: t.fondo, overflow: "hidden" }}>
      {MANCHAS.map((b) => (
        <AbsoluteFill
          key={b.semilla}
          style={{
            // Cada mancha deriva ~10 px/s; juntas dan la luz del fondo.
            background: `radial-gradient(circle ${b.r * 11}px at ${b.x + deriva(s, b.semilla, 0.07) * 7}% ${b.y + deriva(s, b.semilla + 4, 0.06) * 6}%, ${rgba(t.luz, alfa)}, ${rgba(t.luz, 0)} 70%)`,
          }}
        />
      ))}
      <Motas color={mundo === "claro" ? rgba(t.luz, 0.55) : rgba("#FFFFFF", 0.55)} segundos={s} />
      <AbsoluteFill
        style={{
          background: `radial-gradient(ellipse 85% 70% at 50% 45%, rgba(0,0,0,0) 50%, ${mundo === "claro" ? "rgba(20,30,60,0.10)" : "rgba(0,0,0,0.38)"} 100%)`,
        }}
      />
      <AbsoluteFill
        style={{
          opacity: mundo === "claro" ? 0.05 : 0.09,
          mixBlendMode: mundo === "claro" ? "multiply" : "screen",
          backgroundImage:
            "url(\"data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='220' height='220'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='2' seed='4'/><feColorMatrix values='0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 1.1 -0.2'/></filter><rect width='220' height='220' filter='url(%23n)'/></svg>\")",
          // El grano se corre unos px por cuadro: no es una textura pegada, respira.
          backgroundPosition: `${(cuadro * 37) % 220}px ${(cuadro * 53) % 220}px`,
        }}
      />
    </AbsoluteFill>
  );
};

/** El fondo del reel: el mundo de la escena actual y, en el cambio, el disco del mundo nuevo. */
export const Mundos: React.FC = () => {
  const cuadro = useCurrentFrame();
  const actual = escenaEn(cuadro);
  const anterior = actual.indice > 0 ? ESCENAS_F[actual.indice - 1] : null;
  const enTransicion = anterior && anterior.mundo !== actual.mundo && cuadro - actual.desdeF < TRANSICION;
  if (!enTransicion) return <FondoDe mundo={actual.mundo} />;
  const radio = expSalida(cuadro, actual.desdeF, TRANSICION) * 160;
  return (
    <>
      <FondoDe mundo={anterior.mundo} />
      <AbsoluteFill style={{ clipPath: `circle(${radio}% at 50% 56%)` }}>
        <FondoDe mundo={actual.mundo} />
      </AbsoluteFill>
    </>
  );
};
