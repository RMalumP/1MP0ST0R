// js/ajustes.js — Recuerda en este navegador los nombres, los ajustes de la partida y las categorías elegidas (modo de un solo móvil).
// Los nombres de una sala online no se guardan aquí: solo los que se escriben en «Un solo móvil».
const Ajustes = (function () {
'use strict';
const KEY = 'impostor.ajustes.v1';
const SI_NO = ['hintOn', 'vibrateOn', 'voteOn', 'quickOn', 'hintStaged', 'traitorOn', 'missionOn', 'missionSpicy', 'impKnows', 'timerOn', 'imagesOn', 'customOn'];
const OPCION = {
  gameMode: ['normal', 'multiple', 'escondite', 'bandos', 'preguntas'], hintMode: ['cat', 'inicial', 'desc', 'real'], hintLevel: ['facil', 'media', 'dificil', 'prog'], hintWho: ['imp', 'todos'],
  missionWho: ['todos', 'civiles', 'impostores'], keyCat: ['otra', 'misma'], alcaldeMode: ['random', 'rotate', 'host'], pregModo: ['A', 'B'], pregTurno: ['azar', 'turnos'], pregNivel: ['f', 'm', 'd', 'mix', 'prog'], quickSecs: [45, 60, 90]
};
const entre = (v, a, b, def) => Number.isFinite(v) ? Math.max(a, Math.min(b, Math.round(v))) : def;
let t = null, ultimo = '';
function leer() { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; } }
function guardar() {
  clearTimeout(t); t = null;
  const online = typeof Online !== 'undefined' && Online.active;
  if (online && !Online.isHost) return;
  const antes = leer(), o = { nombres: online ? antes.nombres : playerNames.map(n => String(n).slice(0, 24)), imp: state.numImpostors, multi: state.multiWordCount, seg: state.timerSeconds, noCats: CATEGORIES.filter(c => !state.selectedCats.has(c.id)).map(c => c.id), cats: [...state.selectedCats] };
  if (state.customOn) { o.cats = catsAntes; o.noCats = CATEGORIES.filter(c => !catsAntes.includes(c.id)).map(c => c.id); } // «Personalizada» vacía la selección: se guarda la anterior
  SI_NO.concat(Object.keys(OPCION)).forEach(k => { o[k] = state[k]; });
  const txt = JSON.stringify(o); if (txt === ultimo) return;
  try { localStorage.setItem(KEY, txt); ultimo = txt; } catch (e) { /* sin almacenamiento: no se recuerda */ }
}
function pronto() { clearTimeout(t); t = setTimeout(guardar, 300); }
function cargar() {
  const o = leer();
  SI_NO.forEach(k => { if (typeof o[k] === 'boolean') state[k] = o[k]; });
  Object.keys(OPCION).forEach(k => { if (OPCION[k].includes(o[k])) state[k] = o[k]; });
  if (Array.isArray(o.nombres) && o.nombres.length >= 3) { playerNames = o.nombres.slice(0, MAX_JUGADORES).map(n => String(n || '').slice(0, 24)); setPlayers(playerNames.length); }
  state.timerSeconds = entre(o.seg, 10, 3600, state.timerSeconds); state.multiWordCount = entre(o.multi, 2, 5, state.multiWordCount); state.numImpostors = entre(o.imp, 1, MAX_JUGADORES, state.numImpostors);
  if (Array.isArray(o.cats) && Array.isArray(o.noCats)) { // las categorías que no existían al guardar quedan como vengan de serie
    CATEGORIES.forEach(c => { if (o.cats.includes(c.id)) state.selectedCats.add(c.id); else if (o.noCats.includes(c.id)) state.selectedCats.delete(c.id); });
  }
  if (state.gameMode === 'bandos' || state.gameMode === 'preguntas') state.customOn = false;
  if (state.customOn) { catsAntes = [...state.selectedCats]; state.selectedCats.clear(); }
  sincronizarAjustes();
}
cargar();
['click', 'change', 'input'].forEach(ev => $('screen-setup').addEventListener(ev, pronto));
window.addEventListener('pagehide', () => { if (t) guardar(); });
return { guardar };
})();
