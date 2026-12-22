/**
 * eventos.mjs — ¿pasa ALGO en pantalla desde el primer instante, o solo se mueve un poco?
 *
 * Por qué existe: un gancho puede tener movimiento fino (una deriva de fondo, una órbita lenta) y
 * aun así dejar al espectador esperando varios segundos hasta que ocurre algo. Un EVENTO es un
 * cambio grande: llega un objeto, cae, se rompe, salta un número, la cámara hace un movimiento real.
 *
 * Medida (cada 1/30 s, cuadros de 540x960, subtítulos tapados): parte de los píxeles visibles que
 * cambió más de 30 niveles contra el cuadro de 0,1 s antes, tras una apertura de 5x5 (la deriva de
 * bordes finos desaparece). Evento = esa parte llega al 1 % o más. Calibrado contra reels de
 * referencia medidos: el micro-movimiento da 0,0-0,3 %; un módulo que cae da 3-8 %.
 */
import { basename } from "node:path";

import { ayuda, leerArgumentos, escribirJson } from "../../editar-video/scripts/_comun.mjs";
import { info, leer, bandas, visible, c, falla, numeroOpcion, W2, H2 } from "./_cuadros.mjs";
import { aperturaElipse5, contar } from "./_morfologia.mjs";

const PX = 30;

const AYUDA = `
eventos.mjs — ¿pasa algo en pantalla desde el primer instante? Eventos grandes, no movimiento fino.

  node .claude/skills/editar-reel-animado/scripts/eventos.mjs <video> [--mascara 1150:1500] [--gancho 3] \\
       [--primero 0.5] [--hueco 1.0] [--umbral 0.01] [--json salida.json]

Recibe: el video ya renderizado.
Devuelve: la lista de los primeros 3 s (porcentaje de píxeles que cambian cada 0,1 s), el primer evento,
          el hueco más largo del gancho y un aviso por los huecos de más de 2,5 s en todo el video.

  --mascara  franjas que no cuentan (los subtítulos), y0:y1 en el lienzo de 1080x1920. Una sola para
             todo el video: el primer evento tiene que quedar fuera de todas las franjas
  --gancho   segundos del gancho donde rige el hueco máximo (3)
  --primero  el primer evento tiene que llegar antes de esto, en segundos (0,5)
  --hueco    hueco máximo entre eventos dentro del gancho, en segundos (1,0)
  --umbral   parte de los píxeles que hace un evento (0.01 = 1 %)
  --json     escribe los datos en ese archivo (si no, no se escribe nada)

Puerta: el primer evento antes de --primero y ningún hueco de más de --hueco dentro del gancho.
Código de salida: 0 = PASA, 1 = NO PASA, 2 = error de uso.
`;

ayuda(process.argv, AYUDA);
const { libres, opciones } = leerArgumentos(process.argv.slice(2));
const ruta = libres[0];
const gancho = numeroOpcion(opciones, "gancho", 3.0);
const primeroMax = numeroOpcion(opciones, "primero", 0.5);
const huecoMax = numeroOpcion(opciones, "hueco", 1.0);
const umbral = numeroOpcion(opciones, "umbral", 0.01);
const franjas = bandas(opciones.mascara);
const inf = await info(ruta);
const fps = inf.fps;

/** Cada 1/30 s: [segundo, parte de píxeles visibles que cambió más de 30 niveles contra 0,1 s antes]. */
async function medir() {
  const vis = visible(franjas);
  const nVis = Math.max(1, contar(vis));
  const paso = Math.max(1, Math.round(fps / 30));
  const atras = Math.max(1, Math.round(fps * 0.1));
  const cola = [];
  const salida = [];
  let i = 0;
  for await (const f of leer(ruta)) {
    cola.push(f);
    if (cola.length > atras + 1) cola.shift();
    if (i % paso === 0 && cola.length === atras + 1) {
      const antes = cola[0];
      const m = new Uint8Array(W2 * H2);
      for (let k = 0; k < m.length; k++) {
        const d = f[k] - antes[k];
        if ((d > PX || d < -PX) && vis[k]) m[k] = 1;
      }
      salida.push([i / fps, contar(aperturaElipse5(m, W2, H2)) / nVis]);
    }
    i += 1;
  }
  return salida;
}

/** Huecos [t0, t1] entre eventos dentro de [desde, hasta]. El inicio cuenta como borde: un primer evento tardío se ve. */
function huecos(t, ev, desde, hasta) {
  const tiempos = [desde];
  for (let k = 0; k < t.length; k++) if (ev[k] && t[k] >= desde && t[k] <= hasta) tiempos.push(t[k]);
  tiempos.push(hasta);
  const salida = [];
  for (let k = 0; k + 1 < tiempos.length; k++) {
    if (tiempos[k + 1] - tiempos[k] > 1e-6) salida.push([tiempos[k], tiempos[k + 1]]);
  }
  return salida;
}

const d = await medir();
if (!d.length) falla("el video es demasiado corto.");
const t = d.map((x) => x[0]);
const e = d.map((x) => x[1]);
const ev = e.map((x) => x >= umbral);
const dur = inf.dur;
const idxPrimero = ev.indexOf(true);
const primero = idxPrimero >= 0 ? t[idxPrimero] : null;
const g = huecos(t, ev, 0, Math.min(gancho, dur));
const peor = g.reduce((m, x) => (x[1] - x[0] > m[1] - m[0] ? x : m), [0, 0]);
const largos = huecos(t, ev, 0, dur).filter(([a, b]) => b - a > 2.5);
const okPrimero = primero !== null && primero <= primeroMax;
const okHueco = peor[1] - peor[0] <= huecoMax;
const pasa = okPrimero && okHueco;

console.log(`${basename(ruta)}: ${c(dur, 2)} s a ${c(fps, 2)} fps; franjas sin contar: ${opciones.mascara || "ninguna"}`);
console.log(`Evento = al menos ${c(umbral * 100)} % de los píxeles cambia más de ${PX} niveles en 0,1 s.`);
console.log("\nPrimeros 3 s, cada 0,1 s (% de píxeles que cambian):");
for (let k = 0; k < Math.min(t.length, 90); k += 3) {
  console.log(`   ${c(t[k], 1).padStart(5)} s  ${c(e[k] * 100, 2).padStart(6)} %  ${ev[k] ? "EVENTO" : ""}`);
}
console.log(
  `\n1) Primer evento: ${primero !== null ? `${c(primero, 2)} s` : "ninguno"} (meta <= ${c(primeroMax, 1)} s)` +
    ` -> ${okPrimero ? "PASA" : "NO PASA"}`,
);
console.log(
  `2) Hueco más largo en el gancho (0-${c(gancho, 1)} s): ${c(peor[0], 2)}-${c(peor[1], 2)} s` +
    ` (${c(peor[1] - peor[0], 2)} s, meta <= ${c(huecoMax, 1)} s) -> ${okHueco ? "PASA" : "NO PASA"}`,
);
console.log(`3) Aviso: huecos de más de 2,5 s en todo el video: ${largos.length}`);
for (const [a, b] of largos) console.log(`   ${c(a, 2)}-${c(b, 2)} s (${c(b - a, 2)} s)`);

if (opciones.json && opciones.json !== true) {
  escribirJson(opciones.json, {
    video: ruta,
    fps,
    mascara: franjas,
    umbral,
    primero,
    pasa,
    hueco_gancho: peor,
    huecos_largos: largos,
    serie: d.map(([a, b]) => [Math.round(a * 1e4) / 1e4, Math.round(b * 1e4) / 1e4]),
  });
  console.log(`\nJSON: ${opciones.json}`);
}
console.log(`\n-> ${pasa ? "PASA" : "NO PASA"}`);
process.exitCode = pasa ? 0 : 1;
