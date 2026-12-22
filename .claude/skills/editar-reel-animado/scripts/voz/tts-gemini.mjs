/**
 * Voz de IA con Gemini TTS: del guion a un WAV limpio.
 *
 * Separado en tres piezas para poder probarlo sin llamar a la API:
 *   armarPedido        el cuerpo que se manda
 *   interpretarRespuesta   lo que llegó, ya sin cabecera ni datos C2PA
 *   generarVoz         el pedido con sus reintentos (acepta un fetch inyectado)
 *
 * La clave sale de GEMINI_API_KEY (entorno o .env) con clave() de _gemini.mjs: viaja en el
 * encabezado, nunca en la URL, y nunca se imprime (tampoco dentro de un mensaje de error).
 * GEMINI_BASE_URL, si está puesta, reemplaza el servidor de Google: sirve para las pruebas.
 */
import { readFileSync } from "node:fs";

import { ayuda, leerArgumentos, morir, corta, esPrincipal } from "../../../editar-video/scripts/_comun.mjs";
import { clave } from "../../../editar-video/scripts/_gemini.mjs";
import { soloSonido, traeBasura, escribirWav, aPcm16, wavConC2pa } from "./_sonido.mjs";

export const MODELO = "gemini-3.8-flash-tts";

/** El modelo de voz: GEMINI_TTS_MODEL (entorno o .env) si está puesto; si no, MODELO. */
export function modeloDeVoz(entorno = process.env) {
  if (!entorno.GEMINI_TTS_MODEL && entorno === process.env && typeof process.loadEnvFile === "function") {
    try {
      process.loadEnvFile(".env");
    } catch {
      // Sin .env no pasa nada.
    }
  }
  return String(entorno.GEMINI_TTS_MODEL ?? "").trim() || MODELO;
}
/** Solo para las funciones de la librería que se llaman sin voz (pruebas). La línea de comandos exige --voz. */
export const VOZ = "Puck";
export const BASE = "https://generativelanguage.googleapis.com";
const FRECUENCIA_POR_DEFECTO = 24000;

const AYUDA = `
tts-gemini.mjs — del guion a una voz de IA (Gemini TTS), en un WAV limpio

  node .claude/skills/editar-reel-animado/scripts/voz/tts-gemini.mjs \\
       --texto guion.txt --salida voz.wav [--direccion perfil.txt] [--voz Puck] [--modelo ${MODELO}]

  --texto <archivo>      SOLO el texto que se dice. Una línea de estilo suelta se lee en voz alta.
  --salida <voz.wav>     WAV mono de 16 bits; sale sin el clic inicial ni la estática final.
  --direccion <archivo>  el perfil de perfil-voz.mjs (acento, ritmo, estilo). Va antes del texto.
  --voz <nombre>         una voz prebuilt de Gemini (obligatoria: la voz no viene fija, se elige de oído con muestras-voz.mjs).
  --modelo <nombre>      el modelo de TTS (por defecto ${MODELO}).

La clave de Gemini sale de GEMINI_API_KEY (entorno o .env). Cada llamada cuesta centavos.
Imprime la duración y los tokens que gastó.
`;

// ---------------------------------------------------------------- piezas puras

/** El cuerpo del pedido. Con dirección, el texto es `{indicación}\n\n{texto}`. */
export function armarPedido({ texto, direccion = "", voz = VOZ }) {
  const dicho = String(texto ?? "").trim();
  if (!dicho) throw new Error("El texto está vacío: no hay nada que decir.");
  const indicacion = String(direccion ?? "").trim();
  return {
    contents: [{ parts: [{ text: indicacion ? `${indicacion}\n\n${dicho}` : dicho }] }],
    generationConfig: {
      responseModalities: ["AUDIO"],
      speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: voz } } },
    },
  };
}

/**
 * ¿La voz dura demasiado para el texto? El modelo a veces sigue hablando después del último
 * palabra del guion (improvisa frases o repite el texto entero). Un habla normal va a 2,5 a 3 palabras
 * por segundo: pasarse de 1,4 veces lo esperado, más 1,5 s de margen, es una voz con cosas de más.
 */
export const parecePasada = (segundos, texto) => {
  const palabras = String(texto ?? "").trim().split(/\s+/).filter(Boolean).length;
  return segundos > (palabras / 2.5) * 1.4 + 1.5;
};

/** Error de "no vino audio": se reintenta. */
export class SinAudio extends Error {}

/**
 * De la respuesta de la API al sonido: { pcm, frecuencia, uso }. La API devuelve un WAV completo
 * con datos C2PA al final: se queda solo con el sonido. SinAudio si no vino audio; Error si el
 * sonido sigue trayendo marcas (no se guarda).
 */
export function interpretarRespuesta(respuesta) {
  const candidato = respuesta?.candidates?.[0];
  const parte = (candidato?.content?.parts ?? []).find((p) => p.inlineData?.data);
  if (!parte) {
    const motivo = candidato?.finishReason ?? respuesta?.promptFeedback?.blockReason ?? "sin motivo";
    throw new SinAudio(`la respuesta no trae audio (${motivo})`);
  }
  const { data, mimeType } = parte.inlineData;
  const { pcm, frecuencia: propia } = soloSonido(Buffer.from(data, "base64"));
  const deMime = /rate=(\d+)/.exec(mimeType ?? "");
  const frecuencia = propia || (deMime ? Number(deMime[1]) : FRECUENCIA_POR_DEFECTO);
  if (traeBasura(pcm)) {
    throw new Error("la voz trae datos que no son sonido (cabecera o C2PA): no la guardo.");
  }
  return { pcm, frecuencia, uso: respuesta.usageMetadata ?? null };
}

/** Quita la clave de un texto que se va a mostrar. */
export function sinClave(texto, valor) {
  const t = String(texto ?? "");
  return valor ? t.split(valor).join("***") : t;
}

// ---------------------------------------------------------------- el pedido

const dormir = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * Pide la voz. Reintenta (hasta `intentos`) si no viene audio o si Google contesta 500/503.
 * Cualquier otro rechazo (401, 403, 429...) corta con el código y el comienzo del mensaje.
 */
export async function generarVoz({
  texto,
  direccion = "",
  voz = VOZ,
  modelo = MODELO,
  intentos = 4,
  espera = 1500,
  fetchFn = fetch,
  base = process.env.GEMINI_BASE_URL || BASE,
  claveApi = null,
}) {
  const llave = claveApi ?? clave();
  const cuerpo = JSON.stringify(armarPedido({ texto, direccion, voz }));
  const url = `${base.replace(/\/$/, "")}/v1beta/models/${modelo}:generateContent`;

  let ultimo = null;
  for (let i = 1; i <= intentos; i++) {
    const resp = await fetchFn(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": llave },
      body: cuerpo,
      signal: AbortSignal.timeout(300000),
    });
    if (!resp.ok) {
      const crudo = sinClave(await resp.text().catch(() => ""), llave).replace(/\s+/g, " ").slice(0, 300);
      ultimo = new Error(`Google rechazó el pedido (HTTP ${resp.status}): ${crudo}`);
      if ((resp.status === 500 || resp.status === 503) && i < intentos) {
        await dormir(espera);
        continue;
      }
      throw ultimo;
    }
    try {
      return { ...interpretarRespuesta(await resp.json()), intentos: i };
    } catch (e) {
      if (!(e instanceof SinAudio)) throw e;
      ultimo = e;
      if (i < intentos) await dormir(espera);
    }
  }
  throw new Error(`Gemini no devolvió audio después de ${intentos} intentos: ${ultimo?.message ?? "sin detalle"}`);
}

export function resumenDeUso(uso) {
  if (!uso) return "uso: la API no informó tokens";
  return `tokens: entrada ${uso.promptTokenCount ?? "?"}, salida ${uso.candidatesTokenCount ?? "?"}, total ${uso.totalTokenCount ?? "?"}`;
}

/**
 * Una respuesta de la API inventada, con la misma forma que la real: un WAV con un bloque c2pa al final,
 * en base64. Un tono que dura más cuanto más texto. Sirve para --simular y para las pruebas.
 */
export function respuestaSimulada(texto, frecuencia = FRECUENCIA_POR_DEFECTO) {
  const palabras = String(texto).split(/\s+/).filter(Boolean).length;
  const n = Math.round(frecuencia * Math.max(0.5, palabras * 0.35));
  const m = new Float32Array(n);
  for (let i = 0; i < n; i++) m[i] = 0.25 * Math.sin((2 * Math.PI * 200 * i) / frecuencia);
  const wav = wavConC2pa(aPcm16(m), frecuencia);
  return {
    candidates: [{ content: { parts: [{ inlineData: { mimeType: `audio/L16;codec=pcm;rate=${frecuencia}`, data: wav.toString("base64") } }] } }],
    usageMetadata: { promptTokenCount: palabras, candidatesTokenCount: n / 40, totalTokenCount: palabras + n / 40 },
  };
}

export const duracionDe = (pcm, frecuencia) => pcm.length / 2 / frecuencia;

// ---------------------------------------------------------------- línea de comandos

async function main() {
  ayuda(process.argv, AYUDA);
  const { opciones } = leerArgumentos(process.argv.slice(2));
  if (!opciones.texto || !opciones.salida) {
    morir("Faltan --texto <guion.txt> y --salida <voz.wav>. Probá con --ayuda.");
  }
  let texto;
  let direccion = "";
  try {
    texto = readFileSync(opciones.texto, "utf8");
    if (opciones.direccion) direccion = readFileSync(opciones.direccion, "utf8");
  } catch (e) {
    morir(`No pude leer un archivo: ${e.message}`);
  }
  if (!opciones.voz) morir("Falta --voz <nombre>. La voz no viene fija: generá muestras con muestras-voz.mjs, escuchalas y elegí.");
  const voz = opciones.voz;
  console.log(`Pidiendo la voz (${voz}${direccion ? ", con perfil" : ""}) a Gemini…`);
  try {
    const modelo = opciones.modelo || modeloDeVoz();
    let r = await generarVoz({ texto, direccion, voz, modelo });
    let seg = duracionDe(r.pcm, r.frecuencia);
    // Una voz que dura mucho más que su texto dijo cosas de más: se pide de nuevo (hasta 3 veces más).
    for (let intento = 1; intento <= 3 && parecePasada(seg, texto); intento++) {
      console.log(`La voz dura ${seg.toFixed(1)} s para este texto: parece que dijo cosas de más. Reintento ${intento}…`);
      r = await generarVoz({ texto, direccion, voz, modelo });
      seg = duracionDe(r.pcm, r.frecuencia);
    }
    if (parecePasada(seg, texto)) console.log("AVISO  La voz sigue siendo demasiado larga para el texto: escuchala y revisá el perfil (que describa solo la voz, no el contenido).");
    escribirWav(opciones.salida, r.pcm, r.frecuencia);
    console.log(`ok ${corta(opciones.salida)}: ${seg.toFixed(2)} s @ ${r.frecuencia} Hz, ${resumenDeUso(r.uso)}`);
    console.log("Siguiente: apretar-voz.mjs, y después tiempos-de-voz.mjs.");
  } catch (e) {
    morir(`\n${e.message}`);
  }
}

if (esPrincipal(import.meta.url)) await main();
