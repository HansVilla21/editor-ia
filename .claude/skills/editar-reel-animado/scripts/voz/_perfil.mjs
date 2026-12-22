/**
 * El prompt estructurado de Google para Gemini TTS ("audio profile"), armado desde lo que la
 * persona dice que quiere. No trae ningún acento, voz ni estilo por defecto: lo que no se
 * pide, no se escribe. Sin acento, el perfil no dice nada de acento.
 *
 * Por qué todo va dentro de la estructura: una línea suelta del tipo "instrucción: no la leas"
 * la lee en voz alta. Las indicaciones solo se respetan como secciones del perfil
 * (# AUDIO PROFILE, ## THE SCENE, ### DIRECTOR'S NOTES, #### TRANSCRIPT), y el texto va después.
 */

/** Ejemplos de cómo describir un acento. Son ejemplos entre varios: nunca se usan solos. */
export const EJEMPLOS_ACENTO = [
  {
    para: "una voz que sale cantada y no se quiere así",
    acento:
      "español de Costa Rica. Melodía plana: cada frase va pareja y baja al final, sin subidas cantadas ni vocales estiradas. La «y» y la «ll» son suaves, nunca «sh». Las «s» se pronuncian completas.",
  },
  {
    para: "mexicano de la capital",
    acento:
      "español de la Ciudad de México. Entonación media y pareja, ritmo tranquilo, las «s» completas, sin diminutivos exagerados.",
  },
  {
    para: "rioplatense a propósito",
    acento:
      "español de Buenos Aires. Melodía rioplatense con su subida y caída al final de la frase; la «y» y la «ll» suenan «sh».",
  },
  {
    para: "castellano de España",
    acento:
      "español de España, castellano del centro. La «z» y la «c» ante e/i suenan «th»; las «s» claras; entonación directa.",
  },
  {
    para: "neutro, sin marcar un país",
    acento:
      "español neutro de Latinoamérica, sin marcas regionales fuertes: entonación pareja, vocales cortas, «s» completas.",
  },
];

/** Se agrega siempre: la voz dice el texto tal cual, sin sumar ni continuar nada. */
export const SOLO_EL_TEXTO = "Say only the text in the transcript, exactly as written, and stop at its last word. Do not add, explain or continue anything.";

const limpiar = (valor) =>
  String(valor ?? "")
    .replace(/\s+/g, " ")
    .trim();

/**
 * Arma el perfil. Todos los campos son opcionales; con ninguno sale un perfil mínimo.
 * El texto que se dice NO va acá: tts-gemini.mjs lo pega después de "#### TRANSCRIPT".
 */
export function armarPerfil({ perfil, escena, estilo, ritmo, acento, extra } = {}) {
  const lineas = [
    `# AUDIO PROFILE: ${limpiar(perfil) || "Una persona que narra un video corto"}`,
    `## THE SCENE: ${limpiar(escena) || "Un video vertical corto, narrado con voz en off."}`,
    "### DIRECTOR'S NOTES",
  ];
  const notas = [
    ["Style", estilo],
    ["Pace", ritmo],
    ["Accent", acento],
    ["Notes", extra],
  ];
  for (const [nombre, valor] of notas) {
    const v = limpiar(valor);
    if (v) lineas.push(`${nombre}: ${v}`);
  }
  lineas.push("#### TRANSCRIPT");
  return lineas.join("\n") + "\n";
}
