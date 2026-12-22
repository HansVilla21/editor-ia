/**
 * Frases grandes que aterrizan una por una, cada una en su palabra: llegan con movimiento, desenfoque
 * y opacidad a la vez, pasan de largo un poco y se asientan. Después viven: derivan unos píxeles y un
 * halo respira detrás, así la escena nunca queda quieta.
 */
import React from "react";
import { useCurrentFrame } from "remotion";
import { tipografia } from "../../plantilla/marca";
import { useMarca } from "../../kit/MarcaKit";
import { rgba } from "../../kit/marca";
import { asienta, deriva, llegada } from "../entradas";
import { f, FPS } from "../tiempos";
import { tintaDe } from "../Mundo";
import type { EscenaTitular } from "../tipos";

export const Titular: React.FC<{ escena: EscenaTitular }> = ({ escena }) => {
  const cuadro = useCurrentFrame();
  const m = useMarca();
  const tinta = tintaDe(escena.mundo, m);
  const s = cuadro / FPS;
  return (
    <div style={{ position: "absolute", inset: 0, display: "flex", flexDirection: "column", justifyContent: "center", alignItems: "center", gap: 6, paddingBottom: 230 }}>
      {escena.lineas.map((l, i) => {
        const f0 = f(l.en);
        const a = asienta(cuadro, f0, FPS);
        const ll = llegada(cuadro, f0, FPS);
        // La línea nunca se sale del cuadro: el tamaño baja si el texto es largo (ancho útil 940 px, letra ~0,55 de su alto).
        const tam = Math.min(l.clave ? 240 : 170, Math.floor(940 / (l.texto.length * 0.55)));
        const dy = (1 - a) * 150 + deriva(s, i + 1, 0.2) * 5;
        // Un golpe de escala en la palabra clave cuando la voz termina de decirla: el segundo evento de la escena.
        const golpe = l.golpe === undefined ? 0 : asienta(cuadro, f(l.golpe), FPS, 0.2) * 0.07;
        return (
          <div
            key={l.texto}
            style={{
              fontFamily: tipografia.familia,
              fontWeight: tipografia.pesoTitular,
              fontSize: tam,
              whiteSpace: "nowrap",
              lineHeight: 1,
              letterSpacing: "-0.035em",
              textAlign: "center",
              color: l.clave && escena.mundo !== "acento" ? m.highlight : tinta.texto,
              opacity: ll.opacidad,
              filter: ll.blur > 0.4 ? `blur(${ll.blur.toFixed(1)}px)` : undefined,
              transform: `translateY(${dy.toFixed(2)}px) scale(${(0.9 + 0.1 * a + golpe).toFixed(4)})`,
              textShadow: l.clave ? `0 0 70px ${rgba(m.highlight, 0.45)}` : undefined,
            }}
          >
            {l.texto}
          </div>
        );
      })}
    </div>
  );
};
