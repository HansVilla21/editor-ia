/**
 * Tiempos por palabra con el TEXTO DEL GUION: junta los tokens de Whisper en palabras, las alinea con el
 * guion y las ancla a las pausas reales de la voz. Escribe palabras.json en el mismo formato que
 * palabras.mjs, para que la plantilla de Remotion lo consuma igual.
 */
import { readFileSync } from "node:fs";

import {
  ayuda,
  leerArgumentos,
  morir,
  escribirJson,
  corta,
  fijo,
  numero,
  sondear,
  detectarSilencios,
  esPrincipal,
} from "../../../editar-video/scripts/_comun.mjs";
import { juntarPalabras } from "../../../editar-video/scripts/_voz.mjs";
import { alinearGuion } from "./_alinear.mjs";

const AYUDA = `
alinear-guion.mjs — los tiempos de Whisper con el texto del guion

  node .claude/skills/editar-reel-animado/scripts/voz/alinear-guion.mjs \\
       --captions captions.json --guion guion.txt --salida palabras.json [--voz voz.wav] [--fps 30]

  --captions <archivo>  los tokens de Whisper que escribe transcribir.mjs (con startMs / endMs).
  --guion <archivo>     SOLO el texto que se dice. De acá sale el texto; de Whisper, los tiempos.
  --salida <archivo>    palabras.json: [{texto, inicio, fin, cuadroInicio, cuadroFin}].
  --voz <voz.wav>       opcional: con la voz se ancla el inicio de cada frase al fin de su pausa real
                        (Whisper se atrasa después de cada pausa y pone la primera palabra adentro del silencio).
  --fps 30              los cuadros salen de f = round(segundos · fps). Los videos animados pueden ir a 60.

Las palabras que Whisper no oyó reciben un tiempo repartido entre sus vecinas y se listan: revisalas.
Un signo suelto del guion («—») no cuenta como palabra.
`;

export function leerTokens(ruta) {
  let tokens;
  try {
    tokens = JSON.parse(readFileSync(ruta, "utf8"));
  } catch (e) {
    throw new Error(`No pude leer ${corta(ruta)}: ${e.message}`);
  }
  if (Array.isArray(tokens?.captions)) tokens = tokens.captions;
  if (!Array.isArray(tokens)) throw new Error(`${corta(ruta)} no es la lista de tokens que devuelve transcribir.mjs.`);
  if (tokens.length === 0) throw new Error(`${corta(ruta)} está vacío: no hay nada que alinear.`);
  if (tokens[0].startMs === undefined) {
    throw new Error(`${corta(ruta)} no tiene tiempos en milisegundos. ¿Es la salida de transcribir.mjs sin --motor?`);
  }
  return tokens;
}

/** Los silencios de la voz (-36 dB, desde 0,06 s), como los usa el ancla. */
export async function silenciosDe(voz) {
  const { duracion } = await sondear(voz);
  return detectarSilencios(voz, { umbral: -36, minimo: 0.06, duracion });
}

/** Lee, alinea, escribe y cuenta. `tokens` puede venir ya leído. */
export async function alinearArchivos({ tokens, captions, guion, voz = null, salida, fps = 30 }) {
  const lista = tokens ?? leerTokens(captions);
  let texto;
  try {
    texto = readFileSync(guion, "utf8");
  } catch (e) {
    throw new Error(`No pude leer el guion ${corta(guion)}: ${e.message}`);
  }
  const silencios = voz ? await silenciosDe(voz) : [];
  const r = alinearGuion({ palabrasWhisper: juntarPalabras(lista), guion: texto, silencios, fps });
  escribirJson(salida, r.palabras);
  return { ...r, silencios: silencios.length };
}

export function resumir(r, salida, fps) {
  const ultima = r.palabras[r.palabras.length - 1];
  console.log(`${r.palabras.length} palabras del guion; ${r.conTiempoDeWhisper} con tiempo de Whisper; hasta el segundo ${fijo(ultima.fin)} (cuadro ${ultima.cuadroFin} a ${fps} fps).`);
  if (r.repartidas.length) console.log(`Con tiempo repartido, para revisar a mano: ${r.repartidas.join(" ")}`);
  else console.log("Todas las palabras salieron de Whisper.");
  console.log(`palabras en ${corta(salida)}`);
}

async function main() {
  ayuda(process.argv, AYUDA);
  const { opciones } = leerArgumentos(process.argv.slice(2));
  if (!opciones.captions || !opciones.guion || !opciones.salida) {
    morir("Faltan --captions, --guion y --salida. Probá con --ayuda.");
  }
  const fps = numero(opciones.fps, 30);
  if (!(fps > 0)) morir("--fps tiene que ser un número mayor que 0.");
  try {
    const r = await alinearArchivos({
      captions: opciones.captions,
      guion: opciones.guion,
      voz: opciones.voz ?? null,
      salida: opciones.salida,
      fps,
    });
    resumir(r, opciones.salida, fps);
  } catch (e) {
    morir(e.message);
  }
}

if (esPrincipal(import.meta.url)) await main();
