/**
 * Alinear el guion con lo que oyó Whisper: el TEXTO sale siempre del guion y los TIEMPOS de Whisper.
 *
 * Whisper se equivoca en acentos, une palabras («déjanlos») o se come alguna («aprende los»). Por
 * eso se alinean las dos listas de palabras (normalizadas, sin acentos ni mayúsculas) con una
 * subsecuencia común más larga (LCS); una palabra que Whisper no oyó toma un tiempo repartido
 * entre sus vecinas, y se lista para revisarla a mano.
 *
 * Además se ancla el inicio de cada frase al fin de su pausa real: Whisper se atrasa después de
 * cada pausa y pone la primera palabra dentro del silencio.
 *
 * Todo es puro (no lee archivos ni corre ffmpeg): lo prueban los tests con captions simulados.
 */

/** Minúsculas, sin acentos y sin signos: «Déjanlos,» da «dejanlos». */
export const normalizar = (palabra) =>
  String(palabra)
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]/g, "");

/** Las palabras del guion, tal cual se escribieron (con su puntuación). Los signos sueltos («—») se descartan. */
export const palabrasDelGuion = (texto) =>
  String(texto).split(/\s+/).filter((p) => normalizar(p) !== "");

/** Pares [i, j] de la subsecuencia común más larga de dos listas de textos. */
export function lcs(a, b) {
  const n = a.length;
  const m = b.length;
  const tabla = Array.from({ length: n + 1 }, () => new Int32Array(m + 1));
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      tabla[i][j] = a[i] === b[j] ? tabla[i + 1][j + 1] + 1 : Math.max(tabla[i + 1][j], tabla[i][j + 1]);
    }
  }
  const pares = [];
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (a[i] === b[j]) {
      pares.push([i, j]);
      i++;
      j++;
    } else if (tabla[i + 1][j] >= tabla[i][j + 1]) i++;
    else j++;
  }
  return pares;
}

/**
 * Un tiempo de inicio (y de fin, si Whisper lo dio) por palabra del guion.
 * `whisper`: [{texto, inicio, fin}] en segundos. Devuelve { inicios, fines, repartidas }, donde
 * `repartidas` son los índices de las palabras del guion que no salieron de Whisper tal cual.
 */
export function alinearPalabras(S, whisper) {
  const a = S.map(normalizar);
  const b = whisper.map((w) => normalizar(w.texto));
  const pares = lcs(a, b);
  const inicios = new Array(S.length).fill(null);
  const fines = new Array(S.length).fill(null);
  const repartidas = new Set();

  // Tramos entre palabras que casan: lo que quedó de un lado y del otro.
  const bordes = [...pares, [S.length, whisper.length]];
  let i1 = 0;
  let j1 = 0;
  for (const [i2, j2] of bordes) {
    const ng = i2 - i1;
    const nw = j2 - j1;
    if (ng > 0 && nw > 0) {
      // Mismo tramo con otra forma: se reparte el tramo de Whisper entre las palabras del guion.
      const ini = whisper[j1].inicio;
      const fin = whisper[j2 - 1].fin;
      for (let k = 0; k < ng; k++) {
        inicios[i1 + k] = ini + ((fin - ini) * k) / ng;
        fines[i1 + k] = ini + ((fin - ini) * (k + 1)) / ng;
        if (ng !== nw || a[i1 + k] !== b[j1 + Math.min(k, nw - 1)]) repartidas.add(i1 + k);
      }
    } else if (ng > 0) {
      for (let k = 0; k < ng; k++) repartidas.add(i1 + k); // Whisper no las oyó
    }
    if (i2 < S.length) {
      inicios[i2] = whisper[j2].inicio;
      fines[i2] = whisper[j2].fin;
    }
    i1 = i2 + 1;
    j1 = j2 + 1;
  }

  // Las que quedaron sin tiempo: se reparten entre la anterior y la siguiente que sí lo tienen.
  for (let i = 0; i < S.length; i++) {
    if (inicios[i] !== null) continue;
    let j = i;
    while (j < S.length && inicios[j] === null) j++;
    const hay = j - i;
    if (j < S.length) {
      const desde = i > 0 ? inicios[i - 1] : 0;
      for (let k = 0; k < hay; k++) inicios[i + k] = desde + ((inicios[j] - desde) * (k + 1)) / (hay + 1);
    } else {
      const base = i > 0 ? (fines[i - 1] ?? inicios[i - 1] + 0.3) : 0;
      for (let k = 0; k < hay; k++) inicios[i + k] = base + 0.3 * k;
    }
    i = j - 1;
  }
  return { inicios, fines, repartidas: [...repartidas].sort((x, y) => x - y) };
}

const CIERRA_FRASE = /[.?!:,»…]$/;

/**
 * Ancla el inicio de cada frase al fin de su pausa real. `silencios` son los tramos [inicio, fin]
 * (segundos) que detecta ffmpeg (silencedetect a -36 dB, desde 0,06 s). Solo cuentan las pausas de
 * al menos 0,1 s; cada una se asigna a la palabra que sigue a un signo de puntuación y cuyo tiempo
 * de Whisper cae entre 0,7 s antes y 0,45 s después del fin de la pausa.
 * Entre anclas el tiempo se estira para que la frase termine justo antes de la pausa siguiente.
 * Devuelve los inicios nuevos (sin tocar los de entrada).
 */
export function anclar(T1, S, silencios) {
  if (!silencios.length || !T1.length) return [...T1];
  const largos = silencios.filter(([s, e]) => e - s >= 0.1 && e > 0.1);
  const anclas = new Map([[0, { w: T1[0], t: T1[0], s: T1[0] }]]);
  for (const [s, e] of largos) {
    let mejor = null;
    for (let i = 1; i < S.length; i++) {
      if (anclas.has(i) || !CIERRA_FRASE.test(S[i - 1])) continue;
      if (T1[i] < e - 0.7 || T1[i] > e + 0.45) continue;
      const d = Math.abs(T1[i] - e);
      if (!mejor || d < mejor.d) mejor = { i, d };
    }
    if (mejor) anclas.set(mejor.i, { w: T1[mejor.i], t: e, s });
  }

  const claves = [...anclas.keys()].sort((x, y) => x - y);
  const T2 = [...T1];
  claves.forEach((a, n) => {
    const { w: wa, t: ta } = anclas.get(a);
    const b = claves[n + 1];
    if (b === undefined) {
      for (let k = a; k < S.length; k++) T2[k] = T1[k] - wa + ta;
      return;
    }
    const { w: wb, t: tb, s: sb } = anclas.get(b);
    const destino = sb + 0.25 * (tb - sb) - ta; // la frase termina un poco adentro de la pausa que sigue
    for (let k = a; k < b; k++) {
      T2[k] = destino > 0 ? ta + ((T1[k] - wa) / Math.max(1e-6, wb - wa)) * destino : T1[k] - wa + ta;
    }
  });

  // Una palabra no empieza dentro de un silencio, ni antes del inicio de su frase.
  let inicioFrase = T2[0];
  return T2.map((t, i) => {
    if (anclas.has(i)) inicioFrase = T2[i];
    let x = t;
    for (const [s0, s1] of silencios) if (s0 <= x && x < s1 - 0.02) x = s1;
    return Math.max(x, inicioFrase);
  });
}

const r3 = (n) => Number(n.toFixed(3));

/**
 * El resultado final en el formato de palabras.mjs: [{texto, inicio, fin, cuadroInicio, cuadroFin}].
 * El cuadro sale del redondeo compartido del proyecto: f = round(segundos · fps).
 */
export function alinearGuion({ palabrasWhisper, guion, silencios = [], fps = 30 }) {
  const S = palabrasDelGuion(guion);
  if (S.length === 0) throw new Error("El guion no tiene palabras.");
  if (!palabrasWhisper.length) throw new Error("Whisper no oyó ninguna palabra: no hay tiempos que alinear.");

  const { inicios: T1, fines, repartidas } = alinearPalabras(S, palabrasWhisper);
  const T2 = anclar(T1, S, silencios);
  const t = [...T2];
  for (let i = 1; i < t.length; i++) if (t[i] <= t[i - 1]) t[i] = t[i - 1] + 0.02;

  const palabras = S.map((texto, i) => {
    const inicio = t[i];
    let fin = fines[i] === null ? null : fines[i] + (t[i] - T1[i]); // el fin se corre lo mismo que el inicio
    const siguiente = i + 1 < S.length ? t[i + 1] : null;
    if (fin === null) fin = siguiente ?? inicio + 0.3;
    if (siguiente !== null) fin = Math.min(fin, siguiente);
    fin = Math.max(fin, inicio + 0.02);
    return {
      texto,
      inicio: r3(inicio),
      fin: r3(fin),
      cuadroInicio: Math.round(r3(inicio) * fps),
      cuadroFin: Math.round(r3(fin) * fps),
    };
  });
  return { palabras, repartidas: repartidas.map((i) => S[i]), conTiempoDeWhisper: S.length - repartidas.length };
}
