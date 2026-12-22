import { existsSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

import { RAIZ, leerEntorno } from "./entorno.mjs";
import { AYUDA_WHISPER_DIR, carpetaWhisper, whisperInstalado } from "./whisper.mjs";

export { RAIZ, leerEntorno };

// El Chrome con el que renderiza Remotion vive unos 106 caracteres más adentro del proyecto.
// Windows no abre rutas de más de 260: con el proyecto por encima de ~150, el render falla
// con un "ENOENT" que no explica nada.
const RUTA_MAXIMA_WINDOWS = 150;

/**
 * Revisa qué le falta a esta máquina para que el editor funcione.
 *
 * Es una función pura: recibe el estado y devuelve el diagnóstico. Así se puede
 * probar sin depender de la máquina donde corre.
 */
export function revisarEntorno({ env, versionNode, rutaFfmpeg, whisperListo, plataforma, rutaProyecto, tresDListo = true }) {
  const [mayor, menor] = String(versionNode).replace(/^v/, "").split(".").map(Number);
  // 20.12 es la primera que sabe leer el archivo .env por su cuenta.
  const nodeSirve = Number.isFinite(mayor) && (mayor > 20 || (mayor === 20 && menor >= 12));

  return [
    {
      nombre: "node",
      ok: nodeSirve,
      comoResolver: "Instalá la versión LTS de Node (20.12 o más nueva) desde https://nodejs.org",
    },
    {
      nombre: "ruta-del-proyecto",
      ok: plataforma !== "win32" || String(rutaProyecto ?? "").length <= RUTA_MAXIMA_WINDOWS,
      comoResolver:
        "La carpeta del proyecto está demasiado adentro y Windows no maneja rutas tan largas: el render falla. " +
        "Mové la carpeta a una ruta corta, por ejemplo C:\\editor-ia, y abrí Claude Code ahí.",
    },
    {
      nombre: "ffmpeg",
      ok: Boolean(rutaFfmpeg),
      comoResolver: "Corré npm install en la carpeta del proyecto",
    },
    {
      nombre: "whisper",
      ok: Boolean(whisperListo),
      comoResolver: String(env.WHISPER_DIR ?? "").trim()
        ? AYUDA_WHISPER_DIR(env.WHISPER_DIR.trim())
        : "Corré npm run whisper: baja el programa y el modelo que saca las palabras (unos 490 MB, una sola vez, dentro del proyecto)",
    },
    {
      nombre: "clave-gemini",
      ok: Boolean(env.GEMINI_API_KEY),
      comoResolver:
        "Sacá una clave gratis en https://aistudio.google.com/apikey y pegala en el archivo .env",
    },
    {
      // Solo los videos animados con 3D lo usan, pero viene en package.json: si falta, es que npm install quedó a medias.
      nombre: "tres-d",
      ok: Boolean(tresDListo),
      comoResolver: "Corré npm install en la carpeta del proyecto: faltan las piezas del 3D (three y @remotion/three)",
    },
  ];
}

/** Los paquetes del 3D que tienen que estar en node_modules para renderizar una escena con ThreeCanvas. */
export const PAQUETES_3D = ["@remotion/three", "three", "@react-three/fiber", "@react-three/drei"];

/** El modelo de voz que se usa si GEMINI_TTS_MODEL no dice otro. Es el mismo que usa tts-gemini.mjs. */
export const MODELO_VOZ = "gemini-3.8-flash-tts";

/**
 * Revisa que la clave de Gemini pueda pedir voz: consulta el modelo de voz (una lectura, no genera
 * nada y no cuesta). `pedir` se inyecta para poder probarlo sin red.
 */
export async function revisarVoz({ env, pedir = fetch }) {
  const clave = String(env.GEMINI_API_KEY ?? "").trim();
  const modelo = String(env.GEMINI_TTS_MODEL ?? "").trim() || MODELO_VOZ;
  if (!clave) {
    return { nombre: "voz-gemini", ok: false, comoResolver: "Falta la clave de Gemini en .env: sin ella no hay voz de IA." };
  }
  try {
    const r = await pedir(`https://generativelanguage.googleapis.com/v1beta/models/${modelo}`, {
      headers: { "x-goog-api-key": clave },
    });
    if (r.ok) return { nombre: "voz-gemini", ok: true, detalle: modelo };
    const motivo =
      r.status === 404
        ? `Tu clave no ve el modelo de voz ${modelo}. Probá con otro: poné GEMINI_TTS_MODEL=<modelo> en .env (los de voz de Gemini terminan en -tts).`
        : r.status === 400 || r.status === 401 || r.status === 403
          ? "Google no aceptó la clave. Revisá que esté bien pegada en .env y que no esté vencida."
          : `Google respondió ${r.status}. Probá de nuevo en un rato.`;
    return { nombre: "voz-gemini", ok: false, comoResolver: motivo };
  } catch (e) {
    return { nombre: "voz-gemini", ok: false, comoResolver: `No pude hablar con Google (${e.message}). Revisá la conexión.` };
  }
}

/** Junta los datos reales de esta máquina y los revisa. */
export async function revisarMaquina() {
  const { default: ffmpeg } = await import("ffmpeg-static").catch(() => ({ default: null }));
  const env = leerEntorno();
  return revisarEntorno({
    env,
    versionNode: process.version,
    rutaFfmpeg: ffmpeg,
    whisperListo: whisperInstalado(carpetaWhisper(env)),
    plataforma: process.platform,
    rutaProyecto: RAIZ,
    tresDListo: PAQUETES_3D.every((p) => existsSync(join(RAIZ, "node_modules", p, "package.json"))),
  });
}

// Cuando se corre directo (npm run doctor), lee la máquina de verdad e imprime el resultado.
// pathToFileURL es lo que hace que esta comparación funcione igual en Windows y en Mac.
const corridoDirecto =
  process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;

if (corridoDirecto) {
  const revisiones = await revisarMaquina();

  // --voz: además, consulta si la clave puede pedir voz de IA (videos animados). No genera ni cuesta nada.
  if (process.argv.includes("--voz")) revisiones.push(await revisarVoz({ env: leerEntorno() }));

  for (const r of revisiones) {
    console.log(`${r.ok ? "OK    " : "FALTA "} ${r.nombre}${r.detalle ? ` (${r.detalle})` : ""}`);
    if (!r.ok) console.log(`        ${r.comoResolver}`);
  }

  process.exit(revisiones.every((r) => r.ok) ? 0 : 1);
}
