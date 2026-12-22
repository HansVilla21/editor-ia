/**
 * Morfología binaria sobre máscaras de 0 y 1 (Uint8Array de ancho x alto): erosión, dilatación,
 * apertura y cierre con los mismos elementos que usan los controles (cruz de 3x3, elipse de 5x5
 * y rectángulos). Todo se arma con ventanas de una dimensión que cuentan con una suma corrida,
 * así el costo no depende del tamaño del elemento.
 *
 * Los bordes se tratan como lo hace OpenCV: en la erosión lo de afuera del cuadro no estorba y
 * en la dilatación no suma. Por eso una apertura o un cierre dan el mismo resultado que el original.
 */

/**
 * Una ventana de radio r en una dirección. `buscado` = 0 es erosión (sale 1 si no hay ningún 0
 * en la ventana); `buscado` = 1 es dilatación (sale 1 si hay algún 1). Lo que cae fuera no cuenta.
 */
function ventanaGenerica(origen, w, h, r, vertical, buscado) {
  const salida = new Uint8Array(w * h);
  const sale = buscado === 0 ? 1 : 0; // valor de salida cuando NO se encontró lo buscado
  if (!vertical) {
    for (let y = 0; y < h; y++) {
      const base = y * w;
      let cuenta = 0;
      for (let x = 0; x <= Math.min(r, w - 1); x++) if (origen[base + x] === buscado) cuenta += 1;
      for (let x = 0; x < w; x++) {
        salida[base + x] = cuenta === 0 ? sale : 1 - sale;
        const entra = x + r + 1;
        if (entra < w && origen[base + entra] === buscado) cuenta += 1;
        const sal = x - r;
        if (sal >= 0 && origen[base + sal] === buscado) cuenta -= 1;
      }
    }
    return salida;
  }
  const cuenta = new Int32Array(w);
  for (let y = 0; y <= Math.min(r, h - 1); y++) {
    const base = y * w;
    for (let x = 0; x < w; x++) if (origen[base + x] === buscado) cuenta[x] += 1;
  }
  for (let y = 0; y < h; y++) {
    const base = y * w;
    for (let x = 0; x < w; x++) salida[base + x] = cuenta[x] === 0 ? sale : 1 - sale;
    const entra = y + r + 1;
    if (entra < h) {
      const b = entra * w;
      for (let x = 0; x < w; x++) if (origen[b + x] === buscado) cuenta[x] += 1;
    }
    const sal = y - r;
    if (sal >= 0) {
      const b = sal * w;
      for (let x = 0; x < w; x++) if (origen[b + x] === buscado) cuenta[x] -= 1;
    }
  }
  return salida;
}

/**
 * Lo mismo, 4 píxeles por vez: los bytes de una fila se leen como palabras de 32 bits. Sirve cuando el
 * ancho es múltiplo de 4 (540 lo es). Cuando el vecino de un borde cae fuera del cuadro, entra el valor
 * que no estorba: unos en la erosión, ceros en la dilatación.
 */
function ventanaRapida(origen, w, h, r, vertical, buscado) {
  const nw = w >> 2;
  const A = new Int32Array(origen.buffer, origen.byteOffset, nw * h);
  const S = new Uint8Array(w * h);
  const O = new Int32Array(S.buffer);
  const erosion = buscado === 0;
  const relleno = erosion ? 0x01010101 : 0;
  if (vertical) {
    for (let y = 0; y < h; y++) {
      const b = y * nw;
      for (let i = 0; i < nw; i++) O[b + i] = A[b + i];
      for (let k = 1; k <= r; k++) {
        for (const yy of [y - k, y + k]) {
          if (yy < 0 || yy >= h) continue;
          const c = yy * nw;
          if (erosion) for (let i = 0; i < nw; i++) O[b + i] &= A[c + i];
          else for (let i = 0; i < nw; i++) O[b + i] |= A[c + i];
        }
      }
    }
    return S;
  }
  for (let y = 0; y < h; y++) {
    const b = y * nw;
    for (let i = 0; i < nw; i++) {
      const a = A[b + i];
      const p = i > 0 ? A[b + i - 1] : relleno;
      const n = i < nw - 1 ? A[b + i + 1] : relleno;
      let v = a;
      const d1 = (a >>> 8) | (n << 24);
      const i1 = (a << 8) | (p >>> 24);
      if (erosion) v = v & d1 & i1;
      else v = v | d1 | i1;
      if (r >= 2) {
        const d2 = (a >>> 16) | (n << 16);
        const i2 = (a << 16) | (p >>> 16);
        if (erosion) v = v & d2 & i2;
        else v = v | d2 | i2;
      }
      O[b + i] = v;
    }
  }
  return S;
}

const ventana = (origen, w, h, r, vertical, buscado) =>
  (w & 3) === 0 && r <= 2 ? ventanaRapida(origen, w, h, r, vertical, buscado) : ventanaGenerica(origen, w, h, r, vertical, buscado);

const erosionH = (m, w, h, r) => ventana(m, w, h, r, false, 0);
const erosionV = (m, w, h, r) => ventana(m, w, h, r, true, 0);
const dilatacionH = (m, w, h, r) => ventana(m, w, h, r, false, 1);
const dilatacionV = (m, w, h, r) => ventana(m, w, h, r, true, 1);

function y(a, b) {
  for (let i = 0; i < a.length; i++) a[i] &= b[i];
  return a;
}
function o(a, b) {
  for (let i = 0; i < a.length; i++) a[i] |= b[i];
  return a;
}

/** Rectángulo de (2·rx+1) x (2·ry+1). */
export const erosionRect = (m, w, h, rx, ry) => erosionV(erosionH(m, w, h, rx), w, h, ry);
export const dilatacionRect = (m, w, h, rx, ry) => dilatacionV(dilatacionH(m, w, h, rx), w, h, ry);

/** Cruz de 3x3: lo que OpenCV llama "elipse" de 3x3. */
export const erosionCruz = (m, w, h) => y(erosionH(m, w, h, 1), erosionV(m, w, h, 1));
export const dilatacionCruz = (m, w, h) => o(dilatacionH(m, w, h, 1), dilatacionV(m, w, h, 1));

/**
 * Elipse de 5x5 de OpenCV: tres filas del medio completas y las puntas de arriba y de abajo
 * solo en el centro. Es un rectángulo de 5x3 unido con una línea vertical de 5.
 */
export const erosionElipse5 = (m, w, h) => y(erosionRect(m, w, h, 2, 1), erosionV(m, w, h, 2));
export const dilatacionElipse5 = (m, w, h) => o(dilatacionRect(m, w, h, 2, 1), dilatacionV(m, w, h, 2));

/** Apertura: saca lo fino y lo suelto (una deriva de bordes delgados desaparece). */
export const aperturaCruz = (m, w, h) => dilatacionCruz(erosionCruz(m, w, h), w, h);
export const aperturaElipse5 = (m, w, h) => dilatacionElipse5(erosionElipse5(m, w, h), w, h);

/** Cierre con `veces` iteraciones: tapa los huecos chicos. */
export function cierreCruz(m, w, h, veces = 1) {
  let r = m;
  for (let i = 0; i < veces; i++) r = dilatacionCruz(r, w, h);
  for (let i = 0; i < veces; i++) r = erosionCruz(r, w, h);
  return r;
}

/** Cuántos unos hay. */
export function contar(m) {
  let n = 0;
  for (let i = 0; i < m.length; i++) n += m[i];
  return n;
}
