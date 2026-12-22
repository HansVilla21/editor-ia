# Dirección de arte: decidir el aspecto de un video

El aspecto sale de **la marca de la persona y del tema**, no de una receta. Antes de escribir código se deciden cinco cosas y se anotan arriba de `datos.ts`.

## 1. La paleta

Sale de `src/plantilla/marca.ts` (la carga la skill `mi-marca`). El kit la expone como `Paleta` (`src/kit/marca.ts`): `ground`, `surface`, `ink`, `accent`, `accentDeep`, `highlight` y los estados `ok`, `warn`, `danger`. Siempre se pinta con esos nombres, nunca con colores sueltos: así un cambio de marca cambia todo.

- Un color de acento fuerte, **uno solo**, para lo que importa. El resalte (`highlight`) se usa con cuidado: una o dos palabras por escena.
- Si la persona no cargó marca, se usa la base de la plantilla y se le avisa.

## 2. Los mundos

Un **mundo** es un ambiente completo (fondo, luz, tinta de texto). Se necesitan al menos dos, y se cambia de mundo cuando cambia la idea del guion. Tres punto de partida:

- `oscuro`: fondo profundo con luz de acento; para tensión, datos, tecnología.
- `claro`: fondo claro con sombras suaves; para respiro, definiciones, resultado.
- `acento`: el color de la marca a pantalla completa; para el giro o el cierre.

El cambio entre mundos es una transición con forma (la plantilla usa un disco que crece), no un corte.

## 3. La pieza protagonista de cada escena

Cada escena tiene **una** cosa grande que cuenta la idea: una cifra, un objeto, una pantalla, una comparación. Ocupa más de la mitad del ancho y todo lo demás la acompaña. Si no se puede decir "esta escena es sobre X" señalando una pieza, la escena no está resuelta.

## 4. Los objetos se crean de cero

Cada video **crea los objetos de su tema** (la pantalla de la app que se explica, el producto, el diagrama). El kit es una base de movimiento, cámara, luces y controles; **no es un catálogo** de objetos para reusar. Reusar el mismo objeto de un video a otro da videos que se parecen entre sí.

- **Realismo físico:** un mecanismo se modela con sus topes y sus contactos (`mecanismo.ts`: `corredera`, `bisagra`). La causa toca antes de que haya efecto; nada se mueve solo.
- **Interacción:** un clic lo hace un **cursor**, un toque lo hace un punto que se hunde. **Nunca manos ni dedos dibujados en código.**
- **Pantallas de apps:** si se muestra una interfaz real (un logo, un mensaje, una tarjeta), que se parezca a la real; si no se tiene el recurso real, se dice y se pide a la persona, no se inventa una versión "estilo IA".

## 5. Tipografía y texto

- Titulares enormes (150 a 250 px en 1080 de ancho), pocas palabras, peso fuerte. El tamaño es parte del ritmo.
- Texto legible: nada menor a 44 px, y nada en las zonas no seguras (por encima de y = 270 ni por debajo de y = 1500).
- Los subtítulos son una capa aparte; si la persona tiene un estilo de subtítulos, se cambia en `Subtitulos.tsx`.

## Lo que se evita

- Fondos planos o con degradé quieto.
- Todo del mismo tamaño y sin protagonista.
- Más de un color de acento compitiendo.
- Un efecto por efecto: cada movimiento responde a algo que dice la voz.
- Copiar el estilo de otro creador. Se aprende la **habilidad** (cómo se hace una entrada con energía, cómo se ordena una escena) y se resuelve con la marca de la persona.
