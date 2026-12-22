# El kit de piezas vivas

Una BASE para armar reels animados en código con Remotion. No es un catálogo de objetos: no trae un teléfono para cada caso, un
botón para cada marca ni una herramienta lista para cada gesto. Trae lo que hace que cualquier objeto que crees se vea vivo y se
comporte como una cosa real: recetas de movimiento medidas, mecanismos con topes y contactos exactos, una cámara, un fondo y una
escena de estudio en 3D. Los objetos de cada reel se crean de cero, con estas piezas por debajo.

Todo depende solo del frame (`useCurrentFrame()`), así que un mismo frame da siempre el mismo resultado, que es lo que pide
Remotion para renderizar fuera de orden. La matemática pura vive en archivos `.ts`: así se puede medir exactamente lo que se dibuja.

## Qué hay

| Pieza | Para qué sirve |
|---|---|
| `vida.ts` | Recetas de movimiento fino medidas: `aterrizaje`, `reposoVivo`, `deslizar`, `presion`, `toquecito`, `inmersion`, `salida`, `frotarBucle`, `titileo`, `reaccion`, `temblor`, `zoomContinuo`, `derivaCamara`, `rafaga`, más el ruido determinista `deriva` y `parpadeo`. Son funciones puras: `(frame, fps, ...)` devuelve un número. |
| `mecanismo.ts` | Piezas que se mueven como las reales: `corredera` (tope duro y rebote de 4 %), `bisagra` (dos mitades con un solo pivote), `colocarDesde` (una herramienta se coloca DESDE la pieza sobre la que actúa), `estadoEn` e `historia` (estados que persisten), `pulsador` (un botón y quien lo pulsa, resueltos juntos). |
| `marca.ts`, `MarcaKit.tsx` | La paleta (`Paleta`) y cómo la leen las piezas: `useMarca()` y `<MarcaKit>`. |
| `2d/` | Cámara de lienzo, fondo vivo, gestos, contactos, reacción de superficies, teléfono neutro, botón, deslizador y ventana de chat. Se importa todo desde `./kit/2d`. |
| `3d/` | Cámara orbital, estudio (luces, telón, piso, polvo, sombras de contacto) y efectos. Ver `3d/README.md`. |

## Las reglas

1. **Nada queda quieto más de 0,3 s** salvo que el guion pida una pausa. Entre pasos todo deriva un poco: el cursor flota, la
   cámara avanza despacio, el fondo se mueve. Las recetas de `vida.ts` ya lo hacen.
2. **La causa toca su efecto.** Nada cambia de estado salvo que algo lo toque en ese frame. `primerToque` da el frame exacto en
   que un contacto empieza dentro de un rectángulo: úsalo para disparar el cambio en vez de escribir el frame a mano.
3. **Los contactos no dejan huecos ni se atraviesan.** La herramienta se mide por la distancia de su punto de acción al objetivo,
   y los topes son duros: nunca pasa de largo.
4. **La causa física de un clic o un toque es un cursor o un toque sobre una pantalla.** Nunca se dibujan manos ni dedos.
5. **Los objetos de cada reel se crean de cero** con estas piezas. El kit no guarda objetos terminados.
6. Los colores salen de la paleta (`useMarca()`), nunca sueltos en el código de la pieza.

## La paleta

La paleta sale de `src/plantilla/marca.ts`, el mismo archivo donde se cargan los colores de la marca. Así hay una sola fuente: si
cambia el acento, cambian los videos normales y los animados.

```tsx
const m = useMarca();            // dentro de un componente
m.ground; m.surface; m.ink; m.accent; m.accentDeep;
rgba(m.accentDeep, 0.3);         // un velo o un resplandor desde un color de la paleta

<MarcaKit marca={{...PALETA_BASE, accent: "#E8543F"}}>   // una pieza con otro acento
  <MiEscena />
</MarcaKit>
```

`useMarca()` también funciona dentro de `<ThreeCanvas>`. Un color pasado como propiedad de una pieza (por ejemplo `<Boton color>`)
gana siempre sobre la paleta. Los ayudantes sin React reciben la paleta por parámetro: `paleta()`.

## Cómo se maneja un cursor

Un gesto es un guion corto de pasos con segundos de señal y puntos de destino (`entra`, `apoya`, `levanta`, `mueve`, `toca`,
`presiona`, `frota`, `sale`). `useGesto(pasos, perfil)` devuelve el estado del cursor y el contacto (`toque`, `toqueEn`), que se
le pasa a lo que reacciona. El cursor lo dibujas tú: puede ser un círculo, una flecha o lo que pida el reel.

## Ejemplo mínimo

Un teléfono con un botón que un cursor toca. Se guarda como un archivo dentro de `src/` (por ejemplo `src/EjemploToque.tsx`) y se
registra con `<Composition>` en `src/Raiz.tsx`.

```tsx
import React from "react";
import {Boton, Camara2D, centro, enPantalla, Fondo, PERFIL_TOQUE, Telefono, useGesto, useMarca} from "./kit/2d";
import type {Marco, Paso, Rect} from "./kit/2d";

const POSE: Marco = {x: 0, y: 0, rot: 0, k: 1}; // el teléfono, centrado en el mundo
const BOTON: Rect = {x: 60, y: 700, w: 380, h: 110}; // en coordenadas de la pantalla del teléfono

export const EjemploToque: React.FC = () => {
  const m = useMarca();
  const objetivo = enPantalla(POSE, centro(BOTON)); // adónde apuntar: se calcula DESDE el botón
  const guion: Paso[] = [
    {en: "entra", s: 0.3, a: objetivo, desde: {x: 500, y: 900}},
    {en: "toca", s: 1.2}, // el contacto cae exactamente en 1,2 s
    {en: "sale", s: 2, hacia: {x: 1, y: 1}},
  ];
  const cursor = useGesto(guion, PERFIL_TOQUE);
  const {p, alto, visible} = cursor.estado;
  return (
    <Camara2D vuelos={[{s: 0, dur: 1, a: {x: 0, y: 0, z: 1, r: 0}}]} fondo={<Fondo />}>
      <Telefono pose={POSE}>
        <Boton rect={BOTON} toque={cursor.toque}>Empezar</Boton>
      </Telefono>
      {visible ? <div style={{position: "absolute", left: p.x - 18, top: p.y - 18, width: 36, height: 36, borderRadius: 18, background: m.accent, transform: `scale(${1 + alto / 120})`}} /> : null}
    </Camara2D>
  );
};
```

`PERFIL_TOQUE` y `PERFIL_PUNTA` son dos perfiles de constantes medidas para el cursor: el primero para un toque ancho y el segundo
para una punta fina (altura de vuelo, deriva, tiempos del toque y de la salida).

## Mecanismos en una línea

```ts
import {corredera, estadoEn, pulsador, traqueteo} from "./kit/mecanismo";

corredera(frame, {recorrido: 0.6, golpes: [...traqueteo(14, 6), {f: 300, dur: 22}]}); // pos, s, impacto, enTope
estadoEn(frame, [[336, "trabado"]], "libre").estado;                                   // estados con historia
pulsador(frame, {llega: 40, toca: 60, suelta: 90, sale: 110}, {recorrido: 0.2});         // la tapa y quien pulsa
```

`golpes` recibe el frame de CONTACTO de cada golpe: un número, o `{f, dur?, hacia?}`. Un `dur` de 3 es el golpe seco medido; uno
más largo es un deslizamiento lento que igual termina en tope duro.

## Verificar

```
npm run typecheck        # tsc --noEmit
npm run studio           # ver la composición en el navegador
```

Para renderizar: `node scripts/render.mjs render src/index.ts <Id> out/<id>.mp4`. Si la entrada dibuja 3D, el script agrega solo
la opción `--gl=angle` (ver `3d/README.md`).
