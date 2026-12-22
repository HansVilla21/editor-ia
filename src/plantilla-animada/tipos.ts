/**
 * La forma de los datos de un video animado. Los valores van en datos.ts; acá solo está qué campos
 * hay y qué significa cada uno.
 */

/** Una palabra con su tiempo, como la escribe tiempos-de-voz.mjs. */
export type Palabra = {
  texto: string;
  /** Segundos de la voz. */
  inicio: number;
  fin: number;
  cuadroInicio?: number;
  cuadroFin?: number;
};

/**
 * El "mundo" de una escena: el fondo y la tinta del texto. Un reel rota entre al menos dos, con una
 * transición con forma, para no quedarse en un solo color toda la duración.
 */
export type Mundo = "oscuro" | "claro" | "acento";

type Base = {
  /** Segundos de la voz en que arranca la escena. */
  desde: number;
  mundo: Mundo;
};

/** Frases grandes que aterrizan una por una, cada una en su palabra. */
export type EscenaTitular = Base & {
  tipo: "titular";
  /** `golpe`: segundo en que la línea da un golpe de escala (un evento más, p. ej. al terminar la palabra). */
  lineas: { texto: string; en: number; clave?: boolean; golpe?: number }[];
};

/** Tarjetas que entran escalonadas, cada una en su palabra. */
export type EscenaTarjetas = Base & {
  tipo: "tarjetas";
  titulo?: string;
  tarjetas: { titulo: string; detalle: string; en: number }[];
};

/** Un número héroe que cuenta hasta su valor, desde la palabra que lo anuncia. */
export type EscenaCifra = Base & {
  tipo: "cifra";
  valor: number;
  prefijo?: string;
  sufijo?: string;
  etiqueta: string;
  /** Segundo en que arranca la cuenta y segundo en que termina. */
  en: number;
  hasta: number;
};

export type Escena = EscenaTitular | EscenaTarjetas | EscenaCifra;

/** El cierre: qué se le pide a quien mira y qué recibe. */
export type Cta = { desde: number; pide: string; palabra: string; recibe: string };
