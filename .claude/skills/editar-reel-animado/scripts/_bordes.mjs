/**
 * Bordes y piezas, en gris y en Node puro: un detector de bordes de Canny y las componentes conectadas.
 * Sirve para medir el TAMAÑO de lo que se ve (qué parte de los bordes pertenece a piezas grandes).
 *
 * El Canny sigue el algoritmo clásico (Sobel de 3x3, magnitud |gx|+|gy|, supresión de no-máximos
 * por cuatro direcciones y umbral con histéresis) con el mismo orden de comparaciones que OpenCV,
 * así que da bordes casi idénticos; las diferencias de unos pocos píxeles vienen del redondeo.
 */

const TG22 = 13573; // tan(22,5 grados) en punto fijo de 15 bits
const SHIFT = 15;

/** Bordes de Canny de una imagen en gris w x h. Devuelve una máscara de 0 y 1. */
export function canny(g, w, h, bajo, alto) {
  const n = w * h;
  const dx = new Int16Array(n);
  const dy = new Int16Array(n);
  const mag = new Int32Array(n);
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x;
      const a = g[i - w - 1];
      const b = g[i - w];
      const c = g[i - w + 1];
      const d = g[i - 1];
      const f = g[i + 1];
      const gg = g[i + w - 1];
      const hh = g[i + w];
      const ii = g[i + w + 1];
      const sx = c + 2 * f + ii - a - 2 * d - gg;
      const sy = gg + 2 * hh + ii - a - 2 * b - c;
      dx[i] = sx;
      dy[i] = sy;
      mag[i] = Math.abs(sx) + Math.abs(sy);
    }
  }
  const candidato = new Uint8Array(n); // 1 = pasó la supresión y supera el umbral bajo
  const borde = new Uint8Array(n);
  const pila = new Int32Array(n);
  let tope = 0;
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x;
      const m = mag[i];
      if (m <= bajo) continue;
      const xs = dx[i];
      const ys = dy[i];
      const ax = Math.abs(xs);
      const ay = Math.abs(ys) * (1 << SHIFT);
      const tg22x = ax * TG22;
      let sirve;
      if (ay < tg22x) {
        sirve = m > mag[i - 1] && m >= mag[i + 1];
      } else {
        const tg67x = tg22x + ax * (1 << (SHIFT + 1));
        if (ay > tg67x) {
          sirve = m > mag[i - w] && m >= mag[i + w];
        } else {
          const s = (xs ^ ys) < 0 ? -1 : 1;
          sirve = m > mag[i - w - s] && m > mag[i + w + s];
        }
      }
      if (!sirve) continue;
      candidato[i] = 1;
      if (m > alto) {
        borde[i] = 1;
        pila[tope++] = i;
      }
    }
  }
  // Histéresis: los candidatos débiles pegados a un borde fuerte (8 vecinos) también son borde.
  const vecinos = [-w - 1, -w, -w + 1, -1, 1, w - 1, w, w + 1];
  while (tope > 0) {
    const i = pila[--tope];
    for (const v of vecinos) {
      const j = i + v;
      if (candidato[j] && !borde[j]) {
        borde[j] = 1;
        pila[tope++] = j;
      }
    }
  }
  return borde;
}

/**
 * Componentes conectadas de 8 vecinos de una máscara. Devuelve, por cada una, su área (píxeles)
 * y su alto (de la caja que la contiene).
 */
export function componentes(mascara, w, h) {
  const m = mascara.slice();
  const pila = new Int32Array(w * h);
  const areas = [];
  const altos = [];
  const vecinos = [-w - 1, -w, -w + 1, -1, 1, w - 1, w, w + 1];
  for (let inicio = 0; inicio < m.length; inicio++) {
    if (!m[inicio]) continue;
    let tope = 0;
    pila[tope++] = inicio;
    m[inicio] = 0;
    let area = 0;
    let yMin = h;
    let yMax = 0;
    while (tope > 0) {
      const i = pila[--tope];
      area += 1;
      const y = (i / w) | 0;
      const x = i - y * w;
      if (y < yMin) yMin = y;
      if (y > yMax) yMax = y;
      for (let k = 0; k < 8; k++) {
        const j = i + vecinos[k];
        if (j < 0 || j >= m.length || !m[j]) continue;
        const xj = j % w;
        if (Math.abs(xj - x) > 1) continue; // no saltar de una fila a la otra por el borde
        m[j] = 0;
        pila[tope++] = j;
      }
    }
    areas.push(area);
    altos.push(yMax - yMin + 1);
  }
  return { areas, altos };
}
