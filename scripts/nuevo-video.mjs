/**
 * Arranca un video nuevo: copia la plantilla de composición a src/<slug>/, le arma su entrada
 * de Remotion y crea las carpetas donde van sus archivos y sus renders.
 *
 * Por qué un script y no copiar a mano: la copia tiene que quedar sin ninguna referencia a la
 * plantilla. Si queda una, el render no falla — renderiza el contenido de la plantilla, y eso
 * se descubre tarde.
 */
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const BASE = "plantilla";
/** La base de los videos 100 % animados en código (voz de IA + escenas de Remotion). */
export const BASE_ANIMADA = "plantilla-animada";
const RESERVADOS = new Set(["entries", "sfx", "logos", "kit"]);

const AYUDA = `
nuevo-video.mjs — arranca un video nuevo a partir de la plantilla

  npm run nuevo <slug>
  npm run nuevo-animado <slug>        (un video 100 % animado, con voz de IA)
  node scripts/nuevo-video.mjs <slug> [--animado] [--fecha AAAA-MM-DD] [--raiz <carpeta>]

<slug>: el nombre corto del video, en minúsculas, números y guiones (por ejemplo "mi-video").

Crea:
  src/<slug>/                         la composición (se edita datos.ts)
  src/entries/<slug>.tsx              la entrada, con los ids <Slug> y <Slug>Portada
  public/<slug>/                      los archivos del video (video.mp4 o voz.wav, musica.m4a…)
  videos/<fecha>-<slug>/versiones/    los renders

  --animado arranca desde la base de videos animados (src/plantilla-animada/) en vez de la de videos grabados
  --fecha   la fecha de la carpeta de entrega (por defecto, hoy)
  --raiz    la carpeta del proyecto (por defecto, la de este script; sirve para las pruebas)

Si el slug ya existe no toca nada: elegí otro nombre o seguí trabajando en el que hay.
`;

/** "mi-video-2" → "MiVideo2". Es el id de la composición. */
export const aPascal = (slug) =>
  slug
    .split("-")
    .filter(Boolean)
    .map((p) => p[0].toUpperCase() + p.slice(1))
    .join("");

/** Devuelve null si el slug sirve, o el motivo por el que no. */
export function validarSlug(slug) {
  if (typeof slug !== "string" || slug === "") return "Falta el slug: el nombre corto del video, como \"mi-video\".";
  if (!/^[a-z0-9-]+$/.test(slug)) {
    return `El slug "${slug}" no sirve: solo minúsculas sin tilde, números y guiones (por ejemplo "mi-video").`;
  }
  if (slug.startsWith("-") || slug.endsWith("-") || slug.includes("--")) {
    return `El slug "${slug}" no sirve: los guiones van entre palabras, de a uno (por ejemplo "mi-video").`;
  }
  if (slug.includes(BASE)) return `El slug no puede contener "${BASE}": es el nombre de la base que se copia.`;
  if (RESERVADOS.has(slug)) return `El slug "${slug}" está reservado por el proyecto. Elegí otro.`;
  return null;
}

/** La fecha local de hoy como AAAA-MM-DD (no la de UTC: a la noche serían mañana). */
export function fechaDeHoy(d = new Date()) {
  const dos = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())}`;
}

function archivos(carpeta) {
  return readdirSync(carpeta).flatMap((nombre) => {
    const ruta = join(carpeta, nombre);
    return statSync(ruta).isDirectory() ? archivos(ruta) : [ruta];
  });
}

/**
 * Hace el trabajo. Lanza un Error con un mensaje en español si algo no se puede: en ese caso
 * no escribió nada, porque todo se valida antes de copiar.
 */
export function nuevoVideo({ raiz, slug, fecha = fechaDeHoy(), base: nombreBase = BASE }) {
  const animado = nombreBase === BASE_ANIMADA;
  const problema = validarSlug(slug);
  if (problema) throw new Error(problema);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha)) throw new Error(`La fecha "${fecha}" no es AAAA-MM-DD.`);

  const src = join(raiz, "src");
  const base = join(src, nombreBase);
  const entradaBase = join(src, "entries", `${nombreBase}.tsx`);
  const destino = join(src, slug);
  const entrada = join(src, "entries", `${slug}.tsx`);

  if (!existsSync(base)) throw new Error(`No encuentro la plantilla en src/${nombreBase}/.`);
  if (!existsSync(entradaBase)) throw new Error(`No encuentro la entrada de la plantilla en src/entries/${nombreBase}.tsx.`);
  if (existsSync(destino)) throw new Error(`El video "${slug}" ya existe en src/${slug}/. Elegí otro slug o seguí en ese.`);
  if (existsSync(entrada)) throw new Error(`La entrada src/entries/${slug}.tsx ya existe. Elegí otro slug.`);

  const id = aPascal(slug);
  const idBase = aPascal(nombreBase);
  const idPortada = `${id}Portada`;

  // Todo lo que se va a escribir se prepara antes de tocar el disco.
  const datosBase = readFileSync(join(base, "datos.ts"), "utf8");
  const lineaDir = new RegExp(`export const DIR = "${nombreBase}";`);
  if (!lineaDir.test(datosBase)) {
    throw new Error(`src/${nombreBase}/datos.ts no tiene la línea export const DIR = "${nombreBase}"; y no sé dónde poner el slug.`);
  }
  const datos = datosBase.replace(lineaDir, `export const DIR = "${slug}";`);

  const textoEntrada = readFileSync(entradaBase, "utf8")
    .replaceAll(`../${nombreBase}/`, `../${slug}/`)
    .replaceAll(`id="${idBase}Portada"`, `id="${idPortada}"`)
    .replaceAll(`id="${idBase}"`, `id="${id}"`);
  // Solo la referencia a SU base cuenta: la animada importa la marca de ../plantilla/ a propósito.
  const menciona = new RegExp(nombreBase, "i");
  if (menciona.test(textoEntrada)) {
    throw new Error(`src/entries/${nombreBase}.tsx tiene una referencia a la plantilla que no sé reemplazar.`);
  }

  cpSync(base, destino, { recursive: true });
  writeFileSync(join(destino, "datos.ts"), datos, "utf8");
  writeFileSync(entrada, textoEntrada, "utf8");

  const carpetaPublic = `public/${slug}`;
  const carpetaVideos = `videos/${fecha}-${slug}`;
  mkdirSync(join(raiz, carpetaPublic), { recursive: true });
  mkdirSync(join(raiz, carpetaVideos, "versiones"), { recursive: true });

  const quedan = archivos(destino).filter((ruta) => menciona.test(readFileSync(ruta, "utf8")));
  return {
    slug,
    animado,
    id,
    idPortada,
    carpetaSrc: `src/${slug}`,
    entrada: `src/entries/${slug}.tsx`,
    carpetaPublic,
    carpetaVideos,
    quedan: quedan.map((r) => r.slice(raiz.length + 1).split("\\").join("/")),
  };
}

function pasosAnimado(r) {
  const s = ".claude/skills/editar-reel-animado/scripts";
  const filas = [
    [`${r.carpetaSrc}/`, "la composición: se edita datos.ts y se crean las escenas"],
    [r.entrada, `la entrada, con el id ${r.id}`],
    [`${r.carpetaPublic}/`, "acá van guion.txt, voz.wav y (si querés) musica.m4a"],
    [`${r.carpetaVideos}/versiones/`, "acá van los renders"],
  ];
  const ancho = Math.max(...filas.map(([ruta]) => ruta.length)) + 3;
  return `
Listo: el video animado "${r.slug}" tiene su lugar.

${filas.map(([ruta, que]) => `  ${ruta.padEnd(ancho)}${que}`).join("\n")}

Qué sigue (el método completo está en la skill editar-reel-animado):
  1. Guion:     ${r.carpetaPublic}/guion.txt, solo el texto que se dice, una frase por línea
  2. Voz:       elegir la voz de oído (${s}/voz/muestras-voz.mjs), después tts-gemini.mjs
                → apretar-voz.mjs → ${r.carpetaPublic}/voz.wav
  3. Palabras:  tiempos-de-voz.mjs → ${r.carpetaSrc}/palabras.json
  4. Datos:     ${r.carpetaSrc}/datos.ts (VOZ_SEGUNDOS, ESCENAS, CLAVES, CTA)
  5. Escenas:   crear los objetos de este video de cero en ${r.carpetaSrc}/escenas/
  6. Control:   eventos.mjs, quieto.mjs, diseno.mjs, fondo-vivo.mjs sobre el render (en ${s}/)
  7. Render:    node scripts/render.mjs render ${r.entrada} ${r.id} ${r.carpetaVideos}/versiones/v1-primera.mp4
  8. Portada:   node scripts/render.mjs still ${r.entrada} ${r.id} ${r.carpetaVideos}/portada.png --frame=<cuadro>

Para verlo mientras se arma: npx remotion studio ${r.entrada}
`;
}

function pasos(r) {
  if (r.animado) return pasosAnimado(r);
  const s = ".claude/skills/editar-video/scripts";
  const filas = [
    [`${r.carpetaSrc}/`, "la composición: se edita datos.ts"],
    [r.entrada, `la entrada, con los ids ${r.id} y ${r.idPortada}`],
    [`${r.carpetaPublic}/`, "acá van video.mp4, voz.wav, musica.m4a, portada.png y las capturas"],
    [`${r.carpetaVideos}/versiones/`, "acá van los renders"],
  ];
  const ancho = Math.max(...filas.map(([ruta]) => ruta.length)) + 3;
  return `
Listo: el video "${r.slug}" tiene su lugar.

${filas.map(([ruta, que]) => `  ${ruta.padEnd(ancho)}${que}`).join("\n")}

Qué sigue (el detalle de cada paso está en las fases de la skill editar-video; las
herramientas están en ${s}/):
  1. Corte:     montar.mjs (si la grabación es cruda) → cortar.mjs → apretar.mjs (salvo que
                "Silencios" pida respiraciones naturales)
                → acelerar.mjs solo si la persona lo pidió. Todo a ${r.carpetaPublic}/video.mp4
  2. Palabras:  transcribir.mjs + palabras.mjs sobre ese video final → ${r.carpetaSrc}/palabras.json
                cortes.mjs → la línea CORTES para datos.ts
  3. Encuadre:  cara.mjs ${r.carpetaPublic}/video.mp4 ${r.carpetaSrc}/encuadre.json (y mirar guia.png)
  4. Datos:     llenar ${r.carpetaSrc}/datos.ts (VIDEO_CUADROS, BLOQUES, CORTES, ENCUADRE, TITULAR, CTA…)
  5. Revisar:   previa.mjs ${r.entrada} ${r.id} <scratch>/previa "0,…" --escala 0.35 --hoja 5
  6. Sonido:    voz.mjs, actividad.mjs, efectos (npm run efectos) y música (musica.mjs, tramo.mjs)
  7. Render:    node scripts/render.mjs render ${r.entrada} ${r.id} ${r.carpetaVideos}/versiones/v1-primera.mp4
                → mezcla.mjs → nivelar.mjs … video-final.mp4 -14 --copiar-video
  8. Portada:   node scripts/render.mjs still ${r.entrada} ${r.idPortada} ${r.carpetaVideos}/portada.png

Para verlo mientras se arma: npx remotion studio ${r.entrada}
`;
}

// ---------------------------------------------------------------- línea de comandos

const esPrincipal = Boolean(process.argv[1]) && import.meta.url === pathToFileURL(resolve(process.argv[1])).href;

if (esPrincipal) {
  const args = process.argv.slice(2);
  if (args.includes("--ayuda") || args.includes("-h") || args.includes("--help")) {
    console.log(AYUDA.trim());
    process.exit(0);
  }
  const libres = [];
  const opciones = {};
  for (let i = 0; i < args.length; i++) {
    if (args[i] === "--animado") opciones.animado = true;
    else if (args[i].startsWith("--")) opciones[args[i].slice(2)] = args[++i];
    else libres.push(args[i]);
  }
  const raiz = opciones.raiz ? resolve(opciones.raiz) : fileURLToPath(new URL("..", import.meta.url));
  try {
    const r = nuevoVideo({ raiz: raiz.replace(/[\\/]$/, ""), slug: libres[0], fecha: opciones.fecha ?? fechaDeHoy(), base: opciones.animado ? BASE_ANIMADA : BASE });
    console.log(pasos(r).trimEnd());
    if (r.quedan.length) {
      console.log(`\naviso  Estos archivos todavía mencionan la plantilla y hay que revisarlos: ${r.quedan.join(", ")}`);
    }
  } catch (e) {
    console.error(e.message);
    process.exit(1);
  }
}
