# Del guion a las escenas: palabra → evento

## El guion

- **Duración:** 30 a 45 s de voz para un reel. Más corto retiene mejor; si el tema pide más, se parte en dos.
- **Gancho:** la primera frase dice algo concreto y sorprendente, que se pueda ilustrar. Nada de "hola, hoy te voy a contar". Se entiende en 1 segundo, también sin sonido (el titular está en pantalla desde el cuadro 0).
- **Ritmo:** frases cortas, una idea cada una. Cada 3 a 6 segundos cambia algo grande (de escena o de mundo).
- **Cierre:** una sola acción para el que mira (comentar una palabra, seguir). Se dice en la voz y se muestra en pantalla.
- **Qué se lee en voz alta:** el texto del guion se manda a la voz tal cual. Los números y las siglas se escriben como se pronuncian ("quince por ciento", "A P I").

## El plan: una tabla palabra → evento

Antes de programar, se arma una tabla con una fila por frase:

| Frase / palabra | Qué pasa en pantalla | Mundo | Pieza protagonista |
|---|---|---|---|
| "Perdés clientes" | Cae una pila de tarjetas y una se sale | oscuro | Pila de tarjetas |
| "cada día" | Un calendario pasa 7 hojas en 1 s | oscuro | Calendario |
| "el 40 %" | El número corre de 0 a 40 con un aro que se llena | acento | Cifra |

Reglas de la tabla:

1. **Cada palabra importante dispara un evento.** El evento ocurre **en** la palabra (de 0 a 1 cuadro antes), no "más o menos cerca".
2. **Los tiempos salen de la voz.** En `datos.ts`, `momentoDe("cifra", desde)` devuelve el segundo en que la voz dice esa palabra, leído de `palabras.json`. Si la palabra no está, **falla fuerte** (a propósito): mejor un error que una escena a destiempo.
3. **Un mismo tipo de escena no se repite dos veces seguidas** en un video corto, y los mundos se alternan.
4. **Respiros:** después de una escena densa, una escena de una sola pieza.
5. **Aunque nada "ocurra", algo vive:** la deriva, la luz y el grano siguen (ver `calidad-visual.md`).

## Tipos de escena de la plantilla

`titular`, `tarjetas` y `cifra` (en `src/plantilla-animada/escenas/`). Son ejemplos para arrancar. Para algo distinto se agrega una forma en `tipos.ts`, una escena en `escenas/` y su rama en `escenas/index.tsx`; para algo que cuenta una idea específica, la escena se escribe a medida de ese video.

## Si la persona grabó su voz

Se salta la generación de voz: se transcribe con `tiempos-de-voz.mjs`, y el guion es lo que dijo. Si repitió frases, se elige la mejor toma de cada una antes (skill `editar-video`).
