/**
 * Escribe el perfil de la voz (el prompt estructurado de Google) en un archivo, para
 * pasárselo a tts-gemini.mjs y a muestras-voz.mjs con --direccion.
 */
import { writeFileSync } from "node:fs";

import { ayuda, leerArgumentos, morir, asegurarCarpeta, corta, esPrincipal } from "../../../editar-video/scripts/_comun.mjs";
import { armarPerfil, EJEMPLOS_ACENTO } from "./_perfil.mjs";

export { armarPerfil };

const AYUDA = `
perfil-voz.mjs — arma el perfil de la voz de IA (el prompt estructurado de Google)

  node .claude/skills/editar-reel-animado/scripts/voz/perfil-voz.mjs --salida perfil.txt \\
       [--perfil "quién habla"] [--escena "dónde y a quién le habla"] \\
       [--estilo "cómo habla"] [--ritmo "ágil, calmado…"] [--acento "país o región, melodía, rasgos"] \\
       [--extra "otra indicación"]

  --perfil   quién habla.            Ej: "una divulgadora que explica tecnología"
  --escena   dónde y a quién.        Ej: "un reel de Instagram para dueños de negocio"
  --estilo   cómo habla.             Ej: "natural y cercano, como contándole algo a un amigo"
  --ritmo    la velocidad.           Ej: "ágil, de reel, sin apurarse"
  --acento   el acento, con sus palabras. Sin esta opción el perfil no dice nada de acento.
  --extra    cualquier otra indicación, va en "Notes".
  --ejemplos muestra cómo describir un acento (Costa Rica, México, Argentina, España, neutro) y sale.

Todo lo que se pide queda dentro de la estructura del perfil. Una línea suelta tipo
"instrucción: no la leas" se lee en voz alta, así que no la escribas aparte.
El texto a decir NO va acá: lo pega tts-gemini.mjs después de "#### TRANSCRIPT".
`;

function mostrarEjemplos() {
  console.log("Ejemplos de --acento (son solo ejemplos: describí el que vos querés, con tus palabras):\n");
  for (const e of EJEMPLOS_ACENTO) console.log(`  ${e.para}\n    --acento "${e.acento}"\n`);
}

function main() {
  ayuda(process.argv, AYUDA);
  const { opciones } = leerArgumentos(process.argv.slice(2), { banderas: ["ejemplos"] });
  if (opciones.ejemplos) return mostrarEjemplos();
  if (!opciones.salida) morir("Falta --salida <perfil.txt>. Probá con --ayuda.");

  const perfil = armarPerfil({
    perfil: opciones.perfil,
    escena: opciones.escena,
    estilo: opciones.estilo,
    ritmo: opciones.ritmo,
    acento: opciones.acento,
    extra: opciones.extra,
  });
  asegurarCarpeta(opciones.salida);
  writeFileSync(opciones.salida, perfil, "utf8");
  console.log(perfil);
  console.log(`Perfil en ${corta(opciones.salida)}`);
  if (!opciones.acento) console.log("Sin --acento: el perfil no pide ningún acento.");
  console.log("Siguiente: muestras-voz.mjs para elegir la voz de oído, y tts-gemini.mjs --direccion con este archivo.");
}

if (esPrincipal(import.meta.url)) main();
