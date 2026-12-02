#!/usr/bin/env python3
"""Importa pistas por niveles al bloque <script id="palabras-json"> de index.html.

Uso:
    python3 tools/importar-pistas.py datos/pistas/PAISES.json [otro.json ...] [--html index.html] [--solo-comprobar]

Formato de entrada (ver datos/pistas/FORMATO.md):
    { "id": "PAISES", "name": "PAISES",
      "words": [ { "word": "Afganistán", "hints": ["fácil", "media", "difícil"] } ] }

Qué hace por cada archivo:
  - busca la categoría por "id" en index.html;
  - empareja cada palabra con la de la lista ignorando mayúsculas, acentos y lo que va entre paréntesis
    (la palabra de la lista NO se toca: «Birmania (Myanmar)» sigue igual);
  - escribe/reemplaza el mapa "pistas" de esa categoría (repetible: se puede volver a ejecutar);
  - avisa de palabras sin pista, pistas sin palabra, pistas que contienen la propia palabra y textos muy largos.
No se modifica ninguna otra parte del archivo.
"""
import argparse, json, re, sys, unicodedata

MAX_LEN = 120


def img_norm(s):
    """Misma normalización que imgNorm() de js/script.js."""
    s = unicodedata.normalize('NFD', str(s or ''))
    s = re.sub('[̀-ͯ]', '', s)
    s = re.sub(r'\([^)]*\)', ' ', s).lower()
    return re.sub(r'[^a-z0-9ñ]+', ' ', s).strip()


def pista_clave(s):
    """Misma clave que pistaClave() de js/script.js: como img_norm pero conserva «+» y «#» (C++ y C# no comparten pista)."""
    return img_norm(str(s or '').replace('+', ' plus ').replace('#', ' sharp '))


def nombres(palabra):
    """Nombre principal y alias entre paréntesis: «Birmania (Myanmar)» → ['birmania', 'myanmar']."""
    m = re.match(r'^(.*?)\s*\((.+)\)\s*$', palabra)
    return [pista_clave(x) for x in ([m.group(1), m.group(2)] if m else [palabra]) if pista_clave(x)]


GENERICAS = {'costa', 'estados', 'unidos', 'arabes', 'republica', 'islas', 'isla', 'norte', 'central', 'oriental', 'ecuatorial', 'verde', 'santo'}


def raices(palabra):
    """Raíces (5 primeras letras) de cada palabra larga del nombre y de sus alias: «Corea del Sur» → {'corea'}, para pillar «coreana»."""
    out = set()
    for n in nombres(palabra):
        for t in n.split():
            if len(t) > 4 and t not in GENERICAS:
                out.add(t[:5])
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('archivos', nargs='+')
    ap.add_argument('--html', default='index.html')
    ap.add_argument('--solo-comprobar', action='store_true')
    ap.add_argument('--permitir', action='store_true', help='no tratar como error las pistas 2 y 3 que contienen el nombre de la palabra')
    a = ap.parse_args()

    html = open(a.html, encoding='utf-8', newline='').read()
    m = re.search(r'(<script id="palabras-json" type="application/json">\n)(.*?)(\n</script>)', html, re.S)
    if not m:
        sys.exit('No encuentro el bloque palabras-json en ' + a.html)
    bloque = m.group(2)
    datos = json.loads(bloque)
    errores = 0

    for ruta in a.archivos:
        src = json.load(open(ruta, encoding='utf-8'))
        cid = src.get('id')
        cat = next((c for c in datos['categorias'] if c['id'] == cid), None)
        if not cat:
            print('✗ %s: la categoría "%s" no existe en %s' % (ruta, cid, a.html)); errores += 1; continue
        claves = {}
        for w in cat['palabras']:
            claves.setdefault(pista_clave(w), w)
        pistas, vistos, avisos = {}, set(), []
        for it in src.get('words', []):
            if 'word' not in it:
                avisos.append('entrada sin la clave "word": %r' % (it,)); errores += 1; continue
            k = pista_clave(it['word'])
            h = it.get('hints')
            if k not in claves:
                avisos.append('pista sin palabra en la lista: ' + it['word']); continue
            if k in vistos:
                avisos.append('palabra repetida en el archivo de pistas: ' + it['word']); continue
            if not isinstance(h, list) or len(h) != 3 or not all(isinstance(x, str) and x.strip() for x in h):
                avisos.append('hay que dar exactamente 3 pistas con texto: ' + it['word']); errores += 1; continue
            if any(len(x) > MAX_LEN for x in h):
                avisos.append('pista de más de %d caracteres: %s' % (MAX_LEN, it['word'])); errores += 1; continue
            # las pistas media y difícil no pueden decir el nombre (ni el alias entre paréntesis); la fácil sí puede (p. ej. la capital)
            for i, x in enumerate(h):
                tx = ' %s ' % pista_clave(x)
                if i > 0 and (any((' %s ' % n) in tx for n in nombres(it['word'])) or any((' %s' % r) in tx for r in raices(it['word']))):
                    avisos.append('%s la pista %d contiene la propia palabra (%s): %s' % ('ERROR:' if not a.permitir else 'aviso:', i + 1, it['word'], x))
                    if not a.permitir: errores += 1
            vistos.add(k); pistas[k] = [x.strip() for x in h]
        sin = [w for w in cat['palabras'] if pista_clave(w) not in pistas]
        print('%s: %d pistas · %d/%d palabras cubiertas' % (cid, len(pistas), len(pistas), len(cat['palabras'])))
        for x in avisos: print('  ⚠', x)
        if sin: print('  · sin pista (%d): %s%s' % (len(sin), ', '.join(sin[:8]), ' …' if len(sin) > 8 else ''))

        # --- escritura textual (no se reformatea el resto del bloque) ---
        i_id = bloque.index('"id": ' + json.dumps(cid, ensure_ascii=False))
        i_pal = bloque.index('      "palabras": [', i_id)
        i_ant = bloque.find('      "pistas": {', i_id)
        ini = i_ant if 0 <= i_ant < i_pal else i_pal
        lineas = ['      "pistas": {']
        ks = list(pistas)
        for n, k in enumerate(ks):
            lineas.append('        %s: %s%s' % (json.dumps(k, ensure_ascii=False), json.dumps(pistas[k], ensure_ascii=False), ',' if n < len(ks) - 1 else ''))
        lineas.append('      },')
        bloque = bloque[:ini] + '\n'.join(lineas) + '\n' + bloque[i_pal:]

    if errores:
        sys.exit('Hay errores: no se ha escrito nada.')
    json.loads(bloque)  # el bloque sigue siendo JSON válido
    if a.solo_comprobar:
        print('Comprobación correcta (no se ha escrito nada).'); return
    bloque = re.sub(r'"version": \d+', '"version": 3', bloque, count=1)
    open(a.html, 'w', encoding='utf-8', newline='').write(html[:m.start(2)] + bloque + html[m.end(2):])
    print('✓ Escrito en', a.html)


if __name__ == '__main__':
    main()
