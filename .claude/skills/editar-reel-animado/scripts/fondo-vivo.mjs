/**
 * fondo-vivo.mjs — ¿el fondo es plano y quieto? Mide el FONDO de un reel (los píxeles lisos, fuera de
 * la banda de subtítulos) en tres números, un cuadro cada 0,5 s.
 *
 * Por qué existe: un fondo de un solo color, sin degradé ni movimiento, hace que el reel se vea
 * hecho a la carrera aunque lo que está encima sea bueno. Los umbrales salen de medir reels de
 * referencia con fondo vivo contra reels de fondo plano.
 *
 * 1. luz: desvío de luminancia del fondo a escala grande (bloques de 20 px, de 0 a 255): degradé,
 *    viñeta, halo, manchas. Un color plano da cerca de 0.
 * 2. textura: desvío de luminancia dentro de cada bloque liso (grano, trama, grilla).
 * 3. vida: cuánto cambia el fondo en 1 s (diferencia media de la luminancia suavizada, en los
 *    píxeles que son fondo en los dos cuadros) y el % de segundos en que cambia 0,3 o más.
 * Los segundos con un cambio de escena (vida de 10 o más) no cuentan para la vida.
 *
 * Puerta: luz >= 5 en >= 80 % de los segundos y vida >= 0,3 en >= 70 % de los segundos.
 * Un reel de referencia con fondo vivo da luz mediana 7,9 (93 % de los segundos >= 5) y vida 0,45
 * (80 %); los de fondo plano, luz de 2,5 a 3,4 (0 a 12 %).
 */
import { ayuda, leerArgumentos, escribirJson } from "../../editar-video/scripts/_comun.mjs";
import { info, leer, c, falla, media, mediana } from "./_cuadros.mjs";
import { grisFlotante, desenfocar, mascaraFondo, luzYTextura } from "./_fondo.mjs";

const W = 1080;
const H = 1920;
const LUZ_MIN = 5.0;
const LUZ_PCT = 80.0;
const VIDA_MIN = 0.3;
const VIDA_PCT = 70.0;

const AYUDA = `
fondo-vivo.mjs — ¿el fondo es plano y quieto? Luz, textura y vida del fondo, un cuadro cada 0,5 s

  node .claude/skills/editar-reel-animado/scripts/fondo-vivo.mjs <salida.json> nombre=video.mp4:y0:y1 [...] [--puerta]

Recibe: la ruta del JSON de salida y uno o más videos como nombre=ruta:y0:y1, donde y0:y1 es la banda de
        subtítulos en el lienzo de 1080x1920 (se tapa; usá 0:0 si no hay).
Devuelve: por cada video, cuánto del cuadro es fondo, la luz mediana (y en qué % de los segundos llega a 5),
          la textura y la vida mediana (y en qué % de los segundos llega a 0,3), con su veredicto.

Con --puerta, el código de salida es 1 si algún video no pasa (0 = pasan todos, 2 = error de uso):
  luz >= 5 en al menos el 80 % de los segundos  y  vida >= 0,3 en al menos el 70 % de los segundos.
Sin --puerta el código es 0 aunque no pase: el veredicto se lee en pantalla.
`;

ayuda(process.argv, AYUDA);
const { libres, opciones } = leerArgumentos(process.argv.slice(2), { banderas: ["puerta"] });
const [salida, ...pedidos] = libres;
if (!salida || !pedidos.length) {
  falla("falta la salida o algún video. Uso: fondo-vivo.mjs salida.json nombre=video.mp4:y0:y1. Probá con --ayuda.");
}

const redondear = (x, d) => Math.round(x * 10 ** d) / 10 ** d;

async function medir(ruta, y0, y1) {
  const inf = await info(ruta);
  const dur = inf.n / inf.fps;
  // Una fila por cada t = 0, 0,5, 1,0... mientras t + 1 < duración; cada una usa los cuadros t y t + 1 s.
  let filasMax = 0;
  while (filasMax * 0.5 + 1.0 < dur) filasMax += 1;
  const analisis = [];
  const filas = [];
  let j = 0;
  for await (const rgb of leer(ruta, { ancho: W, alto: H, color: true, cadaCuadros: 0.5 * inf.fps, hasta: filasMax + 2 })) {
    const g = grisFlotante(rgb, W, H);
    const fondo = mascaraFondo(g, W, H, y0, y1);
    const necesitaLuz = j < filasMax;
    const luzTex = necesitaLuz ? luzYTextura(g, fondo, W, H) : { luz: NaN, textura: NaN };
    let area = 0;
    for (let i = 0; i < fondo.length; i++) area += fondo[i];
    analisis.push({ fondo, suave: desenfocar(g, W, H, 4), area: (area / fondo.length) * 100, ...luzTex });
    if (j >= 2) {
      const a = analisis[j - 2];
      const b = analisis[j];
      let n = 0;
      let suma = 0;
      for (let i = 0; i < a.fondo.length; i++) {
        if (a.fondo[i] && b.fondo[i]) {
          n += 1;
          suma += Math.abs(a.suave[i] - b.suave[i]);
        }
      }
      filas.push({
        t: redondear((j - 2) * 0.5, 2),
        area_fondo: redondear(a.area, 1),
        luz: a.luz,
        textura: a.textura,
        vida: n > 5000 ? suma / n : NaN,
      });
      analisis[j - 2] = null; // ya no hace falta: libera memoria
    }
    j += 1;
  }
  const buenos = (k) => filas.map((f) => f[k]).filter((v) => !Number.isNaN(v));
  const vivos = filas.filter((f) => !Number.isNaN(f.vida) && f.vida < 10); // sin los cambios de escena
  const luces = buenos("luz");
  const res = {
    segundos: filas.length,
    area_fondo: media(buenos("area_fondo")),
    luz: mediana(luces),
    pct_segundos_con_luz: (100 * luces.filter((v) => v >= LUZ_MIN).length) / Math.max(1, luces.length),
    textura: media(buenos("textura")),
    vida: mediana(vivos.map((f) => f.vida)),
    pct_segundos_vivos: (100 * vivos.filter((f) => f.vida >= VIDA_MIN).length) / Math.max(1, vivos.length),
  };
  return { res, filas };
}

const todo = {};
let fallo = false;
for (const pedido of pedidos) {
  const igual = pedido.indexOf("=");
  const ultimo = pedido.lastIndexOf(":");
  const penultimo = pedido.lastIndexOf(":", ultimo - 1);
  if (igual < 1 || penultimo <= igual) {
    falla(`"${pedido}" está mal escrito: se espera nombre=video.mp4:y0:y1, por ejemplo reel=reel-final.mp4:1150:1500`);
  }
  const nombre = pedido.slice(0, igual);
  const ruta = pedido.slice(igual + 1, penultimo);
  const y0 = Number.parseInt(pedido.slice(penultimo + 1, ultimo), 10);
  const y1 = Number.parseInt(pedido.slice(ultimo + 1), 10);
  if (!Number.isFinite(y0) || !Number.isFinite(y1)) falla(`las franjas de "${pedido}" tienen que ser números: y0:y1`);
  const { res, filas } = await medir(ruta, y0, y1);
  if (!filas.length) falla(`${ruta} dura menos de 1 s: no alcanza para medir el fondo.`);
  todo[nombre] = { resumen: res, filas };
  const pasa = res.pct_segundos_con_luz >= LUZ_PCT && res.pct_segundos_vivos >= VIDA_PCT;
  fallo ||= !pasa;
  console.log(
    `${nombre}: fondo ${c(res.area_fondo, 0)} % del cuadro · luz mediana ${c(res.luz, 1)} (>= ${LUZ_MIN} en ${c(res.pct_segundos_con_luz, 0)} %) · ` +
      `textura ${c(res.textura, 2)} · vida mediana ${c(res.vida, 2)} (>= ${c(VIDA_MIN, 1)} en ${c(res.pct_segundos_vivos, 0)} %) -> ${pasa ? "PASA" : "NO PASA"}`,
  );
}

escribirJson(salida, todo);
console.log(`\nJSON: ${salida}`);
if (opciones.puerta) process.exitCode = fallo ? 1 : 0;
