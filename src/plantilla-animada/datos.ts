/**
 * Los datos de este video animado. Es el archivo que se edita por video: el resto es el sistema.
 *
 * Todos los tiempos van en segundos de la voz (public/<DIR>/voz.wav). A cuadros se pasan con
 * f = round(s * FPS), el mismo redondeo para escenas, subtítulos y sonido.
 *
 * Los valores de fábrica son un ejemplo de 9 s que renderiza sin ningún archivo (sin voz, mudo). Se
 * reemplazan todos: la voz sale del guion con tts-gemini.mjs, las palabras con tiempos-de-voz.mjs.
 */
import palabras from "./palabras.json";
import type { Cta, Escena, Palabra } from "./tipos";

/** Carpeta de este video dentro de public/. La escribe nuevo-video.mjs: no se toca. */
export const DIR = "plantilla-animada";

/** Duración de public/<DIR>/voz.wav en segundos (ffprobe, o la que imprime apretar-voz.mjs). */
export const VOZ_SEGUNDOS = 8.4;

/** Segundos de aire después de la última palabra, antes de que termine el video. */
export const COLA = 0.5;

export const PALABRAS = palabras as Palabra[];

/**
 * El segundo en que la voz EMPIEZA una palabra. `desde` es el segundo desde el que se busca: para
 * una palabra que se repite, la ocurrencia que sigue a ese punto. Falla fuerte si no está: una
 * escena atada a una palabra que no existe quedaría en el segundo 0 sin que nadie lo note.
 */
export const momentoDe = (palabra: string, desde = 0): number => {
  const limpia = (t: string) => t.toLowerCase().normalize("NFD").replace(/[^a-z0-9]/g, "");
  const buscada = limpia(palabra);
  const p = PALABRAS.find((x) => x.inicio >= desde && limpia(x.texto) === buscada);
  if (!p) throw new Error(`momentoDe: la palabra "${palabra}" no está en palabras.json desde el segundo ${desde}`);
  return p.inicio;
};

/** Palabras que se resaltan en los subtítulos (poquitas: una cada 3 o 4 segundos). */
export const CLAVES: string[] = ["animado", "palabra", "código"];

/**
 * Las escenas, en orden. Cada una arranca en la primera palabra de su frase. Entre dos escenas de
 * mundo distinto hay una transición con forma; una escena cada 2 o 3 segundos mantiene el ritmo.
 */
export const ESCENAS: Escena[] = [
  {
    tipo: "titular",
    desde: 0,
    mundo: "oscuro",
    lineas: [
      { texto: "Esto es", en: momentoDe("Esto") },
      { texto: "un ejemplo", en: momentoDe("un") },
      { texto: "de video", en: momentoDe("de") },
      { texto: "animado", en: momentoDe("animado."), clave: true, golpe: 2.5 },
    ],
  },
  {
    tipo: "tarjetas",
    desde: momentoDe("Cada") - 0.1,
    mundo: "claro",
    titulo: "Cada cosa en su momento",
    tarjetas: [
      { titulo: "La escena", detalle: "llega con la voz", en: momentoDe("escena") },
      { titulo: "La palabra", detalle: "la dispara", en: momentoDe("palabra.") },
    ],
  },
  {
    tipo: "cifra",
    desde: momentoDe("Cien") - 0.1,
    mundo: "acento",
    valor: 100,
    sufijo: " %",
    etiqueta: "en código",
    en: momentoDe("Cien"),
    hasta: momentoDe("código."),
  },
];

/** El cierre. null = el video termina sin pedir nada. */
export const CTA: Cta | null = null;
