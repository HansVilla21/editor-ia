/**
 * Tarjetas que entran escalonadas, cada una en su palabra, desde lados alternos. Cada una tiene su
 * marca de "listo" que se dibuja sola al asentarse, y todas respiran en reposo (una deriva de pocos
 * píxeles y una luz de borde que titila), para que ningún objeto quede congelado.
 */
import React from "react";
import { useCurrentFrame } from "remotion";
import { tipografia } from "../../plantilla/marca";
import { useMarca } from "../../kit/MarcaKit";
import { rgba } from "../../kit/marca";
import { asienta, deriva, expSalida, llegada } from "../entradas";
import { f, FPS } from "../tiempos";
import { tintaDe } from "../Mundo";
import type { EscenaTarjetas } from "../tipos";

export const Tarjetas: React.FC<{ escena: EscenaTarjetas }> = ({ escena }) => {
  const cuadro = useCurrentFrame();
  const m = useMarca();
  const tinta = tintaDe(escena.mundo, m);
  const s = cuadro / FPS;
  const claro = escena.mundo === "claro";
  return (
    <div style={{ position: "absolute", inset: 0, display: "flex", flexDirection: "column", justifyContent: "center", alignItems: "center", gap: 36, paddingBottom: 230 }}>
      {escena.titulo ? (
        <div
          style={{
            fontFamily: tipografia.familia,
            fontWeight: tipografia.pesoTitular,
            fontSize: 74,
            letterSpacing: "-0.03em",
            color: tinta.texto,
            marginBottom: 20,
            opacity: llegada(cuadro, f(escena.desde), FPS).opacidad,
            transform: `translateY(${((1 - asienta(cuadro, f(escena.desde), FPS)) * 60).toFixed(2)}px)`,
          }}
        >
          {escena.titulo}
        </div>
      ) : null}
      {escena.tarjetas.map((t, i) => {
        const f0 = f(t.en);
        const a = asienta(cuadro, f0, FPS);
        const ll = llegada(cuadro, f0, FPS, 18);
        const lado = i % 2 === 0 ? -1 : 1;
        const dx = (1 - a) * 520 * lado + deriva(s, i + 3, 0.18) * 6;
        const dy = deriva(s, i + 9, 0.16) * 5;
        const marca = expSalida(cuadro, f0 + Math.round(0.25 * FPS), Math.round(0.3 * FPS));
        return (
          <div
            key={t.titulo}
            style={{
              width: 900,
              display: "flex",
              alignItems: "center",
              gap: 34,
              padding: "38px 44px",
              borderRadius: 40,
              background: claro ? "#FFFFFF" : m.surface2,
              boxShadow: claro ? `0 40px 90px ${rgba(m.accentDeep, 0.22)}` : `0 40px 90px rgba(0,0,0,0.45), inset 0 0 0 2px ${rgba(m.accent, 0.35 + 0.15 * deriva(s * 2, i, 1))}`,
              opacity: ll.opacidad,
              filter: ll.blur > 0.4 ? `blur(${ll.blur.toFixed(1)}px)` : undefined,
              transform: `translate(${dx.toFixed(2)}px, ${dy.toFixed(2)}px)`,
            }}
          >
            <svg width={120} height={120} viewBox="0 0 120 120" style={{ flexShrink: 0 }}>
              <circle cx={60} cy={60} r={56} fill={m.accentDeep} />
              <path d="M34 62 L53 81 L88 42" fill="none" stroke="#FFFFFF" strokeWidth={11} strokeLinecap="round" strokeLinejoin="round" strokeDasharray={100} strokeDashoffset={100 * (1 - marca)} />
            </svg>
            <div>
              <div style={{ fontFamily: tipografia.familia, fontWeight: tipografia.pesoTitular, fontSize: 62, color: claro ? m.ground : m.ink, letterSpacing: "-0.02em" }}>{t.titulo}</div>
              <div style={{ fontFamily: tipografia.familia, fontWeight: 500, fontSize: 44, color: claro ? rgba(m.ground, 0.62) : m.inkSoft, marginTop: 6 }}>{t.detalle}</div>
            </div>
          </div>
        );
      })}
    </div>
  );
};
