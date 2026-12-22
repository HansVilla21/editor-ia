# Calidad visual: qué se mide y cómo se arregla

Las herramientas de `scripts/` miran el video **ya renderizado**. Si una falla, se arregla el video; no se baja el umbral. Todas aceptan `--mascara` (zonas tapadas, por ejemplo la franja de subtítulos) y `--json`.

## 1. `quieto.mjs`: ¿hay momentos en que no pasa nada?

Mide, cuadro a cuadro, qué zonas de la pantalla cambian. Un tramo de 0,1 s (6 cuadros a 60 fps) con todo quieto ya se nota; una deriva lenta de cámara casi no.

- **Falla:** tramos con todo el cuadro quieto, o una zona grande que se queda quieta mucho tiempo.
- **Se arregla con:** micro-movimiento en lo que está en reposo (`reposoVivo`, `deriva`, `titileo` del kit), una luz que respira, partículas muy sutiles, el grano que corre. No con un zoom constante: eso es un recurso, no vida.
- **Excepción legítima:** una pausa dramática pedida por el guion. Se le dice a la herramienta con `--pausas 12.0-13.2`.

## 2. `eventos.mjs`: ¿pasa algo desde el primer instante?

Un **evento** es un cambio grande: llega un objeto, cae, se rompe, salta un número, la cámara hace un movimiento real. Se mide como el porcentaje de píxeles que cambian más de 30 niveles en 0,1 s; evento = 1 % o más. El micro-movimiento da 0,0 a 0,3 %.

- **Se exige:** el primer evento antes de 0,5 s y que en el gancho (3 s) no haya huecos de más de 1 s sin evento.
- **Se arregla con:** que el cuadro 0 ya tenga algo en movimiento (un objeto entrando, un número corriendo) y que cada frase importante del gancho dispare un evento nuevo. Un título que "aparece" con fundido no es un evento.

## 3. `diseno.mjs`: ¿se ve bien?

Mide el aspecto general. Los números de abajo son los que el sistema exige; vienen de medir animaciones profesionales y de corregir las propias.

| Medida | Mínimo | Qué dice si falla |
|---|---|---|
| Saturación media | 0,15 | Todo gris: faltan colores de acento |
| Mundos distintos | al menos 2 con 10 % del tiempo cada uno | Un solo ambiente: monótono |
| Cambios de mundo | 4 por minuto | Se queda en el mismo lugar demasiado |
| Contraste (p95 − p5) | 75 | Todo medio apagado: poca jerarquía |
| Piezas grandes | 50 % del tiempo | Todo es chico: no hay protagonista |
| Entradas con ease-out exponencial | 52 % del recorrido en el primer cuadro, con rebote de 11 a 19 % | Las cosas "aparecen" sin energía |
| Efectos de sonido | 6 por cada 10 s como máximo | Ruido: nada destaca |

- **Mundo** = un ambiente visual completo con su fondo, su luz y sus colores. En la plantilla hay tres: `oscuro`, `claro` y `acento`.
- **Se arregla con:** alternar mundos en los cambios de idea del guion (cada cambio con una transición con forma, no un corte), una pieza protagonista por escena que ocupe más de la mitad del ancho, y entradas con `asienta()` de `entradas.ts` (sale rápido, pasa un poco y se asienta).

## 4. `fondo-vivo.mjs`: ¿el fondo respira?

Un fondo plano o quieto no existe. Mide la luz y el movimiento del fondo, con los objetos y los subtítulos tapados.

- **Se exige:** variación de luz de al menos 5 niveles en 80 % de los segundos, y vida (movimiento en el fondo) de al menos 0,3 en 70 % de los segundos.
- **Se arregla con:** degradé que se mueve, manchas de luz que derivan 8 a 14 px por segundo, viñeta, grano animado. La plantilla (`Mundo.tsx`) ya lo trae; si lo cambiás, volvé a medir.

## Cómo se usan juntas

1. Renderizar el video completo (o los primeros 10 s para iterar el gancho).
2. Correr las cuatro herramientas; guardar el JSON en `<scratch>`.
3. Mirar los segundos que marcan, **en cuadros**, antes de tocar código.
4. Arreglar, renderizar, volver a medir. Nada se entrega con una medida en rojo salvo que la persona lo acepte sabiendo cuál es.
