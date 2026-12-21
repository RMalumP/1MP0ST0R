# Instrucciones para añadir pistas a words.json

## Objetivo
Transformar cada palabra del archivo `words.json` en un objeto con:
- `word`: la palabra original.
- `hints`: array de 3 pistas ordenadas de fácil a difícil.

## Formato JSON acordado
```json
{
  "id": "CATEGORIA",
  "name": "CATEGORIA",
  "words": [
    {
      "word": "Palabra original",
      "hints": [
        "Pista fácil",
        "Pista media",
        "Pista difícil"
      ]
    }
  ]
}
```

---

## Cómo se incorporan al juego (para quien mantiene el repositorio)

1. Guarda el JSON de la categoría en `datos/pistas/<ID>.json` (el `id` debe ser el de la categoría en `js/palabras.js`, p. ej. `PAISES`).
2. Comprueba sin escribir nada: `python3 tools/importar-pistas.py datos/pistas/<ID>.json --solo-comprobar`
3. Escribe las pistas en `js/palabras.js`: `python3 tools/importar-pistas.py datos/pistas/<ID>.json`
   (repetible; la palabra de la lista no se toca, así que lo que va entre paréntesis se conserva).

Reglas que comprueba la herramienta: exactamente 3 pistas con texto, máximo 120 caracteres cada una, la palabra debe existir en la categoría
(se compara sin acentos, mayúsculas ni paréntesis; «C++» y «C#» se distinguen). **Es un error** que la pista media o la difícil contenga el nombre de la palabra o su alias entre paréntesis (la fácil sí puede, p. ej. la capital); `--permitir` lo deja pasar como aviso.
Cuidado con la exactitud: las pistas deben ser ciertas (se revisaron a mano las de PAISES) y la difícil debe ser más críptica que la media.

Orden de las pistas: `hints[0]` = fácil (la más reveladora, normalmente la capital/definición), `hints[1]` = media, `hints[2]` = difícil (la más críptica).
En `js/palabras.js` quedan en el mapa `"pistas"` de cada categoría: `"afganistan": ["fácil", "media", "difícil"]`.
