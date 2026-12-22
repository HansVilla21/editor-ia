---
name: editar-reel-animado
description: Hacer un video vertical 100 % animado en código (2D y 3D con Remotion), con voz de IA de Gemini o con la voz de la persona. Usar cuando alguien pide "un video animado", "sin mi cara", "solo voz con animaciones", "animá esto", "un explicador animado", "que la animación sea de otro nivel", o pide mejorar uno ya hecho en ese formato. Pregunta la voz, el acento y la marca antes de generar nada.
---

# Video animado en código (guion → voz → animación → video final)

## Principio

La persona dice qué quiere contar. El editor escribe el guion, genera la voz, anima cada idea en código y entrega el video con su portada. No hay cámara: todo lo que se ve es código de Remotion, en 2D y, cuando el tema lo pide, en 3D.

Dos frases gobiernan el trabajo:

> **Cada palabra importante tiene algo que pasa en pantalla.** El guion se escribe pensando en imágenes: por cada frase se decide qué aparece, qué se mueve y qué cambia en el instante en que se dice.

> **Las opiniones no cuentan; los cuadros sí.** Ningún "se ve bien" se da por bueno sin un cuadro renderizado mirado y sin las medidas de `scripts/` en verde.

Formato: **1080×1920 a 60 fps** (el movimiento fino se ve mejor que a 30). Redondeo compartido: `f = round(segundos · 60)`. La voz va a velocidad normal (1,0×): a 60 fps cada imagen tiene tiempo de leerse.

## Antes de generar nada: lo que hay que preguntar

Este sistema **no trae voz, acento ni marca fijos**. Se los pedís a la persona, en un solo mensaje, con un valor por defecto para cada cosa:

1. **El tema y la idea que se lleva el que mira**, en una línea.
2. **La voz.** ¿La suya (grabada) o de IA? Si es de IA, preguntá:
   - ¿qué **acento** o forma de hablar? (neutro, rioplatense, mexicano, costarricense… o el que diga). Por defecto: neutro.
   - ¿qué **tono**? (cálido y cercano, enérgico, serio, calmado). Por defecto: cálido y cercano.
   - Después **generá 2 o 3 muestras cortas** con voces distintas (`muestras-voz.mjs`) y que **elija de oído**. Nunca elijas por ella.
3. **La marca**: colores, tipografía y logo. Está en `mi-marca` (`src/plantilla/marca.ts` y `memory/preferencias.md`). Si no hay marca cargada, usá la paleta base de la plantilla y avisalo.
4. **El cierre**: si termina con una llamada a la acción (comentar una palabra, seguir, un enlace).

Lo que contesta se guarda en `memory/preferencias.md` para no volver a preguntarlo.

## Cómo se corren las herramientas

Todo es Node (no hace falta Python). Se corre desde la raíz del proyecto; cada script explica lo que recibe con `--ayuda`.

| Para… | Herramienta |
|---|---|
| Crear la carpeta del video | `npm run nuevo-animado -- <nombre>` (copia `src/plantilla-animada/` a `src/<nombre>/` y registra su entrada) |
| Revisar que la voz esté lista | `npm run doctor-voz` |
| Armar el perfil de la voz (acento, tono) | `…/voz/perfil-voz.mjs` |
| Muestras de voz para elegir | `node .claude/skills/editar-reel-animado/scripts/voz/muestras-voz.mjs` |
| Generar la voz del guion | `…/voz/tts-gemini.mjs` |
| Limpiar y apretar la voz | `…/voz/apretar-voz.mjs` |
| Tiempos por palabra con el texto del guion | `…/voz/tiempos-de-voz.mjs` |
| Medir los tramos quietos | `…/scripts/quieto.mjs <video>` |
| Medir si pasa algo desde el primer instante | `…/scripts/eventos.mjs <video>` |
| Medir la calidad visual | `…/scripts/diseno.mjs salida.json nombre=<video>:1250:1420 --puerta` (los dos números son la banda de subtítulos en y; `0:0` si no hay) |
| Medir que el fondo esté vivo | `…/scripts/fondo-vivo.mjs salida.json nombre=<video>:1250:1420` |
| Renderizar y sacar la portada | `node scripts/render.mjs render|still …` (siempre por ahí: usa el bundle fijo, baja la prioridad y pone `--gl=angle` si hay 3D) |

## El flujo, en orden

1. **Preguntar** (sección de arriba) y leer `memory/preferencias.md` y `memory/reglas.md`.
2. **Guion.** 30 a 45 s de voz para un reel. Primera frase con gancho: algo que se ve y se oye en el primer medio segundo (ver `referencias/guion-visual.md`). Una frase por línea. Si la persona dijo "decí esto", es lo que se dice; lo demás lo proponés vos y se lo mostrás.
3. **Voz.** Con el guion en un archivo: perfil de voz (`perfil-voz.mjs`, con el acento y el tono que dijo la persona) → muestras → elige → `tts-gemini.mjs` con la voz y el perfil elegidos → `apretar-voz.mjs` → `tiempos-de-voz.mjs` (deja `palabras.json`). Detalle y errores conocidos en `referencias/voz-ia.md`. Si la persona grabó su voz, se salta al `tiempos-de-voz.mjs`.
4. **Guion visual.** Una tabla palabra → evento (qué pasa en pantalla en cada frase). Reglas en `referencias/guion-visual.md`. Los tiempos de cada escena salen de `momentoDe("palabra")` en `datos.ts`: **nunca a ojo**.
5. **Construir.** `npm run nuevo-animado -- <nombre>`, cargar `palabras.json` y `voz.wav` en `public/<nombre>/`, y escribir las escenas. El kit (`src/kit/`) trae movimiento vivo, cámara 2D y 3D, estudio de luces y controles; los objetos de cada video **se crean desde cero para ese video**, no se sacan de un catálogo (`referencias/direccion-de-arte.md`).
6. **Medir** el video renderizado con las cuatro herramientas de `scripts/`. Si una falla, se arregla el video, no el umbral (`referencias/calidad-visual.md`).
7. **Mirar** cuadros clave y la portada. Una portada es un cuadro del propio video: `node scripts/render.mjs still … --frame=<n>`.
8. **Entregar** el mp4 final y la portada en `videos/<fecha>-<nombre>/`, con una línea de qué hace cada escena. Cada corrección que pida la persona se vuelve una regla en `memory/reglas.md`.

## Las reglas que no se negocian

- **Nada quieto más de 0,3 s.** Todo respira: deriva, titileo, luz. Un fondo plano o quieto no existe (ver `calidad-visual.md`).
- **Algo pasa desde el cuadro 0.** El primer evento grande llega antes de 0,5 s.
- **Realismo físico.** Un objeto que tiene que encajar, cerrar o llegar a un tope lo hace de verdad; la causa toca antes de que haya efecto. Si algo se mueve sin que nada lo mueva, está mal.
- **Nunca manos ni dedos dibujados en código.** Se ven mal siempre. La causa de un clic es un cursor; la de un toque, un punto que se hunde.
- **Zonas seguras.** Nada legible por encima de y = 270 ni por debajo de y = 1500: ahí van los botones y el texto de la red.
- **Subtítulos.** La plantilla trae unos neutros. Si la persona tiene un estilo propio, se cambia en `Subtitulos.tsx` y se anota en `memory/preferencias.md`.
- **3D.** Se anima solo desde `useCurrentFrame()`; el texto en 3D va con canvas-textura (no `<Text>` de drei); render con `--gl=angle` (`render.mjs` lo agrega solo). Sin eso el 3D sale vacío y no falla: queda un fondo solo.
- **Máquina.** Un solo proceso pesado a la vez, a baja prioridad (el render ya lo hace). Ver `referencias/errores.md`.
- **Costo.** La voz de IA cuesta centavos por video. Si hay que repetirla muchas veces, avisá antes.

## Referencias

- `referencias/calidad-visual.md` — qué miden las herramientas y cómo arreglar cada falla.
- `referencias/direccion-de-arte.md` — cómo decidir el aspecto, la paleta y los mundos sin copiar a nadie.
- `referencias/voz-ia.md` — voz de IA: perfil, muestras, errores conocidos.
- `referencias/guion-visual.md` — del guion al plan de escenas: palabra → evento.
- `referencias/errores.md` — lo que ya falló y cómo se evita (render, 3D, máquina).
- `src/kit/README.md` y `src/kit/3d/README.md` — la caja de herramientas.
