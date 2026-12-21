"""Lectura y escritura de js/palabras.js (la lista de palabras de serie) para las herramientas de importación.

El archivo es «window.PALABRAS_SERIE = {…JSON…};»: un <script> normal, así el juego sigue abriéndose con doble clic.
"""
import json

INICIO = 'window.PALABRAS_SERIE = '


def leer(ruta):
    txt = open(ruta, encoding='utf-8').read()
    i = txt.find(INICIO)
    if i < 0:
        raise SystemExit('No encuentro «%s» en %s' % (INICIO.strip(), ruta))
    return txt[:i], json.loads(txt[i + len(INICIO):].rstrip().rstrip(';'))


def _j(x):
    return json.dumps(x, ensure_ascii=False)


def volcar(datos):
    """Mismo formato que buildWordsJson() de js/script.js: una palabra, pista o pregunta por línea."""
    out = ['{', '  "version": %d,' % datos.get('version', 3), '  "categorias": [']
    cats = datos['categorias']
    for i, c in enumerate(cats):
        out += ['    {', '      "id": %s,' % _j(c['id']), '      "nombre": %s,' % _j(c['nombre']),
                '      "bloqueada": %s,' % _j(bool(c.get('bloqueada'))), '      "sinImagenes": %s,' % _j(bool(c.get('sinImagenes')))]
        for k in ('imagen', 'imagenes'):
            if c.get(k):
                out.append('      "%s": %s,' % (k, _j(c[k])))
        if c.get('pistas'):
            ks = list(c['pistas'].items())
            out.append('      "pistas": {')
            out += ['        %s: %s%s' % (_j(k), _j(v), ',' if n < len(ks) - 1 else '') for n, (k, v) in enumerate(ks)]
            out.append('      },')
        if c.get('preguntas'):
            ps = c['preguntas']
            out.append('      "preguntas": [')
            out += ['        %s%s' % (_j(q), ',' if n < len(ps) - 1 else '') for n, q in enumerate(ps)]
            out.append('      ],')
        ws = c['palabras']
        out.append('      "palabras": [')
        out += ['        %s%s' % (_j(w), ',' if n < len(ws) - 1 else '') for n, w in enumerate(ws)]
        out += ['      ]', '    }' + (',' if i < len(cats) - 1 else '')]
    out += ['  ]' + (',' if datos.get('misiones') else '')]
    if datos.get('misiones'):
        out.append('  "misiones": ' + _j(datos['misiones']))
    out.append('}')
    return '\n'.join(out)


def escribir(ruta, cabecera, datos):
    open(ruta, 'w', encoding='utf-8', newline='\n').write(cabecera + INICIO + volcar(datos) + ';\n')
