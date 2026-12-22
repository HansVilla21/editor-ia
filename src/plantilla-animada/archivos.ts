/**
 * Qué archivos del usuario hay en public/. Si falta la voz, el video renderiza mudo: así el proyecto
 * recién clonado muestra la base sin ningún archivo propio.
 */
import { getStaticFiles, staticFile } from "remotion";
import { DIR } from "./datos";

export const VOZ = "voz.wav";
export const MUSICA = "musica.m4a";

export const hayDelVideo = (archivo: string) => getStaticFiles().some((a) => a.name === `${DIR}/${archivo}`);
export const srcDelVideo = (archivo: string) => staticFile(`${DIR}/${archivo}`);
