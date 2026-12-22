/**
 * diseno.mjs — métricas de diseño de un reel: color, "mundos", contraste y tamaño de lo que se ve.
 * Un cuadro cada 0,5 s, con la banda de subtítulos tapada.
 *
 * Por qué existe: un reel puede moverse bien y aun así verse apagado, de un solo tono y con piezas
 * chicas. Estos números separan un reel pobre en diseño de uno variado, medidos contra reels de
 * referencia: color vivo, alternancia entre escenas claras, oscuras y saturadas, buen contraste y
 * piezas grandes que se leen de un vistazo.
 *
 * Puerta (para el reel ENTERO): saturación media >= 0,15 · 2 o más mundos con >= 10 % del tiempo ·
 * 4 o más cambios de mundo por minuto · contraste (p95 - p5 de la luminancia) >= 75 · piezas
 * grandes >= 50 % de los bordes. En un tramo corto (menos de 20 s) el contraste y los cambios por
 * minuto no son comparables: ahí mirá la fila de mundos y la saturación.
 *
 * Aproximación: el detector de bordes es un Canny propio (_bordes.mjs), no el de OpenCV. Sigue el
 * mismo algoritmo, así que el porcentaje de piezas grandes (big_frac) coincide con el original
 * dentro de unos pocos puntos; la saturación, la luminancia y los mundos coinciden casi al decimal.
 */
import { ayuda, leerArgumentos, escribirJson } from "../../editar-video/scripts/_comun.mjs";
import { info, leer, c, falla, media } from "./_cuadros.mjs";
import { canny, componentes } from "./_bordes.mjs";
import { dilatacionRect } from "./_morfologia.mjs";

const W = 1080;
const H = 1920;
const PASO_S = 0.5;

const AYUDA = `
diseno.mjs — color, mundos, contraste y tamaño de lo que se ve, un cuadro cada 0,5 s

  node .claude/skills/editar-reel-animado/scripts/diseno.mjs <salida.json> nombre=video.mp4:y0:y1 [...] [--puerta]

Recibe: la ruta del JSON de salida y uno o más videos como nombre=ruta:y0:y1, donde y0:y1 es la banda de
        subtítulos en el lienzo de 1080x1920 (se tapa; usá 0:0 si no hay).
Devuelve: por cada video, saturación media, luminancia, contraste, el reparto de "mundos" (claro,
          oscuro, saturado, medio), los cambios de mundo por minuto y el porcentaje de piezas grandes.

Con --puerta, el código de salida es 1 si algún video no pasa (0 = pasan todos, 2 = error de uso):
  saturación media >= 0,15 · 2 o más mundos con >= 10 % · >= 4 cambios de mundo por minuto
  contraste p95 - p5 >= 75 · piezas grandes >= 50 % de los bordes
Valores de un reel de referencia: 0,38 · 3 mundos · 8,6 por minuto · 108 · 58. Uno limpio y plano: 0,07 · 1 · 0 · 90 · 45.
Es para el reel ENTERO: en un tramo de menos de 20 s mirá solo los mundos y la saturación.
`;

ayuda(process.argv, AYUDA);
const { libres, opciones } = leerArgumentos(process.argv.slice(2), { banderas: ["puerta"] });
const [salida, ...pedidos] = libres;
if (!salida || !pedidos.length) falla("falta la salida o algún video. Uso: diseno.mjs salida.json nombre=video.mp4:y0:y1. Probá con --ayuda.");

/** Un cuadro RGB de 1080x1920 -> sus métricas, sin contar la banda y0:y1. */
function metricas(rgb, y0, y1) {
  const n = W * H;
  const gris = new Uint8Array(n);
  const histL = new Float64Array(256);
  const hues = new Float64Array(12);
  let suma = 0;
  let sumaS = 0;
  let satArea = 0;
  let satAlta = 0;
  let total = 0;
  for (let y = 0; y < H; y++) {
    const tapada = y >= y0 && y < y1;
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      const r = rgb[3 * i];
      const g = rgb[3 * i + 1];
      const b = rgb[3 * i + 2];
      const l = (r * 4899 + g * 9617 + b * 1868 + 8192) >> 14;
      gris[i] = l;
      if (tapada) continue;
      total += 1;
      histL[l] += 1;
      suma += l;
      const mx = Math.max(r, g, b);
      const mn = Math.min(r, g, b);
      const dif = mx - mn;
      const s8 = mx === 0 ? 0 : Math.floor((dif * 510 + mx) / (2 * mx));
      sumaS += s8;
      if (s8 >= 128) satArea += 1;
      if (s8 >= 90) {
        satAlta += 1;
        let tono = 0;
        if (dif > 0) {
          if (mx === r) tono = (60 * (g - b)) / dif;
          else if (mx === g) tono = 120 + (60 * (b - r)) / dif;
          else tono = 240 + (60 * (r - g)) / dif;
          if (tono < 0) tono += 360;
        }
        const h8 = Math.round(tono / 2) % 180;
        hues[Math.floor(h8 / 15)] += 1;
      }
    }
  }
  const total1 = Math.max(total, 1);
  const bordes = canny(gris, W, H, 60, 160);
  let nBordes = 0;
  for (let i = 0; i < n; i++) {
    if (i >= y0 * W && i < y1 * W) bordes[i] = 0;
    nBordes += bordes[i];
  }
  const { areas, altos } = componentes(dilatacionRect(bordes, W, H, 1, 1), W, H);
  let tiny = 0;
  let big = 0;
  let tot = 1e-6;
  for (let k = 0; k < areas.length; k++) {
    tot += areas[k];
    if (altos[k] >= 6 && altos[k] < 22) tiny += areas[k];
    if (altos[k] >= 60) big += areas[k];
  }
  return {
    lum: suma / total1,
    lum_p5: percentil(histL, total, 5),
    lum_p95: percentil(histL, total, 95),
    sat: sumaS / 255 / total1,
    sat_area: (satArea / total1) * 100,
    edge: (nBordes / n) * 100,
    tiny_frac: (tiny / tot) * 100,
    big_frac: (big / tot) * 100,
    hues: Array.from(hues, (v) => Math.round((v / Math.max(1, satAlta)) * 1000) / 10),
  };
}

/** Percentil con interpolación lineal (como numpy.percentile), sobre un histograma de 256 niveles. */
function percentil(hist, total, p) {
  if (!total) return NaN;
  const pos = (p / 100) * (total - 1);
  const lo = Math.floor(pos);
  const valor = (k) => {
    let acumulado = 0;
    for (let v = 0; v < 256; v++) {
      acumulado += hist[v];
      if (k < acumulado) return v;
    }
    return 255;
  };
  const a = valor(lo);
  const b = valor(Math.ceil(pos));
  return a + (b - a) * (pos - lo);
}

const redondear = (x, d) => Math.round(x * 10 ** d) / 10 ** d;
const resultado = {};
const fallas = [];

for (const pedido of pedidos) {
  const igual = pedido.indexOf("=");
  const ultimo = pedido.lastIndexOf(":");
  const penultimo = pedido.lastIndexOf(":", ultimo - 1);
  if (igual < 1 || penultimo <= igual) {
    falla(`"${pedido}" está mal escrito: se espera nombre=video.mp4:y0:y1, por ejemplo reel=reel-final.mp4:1150:1500`);
  }
  const nombre = pedido.slice(0, igual);
  const ruta = pedido.slice(igual + 1, penultimo);
  const y0 = Math.max(0, Number.parseInt(pedido.slice(penultimo + 1, ultimo), 10));
  const y1 = Math.min(H, Number.parseInt(pedido.slice(ultimo + 1), 10));
  if (!Number.isFinite(y0) || !Number.isFinite(y1)) falla(`las franjas de "${pedido}" tienen que ser números: y0:y1`);
  const inf = await info(ruta);
  // Un cuadro cada 0,5 s mientras el cuadro pedido no sea el último.
  let cuantos = 0;
  while (Math.round(cuantos * PASO_S * inf.fps) < inf.n - 1) cuantos += 1;
  if (!cuantos) falla(`${ruta} es demasiado corto para medirlo.`);

  const filas = [];
  let t = 0;
  for await (const rgb of leer(ruta, { ancho: W, alto: H, color: true, cadaCuadros: PASO_S * inf.fps, hasta: cuantos })) {
    filas.push({ t, ...metricas(rgb, y0, y1) });
    t += PASO_S;
  }
  if (!filas.length) falla(`no pude sacar ningún cuadro de ${ruta}.`);

  const mundos = filas.map((r) =>
    r.lum > 165 ? "claro" : r.lum < 75 ? "oscuro" : r.sat > 0.45 ? "saturado" : "medio",
  );
  let cambios = 0;
  for (let k = 1; k < mundos.length; k++) if (mundos[k] !== mundos[k - 1]) cambios += 1;
  const dur = filas[filas.length - 1].t + PASO_S;
  const prom = (k) => media(filas.map((r) => r[k]));
  const tonos = Array.from({ length: 12 }, (_, k) => media(filas.map((r) => r.hues[k])));
  const reparto = {};
  for (const w of new Set(mundos)) reparto[w] = redondear((mundos.filter((m) => m === w).length / mundos.length) * 100, 1);
  const s = {
    dur,
    n: filas.length,
    lum: prom("lum"),
    contraste: media(filas.map((r) => r.lum_p95 - r.lum_p5)),
    sat: prom("sat"),
    sat_area: prom("sat_area"),
    edge: prom("edge"),
    tiny_frac: prom("tiny_frac"),
    big_frac: prom("big_frac"),
    mundos: reparto,
    cambios_mundo_por_min: redondear((cambios / dur) * 60, 1),
    tonos_con_mas_de_5pct: tonos.filter((v) => v > 5).length,
    hues: tonos.map((v) => redondear(v, 1)),
  };
  resultado[nombre] = { resumen: s, filas };

  console.log(`${nombre}: ${filas.length} cuadros (${c(dur, 1)} s), banda tapada ${y0}:${y1}`);
  console.log(
    `  saturación ${c(s.sat, 2)} · luminancia ${c(s.lum, 0)} · contraste ${c(s.contraste, 0)} · piezas grandes ${c(s.big_frac, 0)} %`,
  );
  console.log(
    `  mundos: ${Object.entries(reparto).map(([k, v]) => `${k} ${c(v, 1)} %`).join(", ")} · ${c(s.cambios_mundo_por_min, 1)} cambios por minuto`,
  );
  const mundosGrandes = Object.values(reparto).filter((v) => v >= 10).length;
  const chequeos = [
    ["saturación >= 0,15", s.sat >= 0.15],
    ["2 o más mundos con >= 10 %", mundosGrandes >= 2],
    ["4 o más cambios de mundo por minuto", s.cambios_mundo_por_min >= 4],
    ["contraste >= 75", s.contraste >= 75],
    ["piezas grandes >= 50 %", s.big_frac >= 50],
  ];
  for (const [texto, ok] of chequeos) {
    console.log(`  ${ok ? "PASA   " : "NO PASA"}  ${texto}`);
    if (!ok) fallas.push(`${nombre}: ${texto}`);
  }
}

escribirJson(salida, resultado);
console.log(`\nJSON: ${salida}`);
if (opciones.puerta) {
  console.log(fallas.length ? `\n-> NO PASA (${fallas.length} chequeos)` : "\n-> PASA");
  process.exitCode = fallas.length ? 1 : 0;
}
