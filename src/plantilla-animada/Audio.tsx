/**
 * El sonido: la voz de public/<DIR>/voz.wav y, si hay, la música de musica.m4a por debajo, a poco
 * volumen y con fundido de entrada y salida. Lo que falta en public/ se omite: sin archivos, el video
 * renderiza mudo.
 *
 * La voz va como viene: ya sale apretada y nivelada de las herramientas (apretar-voz.mjs y nivelar.mjs).
 * No se acelera: a velocidad normal cada imagen tiene tiempo de leerse.
 */
import React from "react";
import { Html5Audio, interpolate, useCurrentFrame } from "remotion";
import { hayDelVideo, MUSICA, srcDelVideo, VOZ } from "./archivos";
import { DURACION, FPS } from "./tiempos";

const VOLUMEN_MUSICA = 0.16;

export const Audio: React.FC = () => {
  const cuadro = useCurrentFrame();
  const fade = interpolate(cuadro, [0, FPS * 0.6, DURACION - FPS * 1.2, DURACION], [0, 1, 1, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  return (
    <>
      {hayDelVideo(VOZ) ? <Html5Audio src={srcDelVideo(VOZ)} /> : null}
      {hayDelVideo(MUSICA) ? <Html5Audio src={srcDelVideo(MUSICA)} volume={VOLUMEN_MUSICA * fade} /> : null}
    </>
  );
};
