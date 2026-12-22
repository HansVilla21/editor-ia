# El kit en 3D

Lo que hace falta para montar una escena 3D en un reel con `@remotion/three` y que se vea viva: una cámara orbital con claves,
un estudio listo (luces, telón, piso, polvo, sombras de contacto) y efectos de postproceso que sí funcionan bajo Remotion. Los
objetos de la escena los creas tú, de cero, con mallas de three; el kit no trae objetos terminados.

| Archivo | Qué es |
|---|---|
| `camaraRig.ts` | La cámara pura: entra el frame, sale la pose. Claves de órbita, giro, zoom logarítmico, flotación, cortes ocultos en un barrido de desenfoque. Incluye `proyectar()` y `pxPorUnidad()`. |
| `Camara3D.tsx` | Aplica el rig a la cámara del `ThreeCanvas`. Exporta también `estiloDesenfoque()`. |
| `Estudio.tsx` | `Estudio` (todo junto) y sus partes: `Luces`, `Telon`, `Piso`, `Polvo`, `SombraContacto`. |
| `Efectos3D.tsx` | Profundidad de campo, bloom y SMAA con `postprocessing` usado directamente. |

Los mecanismos (`corredera`, `bisagra`, `pulsador`, `colocarDesde`, `estadoEn`) están en `../mecanismo.ts` y son puros: sirven para
mover mallas 3D. Los colores salen de `useMarca()` (también dentro de `<ThreeCanvas>`).

## Reglas para montar una escena

1. **Animar SOLO desde `useCurrentFrame()`.** Nada de `useFrame` para animar, ni `Math.random`, ni relojes: Remotion renderiza los
   frames fuera de orden y en paralelo. Todo valor sale del frame, y el ruido de `deriva()` es determinista.
2. **La cámara se fija en un `useLayoutEffect`.** `Camara3D` lo hace así para correr antes del efecto pasivo de `@remotion/three`
   que dibuja el cuadro. Por eso `<Camara3D>` va PRIMERO dentro del canvas, y `<Estudio>` después: el telón lee la cámara ya colocada.
3. **El texto en caras 3D va con una textura de canvas, y con `delayRender`.** Se dibuja el texto en un `<canvas>` 2D, se envuelve
   en un `THREE.CanvasTexture` y se usa como `map` de un plano. La fuente tiene que estar cargada antes de dibujar
   (`document.fonts.load`), así que el render espera con `delayRender` y se libera con `continueRender`. NUNCA se usa `<Text>`
   de drei: carga fuentes de forma asíncrona y deja texto sin dibujar en el render.
4. **El render pide `--gl=angle`.** Sin esa opción el 3D sale vacío y el render no falla. `scripts/render.mjs` la agrega solo
   cuando la entrada, o algo que importa, usa `@remotion/three`; si renderizas con otro comando, agrégala tú.
5. **Los efectos se usan con `Efectos3D`, no con `@react-three/postprocessing`.** El envoltorio de React no dibuja nada con el render
   cuadro a cuadro; un compositor que renderiza desde `useFrame(prioridad 1)` sí funciona, porque ese callback solo dibuja.
6. **Sombra donde hay contacto.** Para una superficie vertical o inclinada usa `SombraContacto`, que acepta la normal de la cara.

## Qué hace `Estudio`

`<Estudio />` junta, dentro de la escena (así el bloom lo ve y el canvas no necesita nada detrás):

- `Luces`: luz hemisférica, luz principal, contraluz con el acento de la marca y un `Environment` de `Lightformer` que da reflejos
  amplios sobre metal.
- `Telon`: un fondo que llena la pantalla y sigue a la lente: color de la marca, resplandor de acento y una rejilla tenue que avanza.
- `Piso`: un piso que se funde con el telón (sin línea de horizonte), con sombras de contacto vivas.
- `Polvo`: motas en profundidad que derivan y titilan, con paralaje real.
- `Efectos3D`, por defecto SMAA y bloom.

Propiedades: `centro`, `piso`, `telon`, `polvo` (cantidad o `false`), `luces` (multiplicador) y `efectos` (un objeto de
`Efectos3D` o `false`).

## Qué hace `Efectos3D`

Propiedades: `bloom: {intensidad, umbral}`, `dof: {foco, rango, bokeh}` (foco y rango en unidades del mundo desde la cámara; se fijan
en cada frame, así que se puede cambiar el foco a lo largo del plano) y `smaa` (por defecto activado).

## La cámara: `Rig`

Cada clave tiene `f` (frame), `mira` (punto al que mira), `az` y `el` (grados), `d` (distancia) y, opcionalmente, `fov`, `giro`,
`ease` y `corte`. Entre claves separadas 40 frames o más la cámara avanza linealmente en escala logarítmica más una flotación
(nunca se congela); entre claves más cercanas usa la curva de entrada y salida de `vida.curva`. El desenfoque CSS de la capa 3D
sale de la velocidad de la cámara en pantalla: `DESENFOQUE.nitido` (recomendado, hasta 1,5 px), `DESENFOQUE.marcado` (más marcado,
hasta 5 px) o `DESENFOQUE.ninguno`. Un texto 2D que acompaña a un punto 3D usa `proyectar(frame, punto, rig)`.

## Ejemplo mínimo

Un cubo con un rótulo en una de sus caras, dentro del estudio. Se guarda dentro de `src/` y se registra con `<Composition>`.

```tsx
import React, {useEffect, useState} from "react";
import {continueRender, delayRender, useCurrentFrame, useVideoConfig} from "remotion";
import {ThreeCanvas} from "@remotion/three";
import * as THREE from "three";
import {Camara3D, estiloDesenfoque} from "./kit/3d/Camara3D";
import {DESENFOQUE} from "./kit/3d/camaraRig";
import type {Rig} from "./kit/3d/camaraRig";
import {Estudio} from "./kit/3d/Estudio";
import {useMarca} from "./kit/MarcaKit";
import {SANS} from "./kit/2d/tipos";

const RIG: Rig = {
  claves: [
    {f: 0, mira: [0, 0.6, 0], az: -25, el: 20, d: 6, fov: 30},
    {f: 120, mira: [0, 0.6, 0], az: 25, el: 15, d: 4.5},
  ],
  desenfoque: DESENFOQUE.nitido,
};

const Rotulo: React.FC<{texto: string}> = ({texto}) => {
  const m = useMarca();
  const [textura, setTextura] = useState<THREE.CanvasTexture | null>(null);
  const [espera] = useState(() => delayRender("rótulo 3D")); // el render espera a que haya textura
  useEffect(() => {
    document.fonts.load(`700 120px ${SANS}`).then(() => {
      const cv = document.createElement("canvas");
      cv.width = 1024;
      cv.height = 256;
      const g = cv.getContext("2d")!;
      g.fillStyle = m.ink;
      g.font = `700 120px ${SANS}`;
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.fillText(texto, 512, 128);
      const t = new THREE.CanvasTexture(cv);
      t.colorSpace = THREE.SRGBColorSpace;
      setTextura(t);
      continueRender(espera);
    });
  }, [texto, m, espera]);
  if (!textura) return null;
  return (
    <mesh position={[0, 0, 0.51]}>
      <planeGeometry args={[1.6, 0.4]} />
      <meshBasicMaterial map={textura} transparent toneMapped={false} />
    </mesh>
  );
};

export const Escena3D: React.FC = () => {
  const frame = useCurrentFrame();
  const {width, height} = useVideoConfig();
  return (
    <ThreeCanvas width={width} height={height} style={estiloDesenfoque(frame, RIG)} camera={{fov: 30, near: 0.05, far: 200}}>
      <Camara3D rig={RIG} />
      <Estudio />
      <group position={[0, 0.6, 0]} rotation={[0, frame * 0.01, 0]}>
        <mesh>
          <boxGeometry args={[1, 1, 1]} />
          <meshStandardMaterial color="#4B6BFF" metalness={0.4} roughness={0.35} />
        </mesh>
        <Rotulo texto="Hola" />
      </group>
    </ThreeCanvas>
  );
};
```

Para renderizar: `node scripts/render.mjs render src/index.ts <Id> out/<id>.mp4` (agrega `--gl=angle` solo). Con otro comando de
Remotion, pasa `--gl=angle` a mano.
