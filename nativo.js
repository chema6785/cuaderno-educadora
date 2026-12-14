'use strict';
/* Solo para la APK de Android (Capacitor). En la web y en el programa del ordenador no hace nada.
   - Avisos con alarmas de Android: suenan aunque la app esté cerrada o el móvil bloqueado.
   - Compartir y guardar archivos (copias, paquetes, informes) con el menú de Android.
   - Conectar con Google Drive abriendo Chrome y volviendo a la app.
   - Botón «atrás» de Android y aviso de versión nueva de la APK. */
(function () {
  const C = window.Capacitor;
  if (!C || !C.isNativePlatform || !C.isNativePlatform()) return;
  const P = C.Plugins;
  const WEB = 'https://chema6785.github.io/cuaderno-educadora/';
  const APK = 'https://github.com/chema6785/cuaderno-educadora/releases/download/apk/cuaderno-educadora.apk';
  const N = window.nativo = { apk: true, redirectOAuth: WEB + 'oauth.html' };

  // ---------- Compartir (Parte de Teams, Relevo, mensajes…) ----------
  navigator.share = async d => {
    try { await P.Share.share({ title: d.title, text: d.text, dialogTitle: 'Compartir' }); }
    catch (e) { const x = new Error('cancelado'); x.name = 'AbortError'; throw x; }
  };

  // ---------- Guardar archivos: se crean dentro de la app y se abre «Compartir» (Drive, Archivos, WhatsApp…) ----------
  N.guardarArchivo = async (texto, nombre) => {
    const r = await P.Filesystem.writeFile({ path: nombre, data: texto, directory: 'CACHE', encoding: 'utf8' });
    try { await P.Share.share({ title: nombre, files: [r.uri], dialogTitle: 'Guardar o enviar ' + nombre }); } catch (_) {}
    return true;
  };

  // ---------- Google Drive: el permiso se pide en Chrome y vuelve con cuadernoedu://oauth ----------
  N.abrirOAuth = url => P.Browser.open({ url });
  function recibir(u) {
    if (!u || !/^cuadernoedu:\/\/oauth/i.test(u)) return;
    P.Browser.close().catch(() => {});
    const p = new URLSearchParams((u.split('?')[1] || '').split('#')[0] || u.split('#')[1] || '');
    const esperado = localStorage.getItem('gd-estado');
    localStorage.removeItem('gd-estado');
    if (p.get('access_token') && esperado && p.get('state') === esperado)
      localStorage.setItem('gd-token', JSON.stringify({ token: p.get('access_token'), exp: Date.now() + Number(p.get('expires_in') || 3600) * 1000 }));
    else localStorage.setItem('gd-error', p.get('error') || 'estado');
  }
  P.App.addListener('appUrlOpen', d => recibir(d && d.url));
  P.App.getLaunchUrl().then(d => d && recibir(d.url)).catch(() => {});

  // ---------- Avisos con alarmas de Android ----------
  const LN = P.LocalNotifications;
  LN.createChannel({ id: 'avisos', name: 'Avisos del centro', description: 'Parte, comidas, duchas, medicación y citas', importance: 5, visibility: 1, vibration: true }).catch(() => {});
  LN.addListener('localNotificationActionPerformed', a => {
    const k = a && a.notification && a.notification.extra && a.notification.extra.k;
    if (typeof abrirDesdeAviso === 'function') abrirDesdeAviso(k || '');
  });
  N.pedirPermiso = async () => { try { return (await LN.requestPermissions()).display === 'granted'; } catch (_) { return false; } };
  N.permiso = async () => { try { return (await LN.checkPermissions()).display; } catch (_) { return 'no'; } };
  let ultimo = '', tProg = null;
  // lista: [{ cuando (ms), titulo, cuerpo, k }]
  N.programarAvisos = lista => { clearTimeout(tProg); tProg = setTimeout(() => programar(lista), 1500); };
  async function programar(lista) {
    const clave = JSON.stringify(lista);
    if (clave === ultimo) return;
    ultimo = clave;
    try {
      const pend = (await LN.getPending()).notifications || [];
      if (pend.length) await LN.cancel({ notifications: pend.map(n => ({ id: n.id })) });
      if (!lista.length) return;
      if ((await N.permiso()) !== 'granted') return;
      await LN.schedule({ notifications: lista.slice(0, 400).map((e, i) => ({
        id: i + 1, title: e.titulo, body: e.cuerpo, channelId: 'avisos', extra: { k: e.k || '' },
        schedule: { at: new Date(e.cuando), allowWhileIdle: true },
      })) });
    } catch (_) { ultimo = ''; }
  }
  N.probar = async () => {
    if ((await N.permiso()) !== 'granted' && !(await N.pedirPermiso())) return false;
    await LN.schedule({ notifications: [{ id: 9999, title: '🔔 Aviso de prueba', body: 'Así sonarán los avisos, aunque la app esté cerrada.', channelId: 'avisos', schedule: { at: new Date(Date.now() + 5000), allowWhileIdle: true } }] });
    return true;
  };

  // ---------- Botón «atrás» de Android ----------
  P.App.addListener('backButton', () => {
    const d = [...document.querySelectorAll('dialog[open]')].pop();
    if (d) { d.close(); return; }
    try {
      if (typeof S === 'object' && typeof render === 'function' && !document.querySelector('#app.hidden') && (S.view !== 'inicio' || S.childId)) {
        if (S.childId && S.view === 'nino') { S.childId = null; S.view = 'ninos'; } else { S.view = 'inicio'; S.childId = null; }
        render(); return;
      }
    } catch (_) {}
    P.App.minimizeApp();
  });

  // ---------- Barra de arriba del color de la app ----------
  try { P.StatusBar.setBackgroundColor({ color: '#154c4a' }); P.StatusBar.setStyle({ style: 'DARK' }); } catch (_) {}

  // ---------- Huella con el lector de Android ----------
  // En la app de Android no existe la «llave de acceso» del navegador. Aquí la contraseña se guarda
  // cifrada en el almacén seguro de Android (Keystore), solo para esta app, y para usarla se pide la huella.
  const BIO = P.NativeBiometric, SRV = 'es.cuadernoeducadora.app';
  const pedirHuella = titulo => BIO.verifyIdentity({ title: titulo, subtitle: 'Cuaderno Educadora', negativeButtonText: 'Usar contraseña', maxAttempts: 5 });
  if (BIO && window.api) {
    window.api.huella = {
      apk: true,
      disponible: async () => { try { return !!(await BIO.isAvailable()).isAvailable; } catch (_) { return false; } },
      activa: async () => localStorage.getItem('huella-apk') === '1',
      activar: async pw => {
        if (!(await window.api.comprobarPw(pw))) return { ok: false, error: 'La contraseña no es correcta.' };
        try { await pedirHuella('Activar la huella'); } catch (_) { return { ok: false, error: 'Cancelado o huella no reconocida.' }; }
        try { await BIO.setCredentials({ username: 'cuaderno', password: pw, server: SRV }); }
        catch (e) { return { ok: false, error: 'No se pudo guardar (' + (e.message || e) + ').' }; }
        localStorage.setItem('huella-apk', '1');
        return { ok: true };
      },
      desbloquear: async () => {
        try { await pedirHuella('Abrir el cuaderno'); return (await BIO.getCredentials({ server: SRV })).password || null; }
        catch (_) { return null; }
      },
      desactivar: async () => { try { await BIO.deleteCredentials({ server: SRV }); } catch (_) {} localStorage.removeItem('huella-apk'); },
    };
    // Al cambiar la contraseña, la guardada para la huella deja de valer
    const cambiar = window.api.changePassword;
    window.api.changePassword = async (...a) => {
      const r = await cambiar(...a);
      if (r.ok && localStorage.getItem('huella-apk') === '1') { await window.api.huella.desactivar(); r.huellaDesactivada = true; }
      return r;
    };
  }

  // ---------- ¿Hay una APK nueva? (mira la versión publicada en la web) ----------
  const num = v => String(v).split('.').map(Number);
  const mayor = (a, b) => { const x = num(a), y = num(b); for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0); return false; };
  N.versionNueva = async actual => {
    // Se mira la APK ya publicada (su versión va en el título), no la web: así no avisa mientras se está fabricando
    try { const r = await (await fetch('https://api.github.com/repos/chema6785/cuaderno-educadora/releases/tags/apk', { cache: 'no-store' })).json();
      const v = (String(r.name || '').match(/(\d+\.\d+\.\d+)/) || [])[1]; return v && mayor(v, actual) ? v : null; }
    catch (_) { return null; }
  };
  N.descargarApk = () => P.Browser.open({ url: APK });
})();
