/**
 * Deja la voz de TTS lista para el video: recorta el inicio, corta la ráfaga de estática del
 * final y acorta las pausas largas.
 *
 * Lee y escribe WAV PCM16 mono con código propio (_sonido.mjs): no usa ffmpeg ni dependencias.
 * Un tramo es "de habla" si su nivel en ventanas de 20 ms (salto de 5 ms) pasa de -38 dBFS.
 */
import { ayuda, leerArgumentos, morir, numero, corta, esPrincipal } from "../../../editar-video/scripts/_comun.mjs";
import { leerWav, escribirWav, aPcm16 } from "./_sonido.mjs";

const AYUDA = `
apretar-voz.mjs — recorta el inicio, corta la estática del final y acorta las pausas largas

  node .claude/skills/editar-reel-animado/scripts/voz/apretar-voz.mjs <entrada.wav> <salida.wav> [opciones]

  --pausa-max 0.34     las pausas más largas que esto (segundos) se acortan
  --pausa-deja 0.28    a cuánto quedan las pausas acortadas
  --fin <segundos>     fuerza el fin del habla, si la detección se equivoca
  --umbral -38         nivel (dBFS) por debajo del cual es silencio

El fin del habla es el último tramo con voz de al menos 0,25 s; una palabra final corta tras
una pausa breve (a menos de 0,45 s, de al menos 0,06 s) también cuenta, porque si no un
"like" o un "sí" final queda cortado. La estática del final viene sola y más lejos: queda afuera.
Una pausa pegada al final no se acorta. Hace falta un WAV PCM16 mono (el de tts-gemini.mjs).
`;

const VENTANA_S = 0.02;
const SALTO_S = 0.005;

/** Tramos de silencio [inicio, fin] en segundos, a partir del nivel en cada salto. */
function silencios(x, sr, umbralDb) {
  const hop = Math.round(SALTO_S * sr);
  const win = Math.round(VENTANA_S * sr);
  const habla = [];
  for (let i = 0; i + win < x.length; i += hop) {
    let s = 0;
    for (let k = i; k < i + win; k++) s += x[k] * x[k];
    habla.push(20 * Math.log10(Math.sqrt(s / win) + 1e-9) > umbralDb);
  }
  const sil = [];
  for (let i = 0; i < habla.length; ) {
    if (habla[i]) {
      i++;
      continue;
    }
    let j = i;
    while (j < habla.length && !habla[j]) j++;
    sil.push([(i * hop) / sr, (j * hop) / sr]);
    i = j;
  }
  return sil;
}

const desvanecer = (seg, segundos, sr) => {
  const f = Math.min(Math.round(segundos * sr), seg.length);
  for (let i = 0; i < f; i++) seg[seg.length - f + i] *= f === 1 ? 0 : 1 - i / (f - 1);
  return seg;
};

/**
 * Aprieta la voz. `x` son las muestras (Float32, -1..1). Devuelve { salida, inicio, fin, quitado }
 * con el inicio y el fin del habla detectados y los segundos de pausa que se quitaron.
 */
export function apretar(x, sr, { pausaMax = 0.34, pausaDeja = 0.28, fin: finForzado = null, umbralDb = -38 } = {}) {
  const duracion = x.length / sr;
  const sil = silencios(x, sr, umbralDb);
  const inicio = sil.length && sil[0][0] < 0.01 ? sil[0][1] : 0;

  // Los tramos con voz entre silencios, desde el inicio.
  const tramos = [];
  let previo = inicio;
  for (const [a, b] of sil) {
    if (a > previo) tramos.push([previo, a]);
    previo = b;
  }
  if (previo < duracion) tramos.push([previo, duracion]);

  const largos = tramos.filter(([a, b]) => b - a >= 0.25);
  if (largos.length === 0) throw new Error("No encontré habla en la voz (nada pasa de -38 dBFS por 0,25 s).");
  let fin = largos[largos.length - 1][1];
  // Una palabra final corta tras una pausa breve también es habla («like», «sí»).
  for (const [a, b] of tramos) {
    if (a > fin && a - fin < 0.45 && b - a >= 0.06) fin = b;
  }
  if (finForzado !== null) fin = finForzado;

  const partes = [];
  let pos = Math.max(0, inicio - 0.06);
  let quitado = 0;
  const cortar = (desde, hasta) => x.slice(Math.round(desde * sr), Math.round(hasta * sr));
  for (const [a, b] of sil) {
    if (a < inicio || a >= fin - 0.1) continue; // una pausa pegada al final no se acorta
    if (b - a > pausaMax) {
      const corte0 = a + pausaDeja / 2;
      const corte1 = b - pausaDeja / 2;
      partes.push(desvanecer(cortar(pos, corte0), 0.008, sr));
      pos = corte1;
      quitado += corte1 - corte0;
    }
  }
  partes.push(desvanecer(cortar(pos, fin + 0.12), 0.1, sr));

  const salida = new Float32Array(partes.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of partes) {
    salida.set(p, o);
    o += p.length;
  }
  return { salida, inicio, fin, quitado };
}

function main() {
  ayuda(process.argv, AYUDA);
  const { libres, opciones } = leerArgumentos(process.argv.slice(2));
  const [entrada, destino] = libres;
  if (!entrada || !destino) morir("Faltan argumentos: <entrada.wav> <salida.wav>. Probá con --ayuda.");

  let wav;
  try {
    wav = leerWav(entrada);
  } catch (e) {
    morir(`No pude leer ${corta(entrada)}: ${e.message}`);
  }
  let r;
  try {
    r = apretar(wav.muestras, wav.frecuencia, {
      pausaMax: numero(opciones["pausa-max"], 0.34),
      pausaDeja: numero(opciones["pausa-deja"], 0.28),
      fin: numero(opciones.fin, null),
      umbralDb: numero(opciones.umbral, -38),
    });
  } catch (e) {
    morir(e.message);
  }
  escribirWav(destino, aPcm16(r.salida), wav.frecuencia);
  console.log(`inicio ${r.inicio.toFixed(2)}  fin del habla ${r.fin.toFixed(2)}  (archivo ${(wav.muestras.length / wav.frecuencia).toFixed(2)} s)`);
  console.log(`salida ${(r.salida.length / wav.frecuencia).toFixed(2)} s en ${corta(destino)}, pausas acortadas: ${r.quitado.toFixed(2)} s`);
  console.log("Siguiente: tiempos-de-voz.mjs sobre la voz apretada.");
}

if (esPrincipal(import.meta.url)) main();
