/**
 * quieto.mjs — encuentra dónde un reel se queda quieto: tramos en que NADA se mueve en todo el cuadro
 * (fuera de las franjas tapadas) y qué zonas del cuadro se quedan quietas más tiempo.
 *
 * Por qué existe: un video animado cansa cuando la escena se queda parada mientras el espectador
 * espera. Los umbrales están calibrados contra reels de referencia medidos cuadro a cuadro: un tramo
 * de 6 cuadros a 60 fps (0,1 s) con todo quieto ya se nota; una deriva lenta de cámara casi no.
 *
 * Tres niveles. 1) La puerta: rejilla de 6x10, una celda se mueve si más del 0,5 % de sus píxeles
 * cambia más de 8 niveles contra el cuadro anterior. 2) Un aviso de "sin movimiento visible", más
 * tolerante. 3) El porcentaje de tiempo quieto y la racha más larga de cada celda.
 */
import { basename } from "node:path";

import { ayuda, leerArgumentos, escribirJson } from "../../editar-video/scripts/_comun.mjs";
import { info, leer, bandas, visible, rangos, ventanas, c, falla, numeroOpcion, W2, H2 } from "./_cuadros.mjs";
import { Rejilla, FILAS, COLS, UMBRAL_PX, UMBRAL_CELDA, reducirMitad, visibleMitad } from "./_rejilla.mjs";
import { aperturaCruz, cierreCruz } from "./_morfologia.mjs";

const VIS_DIFF = 0.3;
const VIS_FRAC = 0.002;
const VIS_PX = 10;
const VIS_MIN_S = 0.5;

const AYUDA = `
quieto.mjs — ¿hay momentos en que no pasa nada en pantalla?

  node .claude/skills/editar-reel-animado/scripts/quieto.mjs <video> [--mascara 280:520,...] [--min 6] \\
       [--pausas 12.0-13.2,...] [--json salida.json]

Recibe: el video ya renderizado.
Devuelve: en pantalla, las ventanas en que el cuadro entero queda quieto, el aviso de "sin movimiento
          visible" y una tabla de cuánto se queda quieta cada zona. Con --json, todo en un archivo.

  --mascara  franjas que no cuentan (los subtítulos), y0:y1 en el lienzo de 1080x1920, separadas por comas
  --min      cuadros seguidos con todo quieto para contar una ventana (6 cuadros a 60 fps = 0,1 s;
             a 30 fps usá 3). La regla de la skill, "nada quieto más de 0,3 s", son 18 cuadros a 60 fps
  --pausas   pausas que pide el guion y no se castigan: en segundos (t0-t1) o en cuadros (f0-f1)
  --json     escribe los datos en ese archivo (si no, no se escribe nada)

Código de salida: 0 = PASA, 1 = NO PASA (hay ventanas quietas fuera de las pausas), 2 = error de uso.
`;

ayuda(process.argv, AYUDA);
const { libres, opciones } = leerArgumentos(process.argv.slice(2));
const ruta = libres[0];
const minimo = Math.round(numeroOpcion(opciones, "min", 6));
const franjas = bandas(opciones.mascara);
const inf = await info(ruta);
const fps = inf.fps;
const pausas = rangos(opciones.pausas, fps).map((r) => [r.f0, r.f1]);
const enPausa = (i, j) => pausas.some(([p0, p1]) => p0 <= i && j <= p1);

/** Recorre el video una vez: la rejilla de cada cuadro y las muestras del nivel 2 (cada 1/30 s). */
async function medir(vis) {
  const rej = new Rejilla(vis);
  const wq = W2 >> 1;
  const hq = H2 >> 1;
  const visq = visibleMitad(vis, W2, H2);
  let nVisq = 0;
  for (const v of visq) nVisq += v;
  const paso = Math.max(1, Math.round(fps / 30));
  const frac = [];
  const base = []; // [cuadro, diferencia media, parte de píxeles que cambian]
  const cola = [];
  let previo = null;
  let i = 0;
  for await (const f of leer(ruta)) {
    frac.push(rej.fraccion(f, previo));
    previo = f;
    cola.push(reducirMitad(f, W2, H2));
    if (cola.length > paso + 1) cola.shift();
    if (i % paso === 0 && cola.length === paso + 1) {
      const a = cola[cola.length - 1];
      const b = cola[0];
      const m = new Uint8Array(wq * hq);
      let suma = 0;
      for (let k = 0; k < m.length; k++) {
        const d = Math.abs(a[k] - b[k]);
        if (visq[k]) {
          suma += d;
          if (d > VIS_PX) m[k] = 1;
        }
      }
      const limpio = cierreCruz(aperturaCruz(m, wq, hq), wq, hq, 2);
      let quedan = 0;
      for (let k = 0; k < limpio.length; k++) if (visq[k]) quedan += limpio[k];
      base.push([i, suma / Math.max(nVisq, 1), quedan / Math.max(nVisq, 1)]);
    }
    i += 1;
  }
  return { frac, base, paso, rej };
}

const { frac, base, paso, rej } = await medir(visible(franjas));
const n = frac.length;
if (n < 2) falla("el video tiene menos de dos cuadros: no hay nada que medir.");

// Nivel 1: el cuadro entero quieto = ninguna celda se mueve.
const quieto = new Uint8Array(n);
for (let i = 1; i < n; i++) {
  let mueve = false;
  for (let k = 0; k < FILAS * COLS && !mueve; k++) mueve = frac[i][k] > UMBRAL_CELDA;
  quieto[i] = mueve ? 0 : 1; // el cuadro 0 no tiene anterior: nunca cuenta
}
const vents = ventanas(quieto, minimo).map(([i, j]) => ({
  f0: i,
  f1: j,
  t0: redondear(i / fps, 2),
  t1: redondear((j + 1) / fps, 2),
  dur: redondear((j - i + 1) / fps, 2),
  en_pausa: enPausa(i, j),
}));
const malas = vents.filter((v) => !v.en_pausa);
const cuadrosQuietos = quieto.reduce((s, v) => s + v, 0);

// Nivel 2: sin movimiento visible, sobre una base de 30 cuadros por segundo.
const sinvis = base.map(([, d, m]) => (d < VIS_DIFF && m < VIS_FRAC ? 1 : 0));
const tramos = ventanas(sinvis, Math.round((VIS_MIN_S * fps) / paso)).map(([i, j]) => {
  const f0 = base[i][0] - paso;
  const f1 = base[j][0];
  return {
    t0: redondear(f0 / fps, 2),
    t1: redondear(f1 / fps, 2),
    dur: redondear((f1 - f0) / fps, 2),
    en_pausa: enPausa(f0, f1),
  };
});

// Nivel 3: por celda, cuánto del tiempo está quieta y su racha quieta más larga.
const celdas = [];
for (let y = 0; y < FILAS; y++) {
  for (let x = 0; x < COLS; x++) {
    const col = new Uint8Array(n - 1);
    for (let i = 1; i < n; i++) col[i - 1] = frac[i][y * COLS + x] > UMBRAL_CELDA ? 0 : 1;
    const rs = ventanas(col, 1);
    const larga = Math.max(0, ...rs.map(([i, j]) => j - i + 1));
    const suma = col.reduce((s, v) => s + v, 0);
    celdas.push({
      fila: y,
      col: x,
      quieta_pct: redondear((suma / col.length) * 100, 1),
      racha_max_s: redondear(larga / fps, 2),
      rachas_min: rs.filter(([i, j]) => j - i + 1 >= minimo).length,
    });
  }
}

const dur = n / fps;
const pctQuieto = (cuadrosQuietos / n) * 100;
const pctSinvis = base.length ? (sinvis.reduce((s, v) => s + v, 0) / sinvis.length) * 100 : null;

console.log(
  `${basename(ruta)}: ${n} cuadros a ${c(fps, 2)} fps (${c(dur, 2)} s); franjas sin contar: ${opciones.mascara || "ninguna"}`,
);
console.log("Umbral: una celda (6x10) se mueve si más del 0,5 % de sus píxeles cambia más de 8 niveles contra el cuadro anterior.");
console.log(
  `\n1) CUADRO ENTERO QUIETO (ventanas de ${minimo} cuadros o más = ${c(minimo / fps, 2)} s): ${vents.length}` +
    ` (${vents.length - malas.length} dentro de pausas del guion)`,
);
for (const v of vents) {
  console.log(
    `   f${v.f0}-${v.f1}  ${c(v.t0, 2)}-${c(v.t1, 2)} s  (${c(v.dur, 2)} s)${v.en_pausa ? "  [pausa del guion]" : ""}`,
  );
}
console.log(`   Cuadros con todo quieto: ${cuadrosQuietos} de ${n} (${c(pctQuieto)} %)`);
console.log(`   -> ${malas.length ? "NO PASA" : "PASA"}: ${malas.length} ventanas fuera de las pausas (meta 0)`);
if (base.length) {
  console.log(
    `\n2) SIN MOVIMIENTO VISIBLE (aviso; cada 1/30 s: diferencia < 0,3 y < 0,2 % de píxeles > 10 niveles):` +
      ` ${c(pctSinvis)} % del tiempo; tramos de 0,5 s o más: ${tramos.length}` +
      ` (${c((tramos.length / dur) * 10)} cada 10 s; los reels de referencia, 0,8-1,6 cada 10 s)`,
  );
  for (const t of tramos) {
    console.log(`   ${c(t.t0, 2)}-${c(t.t1, 2)} s (${c(t.dur, 2)} s)${t.en_pausa ? "  [pausa del guion]" : ""}`);
  }
}
console.log("\n3) CELDAS: % del tiempo quietas (fila 0 = arriba; '--' = tapada por la máscara)");
for (let y = 0; y < FILAS; y++) {
  const fila = [];
  for (let x = 0; x < COLS; x++) {
    fila.push(rej.ok[y * COLS + x] ? `${c(celdas[y * COLS + x].quieta_pct).padStart(5)} %` : "   -- ");
  }
  console.log(`   fila ${y}: ${fila.join("  ")}`);
}
const peores = celdas
  .filter((k) => rej.ok[k.fila * COLS + k.col])
  .sort((a, b) => b.racha_max_s - a.racha_max_s)
  .slice(0, 6);
console.log(
  "   Rachas quietas más largas por celda: " +
    peores.map((k) => `(fila ${k.fila}, col ${k.col}) ${c(k.racha_max_s, 2)} s`).join(", "),
);

if (opciones.json && opciones.json !== true) {
  escribirJson(opciones.json, {
    video: ruta,
    fps,
    cuadros: n,
    mascara: franjas,
    min: minimo,
    pausas: opciones.pausas ?? "",
    umbrales: { px: UMBRAL_PX, celda: UMBRAL_CELDA, visible_diff: VIS_DIFF, visible_frac: VIS_FRAC },
    pasa: malas.length === 0,
    ventanas_quieto: vents,
    cuadros_quietos_pct: pctQuieto,
    sin_movimiento_visible_pct: pctSinvis,
    tramos_sin_movimiento_visible: tramos,
    celdas,
  });
  console.log(`\nJSON: ${opciones.json}`);
}
console.log(`\n-> ${malas.length ? "NO PASA" : "PASA"}`);
process.exitCode = malas.length ? 1 : 0;

function redondear(x, d) {
  const k = 10 ** d;
  return Math.round(x * k) / k;
}
