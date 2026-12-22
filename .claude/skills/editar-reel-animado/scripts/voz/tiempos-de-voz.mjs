/**
 * De la voz y su guion a palabras.json, en un solo comando: remuestrea a 16 kHz mono, corre Whisper
 * por el mismo camino que transcribir.mjs, alinea con el guion y escribe los tiempos.
 */
import { ayuda, leerArgumentos, morir, numero, corta, esPrincipal } from "../../../editar-video/scripts/_comun.mjs";
import {
  prepararAudio,
  whisperInstalado,
  transcribirConWhisper,
  carpetaWhisperPorDefecto,
  AYUDA_WHISPER,
} from "../../../editar-video/scripts/_voz.mjs";
import { alinearArchivos, leerTokens, resumir } from "./alinear-guion.mjs";

const AYUDA = `
tiempos-de-voz.mjs — de la voz y su guion a palabras.json

  node .claude/skills/editar-reel-animado/scripts/voz/tiempos-de-voz.mjs \\
       --voz voz.wav --guion guion.txt --salida palabras.json [--fps 60] [--idioma es]

  --voz <archivo>      la voz ya apretada (apretar-voz.mjs). Si la cambiás de velocidad después, repetí esto.
  --guion <archivo>    SOLO el texto que se dice. El texto de los subtítulos sale de acá.
  --salida <archivo>   palabras.json: [{texto, inicio, fin, cuadroInicio, cuadroFin}].
  --fps 30             los cuadros salen de round(segundos · fps). Poné los fps de tu composición (60 en los animados).
  --idioma es          idioma de la voz.
  --modelo small       modelo de Whisper.
  --whisper <carpeta>  dónde está Whisper (por defecto WHISPER_DIR de .env, o .whisper/ en el proyecto).
  --captions <archivo> usa estos tokens (la salida de transcribir.mjs) y se salta Whisper. Sirve para repetir
                       la alineación sin volver a transcribir, o para probar.

Pasos: voz a 16 kHz mono (con el ffmpeg del proyecto), Whisper, alineación con el guion y ancla a las
pausas reales. Si Whisper no está instalado: npm run whisper.
`;

async function main() {
  ayuda(process.argv, AYUDA);
  const { opciones } = leerArgumentos(process.argv.slice(2));
  if (!opciones.voz || !opciones.guion || !opciones.salida) {
    morir("Faltan --voz, --guion y --salida. Probá con --ayuda.");
  }
  const fps = numero(opciones.fps, 30);
  if (!(fps > 0)) morir("--fps tiene que ser un número mayor que 0.");
  const idioma = opciones.idioma ?? "es";
  const modelo = opciones.modelo ?? "small";
  const carpeta = opciones.whisper ?? carpetaWhisperPorDefecto();

  try {
    let tokens;
    if (opciones.captions) {
      tokens = leerTokens(opciones.captions);
      console.log(`Usando los tokens de ${corta(opciones.captions)} (sin correr Whisper).`);
    } else {
      if (!whisperInstalado(carpeta, modelo)) morir(AYUDA_WHISPER(carpeta, modelo));
      const audio = await prepararAudio(opciones.voz);
      console.log(`Voz a 16 kHz mono. Transcribiendo con Whisper (${modelo}, ${idioma})…`);
      tokens = await transcribirConWhisper({ ruta: audio.ruta, carpeta, modelo, idioma });
    }
    const r = await alinearArchivos({ tokens, guion: opciones.guion, voz: opciones.voz, salida: opciones.salida, fps });
    console.log(`Pausas detectadas en la voz: ${r.silencios}. Las que caen al inicio de una frase sirven de ancla.`);
    resumir(r, opciones.salida, fps);
  } catch (e) {
    morir(e.message);
  }
}

if (esPrincipal(import.meta.url)) await main();
