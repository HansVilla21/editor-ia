# Voz de IA con Gemini TTS

Todo el recorrido está en `scripts/voz/README.md`; acá van las decisiones y los errores conocidos.

## Lo que se pregunta y lo que nunca se fija

- **La voz y el acento los elige la persona**, de oído. El sistema no trae una voz ni un acento por defecto. `tts-gemini.mjs` exige `--voz`; antes de un video real se generan 2 o 3 muestras (`muestras-voz.mjs`) y la persona escucha.
- El acento se describe **con palabras** en el perfil (`perfil-voz.mjs --acento "…"`): país o región, melodía, rasgos ("las s completas", "entonación pareja"). `perfil-voz.mjs --ejemplos` muestra cómo. El mismo perfil suena distinto en cada voz: se afina escuchando.
- Una vez elegida, la voz y el perfil se anotan en `memory/preferencias.md`.

## El prompt estructurado

Gemini TTS entiende una estructura (`# AUDIO PROFILE`, `## THE SCENE`, `### DIRECTOR'S NOTES`, `#### TRANSCRIPT`). `perfil-voz.mjs` la arma. **Una línea suelta tipo "decilo tranquilo" se lee en voz alta**: todo el estilo va dentro del perfil, y el archivo del guion lleva **solo** lo que se dice.

## Errores conocidos

| Síntoma | Causa | Qué hacer |
|---|---|---|
| Un clic al principio y una ráfaga de estática al final | La API devuelve un WAV completo con cabecera y datos C2PA al final; guardarlo crudo mete esos bytes como sonido | `tts-gemini.mjs` ya toma solo el bloque `data` y rechaza si quedan marcas. Mirá igual el principio y el final del archivo antes de entregar |
| Lee en voz alta una indicación | Estaba suelta fuera de la estructura | Moverla al perfil |
| La voz dice MÁS que el guion (dura el doble o el triple, con frases inventadas) | El modelo improvisa cuando el perfil describe el contenido ("explica un hábito") o el texto es muy corto | El perfil describe solo la voz (quién, tono, ritmo, acento), nunca de qué se habla. `perfil-voz.mjs` agrega solo una nota de "decí solo el texto", y `tts-gemini.mjs` reintenta si la duración no cuadra con las palabras. Igual, escuchá |
| Palabras que Whisper "no oyó" | Una palabra rara o en inglés | La herramienta las lista y reparte su tiempo; revisalas y, si está mal, corregí a mano en `palabras.json` |
| Pausas largas entre frases | Es normal en TTS | `apretar-voz.mjs` las lleva a unos 0,28 s |
| La voz de una frase suena distinta a la del resto | Cada pedido es una generación nueva | Generar el guion entero de una vez; si hay que rehacer una frase, regenerar todo, no pegar |
| 402 / "sin crédito" | La cuenta de Google no tiene saldo de TTS | `npm run doctor-voz` lo dice; se resuelve en la cuenta de Google |

## Elegir entre tomas

Si se generan varias tomas de la misma voz, se elige con el oído de la persona; las medidas (volumen, duración, pausas) sirven para descartar tomas rotas, no para decidir cuál suena mejor.

## Costo

Unos 25 tokens de audio por segundo: un reel de 15 a 40 s cuesta centavos o menos. Las muestras cuestan lo mismo por segundo; conviene frases cortas y pocas voces. La tarifa exacta está en la página de precios de Google.

## La voz va a 1,0×

No se acelera: con animación, cada imagen necesita su tiempo para leerse. Si el reel queda largo, se recorta el guion, no se sube la velocidad. Se transcribe siempre la voz que va a ir en el video (si se cambia después, se repite `tiempos-de-voz.mjs`).
