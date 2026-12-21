// js/editor.js — Editor de palabras: renombrar, editar palabra y descripción, imágenes, mover entre categorías, deshacer y guardado en el navegador.
// Usa lo que define js/script.js (CATEGORIES, state, parseLine, buildWordsJson, parseWordsData, applyCategories, buildCatGrid…).
const Editor = (function () {
'use strict';
const KEY = 'impostor.lista.v2', KEY_V1 = 'impostor.lista.v1', PAGE = 40, PAGE_BUSCAR = 10, MAX_AUTO = 8, MAX_UNDO = 25;
const undo = [], abiertas = new Set(), pagina = {}, abiertasM = new Set(['palabras']), pistasAbiertas = new Set(), soloSin = new Set();
let vista = 'palabras';
let guardarT = null;
const q = id => document.getElementById(id);
function el(tag, cls, text) { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; }
const norm = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
function partir(w) { const m = String(w).match(/^(.*?)\s*\((.+)\)\s*$/); return m ? { p: m[1].trim(), d: m[2].trim() } : { p: String(w).trim(), d: '' }; }
const unir = (p, d) => d ? p + ' (' + d + ')' : p;
const clave = w => imgNorm(partir(w).p);
function ls(fn) { try { return fn(localStorage); } catch (e) { return null; } }
const hash = t => { let h = 5381; for (let i = 0; i < t.length; i++) h = ((h << 5) + h + t.charCodeAt(i)) | 0; return String(h); };
let _firma = null;
function firmaSerie() { if (_firma === null) _firma = hash(JSON.stringify(window.PALABRAS_SERIE || null)); return _firma; }
const copia = o => JSON.parse(JSON.stringify(o));

// ---------- diferencias con la lista de serie ----------
// Se guardan solo los cambios del usuario, no la lista entera: así, cuando la lista de serie mejora, las novedades llegan y sus cambios siguen ahí.
const IG = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const pregK = x => JSON.stringify([x.p, x.r, x.n, x.w || '']);
const CAMPOS = ['name', 'blocked', 'noImages', 'image', 'pqDef'];
const limpiaCat = c => ({ id: c.id, name: c.name, words: c.words.slice(), blocked: !!c.blocked, noImages: !!c.noImages, image: c.image || '', images: copia(c.images || {}), pistas: copia(c.pistas || {}), preguntas: copia(c.preguntas || []), pqDef: !!c.pqDef, unsorted: false });
function diferencias(base, cats) {
  const d = { base: base.map(c => c.id), borradas: [], cats: {} };
  base.forEach(b => { if (!cats.some(c => c.id === b.id)) d.borradas.push(b.id); });
  cats.forEach(c0 => {
    const c = limpiaCat(c0), b0 = base.find(x => x.id === c.id);
    if (!b0) { d.cats[c.id] = { toda: c }; return; }
    const b = limpiaCat(b0), o = {}, bw = new Set(b.words), cw = new Set(c.words);
    const fuera = b.words.filter(w => !cw.has(w));
    if (fuera.length * 2 > b.words.length) { d.cats[c.id] = { toda: c }; return; } // se parece poco a la de serie: es una lista propia
    CAMPOS.forEach(k => { if (c[k] !== b[k]) (o.campos = o.campos || {})[k] = c[k]; });
    if (!IG(c.images, b.images)) o.images = c.images;
    if (fuera.length) o.quita = fuera;
    const nuevas = c.words.filter(w => !bw.has(w)); if (nuevas.length) o.pon = nuevas;
    if (!IG(b.words.filter(w => cw.has(w)).concat(nuevas), c.words)) o.orden = c.words;
    const pp = {}, pq = [];
    Object.keys(c.pistas).forEach(k => { if (!tiene(b.pistas, k) || !IG(b.pistas[k], c.pistas[k])) pp[k] = c.pistas[k]; });
    Object.keys(b.pistas).forEach(k => { if (!tiene(c.pistas, k)) pq.push(k); });
    if (Object.keys(pp).length) o.pistasPon = pp; if (pq.length) o.pistasQuita = pq;
    const bp = new Set(b.preguntas.map(pregK)), cp = new Set(c.preguntas.map(pregK));
    const gq = b.preguntas.map(pregK).filter(k => !cp.has(k)), gp = c.preguntas.filter(x => !bp.has(pregK(x)));
    if (gq.length) o.pregQuita = gq; if (gp.length) o.pregPon = gp;
    if (Object.keys(o).length) d.cats[c.id] = o;
  });
  const orden = cats.map(c => c.id); if (!IG(orden, base.map(c => c.id).filter(id => orden.includes(id)).concat(orden.filter(id => !base.some(b => b.id === id))))) d.orden = orden;
  return d;
}
const ordenarComo = (l, orden, k) => { const pos = new Map(orden.map((x, i) => [x, i])); return l.map((x, i) => [pos.has(k(x)) ? pos.get(k(x)) : 1e6 + i, x]).sort((a, b) => a[0] - b[0]).map(x => x[1]); };
function aplicarDiferencias(base, d) {
  const propia = d.borradas.length * 2 > d.base.length; // quitó más de la mitad de las categorías: no se le añaden categorías nuevas de serie
  let out = [];
  base.forEach(b0 => {
    if (d.borradas.includes(b0.id) || (propia && !d.base.includes(b0.id))) return;
    const o = d.cats[b0.id]; if (o && o.toda) { out.push(limpiaCat(o.toda)); return; }
    const c = limpiaCat(b0); out.push(c); if (!o) return;
    Object.assign(c, o.campos || {}); if (o.images) c.images = copia(o.images);
    if (o.quita) { const q0 = new Set(o.quita); c.words = c.words.filter(w => !q0.has(w)); }
    if (o.pon) { const ya = new Set(c.words); c.words = c.words.concat(o.pon.filter(w => !ya.has(w))); }
    if (o.orden) c.words = ordenarComo(c.words, o.orden, w => w);
    (o.pistasQuita || []).forEach(k => { delete c.pistas[k]; }); Object.assign(c.pistas, copia(o.pistasPon || {}));
    if (o.pregQuita) { const q0 = new Set(o.pregQuita); c.preguntas = c.preguntas.filter(x => !q0.has(pregK(x))); }
    if (o.pregPon) { const ya = new Set(c.preguntas.map(x => norm(x.p))); c.preguntas = c.preguntas.concat(copia(o.pregPon.filter(x => !ya.has(norm(x.p))))); }
  });
  Object.keys(d.cats).forEach(id => { if (d.cats[id].toda && !out.some(c => c.id === id)) out.push(limpiaCat(d.cats[id].toda)); });
  if (d.orden) out = ordenarComo(out, d.orden, c => c.id);
  return out;
}
// Comparación completa sin depender del orden de pistas y preguntas (para comprobar que lo guardado se recupera igual).
const resumen = cats => JSON.stringify(cats.map(c => { const x = limpiaCat(c); x.pistas = Object.keys(x.pistas).sort().map(k => [k, x.pistas[k]]); x.images = Object.keys(x.images).sort().map(k => [k, x.images[k]]); x.preguntas = x.preguntas.map(pregK).sort(); return x; }));

// ---------- guardado en el navegador ----------
function paquete() {
  const mis = Misiones.personalizadas() ? Misiones.get() : null, base = categoriasDeSerie();
  if (base.length) { const dif = diferencias(base, CATEGORIES); if (resumen(aplicarDiferencias(base, dif)) === resumen(CATEGORIES)) return { v: 2, t: Date.now(), dif, mis }; }
  return { v: 2, t: Date.now(), firma: firmaSerie(), json: buildWordsJson() }; // red de seguridad: la lista entera
}
function guardarYa() {
  clearTimeout(guardarT); guardarT = null;
  const ok = ls(s => { s.setItem(KEY, JSON.stringify(paquete())); return true; });
  estado(ok ? 'Guardado en este navegador ✓' : 'No se pudo guardar en el navegador (sin espacio o bloqueado).'); botonNovedades();
}
function guardar() { clearTimeout(guardarT); guardarT = setTimeout(guardarYa, 400); }
window.addEventListener('pagehide', () => { if (guardarT) guardarYa(); }); // no perder el último cambio al cerrar
function olvidar() { clearTimeout(guardarT); guardarT = null; ls(s => { s.removeItem(KEY); s.removeItem(KEY_V1); }); estado(''); botonNovedades(); }
function estado(txt) { const b = q('archivo-lista-estado'); if (b) b.textContent = txt || ''; }
function cargarGuardada() {
  const raw = ls(s => s.getItem(KEY)); if (!raw) return cargarV1();
  try {
    const d = JSON.parse(raw);
    if (d.dif) { applyCategories(aplicarDiferencias(categoriasDeSerie(), d.dif)); Misiones.set(d.mis || null); }
    else { const r = parseWordsData(JSON.parse(d.json), { dedupe: false }); applyCategories(r.categories); Misiones.set(r.misiones || null); }
    estado('Usando la lista de serie con tus cambios, guardados en este navegador.');
    return true;
  } catch (e) { console.error('Lista guardada no válida:', e); ls(s => { s.setItem(KEY + '.error', raw); s.removeItem(KEY); }); return false; } // se aparta, no se borra
}
// Listas guardadas por versiones anteriores (la lista entera). No se tocan: si algo va mal, siguen ahí.
function cargarV1() {
  const raw = ls(s => s.getItem(KEY_V1)); if (!raw) return false;
  try {
    const d = JSON.parse(raw), json = JSON.parse(d.json), r = parseWordsData(json, { dedupe: false }), serie = categoriasDeSerie(), P = window.PARCHE_SERIE_ANTERIOR;
    if (!(json.version >= 3)) completarPistasDeSerie(r.categories); // anteriores a las pistas
    completarPreguntasDeSerie(r.categories); // anteriores a las preguntas
    let cats = r.categories;
    // Guardada con la lista de serie inmediatamente anterior: se separan los cambios del usuario y se aplican sobre la nueva.
    if (P && d.firma === P.anterior && firmaSerie() === P.actual) cats = aplicarDiferencias(serie, diferencias(aplicarDiferencias(serie, P.dif), r.categories));
    applyCategories(cats); Misiones.set(r.misiones || null); guardarYa();
    estado('Usando tu lista guardada en este navegador.');
    return true;
  } catch (e) { console.error('Lista guardada no válida:', e); return false; }
}
// Lo que hay en la lista de serie y no en la del usuario (también lo que haya quitado a propósito).
function faltanDeSerie() { let n = 0; categoriasDeSerie().forEach(s => { const c = CATEGORIES.find(x => x.id === s.id), ya = new Set(c ? c.words.map(clave) : []); s.words.forEach(w => { if (!ya.has(clave(w))) n++; }); }); return n; }
function botonNovedades() { const b = q('btn-add-serie'); if (!b) return; const n = faltanDeSerie(); b.style.display = n ? '' : 'none'; b.textContent = '＋ Añadir las ' + n + ' palabras de serie que no tienes'; }
function anadirDeSerie() {
  if (!confirm('Se añadirán las palabras, pistas y preguntas de la lista de serie que no tienes, incluidas las que hayas quitado. No se borra nada tuyo y se puede deshacer con ↶. ¿Seguir?')) return;
  snap(); let n = 0;
  categoriasDeSerie().forEach(s => {
    const c = CATEGORIES.find(x => x.id === s.id);
    if (!c) { CATEGORIES.push(limpiaCat(s)); n += s.words.length; if (!s.blocked) state.selectedCats.add(s.id); return; }
    const ya = new Set(c.words.map(clave)); s.words.forEach(w => { if (!ya.has(clave(w))) { ya.add(clave(w)); c.words.push(w); n++; } });
    const pr = new Set((c.preguntas || []).map(x => norm(x.p))); c.preguntas = (c.preguntas || []).concat(copia(s.preguntas.filter(x => !pr.has(norm(x.p)))));
  });
  completarPistasDeSerie(CATEGORIES); cambio({ grid: true }); render(); aviso(n + ' palabras añadidas.');
}

// Copia a las categorías (mismo id) las pistas de serie que les falten, para palabras que existan en ellas.
function completarPistasDeSerie(cats) {
  categoriasDeSerie().forEach(sc => {
    const c = cats.find(x => x.id === sc.id); if (!c) return;
    const claves = new Set(c.words.map(pistaClave)); c.pistas = c.pistas || {};
    Object.keys(sc.pistas || {}).forEach(k => { if (claves.has(k) && !tiene(c.pistas, k)) c.pistas[k] = copia(sc.pistas[k]); });
  });
}
// Una palabra «tiene pista propia» si hay texto global o al menos un nivel con texto.
function tienePista(cat, w) { const v = pistaDe(cat, pistaClave(w)); return (typeof v === 'string' && !!v.trim()) || (Array.isArray(v) && v.some(x => String(x || '').trim())); }

// ---------- deshacer ----------
const plano = () => JSON.stringify({ c: CATEGORIES.map(c => ({ id: c.id, name: c.name, words: c.words.slice(), blocked: !!c.blocked, noImages: !!c.noImages, image: c.image || '', images: Object.assign({}, c.images || {}), pistas: JSON.parse(JSON.stringify(c.pistas || {})), preguntas: JSON.parse(JSON.stringify(c.preguntas || [])), pqDef: !!c.pqDef })), m: Misiones.get() });
function snap() { undo.push(plano()); if (undo.length > MAX_UNDO) undo.shift(); q('editor-undo').disabled = false; }
function deshacer() {
  const s = undo.pop(); if (!s) return;
  const o = JSON.parse(s); CATEGORIES = o.c.map(c => Object.assign(c, { unsorted: false })); Misiones.set(o.m);
  const ids = new Set(CATEGORIES.map(c => c.id)); [...state.selectedCats].forEach(id => { if (!ids.has(id)) state.selectedCats.delete(id); });
  buildCatGrid(); updateAllBtn(); render(); guardar(); vibrate(15);
  q('editor-undo').disabled = undo.length === 0;
}
function cambio(opts) { guardar(); if (opts && opts.grid) { buildCatGrid(); updateAllBtn(); } }

// ---------- pintado ----------
function repetidas(cat) { const v = new Map(); cat.words.forEach(w => { const k = clave(w); v.set(k, (v.get(k) || 0) + 1); }); return v; }
function render() {
  q('editor-pal-only').style.display = q('editor-pal-only2').style.display = vista === 'palabras' ? '' : 'none';
  q('editor-mis-only').style.display = vista === 'misiones' ? '' : 'none';
  q('editor-tab-pal').classList.toggle('selected', vista === 'palabras'); q('editor-tab-mis').classList.toggle('selected', vista === 'misiones'); q('editor-tab-preg').classList.toggle('selected', vista === 'preguntas');
  q('editor-search').placeholder = vista === 'misiones' ? 'Buscar misión…' : vista === 'preguntas' ? 'Buscar categoría, palabra o pregunta…' : 'Buscar categoría o palabra…';
  if (vista === 'misiones') { renderMisiones(); return; }
  if (vista === 'preguntas') { renderPreguntas(); return; }
  const lista = q('editor-list'), f = norm(q('editor-search').value); lista.innerHTML = '';
  let visibles = 0, autos = 0;
  CATEGORIES.forEach((cat, ci) => {
    const coincideCat = !f || norm(cat.name).includes(f);
    const coincidePal = !!f && cat.words.some(w => norm(w).includes(f));
    if (f && !coincideCat && !coincidePal) return;
    visibles++;
    const card = el('div', 'cat-card' + (abiertas.has(cat.id) || (f && coincidePal && !coincideCat && autos++ < MAX_AUTO) ? ' open' : ''));
    const h = el('div', 'cat-card-header');
    h.append(el('span', 'cat-card-name', cat.name), el('span', 'cat-card-count', (cat.blocked ? '🔒 ' : '') + (cat.noImages ? '🚫🖼 ' : '') + cat.words.length + (cat.words.some(w => tienePista(cat, w)) ? ' · 💡' + cat.words.filter(w => tienePista(cat, w)).length : '')));
    h.appendChild(el('span', 'cat-card-chevron', '▼')); accesible(h);
    h.addEventListener('click', () => { if (abiertas.has(cat.id)) abiertas.delete(cat.id); else abiertas.add(cat.id); render(); });
    card.appendChild(h);
    if (card.classList.contains('open')) { const b = el('div', 'cat-card-body'); cuerpo(b, ci, f); card.appendChild(b); }
    lista.appendChild(card);
  });
  if (!visibles) lista.appendChild(el('div', 'on-msg', f ? 'Nada coincide con «' + q('editor-search').value + '».' : 'No hay categorías.'));
}
function interruptor(texto, ayuda, on, fn) {
  const row = el('div', 'toggle-row'), lab = el('div', 'toggle-label', texto), sw = el('div', 'switch' + (on ? ' on' : ''));
  if (ayuda) lab.appendChild(el('small', '', ayuda));
  accesible(sw, 'switch'); sw.setAttribute('aria-label', texto); sw.setAttribute('aria-checked', on ? 'true' : 'false');
  sw.addEventListener('click', () => { const v = !sw.classList.contains('on'); sw.classList.toggle('on', v); fn(v); });
  row.append(lab, sw); return row;
}
function cuerpo(b, ci, f) {
  const cat = CATEGORIES[ci]; b.style.padding = '12px';
  const nom = el('input', 'field-inp'); nom.value = cat.name; nom.maxLength = 80; nom.placeholder = 'Nombre de la categoría';
  nom.addEventListener('change', () => {
    const v = nom.value.trim();
    if (!v) { nom.value = cat.name; return; }
    if (CATEGORIES.some((c, i) => i !== ci && norm(c.name) === norm(v))) { aviso('Ya existe una categoría con ese nombre.'); nom.value = cat.name; return; }
    snap(); cat.name = v; cambio({ grid: true }); render();
  });
  b.appendChild(nom);
  b.appendChild(interruptor('Bloqueada por defecto', 'Aparece desmarcada al empezar', !!cat.blocked, v => { snap(); cat.blocked = v; if (v) state.selectedCats.delete(cat.id); cambio({ grid: true }); render(); }));
  b.appendChild(interruptor('Sin imágenes', 'No busca imagen en Wikipedia', !!cat.noImages, v => { snap(); cat.noImages = v; cambio(); render(); }));
  const im = el('input', 'field-inp'); im.value = cat.image || ''; im.placeholder = 'Imagen de toda la categoría (archivo de Commons, opcional)'; im.style.marginTop = '8px'; im.maxLength = 200;
  im.addEventListener('change', () => { snap(); cat.image = im.value.trim().replace(/^(file|archivo):/i, ''); cambio(); });
  b.appendChild(im);
  // añadir palabras en bloque
  const ta = el('textarea', 'field-inp'); ta.rows = 3; ta.placeholder = 'Añadir palabras: una por línea o separadas por comas. Descripción entre paréntesis: Pizza (Italia)'; ta.style.cssText = 'margin-top:10px;resize:vertical;user-select:text;-webkit-user-select:text;';
  const add = el('button', 'btn-add-cat', 'Añadir palabras'); add.addEventListener('click', () => {
    const nuevas = ta.value.split('\n').flatMap(l => parseLine(l)).map(s => s.trim()).filter(Boolean).map(s => s.slice(0, WORDS_LIMITS.maxWordLen));
    if (!nuevas.length) return;
    const ya = new Set(cat.words.map(clave)); let dup = 0; snap();
    nuevas.forEach(w => { if (ya.has(clave(w))) { dup++; return; } ya.add(clave(w)); cat.words.push(w); });
    if (cat.words.length > WORDS_LIMITS.maxWordsPerCat) cat.words.length = WORDS_LIMITS.maxWordsPerCat;
    pagina[cat.id] = Infinity; cambio(); render(); if (dup) aviso(dup + ' repetida' + (dup > 1 ? 's' : '') + ' omitida' + (dup > 1 ? 's' : '') + '.');
  });
  b.append(ta, add);
  // herramientas
  const hr = el('div', 'timer-controls'); hr.style.marginTop = '10px';
  const ord = el('button', 'btn-secondary btn-ghost', 'Ordenar A-Z'), dd = el('button', 'btn-secondary btn-ghost', 'Quitar repetidas');
  ord.addEventListener('click', () => { snap(); cat.words.sort((a, b2) => partir(a).p.localeCompare(partir(b2).p, 'es')); cambio(); render(); });
  dd.addEventListener('click', () => { const ya = new Set(), antes = cat.words.length; snap(); cat.words = cat.words.filter(w => { const k = clave(w); if (ya.has(k)) return false; ya.add(k); return true; }); cambio(); render(); aviso((antes - cat.words.length) + ' repetida(s) quitada(s).'); });
  hr.append(ord, dd); b.appendChild(hr);
  const rep = repetidas(cat), nrep = [...rep.values()].filter(n => n > 1).length;
  if (nrep) b.appendChild(el('div', 'on-warn', '⚠ ' + nrep + ' palabra(s) repetida(s) en esta categoría (marcadas con ⚠).'));
  // palabras
  b.appendChild(interruptor('Solo palabras sin pista', 'Para ver qué palabras aún no tienen pista propia (' + cat.words.filter(w => !tienePista(cat, w)).length + ')', soloSin.has(cat.id), v => { if (v) soloSin.add(cat.id); else soloSin.delete(cat.id); pagina[cat.id] = PAGE; render(); }));
  const idx = cat.words.map((w, i) => i).filter(i => (!f || norm(cat.words[i]).includes(f) || norm(cat.name).includes(f)) && !(soloSin.has(cat.id) && tienePista(cat, cat.words[i])));
  const kpg = f ? 'B|' + cat.id : cat.id, lim = pagina[kpg] || (f ? PAGE_BUSCAR : PAGE), ver = idx.slice(0, lim);
  b.appendChild(el('div', 'section-title', 'Palabras (' + idx.length + ')')).style.marginTop = '14px';
  ver.forEach(i => b.appendChild(fila(cat, ci, i, rep)));
  if (idx.length > ver.length) { const m = el('button', 'btn-secondary btn-ghost', 'Mostrar más (' + (idx.length - ver.length) + ' restantes)'); m.addEventListener('click', () => { pagina[kpg] = lim + PAGE; render(); }); b.appendChild(m); }
  const del = el('button', 'btn-del-cat-body', '🗑 Eliminar categoría'); del.style.cssText = 'margin:14px 0 0;width:100%;';
  del.addEventListener('click', () => { if (!confirm('¿Eliminar la categoría «' + cat.name + '»? Se puede deshacer con ↶.')) return; snap(); state.selectedCats.delete(cat.id); CATEGORIES.splice(ci, 1); abiertas.delete(cat.id); cambio({ grid: true }); render(); });
  b.appendChild(del);
}
// Quita la pista de una palabra salvo que otra palabra de la misma categoría comparta su clave.
function quitarPista(cat, w, i) { const k = pistaClave(w); if (!tiene(cat.pistas, k) || cat.words.some((x, j) => j !== i && pistaClave(x) === k)) return; delete cat.pistas[k]; }
function fila(cat, ci, i, rep) {
  const w = cat.words[i], { p, d } = partir(w), box = el('div', 'ed-word');
  const r1 = el('div', 'ed-row');
  const ip = el('input', 'field-inp'); ip.value = p; ip.placeholder = 'Palabra'; ip.maxLength = 120;
  const idd = el('input', 'field-inp'); idd.value = d; idd.placeholder = 'Descripción (opcional)'; idd.maxLength = 120;
  const dup = rep.get(clave(w)) > 1; if (dup) ip.classList.add('ed-dup'), ip.title = 'Repetida';
  const mas = el('button', 'on-kick', '⋯'), x = el('button', 'on-kick', '✕'); mas.type = x.type = 'button'; mas.style.marginLeft = '0'; x.style.marginLeft = '0';
  const vigente = () => box.isConnected && cat.words[i] === w; // evita repetir la acción con una fila ya repintada
  const guardarPal = () => {
    if (!vigente()) return;
    const np = ip.value.trim(), nd = idd.value.trim(); if (!np) { ip.value = p; return; }
    const nuevo = unir(np, nd); if (nuevo === w) return;
    const susPreg = (cat.preguntas || []).filter(x => palabraDePregunta(cat, x) === pistaClave(w)); // se calculan antes de cambiar la palabra
    snap(); const k0 = clave(w); cat.words[i] = nuevo;
    if (susPreg.length) { cat.pqDef = true; susPreg.forEach(x => { x.w = pistaClave(nuevo); if (imgNorm(x.r) === imgNorm(p)) x.r = partir(nuevo).p.slice(0, 60); }); }
    if (cat.images && cat.images[k0] && clave(nuevo) !== k0) { cat.images[clave(nuevo)] = cat.images[k0]; delete cat.images[k0]; }
    const p0 = pistaClave(w), p1 = pistaClave(nuevo);
    if (p0 !== p1 && tiene(cat.pistas, p0) && !tiene(cat.pistas, p1)) { cat.pistas[p1] = cat.pistas[p0]; if (!cat.words.some((x, j) => j !== i && pistaClave(x) === p0)) delete cat.pistas[p0]; }
    cambio(); render();
  };
  ip.addEventListener('change', guardarPal); idd.addEventListener('change', guardarPal);
  x.addEventListener('click', () => { if (!vigente()) return; snap(); delete (cat.images || {})[clave(w)]; quitarPista(cat, w, i); cat.words.splice(i, 1); cambio(); render(); });
  const k = pistaClave(w), bp = el('button', 'on-kick', '💡'); bp.type = 'button'; bp.style.marginLeft = '0'; bp.title = 'Pistas de esta palabra';
  const pintaBp = () => { const v = pistaDe(cat, k); bp.style.opacity = v === undefined ? '.45' : '1'; bp.style.outline = tienePista(cat, w) ? '1px solid var(--gold)' : 'none'; };
  pintaBp();
  r1.append(ip, idd, bp, mas, x); box.appendChild(r1);
  const clavePanel = cat.id + '|' + k, panel = panelPistas(cat, w, pintaBp);
  panel.style.display = pistasAbiertas.has(clavePanel) ? 'block' : 'none'; box.appendChild(panel);
  bp.addEventListener('click', () => { const abre = panel.style.display === 'none'; panel.style.display = abre ? 'block' : 'none'; if (abre) pistasAbiertas.add(clavePanel); else pistasAbiertas.delete(clavePanel); });
  const r2 = el('div', 'ed-row ed-more'); r2.style.display = 'none';
  const ii = el('input', 'field-inp'); ii.placeholder = 'Imagen (archivo de Commons)'; ii.value = (cat.images && cat.images[clave(w)]) || ''; ii.maxLength = 200;
  ii.addEventListener('change', () => { snap(); cat.images = cat.images || {}; const v = ii.value.trim().replace(/^(file|archivo):/i, ''); if (v) cat.images[clave(w)] = v; else delete cat.images[clave(w)]; cambio(); });
  const mv = el('select', 'field-inp'); mv.appendChild(el('option', '', 'Mover a…')).value = '';
  CATEGORIES.forEach((c, j) => { if (j !== ci) { const o = el('option', '', c.name); o.value = j; mv.appendChild(o); } });
  mv.addEventListener('change', () => { if (mv.value === '' || !vigente()) return; const dest = CATEGORIES[+mv.value]; snap(); const ya = new Set(dest.words.map(clave)); const k1 = clave(w), pk = pistaClave(w); if (!ya.has(k1)) { dest.words.push(w); if (tiene(cat.pistas, pk) && !tiene(dest.pistas, pk)) { dest.pistas = dest.pistas || {}; dest.pistas[pk] = cat.pistas[pk]; } } const susPreg = (cat.preguntas || []).filter(x => palabraDePregunta(cat, x) === pk); if (susPreg.length) { cat.preguntas = cat.preguntas.filter(x => !susPreg.includes(x)); dest.preguntas = (dest.preguntas || []).concat(susPreg.filter(x => !dest.preguntas || !dest.preguntas.some(y => norm(y.p) === norm(x.p)))); cat.pqDef = dest.pqDef = true; } quitarPista(cat, w, i); cat.words.splice(i, 1); cambio({ grid: susPreg.length > 0 }); render(); aviso('Movida a «' + dest.name + '».'); });
  r2.append(ii, mv); box.appendChild(r2);
  mas.addEventListener('click', () => { r2.style.display = r2.style.display === 'none' ? 'flex' : 'none'; });
  return box;
}
// Panel de pistas de una palabra: Niveles (fácil/media/difícil) · Global (un texto para los tres niveles) · Categoría (a propósito) · En blanco (se usa la categoría con aviso).
function panelPistas(cat, w, pinta) {
  const k = pistaClave(w), box = el('div', 'ed-pistas'); box.style.cssText = 'margin:6px 0 4px;padding:8px;border:1px solid var(--border);border-radius:10px;';
  const L = WORDS_LIMITS.maxHintLen, get = () => pistaDe(cat, k);
  const modoDe = v => v === undefined ? 'blanco' : v === null ? 'categoria' : typeof v === 'string' ? 'global' : 'niveles';
  const textoBase = v => typeof v === 'string' ? v : Array.isArray(v) ? (v.find(x => String(x || '').trim()) || '') : '';
  function pon(v) { snap(); cat.pistas = cat.pistas || {}; if (v === undefined) delete cat.pistas[k]; else cat.pistas[k] = v; cambio(); pinta(); }
  function pinto() {
    box.innerHTML = ''; const v = get(), modo = modoDe(v);
    const seg = el('div', 'multi-word-btns compact');
    [['niveles', 'Niveles'], ['global', 'Global'], ['categoria', 'Categoría'], ['blanco', 'En blanco']].forEach(([m, t]) => {
      const b = el('button', 'multi-word-btn' + (m === modo ? ' selected' : ''), t); b.type = 'button';
      b.addEventListener('click', () => {
        if (m === modo) return; const base = textoBase(v);
        pon(m === 'niveles' ? [base, base, base] : m === 'global' ? base : m === 'categoria' ? null : undefined); pinto();
      });
      seg.appendChild(b);
    });
    box.appendChild(seg);
    const campo = (rot, val, fn) => { const r = el('div', 'ed-row'); r.style.marginTop = '6px'; const l = el('span', 'multi-word-label', rot); l.style.cssText = 'min-width:56px;margin:0;align-self:center;'; const i = el('input', 'field-inp'); i.value = val; i.maxLength = L; i.placeholder = rot === 'Global' ? 'Pista para los tres niveles' : 'Pista ' + rot.toLowerCase(); i.addEventListener('change', () => fn(i.value.trim())); r.append(l, i); box.appendChild(r); };
    if (modo === 'niveles') ['Fácil', 'Media', 'Difícil'].forEach((n, j) => campo(n, v[j] || '', t => { const a = (get() || ['', '', '']).slice(); a[j] = t; pon(a); }));
    else if (modo === 'global') campo('Global', v, t => pon(t));
    else box.appendChild(el('div', 'on-msg', modo === 'categoria' ? 'Se mostrará la categoría («' + cat.name + '») en todos los niveles, sin aviso.' : 'Sin pista propia: se mostrará la categoría («' + cat.name + '») con la nota «sin pista propia».')).style.marginTop = '6px';
    const ayuda = el('div', 'on-msg', 'Fácil = la más reveladora; difícil = la más críptica. Máximo ' + L + ' caracteres.'); ayuda.style.cssText = 'margin-top:6px;font-size:.75rem;'; if (modo === 'niveles') box.appendChild(ayuda);
  }
  pinto(); return box;
}
function aviso(m) { const a = q('editor-msg'); a.textContent = m; clearTimeout(aviso._t); aviso._t = setTimeout(() => { a.textContent = ''; }, 3500); }

// ---------- misiones (se guardan en el bloque «misiones» del JSON) ----------
const GRUPOS_M = [['palabras', '🗣 Palabras (para todos)'], ['acciones', '🤸 Acciones (para todos)'], ['impostor', '🎭 Solo impostores y Traidor'], ['civil', '👤 Solo civiles'], ['picante', '🌶 Picantes (opcionales: solo si se activan)']];
function guardarMisiones(M) { Misiones.set(M); guardar(); }
function renderMisiones() {
  const lista = q('editor-list'), f = norm(q('editor-search').value), M = Misiones.get(); lista.innerHTML = '';
  const info = el('div', 'on-msg', 'Cada jugador recibe una misión secreta al empezar la ronda (opción «Misiones secretas»). Las de «para todos» las pueden recibir civiles e impostores. ' + (Misiones.personalizadas() ? 'Estás usando tus propias misiones (se guardan con la lista).' : 'Ahora usas las misiones de serie.'));
  info.style.marginBottom = '10px'; lista.appendChild(info);
  const rest = el('button', 'btn-secondary btn-ghost btn-mini', '↺ Restaurar todas las misiones de serie'); rest.style.margin = '0 0 12px';
  rest.addEventListener('click', () => { if (!Misiones.personalizadas() || !confirm('¿Volver a las misiones de serie? Se pierden tus cambios (se puede deshacer con ↶).')) return; snap(); guardarMisiones(null); render(); });
  lista.appendChild(rest);
  GRUPOS_M.forEach(([k, titulo]) => {
    const items = M[k], visibles = items.map((t, i) => i).filter(i => !f || norm(items[i]).includes(f));
    if (f && !visibles.length) return;
    const card = el('div', 'cat-card' + (abiertasM.has(k) || f ? ' open' : ''));
    const h = el('div', 'cat-card-header'); h.append(el('span', 'cat-card-name', titulo), el('span', 'cat-card-count', String(items.length)), el('span', 'cat-card-chevron', '▼')); accesible(h);
    h.addEventListener('click', () => { if (abiertasM.has(k)) abiertasM.delete(k); else abiertasM.add(k); render(); }); card.appendChild(h);
    if (card.classList.contains('open')) {
      const b = el('div', 'cat-card-body'); b.style.padding = '12px';
      visibles.forEach(i => {
        const r = el('div', 'ed-row'); r.style.marginBottom = '6px';
        const inp = el('input', 'field-inp'); inp.value = items[i]; inp.maxLength = 160; inp.placeholder = 'Misión';
        inp.addEventListener('change', () => { const v = inp.value.trim().slice(0, 160); if (!v) { inp.value = items[i]; return; } if (v === items[i]) return; snap(); M[k][i] = v; guardarMisiones(M); render(); });
        const x = el('button', 'on-kick', '✕'); x.type = 'button'; x.style.marginLeft = '0';
        x.addEventListener('click', () => { snap(); M[k].splice(i, 1); guardarMisiones(M); render(); });
        r.append(inp, x); b.appendChild(r);
      });
      const add = el('div', 'timer-edit'); const ni = el('input'); ni.maxLength = 160; ni.placeholder = 'Nueva misión…'; const nb = el('button', '', 'Añadir');
      const anadir = () => { const v = ni.value.trim().slice(0, 160); if (!v) return; if (M[k].some(t => norm(t) === norm(v))) { aviso('Esa misión ya está en la lista.'); return; } snap(); M[k].push(v); guardarMisiones(M); render(); };
      nb.addEventListener('click', anadir); ni.addEventListener('keydown', e => { if (e.key === 'Enter') anadir(); }); add.append(ni, nb); b.appendChild(add);
      const rk = el('button', 'btn-secondary btn-ghost btn-mini', '↺ Restaurar solo este grupo'); rk.style.marginTop = '8px';
      rk.addEventListener('click', () => { snap(); M[k] = Misiones.serie(k); guardarMisiones(M); render(); }); b.appendChild(rk);
      card.appendChild(b);
    }
    lista.appendChild(card);
  });
}
// ---------- preguntas (modalidad «Preguntas»): hasta tres por palabra, una por nivel ----------
const NIVELES_P = [['f', 'Fácil'], ['m', 'Medio'], ['d', 'Difícil']], MAX_P = 200, MAX_R = 60;
const abiertasP = new Set(), palAbiertas = new Set(), soloSinP = new Set();
const alternar = (set, k) => { if (set.has(k)) set.delete(k); else set.add(k); };
// Aviso (no bloquea): la pregunta parece contener la respuesta.
function pareceContener(pr, r) { const tp = ' ' + imgNorm(pr) + ' '; return imgNorm(r).split(' ').filter(t => t.length > 3).some(t => tp.includes(' ' + t.slice(0, 5))); }
function repetida(cat, texto, salvo) { return (cat.preguntas || []).some(x => x !== salvo && norm(x.p) === norm(texto)); }
function renderPreguntas() {
  const lista = q('editor-list'), f = norm(q('editor-search').value); lista.innerHTML = '';
  const info = el('div', 'on-msg', 'Preguntas de la modalidad 🎤 Preguntas. Cada palabra puede tener hasta tres, una por nivel (lo difícil que es colar un farol). Toca una palabra para escribir sus preguntas; borra el texto para quitar una. Deben ser curiosidades poco conocidas: el preguntador no ve la respuesta.');
  info.style.marginBottom = '10px'; lista.appendChild(info);
  let vis = 0, autos = 0;
  CATEGORIES.forEach(cat => {
    const pr = cat.preguntas || [], okCat = !f || norm(cat.name).includes(f);
    const okAlgo = !!f && (cat.words.some(w => norm(w).includes(f)) || pr.some(x => norm(x.p).includes(f) || norm(x.r).includes(f)));
    if (f && !okCat && !okAlgo) return;
    vis++;
    const conP = new Set(pr.map(x => palabraDePregunta(cat, x)).filter(Boolean));
    const card = el('div', 'cat-card' + (abiertasP.has(cat.id) || (f && okAlgo && !okCat && autos++ < MAX_AUTO) ? ' open' : ''));
    const h = el('div', 'cat-card-header');
    h.append(el('span', 'cat-card-name', cat.name), el('span', 'cat-card-count', '🎤 ' + pr.length + (pr.length ? ' · ' + conP.size + '/' + cat.words.length : '')), el('span', 'cat-card-chevron', '▼')); accesible(h);
    h.addEventListener('click', () => { alternar(abiertasP, cat.id); render(); });
    card.appendChild(h);
    if (card.classList.contains('open')) { const b = el('div', 'cat-card-body'); b.style.padding = '12px'; cuerpoPreguntas(b, cat, f); card.appendChild(b); }
    lista.appendChild(card);
  });
  if (!vis) lista.appendChild(el('div', 'on-msg', 'Nada coincide con «' + q('editor-search').value + '».'));
}
function cuerpoPreguntas(b, cat, f) {
  const pr = cat.preguntas || [], cnt = { f: 0, m: 0, d: 0 }; pr.forEach(x => { cnt[x.n] = (cnt[x.n] || 0) + 1; });
  b.appendChild(el('div', 'on-msg', pr.length + ' preguntas · fácil ' + cnt.f + ' · medio ' + cnt.m + ' · difícil ' + cnt.d)).style.textAlign = 'left';
  const porPal = {}, sueltas = [];
  pr.forEach(x => { const k = palabraDePregunta(cat, x); if (k) (porPal[k] = porPal[k] || []).push(x); else sueltas.push(x); });
  b.appendChild(interruptor('Solo palabras sin pregunta', 'Para ver qué palabras aún no tienen ninguna (' + cat.words.filter(w => !porPal[pistaClave(w)]).length + ')', soloSinP.has(cat.id), v => { alternar(soloSinP, cat.id); pagina['P|' + cat.id] = PAGE; render(); }));
  const idx = cat.words.map((w, i) => i).filter(i => {
    const w = cat.words[i], mias = porPal[pistaClave(w)] || [];
    if (soloSinP.has(cat.id) && mias.length) return false;
    return !f || norm(cat.name).includes(f) || norm(w).includes(f) || mias.some(x => norm(x.p).includes(f) || norm(x.r).includes(f));
  });
  const kp = (f ? 'BP|' : 'P|') + cat.id, lim = pagina[kp] || (f ? PAGE_BUSCAR : PAGE), ver = idx.slice(0, lim);
  b.appendChild(el('div', 'section-title', 'Palabras (' + idx.length + ')')).style.marginTop = '14px';
  ver.forEach(i => b.appendChild(filaPregunta(cat, cat.words[i], porPal[pistaClave(cat.words[i])] || [])));
  if (idx.length > ver.length) { const m = el('button', 'btn-secondary btn-ghost', 'Mostrar más (' + (idx.length - ver.length) + ' restantes)'); m.addEventListener('click', () => { pagina[kp] = lim + PAGE; render(); }); b.appendChild(m); }
  // preguntas cuya respuesta no es una palabra de la lista
  const vs = sueltas.filter(x => !f || norm(cat.name).includes(f) || norm(x.p).includes(f) || norm(x.r).includes(f));
  b.appendChild(el('div', 'section-title', 'Preguntas sin palabra de la lista (' + vs.length + ')')).style.marginTop = '14px';
  vs.forEach(x => b.appendChild(editorSuelta(cat, x)));
  const nb = el('div', 'ed-preg-nivel'), np = el('textarea', 'field-inp'), nr = el('input', 'field-inp'), nn = selectNivel('m'), ok = el('button', 'btn-add-cat', 'Añadir pregunta suelta');
  np.rows = 2; np.maxLength = MAX_P; np.placeholder = '¿Pregunta…?'; nr.maxLength = MAX_R; nr.placeholder = 'Respuesta';
  ok.addEventListener('click', () => {
    const t = np.value.trim(), r = nr.value.trim(); if (!t || !r) { aviso('Escribe la pregunta y la respuesta.'); return; }
    if (repetida(cat, t)) { aviso('Esa pregunta ya está en la categoría.'); return; }
    snap(); cat.pqDef = true; cat.preguntas = cat.preguntas || []; const o = { p: t.slice(0, MAX_P), r: r.slice(0, MAX_R), n: nn.value }; const w = palabraDePregunta(cat, o); if (w) o.w = w;
    cat.preguntas.push(o); cambio({ grid: true }); render(); aviso(w ? 'Añadida (la respuesta es una palabra de la lista: queda enlazada).' : 'Pregunta añadida.');
  });
  nb.append(np, nr, nn, ok); b.appendChild(nb);
}
function selectNivel(v) { const s = el('select', 'field-inp'); NIVELES_P.forEach(([n, t]) => { const o = el('option', '', t); o.value = n; s.appendChild(o); }); s.value = v; return s; }
// Una palabra: nombre + F M D (los niveles que ya tienen pregunta). Al tocarla se abren las tres cajas.
function filaPregunta(cat, w, mias) {
  const k = pistaClave(w), box = el('div', 'ed-word'), clavePanel = cat.id + '|' + k, limpia = partir(w).p;
  const r1 = el('div', 'ed-row ed-preg-head'); accesible(r1);
  const pills = el('div', 'ed-preg-pills');
  NIVELES_P.forEach(([n, t]) => { const on = mias.some(x => x.n === n), pl = el('span', 'ed-preg-pill' + (on ? ' on' : ''), t.charAt(0)); pl.title = t + (on ? ': tiene pregunta' : ': sin pregunta'); pills.appendChild(pl); });
  r1.append(el('div', 'ed-preg-pal', limpia), pills); box.appendChild(r1);
  const panel = el('div', 'ed-pistas ed-preg-panel'); box.appendChild(panel);
  const pinta = () => {
    panel.innerHTML = '';
    NIVELES_P.forEach(([n, t]) => {
      const delNivel = mias.filter(x => x.n === n), x0 = delNivel[0];
      const blq = el('div', 'ed-preg-nivel'); blq.appendChild(el('div', 'multi-word-label', t));
      const tp = el('textarea', 'field-inp'); tp.rows = 2; tp.maxLength = MAX_P; tp.placeholder = 'Pregunta de nivel ' + t.toLowerCase() + ' (vacío = sin pregunta)'; tp.value = x0 ? x0.p : '';
      const tr = el('input', 'field-inp'); tr.maxLength = MAX_R; tr.placeholder = 'Respuesta (por defecto: ' + limpia + ')'; tr.value = x0 && imgNorm(x0.r) !== imgNorm(limpia) ? x0.r : '';
      const guardarNivel = () => {
        const tx = tp.value.trim(), rr = (tr.value.trim() || limpia).slice(0, MAX_R);
        if (!tp.isConnected || (x0 && !(cat.preguntas || []).includes(x0))) return; // caja antigua (ya se repintó)
        if (!tx && !x0) return;
        if (x0 && tx === x0.p && rr === x0.r) return;
        if (tx && repetida(cat, tx, x0)) { aviso('Esa pregunta ya está en la categoría.'); return; }
        snap(); cat.pqDef = true; cat.preguntas = cat.preguntas || [];
        if (!tx) cat.preguntas.splice(cat.preguntas.indexOf(x0), 1);
        else if (x0) Object.assign(x0, { p: tx.slice(0, MAX_P), r: rr, n, w: k });
        else cat.preguntas.push({ p: tx.slice(0, MAX_P), r: rr, n, w: k });
        cambio({ grid: true }); render();
      };
      tp.addEventListener('change', guardarNivel); tr.addEventListener('change', guardarNivel);
      blq.append(tp, tr);
      if (x0 && pareceContener(x0.p, x0.r)) blq.appendChild(el('div', 'on-warn', '⚠ La pregunta parece contener la respuesta.'));
      delNivel.slice(1).forEach(x => blq.appendChild(editorSuelta(cat, x, 'Otra pregunta de nivel ' + t.toLowerCase() + ' para esta palabra (solo debería haber una):')));
      panel.appendChild(blq);
    });
  };
  const abierta = () => palAbiertas.has(clavePanel);
  panel.style.display = abierta() ? 'block' : 'none'; if (abierta()) pinta();
  r1.addEventListener('click', () => { alternar(palAbiertas, clavePanel); panel.style.display = abierta() ? 'block' : 'none'; if (abierta()) pinta(); });
  return box;
}
// Editor completo de una pregunta (nivel, texto, respuesta y borrar): para las que no están ligadas a una palabra o sobran.
function editorSuelta(cat, x, titulo) {
  const blq = el('div', 'ed-preg-nivel'); if (titulo) blq.appendChild(el('div', 'on-warn', titulo));
  const tp = el('textarea', 'field-inp'), tr = el('input', 'field-inp'), sn = selectNivel(x.n), del = el('button', 'on-kick', '✕');
  tp.rows = 2; tp.maxLength = MAX_P; tp.value = x.p; tr.maxLength = MAX_R; tr.value = x.r; del.type = 'button'; del.title = 'Quitar pregunta';
  const viva = () => tp.isConnected && (cat.preguntas || []).includes(x);
  const guardarX = () => {
    if (!viva()) return;
    const t = tp.value.trim(), r = tr.value.trim();
    if (t === x.p && r === x.r && sn.value === x.n) return;
    if (!t || !r) { tp.value = x.p; tr.value = x.r; aviso('La pregunta y la respuesta no pueden quedar vacías (usa ✕ para quitarla).'); return; }
    if (repetida(cat, t, x)) { aviso('Esa pregunta ya está en la categoría.'); tp.value = x.p; return; }
    snap(); cat.pqDef = true; Object.assign(x, { p: t.slice(0, MAX_P), r: r.slice(0, MAX_R), n: sn.value }); delete x.w; const w = palabraDePregunta(cat, x); if (w) x.w = w;
    cambio({ grid: true }); render();
  };
  [tp, tr, sn].forEach(e => e.addEventListener('change', guardarX));
  del.addEventListener('click', () => { if (!viva()) return; snap(); cat.pqDef = true; cat.preguntas.splice(cat.preguntas.indexOf(x), 1); cambio({ grid: true }); render(); });
  const fila2 = el('div', 'ed-row'); fila2.append(tr, sn, del);
  blq.append(tp, fila2);
  if (pareceContener(x.p, x.r)) blq.appendChild(el('div', 'on-warn', '⚠ La pregunta parece contener la respuesta.'));
  return blq;
}
// ---------- nueva categoría ----------
function nueva() {
  const n = q('editor-new-name').value.trim(); if (!n) { aviso('Escribe un nombre.'); return; }
  if (CATEGORIES.some(c => norm(c.name) === norm(n))) { aviso('Ya existe una categoría con ese nombre.'); return; }
  let id = n.toUpperCase().replace(/\s+/g, '_').replace(/[^A-Z0-9_ÁÉÍÓÚÑÜ]/g, '') || 'CATEGORIA'; while (CATEGORIES.some(c => c.id === id)) id += '_';
  snap(); CATEGORIES.push({ id, name: n, words: [], blocked: false, noImages: false, image: '', images: {}, pistas: {}, preguntas: [], unsorted: false }); abiertas.add(id);
  q('editor-new-name').value = ''; cambio({ grid: true }); render();
}

// ---------- pantalla ----------
function enlazar() {
  q('editor-undo').addEventListener('click', deshacer);
  let buscarT = null;
  q('editor-search').addEventListener('input', () => { clearTimeout(buscarT); buscarT = setTimeout(() => { Object.keys(pagina).forEach(k => { if (/^BP?\|/.test(k)) delete pagina[k]; }); render(); }, 200); });
  q('btn-add-serie').addEventListener('click', anadirDeSerie); botonNovedades();
  q('editor-new-btn').addEventListener('click', nueva);
  q('editor-undo').disabled = true;
  q('editor-tab-pal').addEventListener('click', () => { vista = 'palabras'; q('editor-search').value = ''; render(); });
  q('editor-tab-mis').addEventListener('click', () => { vista = 'misiones'; q('editor-search').value = ''; render(); });
  q('editor-tab-preg').addEventListener('click', () => { vista = 'preguntas'; q('editor-search').value = ''; render(); });
}
// Como app instalada: pedir al navegador que NO borre estos datos (listas y misiones) aunque falte espacio.
function persistencia() {
  const n = q('archivo-persist'); if (!n) return;
  const base = 'Todo lo que cambies o importes (palabras y misiones) se guarda solo en esta app: no hace falta volver a cargarlo.';
  n.textContent = base;
  if (navigator.storage && navigator.storage.persist) {
    navigator.storage.persisted().then(p => p || navigator.storage.persist()).then(p => { n.textContent = base + (p ? ' Almacenamiento protegido ✓' : ''); }).catch(() => {});
  }
}
cargarGuardada();
enlazar();
persistencia();
// La misma categoría aunque uno de los dos tenga la lista con los nombres antiguos (el identificador no cambia).
const mismaCat = c => CATEGORIES.find(x => norm(x.name) === norm(c.name)) || CATEGORIES.find(x => x.id === c.id);
// Fusiona categorías recibidas (por QR/enlace): si ya existe la misma se le añaden las palabras nuevas; si no, se crea.
function fusionar(cats, mis) {
  // El QR solo trae las pistas propias: en las categorías que aún no tienes se completan con las de serie (no pisa lo recibido ni resucita pistas que quitaste).
  completarPistasDeSerie(cats.filter(c => !mismaCat(c)));
  // El QR solo lleva las preguntas propias: en las categorías nuevas se suman a las de serie.
  cats.filter(c => !mismaCat(c)).forEach(c => { const ya = new Set((c.preguntas || []).map(x => norm(x.p))); c.preguntas = preguntasDeSerie(c.id).filter(x => !ya.has(norm(x.p))).map(x => Object.assign({}, x)).concat(c.preguntas || []); });
  snap(); let nuevas = 0, palabras = 0, misiones = 0;
  cats.forEach(c => {
    let dest = mismaCat(c);
    if (!dest) {
      let id = c.id || 'IMPORTADA'; while (CATEGORIES.some(x => x.id === id)) id += '_';
      dest = { id, name: c.name, words: [], blocked: !!c.blocked, noImages: !!c.noImages, image: c.image || '', images: Object.assign({}, c.images || {}), pistas: {}, preguntas: (c.preguntas || []).slice(), unsorted: false };
      CATEGORIES.push(dest); nuevas++; if (!dest.blocked) state.selectedCats.add(dest.id);
    }
    const ya = new Set(dest.words.map(clave));
    c.words.forEach(w => { if (!ya.has(clave(w))) { ya.add(clave(w)); dest.words.push(w); palabras++; } });
    const enDest = new Set(dest.words.map(pistaClave));
    c.words.forEach(w => { const pk = pistaClave(w); if (enDest.has(pk) && tiene(c.pistas, pk) && !tiene(dest.pistas, pk)) { dest.pistas = dest.pistas || {}; dest.pistas[pk] = c.pistas[pk]; } }); // también para palabras que ya tenías sin pista
    Object.keys(c.images || {}).forEach(k => { dest.images = dest.images || {}; if (!dest.images[k]) dest.images[k] = c.images[k]; });
    if (dest !== c && (c.preguntas || []).length) { dest.preguntas = dest.preguntas || []; const ya = new Set(dest.preguntas.map(x => norm(x.p))); c.preguntas.forEach(x => { if (!ya.has(norm(x.p))) { ya.add(norm(x.p)); dest.preguntas.push(Object.assign({}, x)); dest.pqDef = true; } }); }
  });
  if (mis) {
    const M = Misiones.get();
    Misiones.CLAVES.forEach(k => { const ya = new Set(M[k].map(norm)); Misiones.limpiar(mis[k]).forEach(t => { if (!ya.has(norm(t))) { ya.add(norm(t)); M[k].push(t); misiones++; } }); });
    if (misiones) Misiones.set(M);
  }
  cambio({ grid: true }); render();
  return { nuevas, palabras, misiones };
}
return { guardar, olvidar, render, fusionar, _diferencias: diferencias, _aplicar: aplicarDiferencias, _resumen: resumen, _firma: firmaSerie, _hash: hash };
})();
