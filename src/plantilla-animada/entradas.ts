/**
 * La curva de las entradas y el vocabulario de movimiento de los videos animados.
 *
 * Una entrada que se ve de estudio no usa la curva simétrica: arranca rápido, casi toda la distancia
 * en el primer cuadro, pasa de largo un poco y se asienta. La curva simétrica (curva) queda para
 * movimientos de cámara largos. Medida en videos de referencia: ~50 % del recorrido en el primer cuadro
 * a 30 fps, y un rebote de 11 a 19 % que vuelve en 7 a 12 cuadros.
 */
import { Easing, interpolate } from "remotion";

const TOPE = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;

/** Salida exponencial: 0 -> 1 con casi todo el recorrido al principio. `dura` en cuadros. */
export const expSalida = (cuadro: number, f0: number, dura: number) => {
  const t = interpolate(cuadro, [f0, f0 + dura], [0, 1], TOPE);
  return t >= 1 ? 1 : 1 - Math.pow(2, -10 * t);
};

/**
 * Entrada con asentamiento: 0 -> 1 pasando de largo `rebote` (0,12 = 12 %) y volviendo.
 * `cuadro` y `f0` en cuadros del reel; `fps` para que dure lo mismo a 30 o a 60.
 */
export const asienta = (cuadro: number, f0: number, fps: number, rebote = 0.12) => {
  const t = (cuadro - f0) / fps;
  if (t <= 0) return 0;
  const base = expSalida(cuadro, f0, 0.28 * fps);
  // Un vaivén que muere en ~0,35 s, montado sobre la llegada.
  const resorte = rebote * Math.exp(-t * 11) * Math.sin(t * 24);
  return base + resorte * (t < 0.6 ? 1 : 0);
};

/** Opacidad y desenfoque de una entrada: llega con tres cosas a la vez (movimiento, blur, opacidad). */
export const llegada = (cuadro: number, f0: number, fps: number, blurMax = 22) => {
  const t = expSalida(cuadro, f0, 0.3 * fps);
  return { t, opacidad: interpolate(t, [0, 1], [0.35, 1], TOPE) * (cuadro >= f0 ? 1 : 0), blur: blurMax * (1 - t) };
};

/** Una ola lenta que no se repite visiblemente: la vida de lo que está en reposo (sube y baja unos px). */
export const deriva = (segundos: number, semilla = 0, velocidad = 0.25) =>
  0.55 * Math.sin(segundos * velocidad * 6.283 + semilla * 2.1) +
  0.3 * Math.sin(segundos * velocidad * 10.17 + semilla * 3.7) +
  0.15 * Math.sin(segundos * velocidad * 15.26 + semilla * 5.3);

export const curvaLarga = Easing.bezier(0.45, 0, 0.55, 1);
