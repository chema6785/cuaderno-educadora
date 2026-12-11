'use strict';
/* Versión móvil / navegador: implementa window.api con IndexedDB + WebCrypto.
   En el programa de escritorio (Electron) window.api ya existe y este archivo no hace nada.
   Formato del archivo cifrado idéntico al del PC: PBKDF2-SHA256 + AES-256-GCM. */
(function () {
  if (window.api) return;

  const ITER = 600000, MAX_COPIAS = 15;
  const te = new TextEncoder(), td = new TextDecoder();

  // ---------- IndexedDB (clave → valor) ----------
  let dbp = null;
  function db() {
    return dbp ||= new Promise((res, rej) => {
      const r = indexedDB.open('cuaderno-educadora', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('kv');
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    });
  }
  async function tx(modo, fn) {
    const d = await db();
    return new Promise((res, rej) => {
      const t = d.transaction('kv', modo), st = t.objectStore('kv');
      const r = fn(st);
      t.oncomplete = () => res(r && 'result' in r ? r.result : undefined);
      t.onerror = () => rej(t.error);
    });
  }
  const get = k => tx('readonly', s => s.get(k));
  const set = (k, v) => tx('readwrite', s => s.put(v, k));
  const del = k => tx('readwrite', s => s.delete(k));
  const keys = () => tx('readonly', s => s.getAllKeys());

  // ---------- Base64 ----------
  function b64(buf) {
    const u = new Uint8Array(buf); let s = '';
    for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000));
    return btoa(s);
  }
  function unb64(s) { const b = atob(s), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; }

  // ---------- Cifrado ----------
  async function derivar(pw, salt, iter) {
    const base = await crypto.subtle.importKey('raw', te.encode(pw), 'PBKDF2', false, ['deriveKey']);
    return crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: iter, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  }
  async function cifrar(obj, k, salt) {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, k, te.encode(JSON.stringify(obj))));
    return JSON.stringify({
      formato: 'cuaderno-educadora', v: 2, kdf: 'pbkdf2', iter: ITER,
      salt: b64(salt), iv: b64(iv), tag: b64(ct.slice(-16)), data: b64(ct.slice(0, -16)),
    });
  }
  async function descifrar(texto, pw) {
    const f = JSON.parse(texto);
    if (f.formato !== 'cuaderno-educadora') throw new Error('no-valido');
    if ((f.kdf || 'scrypt') !== 'pbkdf2') throw new Error('formato-antiguo');
    const salt = unb64(f.salt), k = await derivar(pw, salt, f.iter || ITER);
    const data = unb64(f.data), tag = unb64(f.tag), todo = new Uint8Array(data.length + tag.length);
    todo.set(data); todo.set(tag, data.length);
    const plano = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(f.iv) }, k, todo);
    return { data: JSON.parse(td.decode(plano)), key: k, salt, iter: f.iter };
  }

  // ---------- Huella (WebAuthn + extensión PRF) ----------
  // La huella desbloquea una «llave de acceso» del móvil que devuelve un secreto (PRF).
  // Con ese secreto se cifra la contraseña del cuaderno y se guarda aquí. Sin la huella,
  // lo guardado es ilegible; los datos siguen cifrados con la contraseña como siempre.
  async function clavePrf(secreto) {
    const base = await crypto.subtle.importKey('raw', secreto, 'HKDF', false, ['deriveKey']);
    return crypto.subtle.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt: te.encode('cuaderno-educadora-huella'), info: te.encode('v1') },
      base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  }
  async function pedirPrf(idCred, entrada) {
    const a = await navigator.credentials.get({ publicKey: {
      challenge: crypto.getRandomValues(new Uint8Array(32)),
      allowCredentials: [{ type: 'public-key', id: idCred }],
      userVerification: 'required', timeout: 60000,
      extensions: { prf: { eval: { first: entrada } } },
    } });
    return a.getClientExtensionResults().prf?.results?.first || null;
  }
  const huella = {
    disponible: async () => {
      try { return !!window.PublicKeyCredential && await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable(); }
      catch (_) { return false; }
    },
    activa: async () => !!(await get('huella')),
    activar: async pw => {
      try { await descifrar(await get('datos'), pw); } catch (_) { return { ok: false, error: 'La contraseña no es correcta.' }; }
      const entrada = crypto.getRandomValues(new Uint8Array(32));
      let cred;
      try {
        cred = await navigator.credentials.create({ publicKey: {
          rp: { name: 'Cuaderno Educadora', id: location.hostname },
          user: { id: crypto.getRandomValues(new Uint8Array(16)), name: 'cuaderno', displayName: 'Cuaderno Educadora' },
          challenge: crypto.getRandomValues(new Uint8Array(32)),
          pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
          authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required', residentKey: 'preferred' },
          extensions: { prf: { eval: { first: entrada } } }, timeout: 60000,
        } });
      } catch (e) { return { ok: false, error: e.name === 'NotAllowedError' ? 'Cancelado.' : 'No se pudo registrar la huella (' + e.name + ').' }; }
      const ext = cred.getClientExtensionResults();
      if (ext.prf && ext.prf.enabled === false) return { ok: false, error: 'noprf' };
      let secreto = ext.prf?.results?.first;
      try { if (!secreto) secreto = await pedirPrf(cred.rawId, entrada); }
      catch (e) { return { ok: false, error: e.name === 'NotAllowedError' ? 'Cancelado.' : 'No se pudo comprobar la huella.' }; }
      if (!secreto) return { ok: false, error: 'noprf' };
      const iv = crypto.getRandomValues(new Uint8Array(12));
      const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await clavePrf(secreto), te.encode(pw));
      await set('huella', { id: b64(cred.rawId), entrada: b64(entrada), iv: b64(iv), ct: b64(ct) });
      return { ok: true };
    },
    // Devuelve la contraseña si la huella es correcta, o null
    desbloquear: async () => {
      const h = await get('huella'); if (!h) return null;
      try {
        const secreto = await pedirPrf(unb64(h.id), unb64(h.entrada));
        if (!secreto) return null;
        const pw = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(h.iv) }, await clavePrf(secreto), unb64(h.ct));
        return td.decode(pw);
      } catch (_) { return null; }
    },
    desactivar: () => del('huella'),
  };

  let key = null, salt = null;
  const hoy = () => new Date().toISOString().slice(0, 10);

  async function copiaDiaria() {
    const actual = await get('datos'); if (!actual) return;
    const k = 'copia-' + hoy();
    if (!(await get(k))) await set(k, actual);
    const copias = (await keys()).filter(x => String(x).startsWith('copia-')).sort();
    while (copias.length > MAX_COPIAS) await del(copias.shift());
  }

  function descargar(texto, nombre) {
    const url = URL.createObjectURL(new Blob([texto], { type: 'application/octet-stream' }));
    const a = document.createElement('a'); a.href = url; a.download = nombre;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  }

  window.api = {
    esWeb: true,
    huella,
    exists: async () => !!(await get('datos')),
    create: async pw => {
      if (await get('datos')) throw new Error('Ya existe un cuaderno');
      if (!pw || pw.length < 6) throw new Error('La contraseña debe tener al menos 6 caracteres');
      salt = crypto.getRandomValues(new Uint8Array(16));
      key = await derivar(pw, salt, ITER);
      const data = { version: 1, ninos: [], notas: [], recordatorios: [], ajustes: { educadora: '', centro: '', bloqueoMin: 3 } };
      await set('datos', await cifrar(data, key, salt));
      try { await navigator.storage?.persist?.(); } catch (_) {}
      return data;
    },
    unlock: async pw => {
      try {
        const r = await descifrar(await get('datos'), pw);
        if (r.iter !== ITER) { salt = crypto.getRandomValues(new Uint8Array(16)); key = await derivar(pw, salt, ITER); await set('datos', await cifrar(r.data, key, salt)); }
        else { key = r.key; salt = r.salt; }
        try { await copiaDiaria(); } catch (_) {}
        try { await navigator.storage?.persist?.(); } catch (_) {}
        return { ok: true, data: r.data };
      } catch (_) { return { ok: false }; }
    },
    save: async d => {
      if (!key) throw new Error('Cuaderno bloqueado');
      await set('datos', await cifrar(d, key, salt));
      return true;
    },
    lock: async () => { key = null; salt = null; return true; },
    changePassword: async (viejo, nuevo, d) => {
      try { await descifrar(await get('datos'), viejo); } catch (_) { return { ok: false, error: 'La contraseña actual no es correcta' }; }
      if (!nuevo || nuevo.length < 6) return { ok: false, error: 'La nueva contraseña debe tener al menos 6 caracteres' };
      salt = crypto.getRandomValues(new Uint8Array(16));
      key = await derivar(nuevo, salt, ITER);
      await set('datos', await cifrar(d, key, salt));
      const teniaHuella = !!(await get('huella'));
      if (teniaHuella) await del('huella'); // guardaba la contraseña antigua: hay que volver a activarla
      return { ok: true, huellaDesactivada: teniaHuella };
    },
    exportBackup: async () => {
      descargar(await get('datos'), `copia-cuaderno-${hoy()}.enc`);
      return 'Descargas';
    },
    pickBackup: () => new Promise(res => {
      const i = document.createElement('input');
      i.type = 'file'; i.accept = '.enc,application/octet-stream,*/*';
      i.onchange = () => res(i.files[0] || null);
      i.addEventListener('cancel', () => res(null));
      i.click();
    }),
    importBackup: async (archivo, pw) => {
      if (!key) throw new Error('Cuaderno bloqueado');
      try {
        const r = await descifrar(await archivo.text(), pw);
        await set('antes-de-importar', await get('datos'));
        return { ok: true, data: r.data };
      } catch (e) { return { ok: false, antiguo: e.message === 'formato-antiguo' }; }
    },
    // Abre el informe en una pestaña y lanza Imprimir → «Guardar como PDF»
    pdf: (html, nombre) => {
      const w = window.open('', '_blank');
      if (!w) return false;
      w.document.open(); w.document.write(html); w.document.close();
      w.document.title = nombre.replace(/\.pdf$/i, '');
      setTimeout(() => { try { w.focus(); w.print(); } catch (_) {} }, 500);
      return true;
    },
    dataFolder: null,
  };

  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
  }
})();
