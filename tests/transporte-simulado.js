// Sustituye a js/transport.js en las pruebas: una sala de mentira con 6 jugadores, guardada en localStorage para poder recargar la página.
const Transport = (function () {
  const cb = { m: [], j: [], c: [] }, SALA = 'a'.repeat(64);
  let S = JSON.parse(localStorage.getItem('PRUEBA_SALA') || 'null');
  const guardar = () => localStorage.setItem('PRUEBA_SALA', JSON.stringify(S));
  window.ENVIOS = [];
  const jug = () => cb.j.forEach(f => f(S.players)), est = () => cb.m.forEach(f => f({ tipo: 'estado', ...S.state }));
  const rol = () => { const r = S.roles && S.roles.u1; cb.m.forEach(f => f(r ? { tipo: 'rol', ...r } : { tipo: 'rol', vacio: true })); };
  const entra = () => setTimeout(() => { jug(); est(); rol(); }, 30);
  const res = () => ({ transporte: 'firebase', roomId: SALA, uid: 'u1', esAnfitrion: true });
  return {
    get transporte() { return 'firebase'; }, etiqueta: () => '', soportaTomarSala: () => true, ahora: () => Date.now(), miId: () => 'u1',
    async crearSala(n, p, nombre) {
      S = { state: { phase: 'lobby', round: 0 }, roles: null, players: Array.from({ length: 6 }, (_, i) => ({ id: 'u' + (i + 1), nombre: i ? 'P' + (i + 1) : nombre, esAnfitrion: !i, conectado: true, yo: !i })) };
      guardar(); entra(); return res();
    },
    async reanudar() { entra(); return res(); },
    async enviar(destino, m) {
      ENVIOS.push(JSON.parse(JSON.stringify([destino, m]))); if (destino !== 'todos') return;
      const { tipo, ...campos } = m, c = tipo === 'reparto' ? m.estado : campos;
      if (tipo === 'reparto') S.roles = m.roles;
      for (const k in c) { if (c[k] === null) delete S.state[k]; else S.state[k] = c[k]; }
      guardar(); setTimeout(() => { est(); if (tipo === 'reparto') rol(); }, 5);
    },
    tomarSala: async () => {}, salir: async () => {}, cerrarSala: async () => {}, expulsar: async () => {}, leerRoles: async () => S.roles || {},
    alRecibir: f => cb.m.push(f), alCambiarJugadores: f => cb.j.push(f), alConexion: f => cb.c.push(f),
    _S: () => S, _recibir: m => cb.m.forEach(f => f(m))
  };
})();
