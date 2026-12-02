#!/usr/bin/env python3
"""Importa las preguntas de la modalidad «Preguntas» al bloque <script id="palabras-json"> de index.html.

Uso:
    python3 tools/importar-preguntas.py datos/preguntas/*.json [--html index.html] [--solo-comprobar]

Formato de entrada (ver datos/preguntas/FORMATO.md):
    { "id": "ANIMALES",
      "preguntas": [ { "pregunta": "¿…?", "respuesta": "…", "nivel": "facil|medio|dificil", "nota": "opcional" } ] }

Comprueba que:
  - la categoría existe en index.html;
  - hay texto de pregunta y de respuesta (y no son demasiado largos);
  - el nivel es válido;
  - no hay preguntas repetidas (en todos los archivos) ni dos preguntas con la misma respuesta y el mismo nivel en una categoría
    (una palabra puede tener hasta tres preguntas: una fácil, una media y una difícil);
  - la pregunta no contiene la respuesta.
Si no hay errores, escribe/reemplaza el campo "preguntas" de cada categoría (repetible) sin tocar nada más.
Si la respuesta coincide con una palabra de la categoría, la enlaza (campo "w").
"""
import argparse, json, re, sys, unicodedata

MAX_PREGUNTA = 200
MAX_RESPUESTA = 60
MAX_NOTA = 200
NIVELES = {'facil': 'f', 'medio': 'm', 'dificil': 'd'}
# palabras que no cuentan al buscar la respuesta dentro de la pregunta
VACIAS = {'el', 'la', 'los', 'las', 'un', 'una', 'unos', 'unas', 'de', 'del', 'al', 'y', 'o', 'en', 'a', 'con', 'por', 'para', 'su', 'sus', 'que', 'se', 'es'}


def img_norm(s):
    """Misma normalización que imgNorm() de js/script.js."""
    s = unicodedata.normalize('NFD', str(s or ''))
    s = re.sub('[̀-ͯ]', '', s)
    s = re.sub(r'\([^)]*\)', ' ', s).lower()
    return re.sub(r'[^a-z0-9ñ]+', ' ', s).strip()


def pista_clave(s):
    """Misma clave que pistaClave() de js/script.js."""
    return img_norm(str(s or '').replace('+', ' plus ').replace('#', ' sharp '))


def singular(t):
    """Raíz aproximada para comparar «piedras» con «piedra», «leones» con «león»."""
    if len(t) > 4 and t.endswith('es'):
        return t[:-2]
    if len(t) > 3 and t.endswith('s'):
        return t[:-1]
    return t


def contiene_respuesta(pregunta, respuesta):
    tp = {singular(t) for t in pista_clave(pregunta).split()}
    tr = [singular(t) for t in pista_clave(respuesta).split() if t not in VACIAS]
    if not tr:
        return False
    # respuesta de una palabra: basta con que aparezca; de varias: todas las palabras con contenido
    if len(tr) == 1:
        return tr[0] in tp or (len(tr[0]) > 5 and any(t.startswith(tr[0][:6]) for t in tp))
    return all(t in tp for t in tr)


def enlazar(kr, claves, palabra=None):
    """Clave de la palabra de la lista a la que corresponde la respuesta (o None).
    Exacta; si no, la única palabra que empieza por la respuesta («Delfín» → «Delfín nariz de botella»).
    El campo opcional "palabra" fuerza el enlace."""
    if palabra:
        k = pista_clave(palabra)
        return k if k in claves else None
    if kr in claves:
        return kr
    cand = [k for k in claves if k.startswith(kr + ' ')] or [k for k in claves if singular(k) == singular(kr)]
    return cand[0] if len(cand) == 1 else None


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('archivos', nargs='+')
    ap.add_argument('--html', default='index.html')
    ap.add_argument('--solo-comprobar', action='store_true')
    a = ap.parse_args()

    html = open(a.html, encoding='utf-8', newline='').read()
    m = re.search(r'(<script id="palabras-json" type="application/json">\n)(.*?)(\n</script>)', html, re.S)
    if not m:
        sys.exit('No encuentro el bloque palabras-json en ' + a.html)
    bloque = m.group(2)
    datos = json.loads(bloque)
    errores = 0
    vistas_global = {}
    totales = {'f': 0, 'm': 0, 'd': 0}
    por_cat = {}
    resp_cat = {}

    for ruta in a.archivos:
        try:
            src = json.load(open(ruta, encoding='utf-8'))
        except Exception as e:
            print('✗ %s: JSON no válido (%s)' % (ruta, e)); errores += 1; continue
        cid = src.get('id')
        cat = next((c for c in datos['categorias'] if c['id'] == cid), None)
        if not cat:
            print('✗ %s: la categoría "%s" no existe en %s' % (ruta, cid, a.html)); errores += 1; continue
        # Una categoría puede repartirse en varios archivos (ANIMALES.json, ANIMALES__t3.json…): se suman en orden.
        claves = {}
        for w in cat['palabras']:
            claves.setdefault(pista_clave(w), w)
        salida, avisos = por_cat.setdefault(cid, []), []
        respuestas = resp_cat.setdefault(cid, {})
        antes = len(salida)
        for n, it in enumerate(src.get('preguntas', []), 1):
            if not isinstance(it, dict):
                avisos.append('ERROR: entrada %d no es un objeto' % n); errores += 1; continue
            p = str(it.get('pregunta') or '').strip()
            r = str(it.get('respuesta') or '').strip()
            nv = str(it.get('nivel') or '').strip().lower()
            nota = str(it.get('nota') or '').strip()
            ref = '#%d «%s»' % (n, p[:60])
            if not p or not r:
                avisos.append('ERROR: %s sin pregunta o sin respuesta' % ref); errores += 1; continue
            if nv not in NIVELES:
                avisos.append('ERROR: %s nivel no válido "%s" (facil, medio, dificil)' % (ref, nv)); errores += 1; continue
            if len(p) > MAX_PREGUNTA or len(r) > MAX_RESPUESTA or len(nota) > MAX_NOTA:
                avisos.append('ERROR: %s texto demasiado largo (pregunta ≤%d, respuesta ≤%d, nota ≤%d)' % (ref, MAX_PREGUNTA, MAX_RESPUESTA, MAX_NOTA)); errores += 1; continue
            kp = pista_clave(p)
            if kp in vistas_global:
                avisos.append('ERROR: %s pregunta repetida (ya está en %s)' % (ref, vistas_global[kp])); errores += 1; continue
            kr = pista_clave(r)
            if (kr, nv) in respuestas:
                avisos.append('ERROR: %s ya hay una pregunta de nivel %s con la respuesta «%s» (%s)' % (ref, nv, r, respuestas[(kr, nv)])); errores += 1; continue
            if contiene_respuesta(p, r):
                avisos.append('ERROR: %s la pregunta contiene la respuesta («%s»)' % (ref, r)); errores += 1; continue
            if not p.endswith('?'):
                avisos.append('aviso: %s la pregunta no termina en «?»' % ref)
            vistas_global[kp] = '%s #%d' % (cid, n)
            respuestas[(kr, nv)] = '#%d' % n
            e = {'p': p, 'r': r, 'n': NIVELES[nv]}
            w = enlazar(kr, claves, it.get('palabra'))
            if w:
                e['w'] = w
            elif it.get('palabra'):
                avisos.append('ERROR: %s la palabra «%s» no está en la categoría' % (ref, it.get('palabra'))); errores += 1; continue
            salida.append(e)
            totales[e['n']] += 1
        nuevas = salida[antes:]
        enl = sum(1 for e in nuevas if 'w' in e)
        cuenta = {k: sum(1 for e in nuevas if e['n'] == k) for k in 'fmd'}
        print('%s: %d preguntas (fácil %d · medio %d · difícil %d) · %d enlazadas a palabras' % (ruta.split('/')[-1], len(nuevas), cuenta['f'], cuenta['m'], cuenta['d'], enl))
        for x in avisos:
            print('  ⚠', x)

    total = sum(totales.values())
    print('TOTAL: %d preguntas en %d categorías (fácil %d · medio %d · difícil %d)' % (total, len(por_cat), totales['f'], totales['m'], totales['d']))
    if errores:
        sys.exit('Hay %d errores: no se ha escrito nada.' % errores)

    # --- escritura textual (no se reformatea el resto del bloque) ---
    for cid, salida in por_cat.items():
        i_id = bloque.index('"id": ' + json.dumps(cid, ensure_ascii=False))
        i_pal = bloque.index('      "palabras": [', i_id)
        tramo = bloque[i_id:i_pal]
        i_ant = tramo.find('      "preguntas": [')
        if i_ant >= 0:
            i_fin = tramo.index('\n      ],\n', i_ant) + len('\n      ],\n')
            bloque = bloque[:i_id + i_ant] + bloque[i_id + i_fin:]
            i_pal = bloque.index('      "palabras": [', i_id)
        if not salida:
            continue
        lineas = ['      "preguntas": [']
        for n, e in enumerate(salida):
            lineas.append('        %s%s' % (json.dumps(e, ensure_ascii=False), ',' if n < len(salida) - 1 else ''))
        lineas.append('      ],')
        bloque = bloque[:i_pal] + '\n'.join(lineas) + '\n' + bloque[i_pal:]

    json.loads(bloque)  # el bloque sigue siendo JSON válido
    if a.solo_comprobar:
        print('Comprobación correcta (no se ha escrito nada).'); return
    open(a.html, 'w', encoding='utf-8', newline='').write(html[:m.start(2)] + bloque + html[m.end(2):])
    print('✓ Escrito en', a.html)


if __name__ == '__main__':
    main()
