# 1MP0ST0R — El Impostor (local + online)

Juego del impostor para móvil. Dos formas de jugar:

- **Modo local**: un solo móvil que se pasa de mano en mano. Funciona abriendo `index.html` con doble clic.
- **Modo online**: cada jugador entra desde su móvil con el nombre de la sala y la contraseña. Solo funciona desde una página `https` (GitHub Pages).

Sin npm, sin bundler, sin backend propio. Todo el interfaz y los mensajes están en español.

## Estructura

```
index.html                  Interfaz
js/palabras.js              Lista de palabras de serie, con sus pistas y preguntas (aquí se cambian las palabras)
js/serie-anterior.js        Generado: para quien tenía la lista guardada con la versión anterior (se usa una sola vez)
css/styles.css              Estilos
js/script.js                Lógica del juego (modo local), lista de palabras, Guardar/Cargar JSON, imágenes (Wikipedia, Commons y, como último recurso, Openverse)
js/editor.js                Editor de palabras (renombrar, editar palabra y descripción, imágenes, mover, deshacer, guardado en el navegador)
js/ajustes.js               Recuerda nombres, ajustes y categorías entre partidas (modo local)
fonts/                      Tipografías Bebas Neue y Outfit (licencia OFL)
js/online.js                Modo online: sala, lobby, reparto de roles, eliminaciones, cronómetro, expulsar jugadores
js/transport.js             Fachada de transporte: elige Firebase o PeerJS automáticamente
js/transport-firebase.js    Transporte principal (Firebase Realtime Database + Auth anónima). Aquí va firebaseConfig
sw.js, manifest.webmanifest, icons/  App instalable (PWA) y modo local sin conexión
js/misiones.js, js/stats.js, js/compartir.js  Misiones secretas, estadísticas, lista por QR (js/qrcode.js MIT y js/jsqr.js Apache-2.0 se cargan solo al usarlos)
js/transport-peer.js        Transporte de respaldo (PeerJS/WebRTC). Aquí va TURN_PROXY_URL
firebase/database.rules.json  Reglas de seguridad de Realtime Database (se pegan en la consola de Firebase)
cloudflare/worker.js        Worker de Cloudflare que reparte las credenciales TURN sin ponerlas en el repo
docs/GUIA.md                Guía paso a paso de toda la configuración (para no programadores)
docs/PRUEBAS.md             Lista de pruebas con 2–3 móviles + limitaciones conocidas
datos/, tools/              Pistas y preguntas (JSON de origen) y herramientas para importarlas a js/palabras.js
tests/                      Pruebas automáticas (node tests/pruebas.js); se ejecutan solas en GitHub al subir cambios
docs/prompt-original.md     Prompt original del proyecto y resumen de lo hecho en cada fase
```

## Puesta en marcha en 6 pasos

Detalle completo en [`docs/GUIA.md`](docs/GUIA.md).

1. Crear el proyecto de Firebase y copiar `firebaseConfig` → pegarlo en `js/transport-firebase.js`.
2. Publicar `firebase/database.rules.json` en Realtime Database → Reglas.
3. Autorizar el dominio `rmalump.github.io` en Firebase → Authentication → Settings.
4. (Respaldo PeerJS) Cuenta gratuita de Metered + Worker de Cloudflare con `cloudflare/worker.js`.
5. Pegar la URL del Worker en `TURN_PROXY_URL` de `js/transport-peer.js`.
6. Activar GitHub Pages (rama `modalidades`, carpeta `/ (root)`) y probar con 2–3 móviles.

Sin los pasos 4–5 el juego funciona igualmente con Firebase; sin 1–3 solo funcionará el respaldo PeerJS (solo STUN) y el modo local.

## Cómo cambiar las palabras

Desde el móvil: «Archivo de palabras» (un único editor: renombrar, editar palabra y descripción, imagen por palabra o categoría, mover entre categorías, quitar repetidas, ordenar, buscar y deshacer). Se guardan en el navegador de ese dispositivo **solo los cambios**: si la lista de serie mejora, las novedades te llegan y tus cambios siguen ahí. «＋ Añadir las palabras de serie que no tienes» recupera lo que falte.

La lista de serie se edita en `js/palabras.js`. Cada categoría tiene `id`, `nombre`, `bloqueada` (desmarcada por defecto), `sinImagenes` y `palabras` (admiten descripción entre paréntesis: `"Mercurio (planeta)"`).
Las **misiones** se editan en la pestaña «📋 Misiones» del editor y se guardan en un bloque opcional `"misiones": { "palabras": [...], "acciones": [...], "impostor": [...], "civil": [...] }` del mismo JSON.
Opcional por categoría: `"imagen": "Archivo.jpg"` (imagen de Wikimedia Commons para todas las palabras) o `"imagenes": { "pizza": "Pizza.jpg" }` (por palabra; la clave va en minúsculas y sin acentos). Si existe, se usa siempre y no se busca en Wikipedia.
En la partida, tocar la foto enseña otra de la misma palabra y mantenerla pulsada la amplía hasta que se suelta.
En pantalla, «Archivo de palabras» permite **Guardar** (descarga `palabras.json`) y **Cargar** una lista solo para ese dispositivo; en modo online solo cuenta la lista del anfitrión.

## Pistas por niveles

Cada palabra puede llevar tres pistas reales: **fácil** (la más reveladora), **media** y **difícil**. En Opciones → Pista → *Tipo de pista* → **💡 Pistas**:

- **Nivel**: Fácil, Media, Difícil o **Progresiva** (empieza difícil y se vuelve más fácil con cada eliminación: difícil → media → fácil).
- **¿Quién la ve?**: solo el impostor, o todos (los civiles ven la categoría y además la pista).
- **Modo local**: la pista fija sale en la carta; la progresiva se consulta con el botón «💡 Pista de la ronda» de la pantalla de juego (cada jugador toca su nombre y la ve en privado).
- **Online**: el anfitrión envía los tres niveles en la carta de cada jugador y cada móvil muestra el de la ronda actual (cuenta las eliminaciones). La «pista escalonada» por tiempo sigue funcionando aparte.
- **Palabras sin pista propia**: se muestra la categoría con la nota «sin pista propia», y en Opciones sale un aviso con cuántas palabras de las categorías elegidas no tienen pista.
- Modo Múltiple: el impostor ve una pista por cada palabra. Modo Bandos y Alcalde (palabras propias): sin cambios.

**En el editor** cada palabra tiene un botón 💡 con cuatro modos: **Niveles** (3 cajas), **Global** (un texto para los tres niveles), **Categoría** (a propósito, sin aviso) y **En blanco** (se usa la categoría, con aviso). Funciona con deshacer, renombrar y mover; las categorías muestran cuántas palabras tienen pista (💡n) y hay un filtro «Solo palabras sin pista».

En el JSON son un mapa por categoría, como las imágenes (la clave es la palabra en minúsculas y sin acentos ni paréntesis; versión de formato 3):

```json
"pistas": {
  "afganistan": ["fácil", "media", "difícil"],
  "birmania": "un texto único para los tres niveles",
  "cuba": null
}
```

`[…]` = niveles, texto = global, `null` = categoría a propósito, sin entrada = en blanco. Para incorporar categorías nuevas desde el JSON de pistas: `python3 tools/importar-pistas.py datos/pistas/<ID>.json` (detalle en `datos/pistas/FORMATO.md`). Las listas guardadas en el navegador antes de existir las pistas reciben las de serie la primera vez que se cargan.

## Modalidad «Preguntas» 🎤

Un jugador es el **preguntador** (al azar o por turnos) y lee en voz alta una curiosidad poco conocida. Él **no ve la respuesta**; los demás sí.
En secreto, uno (o los que elijas con el contador «Verdaderos») dice la respuesta correcta y el resto son **faroleros**, que se inventan otra que cuele.

- **A · Eliminación**: el preguntador va eliminando a quien cree que va de farol. Gana si solo quedan verdaderos; pierde si elimina a un verdadero.
- **B · Adivinar**: el preguntador señala una sola vez a quien cree que dice la verdad. Acierta → gana; falla → ganan los faroleros.
- **Nivel** (lo difícil que es colar un farol): fácil, medio, difícil, mixto o progresivo (fácil → medio → difícil y vuelta a empezar). No se repiten preguntas en la sesión hasta agotar las del nivel.
- El selector de categorías solo muestra las que tienen preguntas (con el número). Cronómetro y modo rápido funcionan igual (sin votación automática: decide el preguntador).
- **Online**: el preguntador elimina o señala desde su móvil (o el anfitrión con «Eliminar»). No se combina con Personalizada, Traidor, misiones ni pistas.
- **Imágenes**: si están activadas, los que ven la respuesta (verdaderos y faroleros) ven también su foto, con las mismas limitaciones que el modo normal (interruptor «Imágenes», categorías sin imágenes, filtro de contenido); el preguntador nunca la ve.

Las preguntas van en el campo `"preguntas"` de cada categoría de `js/palabras.js` (cerca de 1.500 de serie en 38 categorías; las respuestas son palabras de la lista).
Se añaden desde `datos/preguntas/<ID>.json` con `python3 tools/importar-preguntas.py datos/preguntas/*.json` (primero con `--solo-comprobar`; detalle en `datos/preguntas/FORMATO.md`).
**Editor**: Editar listas → pestaña «🎤 Preguntas». Cada palabra puede tener **hasta tres preguntas, una por nivel** (las píldoras F · M · D indican cuáles tiene); también hay preguntas «sueltas» cuya respuesta no es una palabra de la lista. Al renombrar o mover una palabra, sus preguntas la acompañan.
Guardar/Cargar las conserva; por QR solo viajan las preguntas propias (las de serie se completan al recibir una categoría). Las listas guardadas en el navegador antes de existir las preguntas las reciben al cargarse.

## Modo online en breve

- La sala se identifica por SHA-256(nombre + contraseña): no hay listado de salas y la contraseña nunca se guarda ni se envía.
- El anfitrión reparte los roles; cada móvil recibe solo su tarjeta ya resuelta.
- Un móvil puede servir para **dos jugadores** (el anfitrión pulsa «⋯» junto al jugador → «👥 Añadir jugador»); ese móvil alterna las tarjetas con un botón «Pasar». En el mismo menú «⋯» se cambian los nombres, el orden y se expulsa a alguien.
- **Relevo de anfitrión** (Firebase): si el anfitrión desaparece, pasa automáticamente al siguiente jugador de la lista. El anfitrión aguanta 10 minutos en segundo plano (pantalla bloqueada) antes del relevo; los jugadores sin conexión del lobby se quitan solos a los 10 minutos.
- **Votación integrada** (opcional), **palabras propuestas** por los jugadores, **resumen final** para todos, hasta 2 invitados por móvil y orden de jugadores editable.
- **Ronda rápida**, **historial de rondas** y **pista** con tres tipos (categoría, inicial y letras, descripción) y, nuevo, **💡 Pistas reales por niveles** (fácil, media, difícil o progresiva por ronda; ver «Pistas por niveles»).
- **Escondite configurable**: los impostores pueden conocer o no la palabra de la gente, y su palabra común puede ser de la misma categoría o de otra.
- **Más modalidades** (todas opcionales): modo **Bandos**, modo **🎤 Preguntas**, **Traidor**, **Misiones secretas**, **Pista escalonada**, **Modo rápido**, Alcalde **sin repetir** con desempate por voto de gracia, **estadísticas** y **lista de palabras por QR** (con lector de cámara).
- **Compartir sala** con un enlace o **código QR**; **sonidos** (se pueden apagar en Opciones); app **instalable** y modo local **sin conexión**.
- **Si el anfitrión recarga** la página en plena ronda, la partida sigue igual: ajustes, roles, votos ya recibidos y clave de Escondite se guardan en su móvil hasta que acaba la ronda.
- El anfitrión puede **expulsar** a un jugador desde el panel de la sala (en el lobby).
- Si Firebase no responde en ~5 s, el anfitrión crea la sala por PeerJS (su móvil hace de servidor: no debe cerrar ni recargar la pestaña).
