# La voz de IA, en Node

Del guion a una voz de Gemini TTS lista para el video, con los tiempos de cada palabra. Todo son
scripts `.mjs`: no hace falta Python ni instalar nada fuera del proyecto. Cada herramienta tiene
`--ayuda`.

## El orden

1. **Guion.** Un `guion.txt` con SOLO el texto que se dice. Nada de "voz: tranquila" ni notas de
   estilo: la voz las lee en voz alta. El estilo va en el perfil (paso 2).
2. **Perfil.** `perfil-voz.mjs` arma el prompt estructurado de Google (`# AUDIO PROFILE`,
   `## THE SCENE`, `### DIRECTOR'S NOTES`, `#### TRANSCRIPT`) con lo que vos describas:

   ```
   node .claude/skills/editar-reel-animado/scripts/voz/perfil-voz.mjs --salida perfil.txt \
     --perfil "una divulgadora que explica tecnología" \
     --escena "un reel para dueños de negocio" \
     --estilo "natural y cercano" --ritmo "ágil, sin apurarse" \
     --acento "español de México, entonación pareja, las s completas"
   ```

   No trae ningún acento ni voz por defecto: sin `--acento` el perfil no dice nada de acento.
   `perfil-voz.mjs --ejemplos` muestra cómo describir un acento (Costa Rica, México, Argentina,
   España, neutro). Son ejemplos: describí el tuyo con tus palabras, y afinalo escuchando.
3. **Muestras.** `muestras-voz.mjs` genera una frase corta con varias voces y el mismo perfil:

   ```
   node .../voz/muestras-voz.mjs --frase "Una frase de tu guion." --voces Puck,Kore,Charon \
     --direccion perfil.txt --salida muestras/
   ```

   Avisa cuántas muestras pide antes de empezar. `--simular` prueba el flujo sin llamar a la API.
4. **Elegir de oído.** Escuchá `muestras/muestra-<Voz>.wav`. La elegís vos: ningún acento ni voz
   viene fijo, y el mismo perfil suena distinto en cada voz. Si no te convence, ajustá el perfil
   (más explícito, o con otro acento) y repetí el paso 3.
5. **Voz.** `tts-gemini.mjs` pide el guion entero:

   ```
   node .../voz/tts-gemini.mjs --texto guion.txt --direccion perfil.txt --voz <la elegida> --salida voz.wav
   ```

   Saca solo el sonido de lo que devuelve Google (ver "El WAV con C2PA"), reintenta hasta 4 veces
   si no viene audio, e imprime la duración y los tokens.
6. **Apretar.** `apretar-voz.mjs voz.wav voz-apretada.wav` recorta el inicio, corta la ráfaga del
   final y acorta las pausas largas (`--pausa-max 0.34 --pausa-deja 0.28`).
7. **Tiempos.** `tiempos-de-voz.mjs` saca los tiempos de cada palabra:

   ```
   node .../voz/tiempos-de-voz.mjs --voz voz-apretada.wav --guion guion.txt --salida src/<slug>/palabras.json --fps 60
   ```

   Corre Whisper (si falta: `npm run whisper`, una sola vez), alinea con el guion y ancla las
   frases a sus pausas reales. Pasá en `--fps` los cuadros por segundo de tu composición (los
   videos animados pueden ir a 60). Imprime las palabras que Whisper no oyó, con tiempo repartido:
   revisalas. Si cambiás la velocidad de la voz después, repetí este paso con la voz ya cambiada.

`palabras.json` tiene el mismo formato que el de `editar-video/scripts/palabras.mjs`:
`[{texto, inicio, fin, cuadroInicio, cuadroFin}]`, con `f = round(segundos · fps)`. El texto es
el del guion (con tildes y puntuación); de Whisper salen solo los tiempos.

## Qué cuesta

La API cobra por tokens y devuelve cuántos gastó (`usageMetadata`), que la herramienta imprime.
Medido en una prueba real: una voz de 11,9 s gastó 437 tokens (139 de entrada, 298 de audio de
salida), es decir unos 25 tokens de audio por segundo. Un reel de 15 a 40 s son entre 400 y 1000
tokens de salida: centavos o menos por voz. La tarifa exacta depende del modelo y del plan de
Google; consultala en su página de precios. Las muestras del paso 3 cuestan lo mismo por segundo,
así que conviene frases cortas y pocas voces.

La clave sale de `GEMINI_API_KEY` (entorno o archivo `.env` de la raíz) y no se imprime nunca.

## El WAV con C2PA

La API de Gemini TTS no devuelve audio suelto sino un WAV completo: cabecera, sonido y datos de
autenticidad C2PA al final. Guardado como si todo fuera sonido, la cabecera suena como un clic
al empezar y los datos como una ráfaga de estática a todo volumen al terminar, y la
transcripción y las mediciones de volumen pasan igual: solo se oye. `_sonido.mjs` toma el bloque
`data`, y `tts-gemini.mjs` rechaza una voz que todavía traiga marcas (`c2pa`, `jumb`, otra
cabecera). Antes de entregar una voz, mirá el principio y el final del archivo.

## Las pruebas

`node --test test/voz-ia-*.test.mjs`: no llaman a la API ni a Whisper. La API se simula con un
servidor local (`GEMINI_BASE_URL=http://127.0.0.1:<puerto>` hace que `tts-gemini.mjs` le hable a
ese servidor en vez de a Google) y Whisper con un `captions.json` inventado (`--captions`).

| Archivo | Qué hace |
|---|---|
| `_sonido.mjs` | solo el sonido de lo que devuelve Google; leer y escribir WAV |
| `_perfil.mjs`, `perfil-voz.mjs` | el prompt estructurado, sin acento ni voz fijos |
| `tts-gemini.mjs` | el pedido a Gemini TTS, con reintentos |
| `muestras-voz.mjs` | una muestra por voz para elegir de oído |
| `apretar-voz.mjs` | recorta inicio y final, acorta pausas |
| `_alinear.mjs`, `alinear-guion.mjs` | el texto del guion con los tiempos de Whisper |
| `tiempos-de-voz.mjs` | todo el paso 7 en un comando |
