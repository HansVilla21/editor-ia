/**
 * Una muestra corta por voz, con el mismo perfil, para que la persona ELIJA DE OÍDO.
 *
 * Las voces prebuilt de Gemini TTS que se conocen (la lista puede crecer; la API rechaza un nombre
 * que no existe): Zephyr, Puck, Charon, Kore, Fenrir, Leda, Orus, Aoede, Callirrhoe, Autonoe,
 * Enceladus, Iapetus, Umbriel, Algieba, Despina, Erinome, Algenib, Rasalgethi, Laomedeia,
 * Achernar, Alnilam, Schedar, Gacrux, Pulcherrima, Achird, Zubenelgenubi, Vindemiatrix,
 * Sadachbia, Sadaltager, Sulafat.
 *
 * Quién elige es la persona: el timbre de una voz se juzga con el oído, y el mismo perfil de
 * acento suena distinto en cada voz. Por eso este proyecto NO fija ninguna voz: se generan unas
 * pocas muestras y se escucha.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { ayuda, leerArgumentos, morir, corta, esPrincipal } from "../../../editar-video/scripts/_comun.mjs";
import { generarVoz, interpretarRespuesta, respuestaSimulada, duracionDe, resumenDeUso, MODELO, modeloDeVoz } from "./tts-gemini.mjs";
import { escribirWav } from "./_sonido.mjs";

const AYUDA = `
muestras-voz.mjs — una muestra corta por voz, para elegir de oído

  node .claude/skills/editar-reel-animado/scripts/voz/muestras-voz.mjs \\
       --frase "una frase de 1 o 2 líneas" --voces Puck,Kore,Charon --salida muestras/ \\
       [--direccion perfil.txt] [--modelo ${MODELO}] [--simular]

  --frase <texto>        lo que van a decir todas las voces (mejor con una frase de tu guion).
  --voces <A,B,C>        nombres de voces prebuilt de Gemini, separados por coma. Algunas conocidas:
                         Puck, Charon, Kore, Fenrir, Aoede, Orus, Zephyr, Sadachbia, Leda, Callirrhoe, Algenib.
  --direccion <archivo>  el mismo perfil para todas (perfil-voz.mjs).
  --salida <carpeta>     deja muestra-<Voz>.wav por cada voz.
  --simular              no llama a la API: deja un tono en vez de la voz (para probar el flujo).

Cada muestra es una llamada a Gemini y cuesta centavos; avisa cuántas va a pedir antes de empezar.
Escuchá las muestras y elegí vos: la voz de tu video no la decide el programa.
`;

const NOMBRE_VALIDO = /^[A-Za-z][A-Za-z0-9_-]*$/;

async function main() {
  ayuda(process.argv, AYUDA);
  const { opciones } = leerArgumentos(process.argv.slice(2), { banderas: ["simular"] });
  if (!opciones.frase || !opciones.voces || !opciones.salida) {
    morir("Faltan --frase, --voces y --salida. Probá con --ayuda.");
  }
  const voces = [...new Set(String(opciones.voces).split(",").map((v) => v.trim()).filter(Boolean))];
  if (voces.length === 0) morir("--voces está vacío: poné al menos un nombre, por ejemplo Puck,Kore.");
  const malas = voces.filter((v) => !NOMBRE_VALIDO.test(v));
  if (malas.length) morir(`Nombre de voz no válido: ${malas.join(", ")}. Son palabras sueltas, como Puck o Kore.`);

  let direccion = "";
  try {
    if (opciones.direccion) direccion = readFileSync(opciones.direccion, "utf8");
  } catch (e) {
    morir(`No pude leer ${opciones.direccion}: ${e.message}`);
  }

  const simular = Boolean(opciones.simular);
  const modelo = opciones.modelo || modeloDeVoz();
  console.log(`Va a pedir ${voces.length} muestras a Gemini (${modelo}), una por voz: ${voces.join(", ")}.`);
  console.log("Cada una cuesta centavos.");
  if (simular) console.log("Con --simular no se llama a la API: se deja un tono de prueba y no se gasta nada.");

  let tokens = 0;
  for (const voz of voces) {
    const destino = join(opciones.salida, `muestra-${voz}.wav`);
    try {
      const r = simular
        ? interpretarRespuesta(respuestaSimulada(opciones.frase))
        : await generarVoz({ texto: opciones.frase, direccion, voz, modelo });
      escribirWav(destino, r.pcm, r.frecuencia);
      tokens += r.uso?.totalTokenCount ?? 0;
      console.log(`  ${voz.padEnd(12)} ${duracionDe(r.pcm, r.frecuencia).toFixed(1)} s  ${simular ? "(simulada)" : resumenDeUso(r.uso)}  ${corta(destino)}`);
    } catch (e) {
      morir(`\nFalló la voz ${voz}: ${e.message}\nQuedaron hechas las muestras anteriores en ${corta(opciones.salida)}.`);
    }
  }
  console.log("");
  if (!simular) console.log(`Tokens en total: ${Math.round(tokens)}.`);
  console.log(`Escuchá las ${voces.length} muestras en ${corta(opciones.salida)} y elegí la voz con tu oído.`);
  console.log("Siguiente: tts-gemini.mjs --voz <la que elegiste>.");
}

if (esPrincipal(import.meta.url)) await main();
