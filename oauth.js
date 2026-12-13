'use strict';
// Recibe la respuesta de Google y se la pasa a la app (misma web) por localStorage.
// El permiso caduca en 1 hora y solo sirve para los archivos que crea la propia app.
(function () {
  const p = new URLSearchParams(location.hash.slice(1));
  // Viene de la APK de Android: se devuelve el permiso a la app (cuadernoedu://)
  if ((p.get('state') || '').startsWith('apk')) {
    history.replaceState(null, '', location.pathname);
    const q = new URLSearchParams();
    for (const k of ['access_token', 'expires_in', 'state', 'error']) if (p.get(k)) q.set(k, p.get(k));
    const url = /Android/i.test(navigator.userAgent) ? 'intent://oauth?' + q + '#Intent;scheme=cuadernoedu;package=es.cuadernoeducadora.app;end' : 'cuadernoedu://oauth?' + q;
    document.getElementById('t').textContent = 'Volviendo al Cuaderno…';
    const b = document.getElementById('p'); b.innerHTML = ''; const a = document.createElement('a'); a.href = url; a.textContent = 'Toca aquí para volver a la app';
    a.style.cssText = 'display:inline-block;margin-top:10px;padding:14px 22px;background:#154c4a;color:#fff;border-radius:12px;text-decoration:none;font-weight:600'; b.appendChild(a);
    location.href = url;
    return;
  }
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
