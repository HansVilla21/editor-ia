/**
 * Deja solo el sonido de lo que devuelve la voz de Google, y lee y escribe WAV de 16 bits.
 *
 * La API de Gemini TTS no devuelve PCM suelto: devuelve un WAV completo (cabecera, sonido y
 * datos de autenticidad C2PA al final). Guardado como si todo fuera sonido, la cabecera suena
 * como un clic al empezar y los datos C2PA como una ráfaga de estática a todo volumen al
 * terminar. Y todas las pruebas normales (transcripción, volumen) pasan igual: solo se oye.
 *
 * No importa nada: lo usan las herramientas de voz y sus pruebas.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";

/** Marcas de los datos de autenticidad que no son sonido. */
export const MARCAS = [Buffer.from("c2pa"), Buffer.from("jumb")];

/**
 * { pcm, frecuencia }. Si `datos` es un WAV devuelve el contenido de su bloque «data» y la
 * frecuencia de su cabecera; si ya es PCM suelto lo devuelve tal cual y la frecuencia es null.
 */
export function soloSonido(datos) {
  const b = Buffer.isBuffer(datos) ? datos : Buffer.from(datos);
  if (b.length < 12 || b.toString("latin1", 0, 4) !== "RIFF" || b.toString("latin1", 8, 12) !== "WAVE") {
    return { pcm: b, frecuencia: null };
  }
  let i = 12;
  let frecuencia = null;
  while (i + 8 <= b.length) {
    const nombre = b.toString("latin1", i, i + 4);
    const largo = b.readUInt32LE(i + 4);
    if (nombre === "fmt ") {
      const formato = b.readUInt16LE(i + 8);
      const canales = b.readUInt16LE(i + 10);
      frecuencia = b.readUInt32LE(i + 12);
      const bits = b.readUInt16LE(i + 22);
      if (formato !== 1 || canales !== 1 || bits !== 16) {
        throw new Error(
          `la voz llegó en un formato no esperado (formato ${formato}, ${canales} canales, ${bits} bits)`,
        );
      }
    } else if (nombre === "data") {
      return { pcm: b.subarray(i + 8, i + 8 + largo), frecuencia };
    }
    i += 8 + largo + (largo & 1);
  }
  throw new Error("la voz llegó como WAV sin bloque de sonido");
}

/** true si dentro del «sonido» viene otra cabecera o los datos C2PA. */
export function traeBasura(pcm) {
  const b = Buffer.isBuffer(pcm) ? pcm : Buffer.from(pcm);
  if (b.length >= 4 && b.toString("latin1", 0, 4) === "RIFF") return true;
  return MARCAS.some((m) => b.includes(m));
}

/** Escribe un WAV PCM de 16 bits, mono. `pcm` es un Buffer de muestras o un Int16Array. */
export function escribirWav(ruta, pcm, frecuencia) {
  const datos = pcm instanceof Int16Array ? Buffer.from(pcm.buffer, pcm.byteOffset, pcm.byteLength) : Buffer.from(pcm);
  const cab = Buffer.alloc(44);
  cab.write("RIFF", 0, "latin1");
  cab.writeUInt32LE(36 + datos.length, 4);
  cab.write("WAVEfmt ", 8, "latin1");
  cab.writeUInt32LE(16, 16);
  cab.writeUInt16LE(1, 20); // PCM
  cab.writeUInt16LE(1, 22); // mono
  cab.writeUInt32LE(frecuencia, 24);
  cab.writeUInt32LE(frecuencia * 2, 28);
  cab.writeUInt16LE(2, 32);
  cab.writeUInt16LE(16, 34);
  cab.write("data", 36, "latin1");
  cab.writeUInt32LE(datos.length, 40);
  mkdirSync(dirname(resolve(ruta)), { recursive: true });
  writeFileSync(ruta, Buffer.concat([cab, datos]));
  return ruta;
}

/** Lee un WAV PCM16 mono: { muestras: Float32Array en -1..1, frecuencia }. */
export function leerWav(ruta) {
  const { pcm, frecuencia } = soloSonido(readFileSync(ruta));
  if (!frecuencia) throw new Error(`${ruta} no es un WAV (o no trae la cabecera con su frecuencia).`);
  const n = Math.floor(pcm.length / 2);
  const muestras = new Float32Array(n);
  for (let i = 0; i < n; i++) muestras[i] = pcm.readInt16LE(i * 2) / 32768;
  return { muestras, frecuencia };
}

/** Float32 en -1..1 a un Buffer PCM16. */
export function aPcm16(muestras) {
  const b = Buffer.alloc(muestras.length * 2);
  for (let i = 0; i < muestras.length; i++) {
    b.writeInt16LE(Math.round(Math.max(-1, Math.min(1, muestras[i])) * 32767), i * 2);
  }
  return b;
}

/** Un WAV completo como lo devuelve la API: cabecera, sonido y un bloque c2pa pegado al final. */
export function wavConC2pa(pcm, frecuencia, bloque = "c2pa") {
  const sonido = Buffer.from(pcm);
  const cab = Buffer.alloc(44);
  cab.write("RIFF", 0, "latin1");
  cab.write("WAVEfmt ", 8, "latin1");
  cab.writeUInt32LE(16, 16);
  cab.writeUInt16LE(1, 20);
  cab.writeUInt16LE(1, 22);
  cab.writeUInt32LE(frecuencia, 24);
  cab.writeUInt32LE(frecuencia * 2, 28);
  cab.writeUInt16LE(2, 32);
  cab.writeUInt16LE(16, 34);
  cab.write("data", 36, "latin1");
  cab.writeUInt32LE(sonido.length, 40);
  const cola = Buffer.alloc(8 + 200);
  cola.write(bloque, 0, "latin1");
  cola.writeUInt32LE(200, 4);
  cola.fill(0x7f, 8);
  const todo = Buffer.concat([cab, sonido, cola]);
  todo.writeUInt32LE(todo.length - 8, 4);
  return todo;
}
