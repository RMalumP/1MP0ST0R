// Pruebas automáticas del juego en un navegador real (Playwright). Uso, desde la raíz del repositorio:
//   npm install --no-save playwright && npx playwright install chromium     (solo la primera vez)
//   node tests/pruebas.js            todas
//   node tests/pruebas.js online     solo las que contienen «online» en el nombre
// El modo online se prueba con una sala simulada (tests/transporte-simulado.js): no usa Firebase ni PeerJS.
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path'), assert = require('assert');
const RAIZ = path.join(__dirname, '..');
const TIPOS = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' };
const servidor = http.createServer((q, r) => {
  const f = path.join(RAIZ, decodeURIComponent(q.url.split('?')[0]).replace(/\/$/, '/index.html'));
  if (!f.startsWith(RAIZ) || !fs.existsSync(f)) { r.writeHead(404); r.end(); return; }
  r.writeHead(200, { 'content-type': TIPOS[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r);
});
const PRUEBAS = {};
const prueba = (nombre, fn, opc) => { PRUEBAS[nombre] = { fn, opc: opc || {} }; };
let URL0 = '', navegador;
const espera = ms => new Promise(ok => setTimeout(ok, ms));
const ACEPTAR = '[data-dialog=preguntar] .dlg-si', CANCELAR = '[data-dialog=preguntar] .dlg-no';

async function local(p) { await p.goto(URL0); await p.click('#btn-home-local'); }
const jugadores = (p, n, imp, modo) => p.evaluate(([n, imp, modo]) => { document.getElementById('mode-' + modo).click(); setPlayers(n); setImpostors(imp); }, [n, imp, modo || 'normal']);
async function aJugar(p) { await p.click('#btn-start'); await p.evaluate(() => { goToGame(); document.querySelector('[data-dialog=start]').remove(); }); }
async function sala(p, prepara) {
  await p.goto(URL0); await p.click('#btn-home-online');
  await p.fill('#on-room', 'sala1'); await p.fill('#on-pass', 'clave1234'); await p.fill('#on-name', 'Ana'); await p.click('#on-btn-create');
  await p.waitForFunction(() => Online.active && !Online._O.firstState); if (prepara) await p.evaluate(prepara); await espera(50);
}
const comenzarSala = async p => { await p.click('#btn-start'); await espera(100); await p.click('#on-btn-start-all'); await espera(100); const d = p.locator('[data-dialog=start] button'); if (await d.count()) await d.click(); };
const activa = p => p.evaluate(() => document.querySelector('.screen.active').id);
const recargar = async p => { await p.reload(); await p.waitForFunction(() => Online.active && !Online._O.firstState && (Object.keys(Online._O.hostRoles).length || Online._O.pub.phase !== 'playing')); await espera(1300); };

// ---------- un solo móvil ----------
prueba('local: cada modo se puede jugar hasta el final', async p => {
  await local(p);
  for (const [modo, n, imp] of [['normal', 5, 1], ['multiple', 12, 2], ['escondite', 6, 2], ['bandos', 6, 2], ['preguntas', 5, 1]]) {
    await p.evaluate(() => showScreen('screen-setup')); await jugadores(p, n, imp, modo); await p.click('#btn-start');
    for (let i = 0; i < n; i++) { await p.click('#reveal-card'); assert((await p.textContent('#reveal-shown')).length > 3, modo); if (i < n - 1) await p.click('#btn-next'); }
    await p.click('#btn-go-game'); await p.click('[data-dialog=start] button');
    for (let k = 0; k < n && await activa(p) === 'screen-game'; k++) {
      const x = await p.evaluate(() => [...state.impostorSet].find(i => !state.eliminated.has(i))); await p.click(`#game-players-list .btn-ver-rol[data-player="${x}"]`); await p.click(ACEPTAR); await p.click('.rol-overlay');
    }
    assert.equal(await activa(p), 'screen-victoria', modo); assert.match(await p.textContent('.victory-title'), /Civiles|bando A|preguntador/);
    await p.click('#btn-otra-ronda'); assert.equal(await activa(p), 'screen-turns', 'otra ronda ' + modo);
  }
});
prueba('local: las palabras no se repiten entre rondas', async p => {
  await local(p); await jugadores(p, 4, 1);
  await p.evaluate(() => { state.selectedCats = new Set(['PAISES']); });
  const l = await p.evaluate(() => { const o = []; for (let i = 0; i < 60; i++) { document.getElementById('btn-start').click(); o.push(state.word); resetRound(); } return o; });
  assert.equal(new Set(l).size, 60);
});
prueba('local: siempre queda algún civil y se avisa si hay demasiados impostores', async p => {
  await local(p); await jugadores(p, 4, 9); assert.equal(await p.evaluate(() => state.numImpostors), 3); assert(await p.isVisible('#aviso-impostores'));
  await jugadores(p, 4, 1); assert(!await p.isVisible('#aviso-impostores'));
  await jugadores(p, 20, 99, 'multiple'); assert.equal(await p.evaluate(() => { state.multiWordCount = 5; updateImpostorCap(); return state.numImpostors; }), 15);
  await p.evaluate(() => { state.multiWordCount = 5; setPlayers(12); }); assert.equal(await p.locator('#multi-word-btns .selected').count(), 1);
  await p.fill('#inp-players', '5000'); await p.dispatchEvent('#inp-players', 'change'); assert.equal(await p.evaluate(() => state.numPlayers), 50);
});
prueba('local: un inicio fallido no cuenta en el reparto de impostores', async p => {
  await local(p); await jugadores(p, 5, 1); await p.evaluate(() => state.selectedCats.clear());
  for (let i = 0; i < 5; i++) await p.click('#btn-start');
  assert.match(await p.textContent('#setup-error'), /categoría/); assert.equal(await p.evaluate(() => Object.keys(_impostorHistory).length), 0);
});
prueba('local: Personalizada con varias palabras enseña cada palabra en los resultados', async p => {
  await local(p); await jugadores(p, 8, 1, 'multiple'); await p.click('#btn-custom'); await p.click('#btn-start');
  const inp = p.locator('[data-word-idx]'); await inp.nth(0).fill('Sol'); await inp.nth(1).fill('<img src=x onerror="window.PWN=1">'); await p.click('#btn-alcalde-confirm');
  await p.evaluate(() => { playerNames[0] = '<img src=x onerror="window.PWN=2">'; goToGame(); }); await p.click('[data-dialog=start] button');
  await p.click('#btn-ver-resultados'); await p.click(CANCELAR); assert.equal(await p.locator('.results-card').count(), 0);
  await p.click('#btn-ver-resultados'); await p.click(ACEPTAR);
  const t = await p.textContent('.results-card'); assert(t.includes('Sol') && t.includes('<img src=x')); await p.click('#results-close-btn');
  await p.click('.btn-ver-rol[data-player="1"]'); await p.click(ACEPTAR); await espera(100); assert.equal(await p.evaluate(() => window.PWN), undefined);
});
prueba('local: cancelar «Ver rol» no elimina a nadie', async p => {
  await local(p); await jugadores(p, 5, 1); await aJugar(p);
  await p.click('.btn-ver-rol[data-player="2"]'); await p.click(CANCELAR); assert.equal(await p.evaluate(() => state.eliminated.size), 0);
  await p.click('.btn-ver-rol[data-player="2"]'); await p.keyboard.press('Escape'); assert.equal(await p.evaluate(() => state.eliminated.size), 0);
});
prueba('local: cronómetro (límites, modo rápido y pantalla bloqueada)', async p => {
  await local(p); await jugadores(p, 4, 1); await p.evaluate(() => { document.getElementById('sw-quick').click(); }); await aJugar(p);
  await p.click('#btn-timer-reset'); assert.equal(await p.textContent('#timer-time'), '01:00');
  await p.fill('#inp-timer-change', '99999'); await p.click('#btn-timer-change'); assert.equal(await p.textContent('#timer-time'), '01:00');
  await p.fill('#inp-timer-change', '20'); await p.click('#btn-timer-change'); await p.click('#btn-timer-start');
  await p.evaluate(() => { state.timerEnd -= 15000; }); await espera(400); assert.match(await p.textContent('#timer-time'), /00:0[45]/); // como si el navegador hubiera estado 15 s parado
});
prueba('local: nombres, ajustes y categorías se recuerdan', async p => {
  await local(p); await jugadores(p, 6, 2, 'escondite'); await p.click('#names-collapsible-header'); await p.fill('.player-name-inp >> nth=0', 'Lucía');
  await p.click('#cat-collapsible-header'); await p.click('.cat-btn[data-id="PAISES"]'); await p.click('#sw-traitor'); await espera(400); await p.reload();
  const s = () => p.evaluate(() => [playerNames[0], state.numPlayers, state.numImpostors, state.gameMode, state.traitorOn, document.getElementById('sw-traitor').getAttribute('aria-checked'), state.selectedCats.has('PAISES'), state.selectedCats.has('ANIMALES')]);
  assert.deepEqual(await s(), ['Lucía', 6, 2, 'escondite', true, 'true', false, true]);
  await p.click('#btn-home-local'); await p.click('#btn-custom'); await espera(400); await p.reload(); await p.click('#btn-home-local'); await p.click('#btn-custom'); // apagar «Personalizada» devuelve las categorías
  assert.deepEqual(await s(), ['Lucía', 6, 2, 'escondite', true, 'true', false, true]);
});
prueba('local: los interruptores funcionan con teclado', async p => {
  await local(p); await p.focus('#sw-traitor'); await p.keyboard.press('Space'); assert.equal(await p.evaluate(() => state.traitorOn), true); await p.keyboard.press('Enter'); assert.equal(await p.evaluate(() => state.traitorOn), false);
  assert.equal(await p.getAttribute('#sw-traitor', 'role'), 'switch');
});
prueba('local: funciona con doble clic (file://)', async p => {
  await p.goto('file://' + path.join(RAIZ, 'index.html')); await p.click('#btn-home-local'); await p.click('#btn-start'); assert.equal(await activa(p), 'screen-turns');
  assert(await p.evaluate(() => document.fonts.load('20px Outfit').then(l => l.length > 0)));
}, { real: true });

// ---------- lista de palabras ----------
prueba('lista: la de serie es correcta', async p => {
  await p.goto(URL0);
  const r = await p.evaluate(() => {
    const m = []; const res = parseWordsData(PALABRAS_SERIE, { dedupe: false });
    res.categories.forEach(c => {
      const v = new Set(); c.words.forEach(w => { const k = pistaClave(w); if (v.has(k)) m.push('repetida: ' + c.name + ' ' + w); v.add(k); if (!Array.isArray(c.pistas[k])) m.push('sin pista: ' + w); });
      Object.keys(c.pistas).forEach(k => { if (!v.has(k)) m.push('pista suelta: ' + k); }); c.preguntas.forEach(x => { if (x.w && !v.has(x.w)) m.push('pregunta mal enlazada: ' + x.p); });
    }); return m;
  });
  assert.deepEqual(r, []);
});
prueba('lista: los cambios guardados sobreviven a una lista de serie nueva', async p => {
  await p.goto(URL0);
  const r = await p.evaluate(() => {
    const base = categoriasDeSerie(), mia = Editor._aplicar(base, Editor._diferencias(base, base));
    const P = mia.find(c => c.id === 'PAISES'), A = mia.find(c => c.id === 'ANIMALES');
    P.words.splice(P.words.indexOf('España'), 1); P.words.push('Narnia (inventado)'); P.pistas.narnia = ['a', 'b', 'c']; P.name = 'Mis países'; A.preguntas.shift(); A.words.reverse(); mia.splice(mia.findIndex(c => c.id === 'VERANO'), 1); mia.push({ id: 'MIA', name: 'Mía', words: ['x'], pistas: {}, preguntas: [] });
    const dif = JSON.parse(JSON.stringify(Editor._diferencias(base, mia))), igual = Editor._resumen(Editor._aplicar(base, dif)) === Editor._resumen(mia);
    const nueva = JSON.parse(JSON.stringify(base)); nueva.find(c => c.id === 'PAISES').words.push('Atlántida'); nueva.push({ id: 'NUEVA', name: 'Nueva', words: ['y'], pistas: {}, preguntas: [] });
    const f = Editor._aplicar(nueva, dif), w = f.find(c => c.id === 'PAISES');
    return [igual, w.words.includes('Atlántida'), w.words.includes('Narnia (inventado)'), w.words.includes('España'), w.name, f.some(c => c.id === 'NUEVA'), f.some(c => c.id === 'VERANO'), f.some(c => c.id === 'MIA'), JSON.stringify(dif).length < 60000];
  });
  assert.deepEqual(r, [true, true, true, false, 'Mis países', true, false, true, true]);
});
prueba('lista: editar, recargar y deshacer', async p => {
  await local(p); await p.click('#btn-open-archivo'); await p.fill('#editor-new-name', 'Mi grupo'); await p.click('#editor-new-btn'); await p.locator('.cat-card.open textarea').fill('Uno, Dos (número)'); await p.click('.cat-card.open .btn-add-cat'); await espera(600); await p.reload();
  assert.deepEqual(await p.evaluate(() => CATEGORIES.find(c => c.name === 'Mi grupo').words), ['Uno', 'Dos (número)']);
  assert(await p.evaluate(() => localStorage.getItem('impostor.lista.v2').length) < 5000);
});
prueba('lista: una lista ajena corta no se rellena con la de serie', async p => {
  await local(p); await p.evaluate(() => loadWordsFromText(JSON.stringify({ categorias: [{ id: 'PAISES', nombre: 'Pocos', palabras: ['Francia', 'Italia'] }] }))); await espera(600); await p.reload();
  assert.deepEqual(await p.evaluate(() => CATEGORIES.map(c => [c.name, c.words.length])), [['Pocos', 2]]);
  await p.click('#btn-home-local'); await p.click('#btn-open-archivo'); p.on('dialog', d => d.accept()); await p.click('#btn-add-serie'); assert(await p.evaluate(() => CATEGORIES.length > 30 && CATEGORIES[0].name === 'Pocos'));
});
prueba('lista: el buscador del editor no pinta miles de filas', async p => {
  await local(p); await p.click('#btn-open-archivo'); await p.fill('#editor-search', 'a'); await espera(400); assert(await p.locator('.ed-word').count() <= 80);
  await p.fill('#editor-search', 'guatemala'); await espera(400); assert.equal(await p.locator('.ed-word').count(), 1);
});

// ---------- online (anfitrión) ----------
prueba('online: recargar a mitad de partida conserva los ajustes', async p => {
  await sala(p, () => { document.getElementById('sw-timer').click(); document.getElementById('sw-vote').click(); document.getElementById('mode-escondite').click(); setImpostors(2); });
  await comenzarSala(p);
  const lee = () => p.evaluate(() => { const s = Transport._S().state; return { fase: s.phase, ronda: s.round, aj: JSON.parse(s.settings) }; });
  const antes = await lee(); assert.equal(antes.aj.mode, 'escondite'); await recargar(p); assert.deepEqual(await lee(), antes);
  assert.deepEqual(await p.evaluate(() => [state.gameMode, state.numImpostors, state.timerOn, state.voteOn, state.impostorSet.size]), ['escondite', 2, true, false, 2]);
  p.on('dialog', d => d.accept()); await p.click('#on-btn-end'); await espera(1200); assert.equal((await lee()).aj.mode, 'escondite');
});
prueba('online: recargar en Preguntas no cambia quién gana', async p => {
  await sala(p, () => document.getElementById('mode-preguntas').click()); await comenzarSala(p); await recargar(p);
  assert.equal(await p.evaluate(() => Online._calcularGanador()), null); assert.equal(await p.evaluate(() => JSON.parse(Transport._S().state.settings).mode), 'preguntas');
});
prueba('online: recargar con una votación abierta no pierde votos', async p => {
  await sala(p, () => setImpostors(1)); await comenzarSala(p); await p.click('#on-btn-vote-start'); await espera(50);
  const v = (de, a) => p.evaluate(([de, a]) => Transport._recibir({ tipo: 'voto', de, como: de, a }), [de, a]); await v('u2', 'u3'); await v('u4', 'u3'); await espera(50);
  await recargar(p); await v('u5', 'u3'); await espera(50);
  assert.deepEqual(await p.evaluate(() => JSON.parse(Transport._S().state.vote).voted.sort()), ['u2', 'u4', 'u5']);
  await v('u6', 'u2'); await v('u3', 'u2'); await p.evaluate(() => Transport._recibir({ tipo: 'voto', de: 'u1', como: 'u1', a: 'u3' })); await espera(50);
  assert.equal(await p.evaluate(() => JSON.parse(Transport._S().state.vote).win), 'u3');
});
prueba('online: votos perdidos (anfitrión nuevo) obligan a repetir la votación', async p => {
  await sala(p); await comenzarSala(p); await p.click('#on-btn-vote-start'); await espera(50);
  await p.evaluate(() => Transport._recibir({ tipo: 'voto', de: 'u2', como: 'u2', a: 'u3' })); await espera(50); const id = await p.evaluate(() => { localStorage.removeItem('impostor.online.ronda'); return JSON.parse(Transport._S().state.vote).id; });
  await recargar(p); const n = await p.evaluate(() => JSON.parse(Transport._S().state.vote)); assert.notEqual(n.id, id); assert.deepEqual(n.voted, []);
});
prueba('online: Escondite con Alcalde sobrevive a recargas (palabra y clave)', async p => {
  await sala(p, () => { document.getElementById('mode-escondite').click(); setImpostors(2); document.getElementById('btn-custom').click(); }); await p.click('#btn-start'); await espera(100);
  assert.equal(await p.evaluate(() => Online._O.pub.phase), 'alcalde'); await recargar(p); assert.equal(await p.evaluate(() => Online._O.pub.phase), 'alcalde');
  await p.evaluate(() => Transport._recibir({ tipo: 'palabras', de: Online._O.order[state.alcaldePlayer - 1], palabras: ['Tortilla'], pistas: [] })); await espera(100);
  if (await p.evaluate(() => Online._O.pub.phase) === 'alcalde') await p.evaluate(() => Online.sendWords(['Tortilla'], [])); await espera(100);
  assert.equal(await p.evaluate(() => Online._O.pub.phase), 'playing'); await recargar(p);
  const r = await p.evaluate(() => { const O = Online._O, imp = O.order[state.firstImpostor - 1]; ENVIOS.length = 0; Transport._recibir({ tipo: 'clave', de: imp, clave: 'Zanahoria' }); return [ENVIOS.length, ENVIOS.every(e => e[1].card.includes('Zanahoria') && e[1].card.includes('Tortilla')), O.hostRoles[imp].res]; });
  assert.deepEqual(r, [2, true, 'Tortilla / 🔑 Zanahoria']);
});
prueba('online: «Ver rol» se puede cancelar y elimina al aceptar', async p => {
  await sala(p); await comenzarSala(p);
  const b = p.locator('#on-players .btn-ver-rol').nth(1), elim = () => p.evaluate(() => Online._O.elim.size);
  await b.click(); await p.click(CANCELAR); assert.equal(await elim(), 0); await b.click(); await p.click(ACEPTAR); await p.click('.rol-overlay'); await espera(50); assert.equal(await elim(), 1);
});
prueba('online: el menú de cada jugador se abre y ordena', async p => {
  await sala(p); await p.locator('.on-menu-btn').nth(2).click(); await p.click('.on-menu >> text=Subir'); await espera(80);
  assert.deepEqual(await p.evaluate(() => JSON.parse(Transport._S().state.extra).o.slice(0, 3)), ['u1', 'u3', 'u2']);
});
prueba('online: los nombres de la sala no se mezclan con los del modo local', async p => {
  await local(p); await jugadores(p, 4, 1); await p.click('#names-collapsible-header'); await p.fill('.player-name-inp >> nth=0', 'Lucía'); await espera(400);
  await p.click('#btn-setup-home'); await p.click('#btn-home-online'); await p.fill('#on-room', 'sala1'); await p.fill('#on-pass', 'clave1234'); await p.fill('#on-name', 'Ana'); await p.click('#on-btn-create'); await espera(200); await p.click('#sw-traitor'); await espera(400);
  assert.equal(await p.evaluate(() => JSON.parse(localStorage.getItem('impostor.ajustes.v1')).nombres[0]), 'Lucía');
  p.on('dialog', d => d.accept()); await p.click('#on-host-leave'); await espera(200); assert.deepEqual(await p.evaluate(() => playerNames), ['Lucía', '', '', '']);
});
prueba('visual: nada se sale por los lados', async p => {
  for (const w of [320, 390]) {
    await p.setViewportSize({ width: w, height: 800 }); await p.goto(URL0); const mal = [];
    for (const id of ['screen-home', 'screen-setup', 'screen-archivo', 'screen-online-menu', 'screen-online-lobby', 'screen-game', 'screen-victoria', 'screen-turns']) {
      const r = await p.evaluate(id => { if (id === 'screen-archivo') buildArchivoScreen(); showScreen(id); return [...document.querySelectorAll('#' + id + ' *')].filter(e => { const b = e.getBoundingClientRect(); return b.width && (b.right > innerWidth + 1 || b.left < -1); }).map(e => id + ' ' + (e.id || e.className)); }, id); mal.push(...r);
    }
    assert.deepEqual(mal, [], w + 'px');
  }
});
prueba('sin conexión: la segunda visita funciona sin red', async p => {
  await p.goto(URL0); await p.evaluate(() => navigator.serviceWorker.ready); await p.waitForFunction(async () => { const c = await caches.open('impostor-v2'); return (await c.keys()).some(k => k.url.includes('palabras.js')); });
  await p.reload(); await p.context().setOffline(true); await p.reload(); await p.click('#btn-home-local'); await p.click('#btn-start'); assert.equal(await activa(p), 'screen-turns');
}, { real: true, sw: true });

(async () => {
  await new Promise(ok => servidor.listen(0, '127.0.0.1', ok)); URL0 = 'http://localhost:' + servidor.address().port + '/';
  navegador = await chromium.launch(); const filtro = process.argv[2] || '', lista = Object.keys(PRUEBAS).filter(n => n.includes(filtro)); let fallos = 0;
  const una = async n => {
    const { fn, opc } = PRUEBAS[n], ctx = await navegador.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: opc.sw ? 'allow' : 'block' }), p = await ctx.newPage(), errs = []; p.setDefaultTimeout(8000);
    p.on('pageerror', e => errs.push(e.message)); if (!opc.real) await ctx.route('**/js/transport.js*', r => r.fulfill({ contentType: 'text/javascript', path: path.join(__dirname, 'transporte-simulado.js') }));
    try { await fn(p); assert.deepEqual(errs, [], 'errores de JavaScript'); console.log('✓ ' + n); } catch (e) { fallos++; console.log('✗ ' + n + '\n    ' + String(e.message).split('\n').slice(0, 14).join('\n    ') + (errs.length ? '\n    JS: ' + errs.join(' | ') : '')); }
    await ctx.close();
  };
  const cola = lista.slice(); await Promise.all([1, 2, 3, 4].map(async () => { while (cola.length) await una(cola.shift()); }));
  await navegador.close(); servidor.close(); console.log((lista.length - fallos) + ' de ' + lista.length + ' correctas'); process.exit(fallos ? 1 : 0);
})();
