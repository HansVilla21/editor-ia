/**
 * El reel animado: el fondo de cada mundo, la escena de cada momento, los subtítulos fijos encima y el
 * sonido. Cada escena corre en su propia Sequence, así sus entradas cuentan desde su primer cuadro
 * pero los tiempos de datos.ts son siempre los de la voz.
 */
import React from "react";
import { AbsoluteFill, Sequence, useCurrentFrame } from "remotion";
import { Audio } from "./Audio";
import { EscenaDelTipo } from "./escenas";
import { Mundos } from "./Mundo";
import { Subtitulos } from "./Subtitulos";
import { DURACION, ESCENAS_F } from "./tiempos";
import { CTA } from "./datos";
import { f } from "./tiempos";

/** Las escenas conservan el cuadro global de la composición: sus tiempos son los de la voz. */
const Escenas: React.FC = () => {
  const cuadro = useCurrentFrame();
  return (
    <>
      {ESCENAS_F.filter((e) => cuadro >= e.desdeF && cuadro < e.hastaF).map((e) => (
        <AbsoluteFill key={e.indice}>
          <EscenaDelTipo escena={e} />
        </AbsoluteFill>
      ))}
    </>
  );
};

export const Reel: React.FC = () => (
  <AbsoluteFill>
    <Mundos />
    <Escenas />
    <Subtitulos fin={CTA ? f(CTA.desde) : DURACION} />
    <Audio />
  </AbsoluteFill>
);
