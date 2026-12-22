/**
 * La rejilla de movimiento de 6 columnas x 10 filas.
 *
 * Calibración (medida contra reels de referencia, a media resolución de 540x960, en gris):
 * - una celda mide 90x96 px de este lienzo (180x192 en el de 1080x1920);
 * - un píxel cambió si la diferencia con el cuadro anterior es de más de 8 niveles (de 0 a 255);
 * - una celda SE MUEVE si más del 0,5 % de sus píxeles visibles cambió;
 * - las celdas con menos de 500 píxeles visibles (tapadas por una franja) no cuentan.
 */
import { W2, H2 } from "./_cuadros.mjs";

export const FILAS = 10;
export const COLS = 6;
export const CH = H2 / FILAS;
export const CW = W2 / COLS;
export const UMBRAL_PX = 8;
export const UMBRAL_CELDA = 0.005;
export const MIN_VISIBLE = 500;

export class Rejilla {
  /** `vis` es la máscara de lo visible (1) del lienzo de 540x960. */
  constructor(vis) {
    this.vis = vis;
    this.n = new Float64Array(FILAS * COLS);
    for (let y = 0; y < H2; y++) {
      const fila = Math.floor(y / CH) * COLS;
      for (let x = 0; x < W2; x++) if (vis[y * W2 + x]) this.n[fila + Math.floor(x / CW)] += 1;
    }
    this.ok = Array.from(this.n, (v) => v >= MIN_VISIBLE);
  }

  /** Parte de píxeles visibles que cambió en cada celda entre los cuadros `a` y `b` (60 números). */
  fraccion(a, b) {
    const salida = new Float32Array(FILAS * COLS);
    if (!b) return salida;
    const cuenta = new Int32Array(FILAS * COLS);
    const vis = this.vis;
    for (let y = 0; y < H2; y++) {
      const fila = Math.floor(y / CH) * COLS;
      for (let cx = 0; cx < COLS; cx++) {
        let k = 0;
        const fin = y * W2 + (cx + 1) * CW;
        for (let i = y * W2 + cx * CW; i < fin; i++) {
          const d = a[i] - b[i];
          if ((d > UMBRAL_PX || d < -UMBRAL_PX) && vis[i]) k += 1;
        }
        cuenta[fila + cx] += k;
      }
    }
    for (let i = 0; i < salida.length; i++) salida[i] = this.ok[i] ? cuenta[i] / Math.max(this.n[i], 1) : 0;
    return salida;
  }
}

/** Reduce a la mitad (270x480) promediando bloques de 2x2, como el área de OpenCV. */
export function reducirMitad(cuadro, w, h) {
  const w2 = w >> 1;
  const h2 = h >> 1;
  const salida = new Uint8Array(w2 * h2);
  for (let y = 0; y < h2; y++) {
    const a = 2 * y * w;
    const b = a + w;
    for (let x = 0; x < w2; x++) {
      const i = 2 * x;
      salida[y * w2 + x] = (cuadro[a + i] + cuadro[a + i + 1] + cuadro[b + i] + cuadro[b + i + 1] + 2) >> 2;
    }
  }
  return salida;
}

/** La máscara de visibles a 270x480, tomando el píxel de arriba a la izquierda de cada bloque (vecino más cercano). */
export function visibleMitad(vis, w, h) {
  const w2 = w >> 1;
  const h2 = h >> 1;
  const salida = new Uint8Array(w2 * h2);
  for (let y = 0; y < h2; y++) for (let x = 0; x < w2; x++) salida[y * w2 + x] = vis[2 * y * w + 2 * x];
  return salida;
}
