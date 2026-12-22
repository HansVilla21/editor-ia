/**
 * Subtítulos: la frase que dice la voz, en bloques de 2 a 4 palabras con las claves resaltadas.
 *
 * Neutros a propósito: texto en la tinta del mundo, sin cajas ni animación, con una sombra suave
 * que los deja leer sobre cualquier fondo. Si la persona quiere otro estilo de subtítulos, se
 * cambia acá y se anota en memory/preferencias.md. Viven fuera de las escenas: no se mueven con ellas.
 *
 * Quedan dentro de las zonas seguras de las redes: debajo de y 1500 y por encima de y 270 no hay nada
 * que se lea, porque ahí van los botones y el texto de la plataforma.
 */
import React from "react";
import { useCurrentFrame } from "remotion";
import { tipografia } from "../plantilla/marca";
import { CLAVES, PALABRAS } from "./datos";
import { useMarca } from "../kit/MarcaKit";
import { tintaDe } from "./Mundo";
import { escenaEn, f } from "./tiempos";
import type { Palabra } from "./tipos";

const MAX_PALABRAS = 4;
const MAX_LETRAS = 26;
const PAUSA = 0.35;
const CIERRA = /[.!?…]["»”)]?$/;
const PAUSA_ESCRITA = /[,;:]$/;

const normal = (t: string) => t.toLowerCase().replace(/[^\p{L}\p{N}%]/gu, "");
const CLAVES_N = new Set(CLAVES.map(normal));

export type Grupo = { palabras: Palabra[]; desde: number; hasta: number };

/** Junta las palabras en bloques de lectura. Cada bloque se queda hasta el siguiente. */
export const agrupar = (palabras: Palabra[], fin: number): Grupo[] => {
  const grupos: Palabra[][] = [];
  let actual: Palabra[] = [];
  for (const p of palabras) {
    const previa = actual[actual.length - 1];
    if (previa) {
      const letras = [...actual, p].map((x) => x.texto).join(" ").length;
      if (
        actual.length >= MAX_PALABRAS ||
        (letras > MAX_LETRAS && actual.length >= 2) ||
        CIERRA.test(previa.texto) ||
        PAUSA_ESCRITA.test(previa.texto) ||
        p.inicio - previa.fin > PAUSA
      ) {
        grupos.push(actual);
        actual = [];
      }
    }
    actual.push(p);
  }
  if (actual.length) grupos.push(actual);
  return grupos.map((g, i) => {
    const sig = grupos[i + 1];
    const ultimo = g[g.length - 1];
    const desde = f(g[0].inicio);
    // Se sostiene hasta el bloque siguiente, o medio segundo después de la última palabra.
    const hasta = Math.min(sig ? f(sig[0].inicio) : fin, f(ultimo.fin) + f(0.5));
    return { palabras: g, desde, hasta: Math.max(hasta, desde + 1) };
  });
};

export const Subtitulos: React.FC<{ fin: number; y?: number }> = ({ fin, y = 1330 }) => {
  const cuadro = useCurrentFrame();
  const m = useMarca();
  const grupos = React.useMemo(() => agrupar(PALABRAS, fin), [fin]);
  const g = grupos.find((x) => cuadro >= x.desde && cuadro < x.hasta);
  if (!g) return null;
  const mundo = escenaEn(cuadro).mundo;
  const tinta = tintaDe(mundo, m);
  // Sobre el fondo de acento, el color de resalte se pierde: ahí la clave va en el color del texto.
  const resalte = mundo === "acento" ? tinta.texto : m.highlight;
  const sombra = tinta.texto === "#FFFFFF" || tinta.texto === m.ink ? "0 2px 14px rgba(0,0,0,.55), 0 1px 3px rgba(0,0,0,.6)" : "0 2px 12px rgba(255,255,255,.7)";
  return (
    <div style={{ position: "absolute", left: 60, right: 60, top: y, transform: "translateY(-50%)", display: "flex", justifyContent: "center" }}>
      <div
        style={{
          textAlign: "center",
          fontFamily: tipografia.subtitulos,
          fontWeight: 800,
          fontSize: 62,
          lineHeight: 1.12,
          letterSpacing: "-0.02em",
          color: tinta.texto,
          textShadow: sombra,
        }}
      >
        {g.palabras.map((p, i) => (
          <span key={`${p.inicio}-${i}`} style={{ color: CLAVES_N.has(normal(p.texto)) ? resalte : undefined }}>
            {p.texto.replace(/[.,;:…]+$/, "")}
            {i < g.palabras.length - 1 ? " " : ""}
          </span>
        ))}
      </div>
    </div>
  );
};
