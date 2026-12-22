/**
 * El fondo de un cuadro de 1080x1920: qué píxeles son fondo liso y cuánta luz y textura tiene.
 *
 * Fondo = lo liso (gradiente bajo tras un desenfoque gaussiano de sigma 3) que está CONECTADO al
 * borde del cuadro, fuera de la banda de subtítulos. Así una remera lisa o la cara de una tarjeta
 * no cuentan como fondo. Se arma con un desenfoque gaussiano, un Sobel, una erosión de 9x9 y un
 * relleno desde el borde, todo propio y en Node.
 */
import { erosionRect } from "./_morfologia.mjs";

/** Gris en punto flotante de un cuadro RGB (la misma fórmula entera que usa OpenCV). */
export function grisFlotante(rgb, w, h) {
  const g = new Float32Array(w * h);
  for (let i = 0; i < g.length; i++) {
    g[i] = (rgb[3 * i] * 4899 + rgb[3 * i + 1] * 9617 + rgb[3 * i + 2] * 1868 + 8192) >> 14;
  }
  return g;
}

const reflejo = (i, n) => (i < 0 ? -i : i >= n ? 2 * (n - 1) - i : i);

function nucleo(sigma) {
  const r = (Math.round(sigma * 4 * 2 + 1) | 1) >> 1; // el tamaño que elige OpenCV para flotantes
  const k = new Float64Array(r + 1);
  let total = 0;
  for (let j = 0; j <= r; j++) {
    k[j] = Math.exp(-(j * j) / (2 * sigma * sigma));
    total += j === 0 ? k[j] : 2 * k[j];
  }
  for (let j = 0; j <= r; j++) k[j] /= total;
  return { k, r };
}

/** Desenfoque gaussiano separable, con el borde reflejado como en OpenCV. */
export function desenfocar(src, w, h, sigma) {
  const { k, r } = nucleo(sigma);
  const tmp = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    const b = y * w;
    for (let x = 0; x < w; x++) {
      let acc = k[0] * src[b + x];
      if (x >= r && x < w - r) {
        for (let j = 1; j <= r; j++) acc += k[j] * (src[b + x - j] + src[b + x + j]);
      } else {
        for (let j = 1; j <= r; j++) acc += k[j] * (src[b + reflejo(x - j, w)] + src[b + reflejo(x + j, w)]);
      }
      tmp[b + x] = acc;
    }
  }
  const salida = new Float32Array(w * h);
  const fila = new Float64Array(w);
  for (let y = 0; y < h; y++) {
    const b = y * w;
    for (let x = 0; x < w; x++) fila[x] = k[0] * tmp[b + x];
    for (let j = 1; j <= r; j++) {
      const A = reflejo(y - j, h) * w;
      const B = reflejo(y + j, h) * w;
      const kj = k[j];
      for (let x = 0; x < w; x++) fila[x] += kj * (tmp[A + x] + tmp[B + x]);
    }
    for (let x = 0; x < w; x++) salida[b + x] = fila[x];
  }
  return salida;
}

/** Máscara (0/1) del fondo: liso y conectado al borde, sin la banda y0:y1. */
export function mascaraFondo(g, w, h, y0, y1) {
  const s = desenfocar(g, w, h, 3);
  const liso = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    const ym = reflejo(y - 1, h) * w;
    const yc = y * w;
    const yp = reflejo(y + 1, h) * w;
    for (let x = 0; x < w; x++) {
      const xm = reflejo(x - 1, w);
      const xp = reflejo(x + 1, w);
      const gx = s[ym + xp] - s[ym + xm] + 2 * (s[yc + xp] - s[yc + xm]) + s[yp + xp] - s[yp + xm];
      const gy = s[yp + xm] + 2 * s[yp + x] + s[yp + xp] - s[ym + xm] - 2 * s[ym + x] - s[ym + xp];
      if (gx * gx + gy * gy < 36) liso[yc + x] = 1; // gradiente menor que 6
    }
  }
  if (y1 > y0) liso.fill(0, Math.max(0, y0) * w, Math.min(h, y1) * w);
  const e = erosionRect(liso, w, h, 4, 4);
  // Relleno desde la banda de 6 px del borde: lo que queda conectado (4 vecinos) es fondo.
  const fondo = new Uint8Array(w * h);
  const pila = new Int32Array(w * h);
  let tope = 0;
  for (let y = 0; y < h; y++) {
    const enBordeY = y < 6 || y >= h - 6;
    for (let x = 0; x < w; x++) {
      if (!(enBordeY || x < 6 || x >= w - 6)) continue;
      const i = y * w + x;
      if (e[i] && !fondo[i]) {
        fondo[i] = 1;
        pila[tope++] = i;
      }
    }
  }
  while (tope > 0) {
    const i = pila[--tope];
    const x = i % w;
    if (x > 0 && e[i - 1] && !fondo[i - 1]) (fondo[i - 1] = 1), (pila[tope++] = i - 1);
    if (x < w - 1 && e[i + 1] && !fondo[i + 1]) (fondo[i + 1] = 1), (pila[tope++] = i + 1);
    if (i >= w && e[i - w] && !fondo[i - w]) (fondo[i - w] = 1), (pila[tope++] = i - w);
    if (i < w * (h - 1) && e[i + w] && !fondo[i + w]) (fondo[i + w] = 1), (pila[tope++] = i + w);
  }
  return fondo;
}

/**
 * Luz y textura del fondo en bloques de 20 px con al menos 80 % de fondo.
 * luz = desvío de la luminancia media entre bloques (degradé, viñeta, halo, manchas): un color plano da cerca de 0.
 * textura = promedio del desvío dentro de cada bloque (grano, trama, grilla).
 */
export function luzYTextura(g, fondo, w, h) {
  const bh = Math.floor(h / 20);
  const bw = Math.floor(w / 20);
  const medias = [];
  const dentro = [];
  for (let by = 0; by < bh; by++) {
    for (let bx = 0; bx < bw; bx++) {
      let n = 0;
      let s = 0;
      let s2 = 0;
      for (let y = by * 20; y < by * 20 + 20; y++) {
        const b = y * w + bx * 20;
        for (let x = 0; x < 20; x++) {
          const v = g[b + x];
          s += v;
          s2 += v * v;
          n += fondo[b + x];
        }
      }
      if (n / 400 >= 0.8) {
        const m = s / 400;
        medias.push(m);
        dentro.push(Math.sqrt(Math.max(s2 / 400 - m * m, 0)));
      }
    }
  }
  if (medias.length <= 20) return { luz: NaN, textura: NaN };
  const m = medias.reduce((a, b) => a + b, 0) / medias.length;
  const luz = Math.sqrt(medias.reduce((a, b) => a + (b - m) * (b - m), 0) / medias.length);
  return { luz, textura: dentro.reduce((a, b) => a + b, 0) / dentro.length };
}
