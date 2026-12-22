# Errores conocidos y cómo se evitan

## Render

- **Renderizar siempre con `node scripts/render.mjs`**, nunca con `npx remotion render` directo. `render.mjs` usa un bundle fijo en `build/<nombre>` (se rehace solo si cambió el código), baja la prioridad del proceso y agrega `--gl=angle` si la entrada dibuja 3D. `public/` solo debe tener los archivos de los videos activos: cada archivo viaja con el bundle.
- **El 3D sale vacío** (solo el fondo, sin error): falta `--gl=angle`. `render.mjs` lo pone solo; si renderizás por otro camino, agregalo.
- **Un cuadro con 3D no coincide entre `still` y `render`:** el 3D se anima solo desde `useCurrentFrame()`. Un `useFrame` de react-three-fiber, un `Math.random()` o un `Date.now()` hacen que cada render dé algo distinto.
- **Texto en 3D que no aparece:** el `<Text>` de drei deja texto sin dibujar en el render. Se usa una textura de canvas con `delayRender` hasta que carga la fuente.
- **Efectos de postproceso 3D:** `Efectos3D` usa `postprocessing` directo. `@react-three/postprocessing` no dibuja bajo Remotion.
- **Versiones:** `@remotion/three` tiene que ser exactamente la versión de `remotion`. Si `npm install` mueve una, el 3D se rompe en silencio.
- **Archivos grandes:** el grano del fondo sube mucho el peso del mp4. Si hace falta bajarlo para publicar, se recodifica con `ffmpeg` (el de `node_modules`, nunca uno suelto) a un bitrate de 12 a 16 Mbps.

## Animación

- **Algo que "aparece"** sin llegar de algún lado: usar `asienta()` / `llegada()` de `entradas.ts` o `aterrizaje()` del kit.
- **Escena que a la mitad se queda quieta:** correr `quieto.mjs` y mirar el segundo que marca. Casi siempre es un objeto en reposo sin `reposoVivo` o una pausa del guion.
- **Texto desalineado con la voz:** los tiempos tienen que salir de `momentoDe()` y de `palabras.json`, no de números a ojo. Si se regenera la voz, `palabras.json` se rehace.
- **Un objeto de otro video:** no se copian objetos de un video a otro; se crean de cero para el tema (ver `direccion-de-arte.md`).
- **Manos o dedos dibujados:** se rechazan siempre; la causa de una interacción es un cursor o un toque.

## Voz

Ver `voz-ia.md`.

## Máquina (que no se trabe la computadora de la persona)

- Un proceso pesado a la vez: o el render, o la transcripción, o el análisis de cuadros. Nunca dos en paralelo.
- Los procesos largos corren a baja prioridad. `render.mjs` ya lo hace (para desactivarlo: `EDITOR_PRIORIDAD_NORMAL=1`).
- Las mediciones (`quieto`, `eventos`, `diseno`, `fondo-vivo`) trabajan sobre cuadros reducidos: son livianas, pero tampoco se corren a la vez que un render.
- Si hay placa de video, el 3D y la codificación la aprovechan (`--gl=angle`); sin ella, el 3D tarda más. `npm run doctor` avisa qué tiene la máquina.
- Antes de un render largo (más de 2 minutos), avisale a la persona.
