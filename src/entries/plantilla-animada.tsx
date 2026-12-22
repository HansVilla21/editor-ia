/**
 * Entrada de Remotion de un video animado: registra el reel a 1080x1920 y 60 fps.
 *
 * Render:   node scripts/render.mjs render src/entries/<slug>.tsx <Id> videos/<carpeta>/versiones/v1-….mp4
 * Portada:  node scripts/render.mjs still src/entries/<slug>.tsx <Id> videos/<carpeta>/portada.png --frame=<cuadro>
 * Studio:   npx remotion studio src/entries/<slug>.tsx
 *
 * La portada es un cuadro del propio reel: el que mejor se lea en miniatura.
 */
import React from "react";
import { Composition, registerRoot } from "remotion";
import { Reel } from "../plantilla-animada/Reel";
import { ALTO, ANCHO, DURACION, FPS } from "../plantilla-animada/tiempos";

const Raiz: React.FC = () => (
  <Composition id="PlantillaAnimada" component={Reel} durationInFrames={DURACION} fps={FPS} width={ANCHO} height={ALTO} />
);

registerRoot(Raiz);
