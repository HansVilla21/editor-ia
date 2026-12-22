/**
 * Un número héroe que corre hasta su valor desde la palabra que lo anuncia, con un aro que se llena al
 * mismo ritmo. El número es la pieza grande de la escena (más de la mitad del ancho): nada compite con él.
 */
import React from "react";
import { useCurrentFrame } from "remotion";
import { tipografia } from "../../plantilla/marca";
import { useMarca } from "../../kit/MarcaKit";
import { rgba } from "../../kit/marca";
import { asienta, deriva, expSalida, llegada } from "../entradas";
import { f, FPS } from "../tiempos";
import { tintaDe } from "../Mundo";
import type { EscenaCifra } from "../tipos";

const R = 330;
const LARGO = 2 * Math.PI * R;

export const Cifra: React.FC<{ escena: EscenaCifra }> = ({ escena }) => {
  const cuadro = useCurrentFrame();
  const m = useMarca();
  const tinta = tintaDe(escena.mundo, m);
  const s = cuadro / FPS;
  const f0 = f(escena.en);
  const f1 = Math.max(f0 + 1, f(escena.hasta));
  const avance = expSalida(cuadro, f0, f1 - f0);
  const valor = Math.round(escena.valor * avance);
  const entra = asienta(cuadro, f(escena.desde), FPS);
  const ll = llegada(cuadro, f(escena.desde), FPS);
  // El número final entra siempre dentro del aro (ancho útil 530 px, carácter ~0,56 de su alto).
  const largo = `${escena.prefijo ?? ""}${escena.valor}${escena.sufijo ?? ""}`.length;
  const tam = Math.min(250, Math.floor(530 / (largo * 0.56)));
  return (
    <div style={{ position: "absolute", inset: 0, display: "flex", justifyContent: "center", alignItems: "center", paddingBottom: 230 }}>
      <div style={{ position: "relative", width: 760, height: 760, transform: `scale(${(0.82 + 0.18 * entra).toFixed(4)}) translateY(${(deriva(s, 5, 0.15) * 6).toFixed(2)}px)`, opacity: ll.opacidad }}>
        <svg width={760} height={760} viewBox="0 0 760 760" style={{ position: "absolute", inset: 0, transform: "rotate(-90deg)" }}>
          <circle cx={380} cy={380} r={R} fill="none" stroke={rgba(tinta.texto, 0.18)} strokeWidth={26} />
          <circle cx={380} cy={380} r={R} fill="none" stroke={tinta.texto} strokeWidth={26} strokeLinecap="round" strokeDasharray={LARGO} strokeDashoffset={LARGO * (1 - avance)} />
        </svg>
        <div style={{ position: "absolute", inset: 0, display: "flex", flexDirection: "column", justifyContent: "center", alignItems: "center" }}>
          <div style={{ fontFamily: tipografia.familia, fontWeight: tipografia.pesoTitular, fontSize: tam, whiteSpace: "nowrap", letterSpacing: "-0.04em", lineHeight: 1, color: tinta.texto, fontVariantNumeric: "tabular-nums" }}>
            {escena.prefijo ?? ""}
            {valor}
            {escena.sufijo ?? ""}
          </div>
          <div style={{ fontFamily: tipografia.familia, fontWeight: 600, fontSize: 56, color: tinta.suave, marginTop: 14 }}>{escena.etiqueta}</div>
        </div>
      </div>
    </div>
  );
};
