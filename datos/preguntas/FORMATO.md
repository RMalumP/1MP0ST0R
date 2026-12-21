# Formato de las preguntas (modalidad «Preguntas»)

Cada archivo `datos/preguntas/<ID>.json` contiene las preguntas de **una** categoría ya existente en `js/palabras.js`
(el `id` debe coincidir con el de la categoría, p. ej. `ANIMALES`).
Una categoría puede repartirse en varios archivos (`ANIMALES.json`, `ANIMALES__t3a.json`…): la herramienta los suma en orden y comprueba los repetidos entre todos.

```json
{
  "id": "PERSONAJES_HISTORICOS_REALES",
  "preguntas": [
    {
      "pregunta": "¿Qué usaban los antiguos griegos para limpiarse después de ir al baño?",
      "respuesta": "Piedras",
      "nivel": "facil"
    }
  ]
}
```

| Campo | Obligatorio | Qué es |
|---|---|---|
| `pregunta` | sí | Texto que lee el preguntador. Termina en «?». Máximo 200 caracteres. **No puede contener la respuesta.** |
| `respuesta` | sí | Respuesta correcta, corta (1–4 palabras, máximo 60 caracteres). |
| `nivel` | sí | `facil`, `medio` o `dificil` (sin tilde). |
| `palabra` | no | Palabra de la lista a la que enlazar si la respuesta no coincide sola (p. ej. respuesta «Delfín», palabra «Delfín nariz de botella»). |
| `nota` | no | Dato para comprobarlo o curiosidad (máx. 200). No se muestra a los faroleros. |

## Lo más importante: curiosidades que el preguntador no sepa

El preguntador **no ve la respuesta**: escucha las respuestas de todos y tiene que adivinar quién dice la verdad.
Por eso las preguntas deben ser **curiosidades sorprendentes y poco conocidas** («¿Cuántos corazones tiene un pulpo?»),
no cultura general que todo el mundo sabe («¿En qué año llegó Colón a América?» no sirve: el preguntador lo sabe y pilla a los faroleros).

## Qué significa el nivel

El nivel mide **lo difícil que es colar un farol**, no lo difícil que es saberse la respuesta (en esta modalidad todos la ven):

- **facil**: hay muchísimas respuestas falsas creíbles. «¿Qué animal…?», «¿Qué objeto…?». Cualquier cosa parecida cuela.
- **medio**: hay unas cuantas alternativas creíbles, pero el farol tiene que encajar con el contexto (época, lugar, tamaño…).
- **dificil**: la respuesta es tan concreta o tan rara (un número, un nombre propio, algo sorprendente) que inventar algo que suene igual de verdadero cuesta.

Reparto objetivo: un tercio de cada nivel.

## Reglas

- Las preguntas deben ser **ciertas y comprobables**. Si hay dudas, mejor descartarla.
- Nada de contenido ofensivo gratuito ni de alcohol.
- **Hasta tres preguntas por palabra**, una por nivel (fácil, medio, difícil). Dos preguntas con la misma respuesta y el mismo nivel en una categoría son un error.
- También se pueden escribir y editar desde la app: **Editar listas → 🎤 Preguntas** (cada palabra muestra F · M · D con los niveles que ya tienen pregunta).
- No se usan las pistas de la lista (lo que va entre paréntesis) como preguntas.
- **Se reutilizan las palabras y categorías que ya existen**: siempre que se pueda, la respuesta es una palabra de la lista de esa categoría (escrita igual, sin lo que va entre paréntesis). Objetivo: al menos el 80 % enlazadas. Solo se usan categorías que ya existen.
- Si la respuesta coincide con una palabra de la categoría, la herramienta la enlaza sola (campo `w` en `js/palabras.js`); si no, puede forzarse con `palabra`.

## Cómo se incorporan al juego

1. Comprueba sin escribir nada: `python3 tools/importar-preguntas.py datos/preguntas/*.json --solo-comprobar`
2. Escribe en `js/palabras.js`: `python3 tools/importar-preguntas.py datos/preguntas/*.json`
   (repetible; reemplaza el campo `"preguntas"` de cada categoría y no toca nada más).

En `js/palabras.js` quedan así, dentro de cada categoría:

```json
"preguntas": [
  {"p": "¿Qué usaban los antiguos griegos para limpiarse después de ir al baño?", "r": "Piedras", "n": "f"},
  {"p": "¿…?", "r": "León", "n": "m", "w": "leon"}
]
```

`p` = pregunta, `r` = respuesta, `n` = nivel (`f`, `m`, `d`), `w` = palabra enlazada de la lista (opcional).
Ejemplo completo: `docs/ejemplo-preguntas.json`.
