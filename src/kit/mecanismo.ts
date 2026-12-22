// Los mecanismos del kit: funciones puras, dependientes solo del frame, que hacen que las piezas se muevan como se mueven
// las piezas reales (la meta es que se vea cómo funcionan las cosas de verdad). Las reglas de realismo físico van
// numeradas R1-R14 en los comentarios. Nada de aquí conoce React ni three: entran números y salen números.
import {clamp01, lerp, llegadaEase, salidaEase} from "./vida";

export type V3 = [number, number, number];

// ---------------------------------------------------------------------------------------------------------------
// CORREDERA: una pieza restringida a [0, recorrido] (un remache en su ranura). R1 los límites viven en la geometría,
// R2 cada golpe va de tope a tope con el perfil medido, R3 tope duro y un pequeño rebote, nunca atraviesa el tope.
// Perfil medido en 16 transiciones (fracción del recorrido por frame a 60 fps, frame de contacto = c):
//   c−3 0.00 · c−2 0.20 · c−1 0.80 · c 1.00 · c+1 1.00 · luego un rebote de 4 % contra el tope (reposa en 0.96) hasta el siguiente.
export const PERFIL_TOPE = [0, 0.2, 0.8, 1, 1] as const;
export const REBOTE = 0.04;

/** Un golpe: `f` = frame de CONTACTO con el tope; `hacia` 1 = tope lejano (pos = recorrido), 0 = tope cercano (pos = 0);
 *  `dur` = frames de recorrido a 60 fps (3 = el golpe seco medido; más largo = un deslizamiento lento que igual termina en tope duro). */
export type Golpe = {f: number; hacia: 0 | 1; dur?: number};
/** Forma de entrada: un frame de contacto, o {f, dur?, hacia?} (sin `hacia` alterna igual que los números simples). */
export type GolpeEntrada = number | {f: number; hacia?: 0 | 1; dur?: number};
export type CorrederaCfg = {
  recorrido: number; // recorrido de la ranura en unidades de mundo (largo de la ranura menos el diámetro del vástago)
  golpes: GolpeEntrada[]; // alterna los topes salvo que se dé `hacia`, empezando por el opuesto a `inicio`
  inicio?: 0 | 1; // en qué tope reposa antes del primer golpe
  fps?: number;
  trabadoDesde?: number; // R7: desde este frame la pieza queda trabada donde está; los golpes posteriores se ignoran
};
export type EstadoCorredera = {
  pos: number; // unidades de mundo a lo largo de la ranura, siempre dentro de [0, recorrido]
  s: number; // lo mismo, de 0 a 1
  indice: number; // golpe actual (−1 antes del primero)
  hacia: 0 | 1; // tope hacia el que va o en el que reposa
  enTope: boolean; // apoyada contra un tope (frames de contacto)
  impacto: number; // vale 1 en el frame de contacto y decae (para destellos, sonido, polvo)
};

/** Golpes normalizados: alternan los topes para los frames simples, se ordenan y se descartan los posteriores a `trabadoDesde`. */
export const golpesDe = (cfg: Pick<CorrederaCfg, "golpes" | "inicio" | "trabadoDesde">): Golpe[] => {
  let lado: 0 | 1 = cfg.inicio ?? 0;
  const lista = [...cfg.golpes]
    .map((g): {f: number; hacia?: 0 | 1; dur?: number} => (typeof g === "number" ? {f: g} : g))
    .sort((a, b) => a.f - b.f)
    .map((g): Golpe => {
      const hacia = g.hacia ?? ((1 - lado) as 0 | 1);
      lado = hacia;
      return {f: g.f, hacia, dur: g.dur};
    });
  // una pieza trabada no puede iniciar un nuevo recorrido: solo sobreviven los golpes cuyo recorrido empezó antes del bloqueo
  return cfg.trabadoDesde === undefined ? lista : lista.filter((g) => g.f - (g.dur ?? 3) < cfg.trabadoDesde!);
};

/** Traqueteo medido: n contactos desde f0, uno cada `cada` frames (lo medido: 7-8 a 60 fps), con ±1 frame de variación determinista. */
export const traqueteo = (f0: number, n: number, cada = 7.5, seed = 0): number[] =>
  Array.from({length: n}, (_, i) => Math.round(f0 + i * cada + (i > 0 ? Math.sin(i * 12.9898 + seed * 78.233) * 0.6 : 0)));

// fracción de una transición en el desfase de k frames respecto al contacto (frames a 60 fps), para un recorrido de `dur` frames
const fraccion = (k: number, dur: number) => {
  if (k >= 2) return 1 - REBOTE;
  if (k >= 0) return 1;
  if (dur <= 3) return k < -3 ? 0 : PERFIL_TOPE[Math.round(k) + 3] ?? 0;
  return clamp01((k + dur) / dur); // deslizamiento lento: constante y luego el mismo tope duro (nunca un freno suave: R3)
};

// posición (0..1) durante un recorrido: desde `desde` hasta el tope `g.hacia`; tras el contacto rebota 4 % del recorrido
// COMPLETO hacia adentro y reposa ahí hasta el siguiente golpe
const posDe = (desde: number, g: Golpe, k: number) => {
  if (k >= 2) return g.hacia === 1 ? 1 - REBOTE : REBOTE;
  return lerp(desde, g.hacia, fraccion(k, g.dur ?? 3));
};

export const corredera = (frame: number, cfg: CorrederaCfg): EstadoCorredera => {
  const a60 = 60 / (cfg.fps ?? 60);
  const golpes = golpesDe(cfg);
  const inicio = cfg.inicio ?? 0;
  let actual = -1;
  let desde: number = inicio; // dónde está la pieza cuando empieza el recorrido actual
  // recorre los golpes en orden: cada recorrido parte de donde el anterior dejó la pieza (continuo, R3)
  for (let i = 0; i < golpes.length; i++) {
    const inicioViaje = golpes[i].f - (golpes[i].dur ?? 3) / a60;
    if (frame < inicioViaje) break;
    if (actual >= 0) desde = posDe(desde, golpes[actual], (inicioViaje - golpes[actual].f) * a60);
    actual = i;
  }
  if (actual < 0) return {pos: inicio * cfg.recorrido, s: inicio, indice: -1, hacia: inicio, enTope: true, impacto: 0};
  const g = golpes[actual];
  const k = (frame - g.f) * a60;
  const s = Math.min(1, Math.max(0, posDe(desde, g, k))); // R1: nunca fuera de la ranura
  return {pos: s * cfg.recorrido, s, indice: actual, hacia: g.hacia, enTope: k >= 0 && k < 2, impacto: k < 0 ? 0 : Math.exp(-k / 5)};
};

// ---------------------------------------------------------------------------------------------------------------
// BISAGRA: dos mitades rígidas con UN solo pivote (R11). Entrada: apriete 0→1. Salida: la rotación de cada mitad en torno
// al pivote (+angulo / −angulo) y cuánto se separan las puntas y los extremos de los mangos (la palanca: mango / mordaza).
// Con algo entre las mordazas, el ángulo se detiene justo en el contacto (sin hueco ni interpenetración) y el resto del apriete es presión.
export type BisagraCfg = {
  abierto: number; // semiángulo (rad) con los mangos relajados
  cerrado?: number; // semiángulo con los mangos del todo apretados y nada entre las mordazas (0 = mordazas cerradas)
  contacto?: number; // semiángulo al que las mordazas tocan la pieza (anguloContacto)
  mordaza: number; // del pivote a la punta de la mordaza
  mango: number; // del pivote al extremo del mango
  desvioMango?: number; // desvío fijo de los mangos respecto de la línea de las mordazas (rad): en una pinza real los mangos nunca se tocan
};
export const bisagra = (apriete: number, c: BisagraCfg) => {
  const cerrado = c.cerrado ?? 0;
  const libre = lerp(c.abierto, cerrado, clamp01(apriete));
  const angulo = c.contacto === undefined ? libre : Math.max(c.contacto, libre);
  const presion = c.contacto === undefined ? 0 : clamp01((c.contacto - libre) / Math.max(1e-6, c.contacto - cerrado));
  const mango = angulo + (c.desvioMango ?? 0);
  return {
    angulo, // rotación de la mitad A (+) y de la B (−) en torno al pivote compartido
    toca: c.contacto !== undefined && libre <= c.contacto + 1e-9,
    presion, // 0 en el primer contacto → 1 con el apriete total (la causa que cambia el estado de la pieza, R12)
    separacionPuntas: 2 * c.mordaza * Math.sin(angulo),
    separacionMangos: 2 * c.mango * Math.sin(mango),
    palanca: c.mango / c.mordaza,
  };
};
/** Semiángulo al que unas mordazas rectas tocan una pieza redonda de radio `radio`, agarrada a `agarre` del pivote. */
export const anguloContacto = (radio: number, agarre: number) => Math.atan2(radio, agarre);
/** El valor de apriete que lleva las mordazas exactamente al contacto (para sincronizar una señal con él). */
export const aprieteDeContacto = (c: BisagraCfg) => (c.abierto - (c.contacto ?? 0)) / Math.max(1e-6, c.abierto - (c.cerrado ?? 0));

// ---------------------------------------------------------------------------------------------------------------
// COLOCAR DESDE: R10, una herramienta se coloca DESDE la pieza sobre la que actúa, nunca desde una pose fija. Se da el objetivo
// en el mundo, el punto de acción de la herramienta en su marco local y los ejes de la herramienta; devuelve el origen de la
// herramienta. Si el objetivo se mueve, la herramienta lo sigue en el mismo frame.
const suma = (a: V3, b: V3, k = 1): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const cruz = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (v: V3): V3 => {
  const n = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / n, v[1] / n, v[2] / n];
};
export const vec = {suma, cruz, unit, dist: (a: V3, b: V3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])};

export type Base = [V3, V3, V3]; // los ejes x, y, z de la herramienta en el mundo (ortonormales)
/** Local → mundo para una herramienta con origen en `origen` y ejes `base`. */
export const aMundo = (origen: V3, base: Base, p: V3): V3 => suma(suma(suma(origen, base[0], p[0]), base[1], p[1]), base[2], p[2]);
/** Origen de la herramienta para que su punto local `puntaLocal` caiga sobre `objetivo` (más un desvío opcional en el mundo, p. ej. la aproximación). */
export const colocarDesde = (objetivo: V3, puntaLocal: V3, base: Base, desvio: V3 = [0, 0, 0]): V3 => {
  const enMundo = aMundo([0, 0, 0], base, puntaLocal);
  return suma(suma(objetivo, enMundo, -1), desvio);
};
/** Ejes para una herramienta cuyo y local apunta hacia `haciaY` y cuya normal de plano (z local) queda lo más cerca posible de `normal`. */
export const baseDesde = (haciaY: V3, normal: V3 = [0, 1, 0]): Base => {
  const y = unit(haciaY);
  const x = unit(cruz(y, normal));
  const z = cruz(x, y);
  return [x, y, z];
};

// ---------------------------------------------------------------------------------------------------------------
// ESTADO: R7, los estados persisten entre planos y obedecen el historial (abierto al tirar, cerrado al empujar, trabado al
// apretar). R12: un cambio ocurre en el frame en que algo toca la pieza; ese frame de contacto se pasa como evento.
export type EstadoMecanismo = "abierto" | "cerrado" | "trabado" | "libre";
export type Evento<S extends string = EstadoMecanismo> = [frame: number, estado: S];

/** El estado en un frame, el anterior, y una mezcla 0→1 durante `transicion` frames desde el cambio. */
export const estadoEn = <S extends string>(frame: number, eventos: Evento<S>[], inicial: S, transicion = 4) => {
  const orden = [...eventos].sort((a, b) => a[0] - b[0]);
  let estado = inicial;
  let previo = inicial;
  let desde = -Infinity;
  for (const [f, s] of orden) {
    if (f > frame) break;
    previo = estado;
    estado = s;
    desde = f;
  }
  return {estado, previo, desde, t: frame - desde, cambio: clamp01((frame - desde) / Math.max(1, transicion))};
};
/** Regla de historial: mientras está "trabado", los eventos de abrir o cerrar son imposibles hasta que algo lo libera ("libre"). */
export const historia = (eventos: Evento[], inicial: EstadoMecanismo = "libre"): Evento[] => {
  let trabado = inicial === "trabado";
  return [...eventos]
    .sort((a, b) => a[0] - b[0])
    .filter(([, s]) => {
      if (s === "trabado") return (trabado = true);
      if (s === "libre") return !(trabado = false);
      return !trabado;
    });
};

// ---------------------------------------------------------------------------------------------------------------
// PULSADOR: un botón de presión y el contacto que lo pulsa (un cursor o un toque). La tapa solo se mueve mientras se la toca (R12),
// viaja hasta su tope con tope duro y el rebote de 4 % (R2-R3), y su resorte la devuelve al tope superior, que también es un tope.
// Quien pulsa nunca atraviesa la tapa (R4): ambos salen de una sola función.
export type CuePulsador = {llega: number; toca: number; suelta: number; sale: number; dur?: number};
export type PulsadorCfg = {recorrido: number; alto?: number; fps?: number};
export const pulsador = (frame: number, cue: CuePulsador, c: PulsadorCfg) => {
  const a60 = 60 / (c.fps ?? 60);
  const alto = c.alto ?? 1.2;
  const T = c.recorrido;
  const dur = (cue.dur ?? 6) / a60;
  const tope = cue.toca + dur; // el frame en que la tapa llega a su tope: aquí se cierra el interruptor (el "clic")
  // 1) dónde QUIERE estar quien pulsa: separación sobre el tope superior de la tapa en reposo (negativo = empujando hacia adentro)
  let plan: number;
  if (frame < cue.llega) plan = alto;
  else if (frame < cue.toca) plan = alto * (1 - llegadaEase((frame - cue.llega) / (cue.toca - cue.llega)));
  else if (frame < tope) plan = -T * salidaEase(clamp01((frame - cue.toca) / dur)); // acelera hacia el tope
  else if (frame < tope + 2 / a60) plan = -T * 1.15; // quiere avanzar más: el tope lo detiene (tope duro)
  else if (frame < cue.suelta) plan = -T * (1 - REBOTE); // el rebote de 4 %: quien pulsa cede un poco
  else plan = lerp(-T * (1 - REBOTE), alto, llegadaEase(clamp01((frame - cue.suelta) / (cue.sale - cue.suelta))));
  // 2) dónde estaría la tapa sin nada que la toque: en reposo, o volviendo por el resorte tras soltar: 4 frames hacia arriba,
  //    luego golpea su tope superior (una caída de 4 %) y reposa
  const t = (frame - cue.suelta) * a60;
  const resorte = frame < cue.suelta ? 0 : t < 4 ? T * (1 - REBOTE) * (1 - llegadaEase(t / 4)) : t < 10 ? T * REBOTE * Math.sin((Math.PI * (t - 4)) / 6) : 0;
  // 3) contacto: la tapa baja tanto como el más profundo de los dos, sin pasar su tope; quien pulsa nunca la atraviesa
  const empuje = -plan;
  const hundido = Math.min(T, Math.max(0, resorte, empuje));
  const toca = empuje >= resorte && empuje >= 0;
  const dedo = toca ? -hundido : plan;
  return {hundido, dedo, toca, enTope: hundido >= T * (1 - REBOTE) - 1e-9, click: tope, soltado: cue.suelta};
};
