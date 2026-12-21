# Plan: nuevas modalidades y opciones (rama `modalidades`)

Todas las opciones nuevas se activan desde los ajustes del anfitrión (o de la partida local) y están **apagadas por defecto**, salvo cuando se indica.

| Fase | Contenido | Notas |
|---|---|---|
| 1 | Alcalde **sin repetición** (opción), **desempate de votación** (voto de gracia del Alcalde; sin Alcalde, segunda vuelta), **limpieza de salas vacías**, **estadísticas simples** | Reglas de Firebase: sin cambios en esta fase |
| 2 | **Traidor** (opción en todos los modos): un civil secreto que cuenta para el bando de los impostores | Reglas: `roles/$uid/tr`, `popup/role = traidor` |
| 3 | **Misiones / sabotaje** (opción): cada jugador recibe una misión secreta (palabras y acciones; para civiles e impostores) | Lista amplia en `js/misiones.js` |
| 4 | **Pista escalonada** (opción, online): la pista del impostor se amplía con el tiempo | Solo online (en local las tarjetas se miran una vez) |
| 5 | **Bandos** (modalidad nueva): dos bandos con palabras parecidas de la misma categoría | Cuidado con las palabras: emparejado por parecido (descripción y nombre) |
| 6 | **Modo rápido** (opción): cronómetro, votación y siguiente ronda automáticos | |
| 7 | **Lista compartida por QR** + **lector de QR** con la cámara (y por enlace) | Librería `jsQR` (MIT), carga bajo demanda |
| 8 | Pruebas, documentación y empaquetado | |
| 9 | **Preguntas** (modalidad nueva): un preguntador lee una curiosidad; uno dice la verdad y el resto se tira un farol | Reglas de Firebase: sin cambios (ver abajo) |

No se hace: modo equipos, dificultad por categorías (se explica aparte), mejoras de experiencia de juego, resto de contenido.


## Fase 9 · Modalidad «Preguntas»

**Cómo se juega.** Un jugador es el **preguntador** (al azar o por turnos) y lee en voz alta una curiosidad poco conocida
(«¿Qué animal tiene tres corazones y la sangre azul?»). El preguntador **no ve la respuesta**; el resto sí.
En secreto, uno (o los que se configuren) es el **verdadero** y dice la respuesta correcta; los demás son **faroleros** y se inventan otra que cuele.

| Variante | Gana el preguntador (y los verdaderos) | Ganan los faroleros |
|---|---|---|
| **A · Eliminación** | Elimina a todos los faroleros (solo quedan verdaderos) | Elimina a un verdadero |
| **B · Adivinar** | Señala a un verdadero a la primera | Señala a un farolero |

Con varios verdaderos la regla es la misma: en A basta con eliminar a **un** verdadero para perder; en B basta con señalar a **uno**.

### Subfases

| Subfase | Contenido |
|---|---|
| 9.1 | Formato de datos (`datos/preguntas/<ID>.json`, `FORMATO.md`, ejemplo en `docs/ejemplo-preguntas.json`) y herramienta `tools/importar-preguntas.py` (`--solo-comprobar`) |
| 9.2 | Banco de preguntas: 15 categorías existentes × 20 ≈ 300, un tercio por nivel; las respuestas reutilizan las palabras de la lista (se enlazan) |
| 9.3 | Datos en la app: campo `preguntas` por categoría en `palabras-json` (carga, guardado, editor/deshacer, lista guardada en el navegador) |
| 9.4 | Interfaz: botón 🎤 Preguntas, descripción, ajustes (verdaderos, A/B, preguntador, nivel), selector de categorías filtrado |
| 9.5 | Flujo local: el preguntador ve la pregunta primero → tarjetas → eliminar/señalar → victoria con roles, pregunta y respuesta |
| 9.6 | Flujo online (Firebase y PeerJS): roles técnicos `civil`/`impostor`, tarjetas nuevas, el preguntador elige desde su móvil, rama propia en `calcularGanador`, textos finales |
| 9.7 | Pruebas (`docs/PRUEBAS.md`), README/GUIA, `sw.js`; comprobar que `firebase/database.rules.json` no cambia |

### Correspondencia de roles online (sin tocar las reglas)

| Rol del juego | Rol técnico | Notas |
|---|---|---|
| Verdadero | `civil` | Tarjeta: pregunta, respuesta y «Di la verdad» |
| Farolero | `impostor` | Tarjeta: pregunta, respuesta y «Invéntate algo que cuele» |
| Preguntador | `civil` + insignia 🎤 | Su asiento va en `settings.pq` (es público: todos saben quién pregunta). No cuenta para la victoria |

Ajustes en `settings` (máx. 600 caracteres): `pv` verdaderos, `pm` A/B, `pt` azar/turnos, `pn` nivel, `pq` asiento del preguntador.
El preguntador elige desde su móvil (mensaje `pregunta` al anfitrión); el anfitrión también puede hacerlo con «Eliminar».

### Decisiones y pendientes

- **Niveles**: miden lo difícil que es colar un farol. «Progresivo» = fácil → medio → difícil y vuelve a empezar.
- **Sin repetir**: no se repite pregunta en la sesión hasta agotar las del nivel elegido.
- **No se combina** con Personalizada (Alcalde), Traidor ni pistas. (Las imágenes sí: quien conoce la respuesta ve su foto; el preguntador, nunca.)
- **QR**: las preguntas son de serie y no viajan por QR; al recibir una categoría nueva se completan con las de serie.
- Pendiente (no se hace ahora): pregunta propia escrita por el anfitrión, editar preguntas en el editor y un rol con nombre propio en las reglas.
