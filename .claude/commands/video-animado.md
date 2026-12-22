---
description: Hace un video vertical 100 % animado en código (2D y 3D), con voz de IA o con tu voz. Pregunta la voz, el acento y la marca antes de generar nada.
argument-hint: de qué trata el video (opcional)
---

Hacé un video animado completo con la skill `editar-reel-animado`. Hablá corto y sin jerga. Los textos de acá están escritos de vos; si la persona te escribe de tú o de usted, hablale como ella.

**Toda pregunta tiene una respuesta por defecto.** Si la persona contesta "no sé" o no contesta esa parte, usás el valor por defecto, lo decís en una línea y seguís.

## 1. Leer primero

- `memory/preferencias.md` y `memory/reglas.md`, enteros. Lo que ya está contestado no se vuelve a preguntar.
- `estado.json`: si `preferencias` no es `true`, hacé primero la ronda del paso 7 de `/arrancar`.

## 2. Revisar que lo animado esté listo (sin molestar)

Corré `npm run doctor`. Solo si la persona quiere **voz de IA**, corré también `npm run doctor-voz`. Si falta algo, decile qué es y cómo se arregla, con las palabras de `/arrancar` (la clave de Gemini va en `.env`, nunca en el chat). Si no quiere voz de IA, no hace falta ninguna clave.

## 3. Lo que hace falta de este video

Pedí en **un solo mensaje** lo que falte, con la numeración corrida:

> Para arrancar necesito:
>
> 1. **De qué trata** y qué querés que se lleve el que lo mira, en una línea.
> 2. **La voz.** ¿La tuya (me pasás la grabación) o una voz de IA? *(Por defecto: voz de IA.)*
> 3. Si es de IA: **el acento** (neutro, rioplatense, mexicano, costarricense… el que digas) y **el tono** (cálido y cercano, enérgico, serio, calmado). *(Por defecto: neutro y cálido.)* Te voy a pasar 2 o 3 muestras cortas para que elijas de oído.
> 4. **La marca:** colores, tipografía y logo. *(Si ya la cargaste con `mi-marca`, la uso. Si no, uso colores neutros y te lo aviso.)*
> 5. **El cierre:** ¿querés una acción al final (comentar una palabra, seguir)? *(Por defecto: ninguna.)*

## 4. Hacer el video

Seguí el flujo de la skill, en este orden y sin saltear ninguno:

1. Guion (30 a 45 s) y guion visual palabra → evento. Mostráselo antes de gastar voz: es lo único que se confirma antes de generar.
2. Voz: perfil → muestras → **la persona elige de oído** → voz completa → apretar → tiempos. Decile cuánto gastó (centavos).
3. `npm run nuevo-animado -- <nombre>` y escribir las escenas con los tiempos de la voz.
4. Renderizar con `node scripts/render.mjs` y medir con `quieto`, `eventos`, `diseno` y `fondo-vivo`. Arreglar hasta que pasen.
5. Mirar cuadros clave y la portada.
6. Entregar el mp4 y la portada en `videos/`, con una línea por escena.

Cada corrección de la persona se anota como regla en `memory/reglas.md` y se aplica desde ahí.
