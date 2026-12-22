// Lo que hace una superficie donde la tocan (regla de realismo 12, la causa toca su efecto): una onda que parte del punto exacto
// de contacto en el frame en que empieza, un brillo bajo la yema que parpadea en cada frame mientras dura el contacto
// (vida.reaccion, parpadeo de lo que reacciona) y, opcionalmente, la ráfaga de cargas medida (vida.rafaga) para los impactos.
// La causa de un clic o un toque es siempre un cursor o un toque sobre una pantalla, nunca una mano dibujada.
// Se posiciona en las coordenadas locales de su padre (HTML): se coloca dentro de la pieza que reacciona y se le pasa el toque
// ya convertido con toqueLocal().
import React from "react";
import {useCurrentFrame, useVideoConfig} from "remotion";
import {useMarca} from "../MarcaKit";
import {clamp01, llegadaEase, rafaga, reaccion} from "../vida";
import {Toque} from "./contacto";
export const useIdSvg = (base: string) => base + React.useId().replace(/[^a-zA-Z0-9]/g, "");

export type ReaccionProps = {
  toque: Toque; // local al padre
  radio?: number; // tamaño de la yema: el radio del brillo; la onda crece hasta ~3 veces
  color?: string; // por defecto: el acento de la marca
  onda?: boolean;
  brillo?: boolean;
  chispas?: number; // partículas de la ráfaga (0 = ninguna)
  semilla?: number;
};

export const Reaccion: React.FC<ReaccionProps> = ({toque, radio = 40, color: colorProp, onda = true, brillo = true, chispas = 0, semilla = 0}) => {
  const m = useMarca();
  const color = colorProp ?? m.accent;
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const id = useIdSvg("rc");
  if (toque.edad < 0) return null;
  const edad = toque.edad / fps; // segundos desde que empezó el contacto
  const i = toque.inicio;
  // brillo bajo la yema: entra en 3 frames, parpadea mientras toca y sale en 9 frames tras soltar
  const g = toque.tocando ? clamp01((toque.desde + 1) / 3) : 1 - clamp01(toque.suelta / 9);
  const ondas = [0, 0.09].map((d, k) => {
    const u = clamp01((edad - d) / 0.5);
    return {k, u, r: radio * (0.35 + 2.6 * llegadaEase(u)), o: (k ? 0.35 : 0.7) * (1 - u) * (u > 0 ? 1 : 0)};
  });
  const parts = chispas > 0 ? rafaga(frame, fps, (frame - toque.edad) / fps, chispas, [-radio * 2.2, radio * 2.2], semilla) : [];
  const antes = chispas > 0 ? rafaga(frame - 3, fps, (frame - toque.edad) / fps, chispas, [-radio * 2.2, radio * 2.2], semilla) : [];
  return (
    <svg width={1} height={1} style={{position: "absolute", left: 0, top: 0, overflow: "visible", pointerEvents: "none"}}>
      <defs>
        <radialGradient id={id}>
          <stop offset="0" stopColor="#FFFFFF" stopOpacity={0.9} />
          <stop offset="0.35" stopColor={color} stopOpacity={0.55} />
          <stop offset="1" stopColor={color} stopOpacity={0} />
        </radialGradient>
      </defs>
      {brillo && g > 0 ? (
        <circle cx={toque.punto.x} cy={toque.punto.y} r={radio * 1.25} fill={`url(#${id})`} opacity={0.42 * g * (toque.tocando ? reaccion(frame, semilla + 3) : 1)} />
      ) : null}
      {onda
        ? ondas.map((o) => (o.o > 0.003 ? <circle key={o.k} cx={i.x} cy={i.y} r={o.r} fill="none" stroke={color} strokeWidth={3 - 1.8 * o.u} opacity={o.o} /> : null))
        : null}
      {parts.map((p, k) => {
        const a = antes[k] ?? p;
        return (
          <g key={k} opacity={p.a}>
            <line x1={i.x + a.x} y1={i.y + a.y} x2={i.x + p.x} y2={i.y + p.y} stroke={color} strokeWidth={p.tam * 0.5} strokeLinecap="round" opacity={0.5} />
            <circle cx={i.x + p.x} cy={i.y + p.y} r={p.tam * 0.55} fill={k % 3 ? "#FFFFFF" : color} />
          </g>
        );
      })}
    </svg>
  );
};
