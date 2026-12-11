'use strict';
// Recibe la respuesta de Google y se la pasa a la app (misma web) por localStorage.
// El permiso caduca en 1 hora y solo sirve para los archivos que crea la propia app.
(function () {
  const p = new URLSearchParams(location.hash.slice(1));
  const esperado = localStorage.getItem('gd-estado');
  localStorage.removeItem('gd-estado');
  history.replaceState(null, '', location.pathname); // quita el permiso de la barra de direcciones
  const ok = p.get('access_token') && esperado && p.get('state') === esperado;
  if (ok) {
    localStorage.setItem('gd-token', JSON.stringify({ token: p.get('access_token'), exp: Date.now() + Number(p.get('expires_in') || 3600) * 1000 }));
    document.getElementById('t').textContent = '✅ Conectado con Google Drive';
  } else {
    localStorage.setItem('gd-error', p.get('error') || 'estado');
    document.getElementById('t').textContent = 'No se ha podido conectar';
  }
  setTimeout(() => { try { window.close(); } catch (_) {} }, 600);
})();
