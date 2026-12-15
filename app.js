'use strict';
/* Cuaderno Educadora — interfaz. Todo el estado vive en `D` y se guarda cifrado vía window.api. */

// ======================= Constantes =======================
const VERSION_APP = '1.44.1'; // igual que package.json (preparar-web.js lo comprueba)
const ETIQUETAS = ['Conducta', 'Escuela', 'Salud', 'Emocional', 'Familia', 'Idioma', 'Convivencia', 'Logro', 'Ocio', 'Documentación'];
const ANIMOS = {
  1: { face: '😢', txt: 'Muy mal' },
  2: { face: '😟', txt: 'Mal' },
  3: { face: '😐', txt: 'Normal' },
  4: { face: '🙂', txt: 'Bien' },
  5: { face: '😄', txt: 'Muy bien' },
};
const AREAS = ['Idioma', 'Autonomía', 'Hábitos', 'Escuela', 'Emocional', 'Social', 'Salud', 'Otro'];
const NIVELES_ES = ['Sin conocimientos', 'A1 – Inicial', 'A2 – Básico', 'B1 – Intermedio', 'B2 – Avanzado', 'Nativo / fluido'];
const DOCS = ['Pasaporte', 'NIE / TIE', 'Tarjeta sanitaria', 'Empadronamiento', 'Cédula de inscripción', 'Otro'];
const ROLES = ['Tutor/a legal', 'Trabajador/a social', 'Colegio', 'Centro de salud', 'Abogado/a', 'Psicólogo/a', 'Familia', 'Otro'];
const RESENA = ['Sí', 'No', 'Pendiente'];
const LUGARES = ['Fez', 'Tánger', 'Tetuán', 'Castillejos (Fnideq)', 'Rincón (M\'diq)', 'Nador', 'Alhucemas', 'Larache', 'Alcazarquivir', 'Chauen', 'Casablanca', 'Rabat', 'Salé', 'Kenitra', 'Mequinez', 'Marrakech', 'Uchda', 'Beni Mellal', 'Agadir', 'Taza'];
const COLORES = ['#1f6f6b', '#c9533d', '#7a5aa6', '#c88a1e', '#2f6fa3', '#4c8a3f', '#a24a7a', '#5d6b75'];

// ======================= Estado =======================
let D = null;                 // datos descifrados
const S = { view: 'inicio', childId: null, tab: 'ficha', filtroNinos: 'activos', ordenNinos: 'nombre', busqueda: '', filtroEtiqueta: '', verHechos: false };

// ======================= Utilidades =======================
const $ = s => document.querySelector(s);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const hoyISO = () => isoDate(new Date());
function isoDate(d) { const z = new Date(d.getTime() - d.getTimezoneOffset() * 60000); return z.toISOString().slice(0, 10); }
function addDays(iso, n) { const d = new Date(iso + 'T12:00:00'); d.setDate(d.getDate() + n); return isoDate(d); }
function fmtFecha(iso, largo) {
  if (!iso) return '';
  const d = new Date(iso + 'T12:00:00');
  return d.toLocaleDateString('es-ES', largo ? { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' } : { day: 'numeric', month: 'short', year: 'numeric' });
}
// Cama: número + letra (54A). Ordena 2B < 10A < 54A < 54B; los que no tienen cama, al final.
function porCama(a, b) {
  const p = n => { const m = /^(\d+)\s*([A-Z]*)/i.exec(n.ubicacion || ''); return m ? [Number(m[1]), m[2].toUpperCase()] : [Infinity, n.ubicacion || '']; };
  const [na, la] = p(a), [nb, lb] = p(b);
  return na - nb || la.localeCompare(lb) || nombreNino(a).localeCompare(nombreNino(b), 'es');
}
// Litera: número + letra; A = cama de arriba, B = cama de abajo
function cama(u) { const m = /^(\d+)([A-Z]*)$/i.exec(u || ''); return m ? { num: m[1], letra: m[2].toUpperCase() } : null; }
function textoCama(u) {
  const c = cama(u);
  if (!c) return u || '';
  return u + (c.letra === 'A' ? ' · arriba' : c.letra === 'B' ? ' · abajo' : '');
}
function fmtNum(iso) { if (!iso) return ''; const [a, m, d] = iso.split('-'); return `${d}/${m}/${a}`; }
function textoDocs(n) { return n.documentos.length ? n.documentos.map(d => d.tipo + (d.nota ? ` (${d.nota})` : '')).join(', ') : 'Sin documentación'; }
function textoResena(n) {
  if (!n.resenado && !n.nie) return '';
  const r = n.resenado || 'Sí';
  return r + (r === 'Sí' && n.nie ? ` · NIE ${n.nie}` : '') + (r === 'Sí' && n.fechaResena ? ` (${fmtNum(n.fechaResena)})` : '');
}
// NIE que dan en la reseña: letra X/Y/Z + 7 cifras + letra (admite espacios o guiones)
function nieDeTexto(s) {
  const m = /\b([XYZ])\s*-?\s*(\d{7})\s*-?\s*([A-Z])\b/i.exec(s || '');
  return m ? (m[1] + m[2] + m[3]).toUpperCase() : '';
}
// Camas del centro: literas 1..N (cada una A y B) menos las que están fuera de uso (Ajustes)
function camasCentro() {
  const N = Math.min(Number(D?.ajustes?.literas) || 0, 500);
  if (!N) return null;
  const fuera = new Set(String(D.ajustes.camasFuera || '').toUpperCase().split(/[\s,;]+/).filter(Boolean));
  const todas = [];
  for (let i = 1; i <= N; i++) for (const l of ['A', 'B']) if (!fuera.has(i + l)) todas.push(i + l);
  const ocup = new Map();
  for (const n of D.ninos) if (!n.baja && n.ubicacion && !ocup.has(n.ubicacion.toUpperCase())) ocup.set(n.ubicacion.toUpperCase(), n);
  const libres = todas.filter(c => !ocup.has(c));
  return {
    total: todas.length, todas, ocup, libres, fuera, ocupadas: todas.length - libres.length,
    fueraDeRango: D.ninos.filter(n => !n.baja && n.ubicacion && !todas.includes(n.ubicacion.toUpperCase())),
    sinCama: D.ninos.filter(n => !n.baja && !n.ubicacion),
  };
}
function abrirMapaCamas() {
  const cc = camasCentro();
  if (!cc) { S.view = 'ajustes'; render(); return toast('Primero indica en Ajustes cuántas literas tiene el centro'); }
  const N = Number(D.ajustes.literas);
  let html = '';
  const mods = modulos();
  for (let i = 1; i <= N; i++) for (const l of ['A', 'B']) {
    const mi = l === 'A' && mods.find(m => Number(m.desde) === i);
    if (mi) html += `<div class="grupo-litera" style="grid-column:1/-1;margin-top:6px">${esc(mi.nombre)} · literas ${mi.desde}–${mi.hasta}</div>`;
    const c = i + l, n = cc.ocup.get(c);
    if (cc.fuera.has(c)) html += `<div class="rec-tile cama-fuera" title="Fuera de uso"><b>${c}</b><span class="rec-nom">fuera de uso</span></div>`;
    else if (n) html += `<button type="button" class="rec-tile on" data-action="camaANino" data-id="${n.id}" title="${esc(nombreNino(n))}"><b>${c}</b><span class="rec-nom">${esc(nombreNino(n))}</span></button>`;
    else html += `<button type="button" class="rec-tile cama-libre" data-action="nuevoEnCama" data-cama="${c}" title="Crear un niño en esta cama"><b>${c}</b><span class="rec-nom">libre · +</span></button>`;
  }
  const extra = [
    cc.sinCama.length ? `<strong>${cc.sinCama.length}</strong> sin cama asignada: ${cc.sinCama.map(n => esc(nombreNino(n))).join(', ')}` : '',
    cc.fueraDeRango.length ? `<strong>${cc.fueraDeRango.length}</strong> con una cama que no está en la lista: ${cc.fueraDeRango.map(n => `${esc(nombreNino(n))} (${esc(n.ubicacion)})`).join(', ')}` : '',
  ].filter(Boolean).map(x => `<p class="tiny" style="margin:8px 0 0;color:var(--coral)">⚠ ${x}</p>`).join('');
  modal({
    titulo: '🛏 Mapa de camas', ok: 'Cerrar',
    cuerpo: `<div class="rec-num" style="margin-bottom:6px"><b>${cc.libres.length}</b> libres <span>· ${cc.ocupadas} ocupadas · ${cc.total} camas</span></div>
      <p class="muted tiny" style="margin:0 0 12px">Toca una cama libre para dar de alta a un niño en ella, o una ocupada para abrir su ficha.</p>
      <div class="rec-grid mapa-camas">${html}</div>${extra}`,
  });
}
function diasEntre(a, b) { return Math.round((new Date(b + 'T12:00:00') - new Date(a + 'T12:00:00')) / 86400000); }
function edad(n) {
  if (n.fechaNacimiento) {
    const b = new Date(n.fechaNacimiento + 'T12:00:00'), t = new Date();
    let e = t.getFullYear() - b.getFullYear();
    if (t.getMonth() < b.getMonth() || (t.getMonth() === b.getMonth() && t.getDate() < b.getDate())) e--;
    return `${e} años`;
  }
  if (n.anioNacimiento) {
    const e = new Date().getFullYear() - Number(n.anioNacimiento);
    return `${e - 1}-${e} años (nac. ${n.anioNacimiento})`;
  }
  return n.edadEstimada ? `${n.edadEstimada} años (aprox.)` : '';
}
// Fecha de nacimiento para mostrar: completa, o solo el año (pendiente)
function textoNacimiento(n) {
  if (n.fechaNacimiento) return `${fmtNum(n.fechaNacimiento)} (${edad(n)})`;
  if (n.anioNacimiento) return `Año ${n.anioNacimiento}, falta día y mes (${edad(n).replace(/ \(nac\. \d+\)/, '')})`;
  return '';
}
// «CNP» → «Policía Nacional (CNP)», etc.
function quienTrajo(s) {
  s = (s || '').trim(); if (!s) return '';
  const t = sinTildes(s);
  if (/\bcnp\b|policia nacional|\bpn\b/.test(t)) return 'Policía Nacional (CNP)';
  if (/guardia civil|\bgc\b|benemerita/.test(t)) return 'Guardia Civil';
  if (/policia local|\bpl\b|policia municipal/.test(t)) return 'Policía Local';
  if (/cruz roja/.test(t)) return 'Cruz Roja';
  if (/fiscal/.test(t)) return 'Fiscalía de Menores';
  return s.charAt(0).toUpperCase() + s.slice(1);
}
function traidoPorDe(t) {
  const m = /\b(?:tra[ií]d[oa]s?|trasladad[oa]s?|acompa[ñn]ad[oa]s?|llevad[oa]s?)\s+(?:por|de)\s+(?:la\s+|el\s+|los\s+)?([^\n\r,.;(]+)/i.exec(t || '');
  return m ? quienTrajo(m[1].split(/\s+(?:el d[ií]a|a las|sobre las|hoy|ayer)\b/i)[0]) : '';
}
function nombreNino(n) { return n ? (n.nombre || n.codigo || 'Sin nombre') : ''; }
function iniciales(n) {
  const t = nombreNino(n).trim().split(/\s+/);
  return ((t[0]?.[0] || '?') + (t[1]?.[0] || '')).toUpperCase();
}
function colorNino(n) { let h = 0; for (const c of n.id) h = (h * 31 + c.charCodeAt(0)) >>> 0; return COLORES[h % COLORES.length]; }
// ---------- Tema claro / oscuro (solo en este dispositivo: localStorage «tema» = auto | claro | oscuro) ----------
// Los colores fijos de styles.css se pasan a oscuro al vuelo: fondos claros → oscuros, letra oscura → clara.
// Los colores intermedios (verde de los botones, rojo, ámbar) se quedan. Las variables van en styles.css (html.oscuro).
const temaGuardado = () => localStorage.getItem('tema') || 'auto';
const mqOscuro = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;
function aplicarTema() {
  const t = temaGuardado(), osc = t === 'oscuro' || (t === 'auto' && !!mqOscuro?.matches);
  if (osc) prepararOscuro();
  document.documentElement.classList.toggle('oscuro', osc);
  return osc;
}
let oscuroListo = false;
function prepararOscuro() {
  if (oscuroListo) return; oscuroListo = true;
  const PROPS = ['background-color', 'color', 'border-top-color', 'border-right-color', 'border-bottom-color', 'border-left-color', 'outline-color'];
  const NOMBRES = { white: [255, 255, 255], black: [0, 0, 0] };
  const rgb = v => {
    v = v.trim();
    if (NOMBRES[v]) return [...NOMBRES[v], 1];
    let m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(v);
    if (m) { let h = m[1]; if (h.length === 3) h = [...h].map(c => c + c).join(''); return [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16)).concat(1); }
    m = /^rgba?\(([^)]+)\)$/.exec(v); if (!m) return null;
    const p = m[1].split(/[\s,/]+/).filter(Boolean).map(Number);
    return p.length >= 3 && p.every(x => !isNaN(x)) ? [p[0], p[1], p[2], p.length > 3 ? p[3] : 1] : null;
  };
  const aHsl = ([r, g, b]) => { r /= 255; g /= 255; b /= 255; const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2; let h = 0, s = 0;
    if (mx !== mn) { const d = mx - mn; s = l > .5 ? d / (2 - mx - mn) : d / (mx + mn); h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; h /= 6; }
    return [h * 360, s * 100, l * 100]; };
  const conv = (prop, v) => {
    const c = rgb(v); if (!c || c[3] === 0) return null;
    const [h, sa, l] = aHsl(c), a = c[3] < 1 ? ` / ${c[3]}` : '';
    if (prop === 'background-color' && l > 80) return `hsl(${h.toFixed(0)} ${(sa * .35).toFixed(0)}% ${(13 + (100 - l) * .5).toFixed(1)}%${a})`;
    if (prop === 'color' && l < 42) return `hsl(${h.toFixed(0)} ${(sa * .6).toFixed(0)}% ${(90 - l * .4).toFixed(1)}%${a})`;
    if (prop !== 'background-color' && prop !== 'color' && l > 70) return `hsl(${h.toFixed(0)} ${(sa * .3).toFixed(0)}% 27%${a})`;
    return null;
  };
  const partir = sel => { const out = []; let d = 0, cur = ''; for (const ch of sel) { if (ch === '(') d++; if (ch === ')') d--; if (ch === ',' && !d) { out.push(cur); cur = ''; } else cur += ch; } out.push(cur); return out.map(x => x.trim()).filter(Boolean); };
  const pref = sel => partir(sel).map(x => x.startsWith(':root') ? null : /^html\b/.test(x) ? x.replace(/^html/, 'html.oscuro') : 'html.oscuro ' + x).filter(Boolean).join(', ');
  const recorrer = reglas => { let css = '';
    for (const rl of reglas) {
      if (rl.cssRules && rl.conditionText !== undefined && rl.media) { const dentro = recorrer(rl.cssRules); if (dentro) css += `@media ${rl.conditionText}{${dentro}}`; continue; }
      if (!rl.selectorText || !rl.style) continue;
      const decl = PROPS.map(p => { const v = rl.style.getPropertyValue(p);
        // El verde oscuro de la barra lateral, usado como color de letra, pasa a verde claro
        const n = v && (p === 'color' && /var\(--teal-dark\)/.test(v) ? '#6cc3ba' : !/var\(/.test(v) && conv(p, v)); return n ? `${p}:${n}` : ''; }).filter(Boolean);
      // Variables propias de una regla (p. ej. --tb de los turnos) con un color claro: son fondos → oscuros
      for (let i = 0; i < rl.style.length; i++) { const p = rl.style[i];
        if (p.startsWith('--') && !rl.selectorText.startsWith(':root') && !rl.selectorText.startsWith('html')) { const n = conv('background-color', rl.style.getPropertyValue(p)); if (n) decl.push(`${p}:${n}`); } }
      const sel = decl.length && pref(rl.selectorText);
      if (sel) css += `${sel}{${decl.join(';')}}`;
    }
    return css; };
  let css = '';
  for (const hoja of document.styleSheets) { try { css += recorrer(hoja.cssRules); } catch (_) {} }
  if (!css) { oscuroListo = false; window.addEventListener('load', () => { if (document.documentElement.classList.contains('oscuro')) prepararOscuro(); }, { once: true }); return; }
  const st = document.createElement('style'); st.id = 'tema-oscuro'; st.textContent = css; document.head.appendChild(st);
}
mqOscuro?.addEventListener?.('change', aplicarTema);
aplicarTema();
const botonTema = () => { const t = temaGuardado();
  return `<div class="seg" id="aj-tema">${[['auto', '📱 Como el móvil'], ['claro', '☀️ Claro'], ['oscuro', '🌙 Oscuro']].map(([k, txt]) => `<button data-action="tema" data-t="${k}" class="${t === k ? 'on' : ''}">${txt}</button>`).join('')}</div>`; };

// Ocultar fotos: se guarda en este dispositivo (no se sincroniza) y pone una clase en <body>
function fotosOcultas(v) {
  if (v !== undefined) { if (v) localStorage.setItem('ocultar-fotos', '1'); else localStorage.removeItem('ocultar-fotos'); }
  const o = localStorage.getItem('ocultar-fotos') === '1';
  document.body.classList.toggle('sin-fotos', o);
  return o;
}
const botonOcultarFotos = () => fotosOcultas()
  ? '<button class="btn primary" data-action="ocultarFotos" title="Volver a ver las fotos">🙂 Mostrar fotos</button>'
  : '<button class="btn" data-action="ocultarFotos" title="Tapar las caras de los niños en la pantalla">🙈 Ocultar fotos</button>';
const srcCara = n => n.cara || n.foto;
function avatar(n, cls = '') {
  if (n.foto) return `<img class="avatar fn ${cls}" src="${esc(srcCara(n))}" alt="">`;
  return `<div class="avatar ${cls}" style="background:${colorNino(n)}">${esc(iniciales(n))}</div>`;
}
const nino = id => D.ninos.find(n => n.id === id);
const notasDe = id => D.notas.filter(x => x.ninoId === id).sort((a, b) => (b.fecha + (b.creado || '')).localeCompare(a.fecha + (a.creado || '')));

function toast(msg, ms = 2200) {
  const t = $('#toast'); t.textContent = msg; t.classList.add('show');
  clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.remove('show'), ms);
}

// ======================= Sincronización =======================
// Cada ficha, nota y recordatorio lleva `mod` (cuándo cambió por última vez) y los borrados se
// apuntan en D.borrados. Así, al pasar una copia entre PC y móvil, se pueden combinar sin perder nada.
const COLECCIONES = ['ninos', 'notas', 'recordatorios', 'registros', 'tratamientos', 'tomas', 'salidas', 'partes', 'turnos'];
let huellas = new Map();
const huella = o => { const { mod, modc, ...r } = o; return JSON.stringify(r); };
// Cada campo de cada cosa guardada lleva su propia fecha de cambio (x.modc), para que al sincronizar
// se junte lo cambiado en cada aparato (p. ej. el regreso apuntado en el móvil y otro dato tocado en el PC).
// Los ajustes igual, en D.ajustesMod (menos los que son de cada aparato).
let huellasCampo = new Map(), huellasAj = {};
const AJ_LOCAL = ['nube', 'driveSubida'];
const camposNino = n => { const o = {}; for (const k in n) if (k !== 'mod' && k !== 'modc') o[k] = JSON.stringify(n[k]); return o; };
const camposAj = a => { const o = {}; for (const k in a || {}) if (!AJ_LOCAL.includes(k)) o[k] = JSON.stringify(a[k]); return o; };
function tomarHuellas() {
  huellas = new Map();
  for (const c of COLECCIONES) for (const x of D[c]) huellas.set(x.id, huella(x));
  huellasCampo = new Map(); for (const c of COLECCIONES) for (const x of D[c]) huellasCampo.set(x.id, camposNino(x));
  huellasAj = camposAj(D.ajustes);
}
function sellar() {
  const ahora = new Date().toISOString(), vistos = new Map();
  for (const c of COLECCIONES) for (const x of D[c]) {
    const h = huella(x);
    if (huellas.get(x.id) !== h) {
      x.mod = ahora;
      const antes = huellasCampo.get(x.id), ahoraC = camposNino(x);
      if (antes) { x.modc ||= {}; for (const k of new Set([...Object.keys(antes), ...Object.keys(ahoraC)])) if (antes[k] !== ahoraC[k]) x.modc[k] = ahora; }
      huellasCampo.set(x.id, ahoraC);
    }
    vistos.set(x.id, h);
  }
  for (const id of huellas.keys()) if (!vistos.has(id)) D.borrados.push({ id, t: ahora });
  { const aj = camposAj(D.ajustes); D.ajustesMod ||= {};
    for (const k of new Set([...Object.keys(huellasAj), ...Object.keys(aj)])) if (huellasAj[k] !== aj[k]) D.ajustesMod[k] = ahora;
    huellasAj = aj; }
  const limite = new Date(Date.now() - 400 * 86400000).toISOString();
  D.borrados = D.borrados.filter(b => b.t > limite);
  huellas = vistos;
}
// Junta dos versiones de la ficha de un niño campo a campo: gana el campo cambiado más tarde.
// Sin fecha por campo (datos de antes), gana la ficha entera más reciente, como siempre.
// Los abandonos se juntan uno a uno: un regreso apuntado en cualquier aparato no se pierde.
function juntarNino(a, b, borr = new Map()) {
  const out = { ...a, modc: { ...(a.modc || {}) } }, ma = a.modc || {}, mb = b.modc || {}, bGana = (b.mod || '') > (a.mod || '');
  for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) {
    if (k === 'mod' || k === 'modc' || k === 'abandonos') continue;
    const ta = ma[k], tb = mb[k];
    if (ta || tb ? (tb || '') > (ta || '') : bGana) { if (k in b) out[k] = b[k]; else delete out[k]; if (tb) out.modc[k] = tb; }
  }
  if (!a.abandonos && !b.abandonos) { out.mod = [a.mod || '', b.mod || ''].sort().pop(); return out; }
  const ab = new Map();
  const nuevoGana = (ta, tb) => (ta || tb ? (tb || '') > (ta || '') : bGana);
  for (const x of a.abandonos || []) ab.set(x.id, x);
  for (const x of b.abandonos || []) { const y = ab.get(x.id);
    if (!y) ab.set(x.id, x);
    else if (JSON.stringify(x) !== JSON.stringify(y)) { if (x.vuelta && !y.vuelta) ab.set(x.id, x); else if (!(y.vuelta && !x.vuelta) && nuevoGana(ma.abandonos, mb.abandonos)) ab.set(x.id, x); } }
  out.abandonos = [...ab.values()].filter(x => !borr.has(x.id));
  if ((mb.abandonos || '') > (ma.abandonos || '')) out.modc.abandonos = mb.abandonos;
  out.mod = [a.mod || '', b.mod || ''].sort().pop();
  return out;
}
function combinar(A, B, { ajustes = true } = {}) {
  const borr = new Map();
  for (const b of [...(A.borrados || []), ...(B.borrados || [])]) if (!borr.has(b.id) || borr.get(b.id) < b.t) borr.set(b.id, b.t);
  const out = { ...A, borrados: [...borr].map(([id, t]) => ({ id, t })) };
  const st = { nuevos: 0, actualizados: 0, borrados: 0 };
  for (const c of COLECCIONES) {
    const m = new Map((A[c] || []).map(x => [x.id, x])), nuevos = new Set(), cambiados = new Set();
    for (const x of B[c] || []) {
      const a = m.get(x.id);
      if (!a) { m.set(x.id, x); nuevos.add(x.id); }
      else if (huella(x) !== huella(a)) { const j = juntarNino(a, x, borr); if (huella(j) !== huella(a)) { m.set(x.id, j); cambiados.add(x.id); } }
    }
    out[c] = [...m.values()].filter(x => {
      const muerto = borr.has(x.id) && borr.get(x.id) >= (x.mod || '');
      if (muerto) { if (!nuevos.has(x.id)) st.borrados++; }
      else if (nuevos.has(x.id)) st.nuevos++;
      else if (cambiados.has(x.id)) st.actualizados++;
      return !muerto;
    });
  }
  // Las correcciones de darija de los pictogramas se juntan (manda lo de este aparato)
  if (A.ajustes || B.ajustes) out.ajustes = { ...(A.ajustes || {}), picDarija: { ...(B.ajustes?.picDarija || {}), ...(A.ajustes?.picDarija || {}) } };
  // El resto de ajustes (los del mismo usuario en otro aparato): gana el cambiado más tarde; si uno no lo tiene, se coge el del otro
  if (ajustes && B.ajustes) {
    const ma = A.ajustesMod || {}, mb = B.ajustesMod || {}; out.ajustesMod = { ...ma };
    for (const k of new Set([...Object.keys(A.ajustes || {}), ...Object.keys(B.ajustes)])) {
      if (AJ_LOCAL.includes(k) || k === 'picDarija') continue;
      const tieneA = !!A.ajustes && k in A.ajustes, tieneB = k in B.ajustes, bNuevo = (mb[k] || '') > (ma[k] || '');
      if (!(bNuevo || (!tieneA && !ma[k]))) continue;
      if (JSON.stringify(B.ajustes[k]) !== JSON.stringify(out.ajustes[k])) { if (tieneB) out.ajustes[k] = B.ajustes[k]; else delete out.ajustes[k]; st.actualizados++; }
      if (bNuevo) out.ajustesMod[k] = mb[k];
    }
  }
  return { data: out, st };
}

// ======================= Guardado =======================
let saveTimer = null;
function guardar() {
  sellar();
  espejoAvisos();
  NUBE.sucio = true; NUBE.gen++; programarNube(30);
  $('#save-status').textContent = 'Guardando…';
  clearTimeout(saveTimer);
  saveTimer = setTimeout(async () => {
    try { await window.api.save(D); $('#save-status').textContent = 'Guardado ✓'; }
    catch (e) { $('#save-status').textContent = '⚠ Error al guardar'; toast('No se pudo guardar: ' + e.message); }
  }, 400);
}
async function guardarYa() { clearTimeout(saveTimer); if (D) await window.api.save(D); }

// ======================= Nube: guardado automático en Google Drive =======================
// Se sube SIEMPRE el archivo cifrado con la contraseña: Google no puede leerlo.
// Al entrar se trae lo que haya en la nube y se combina (sin perder nada); cada cambio se sube solo.
// En el móvil el permiso de Google dura 1 hora: después hay que tocar «☁️ Toca para conectar».
const NUBE = { estado: '', fecha: null, sucio: false, gen: 0, timer: null, enCurso: null };
const nubeActiva = () => !!(window.api.drive?.configurado && D?.ajustes?.nube);
const horaCorta = iso => new Date(iso).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });
function pintarNube(estado) {
  if (estado !== undefined) NUBE.estado = estado;
  const el = $('#nube-status'), pill = $('#nube-pill');
  if (!el || !pill) return;
  const e = nubeActiva() ? NUBE.estado : '';
  const fecha = localStorage.getItem('nube-fecha');
  const txt = {
    ok: `☁️ En la nube${fecha ? ' · ' + horaCorta(fecha) : ''}`, subiendo: '☁️ Sincronizando…', pendiente: '☁️ Cambios por subir',
    reconectar: '☁️ Toca para conectar con Google', otraClave: '☁️ La nube tiene otra contraseña', error: '☁️ Sin conexión: se subirá luego',
  }[e] || '';
  el.textContent = txt; el.classList.toggle('hidden', !txt);
  const aviso = ['reconectar', 'otraClave'].includes(e);
  pill.textContent = e === 'reconectar' ? '☁️ Toca para guardar en la nube' : e === 'otraClave' ? '☁️ La nube tiene otra contraseña: toca' : '';
  pill.classList.toggle('hidden', !aviso || !D);
}
function programarNube(seg = 30) {
  if (!nubeActiva()) return;
  clearTimeout(NUBE.timer);
  NUBE.timer = setTimeout(() => sincronizarNube(), seg * 1000);
  if (NUBE.estado === 'ok' || !NUBE.estado) pintarNube('pendiente');
}
// ¿Tiene «a» algo que «b» no tenga? (para no subir si no hace falta)
function tieneAlgoMas(a, b) { const { st } = combinar(b, a); return st.nuevos + st.actualizados + st.borrados > 0; }
function sincronizarNube() {
  if (!nubeActiva() || !D) return Promise.resolve();
  if (NUBE.enCurso) return NUBE.enCurso;
  clearTimeout(NUBE.timer);
  NUBE.enCurso = (async () => {
    const drv = window.api.drive, gen = NUBE.gen;
    pintarNube('subiendo');
    try {
      await guardarYa();
      const r = await llamarDrive(() => drv.sincronizar(localStorage.getItem('nube-fecha')));
      if (!D) return;
      if (!r.ok) return pintarNube(r.otraClave ? 'otraClave' : /reconectar/.test(r.error || '') ? 'reconectar' : 'error');
      let subir = NUBE.sucio || (!r.remoto && !r.igual);
      if (r.remoto) {
        const otro = r.remoto; for (const c of COLECCIONES) otro[c] ||= []; otro.borrados ||= [];
        const { data, st } = combinar(D, otro);
        if (st.nuevos + st.actualizados + st.borrados) {
          D = data; normalizar(); await window.api.save(D);
          toast(`☁️ Traído de la nube: ${[st.nuevos && st.nuevos + ' nuevos', st.actualizados && st.actualizados + ' cambiados', st.borrados && st.borrados + ' borrados'].filter(Boolean).join(', ')}`);
          if (!$('#modal').open) renderQuieto();
        }
        if (!subir) subir = tieneAlgoMas(D, otro);
        localStorage.setItem('nube-fecha', r.fecha);
      }
      if (subir) {
        await guardarYa();
        const s = await llamarDrive(() => drv.subir(true));
        if (!s.ok) return pintarNube(/reconectar/.test(s.error || '') ? 'reconectar' : 'error');
        if (s.fecha) localStorage.setItem('nube-fecha', s.fecha);
        D.ajustes.driveSubida = new Date().toISOString();
      }
      if (NUBE.gen === gen) NUBE.sucio = false;
      pintarNube(NUBE.sucio ? 'pendiente' : 'ok');
      if (NUBE.sucio) programarNube(10);
    } finally { NUBE.enCurso = null; }
  })();
  return NUBE.enCurso;
}
// Cada 4 minutos mira si hay cambios del otro aparato; y al volver a la app o al salir de ella
setInterval(() => { if (D && document.visibilityState === 'visible' && !['reconectar', 'otraClave'].includes(NUBE.estado)) sincronizarNube(); }, 4 * 60000);
document.addEventListener('visibilitychange', () => {
  if (!D || !nubeActiva()) return;
  if (document.visibilityState === 'hidden' ? NUBE.sucio : NUBE.estado !== 'reconectar') sincronizarNube();
});
// Conectar con Google (tiene que llamarse directamente al tocar, para que se abra la ventana de Google)
async function conectarNube() {
  const drv = window.api.drive;
  drv.preparar();
  pintarNube('subiendo');
  const r = await llamarDrive(() => drv.conectar());
  if (!r.ok) { pintarNube('reconectar'); toast(errorDrive(r.error), 7000); return false; }
  return true;
}
// Aparato nuevo: traer el cuaderno de Google Drive y abrirlo con la contraseña
async function recuperarDeNube() {
  const drv = window.api.drive;
  drv.preparar();
  $('#login-error').textContent = 'Conectando con Google…';
  const r = await llamarDrive(() => drv.bajarTexto());
  $('#login-error').textContent = '';
  if (!r.ok) return $('#login-error').textContent = r.vacio ? 'En ese Google Drive no hay ningún cuaderno guardado todavía.' : errorDrive(r.error);
  modal({
    titulo: '☁️ Recuperar mi cuaderno', ok: 'Abrir',
    cuerpo: `<p style="margin-top:0">Cuaderno encontrado en tu Google Drive (guardado el ${esc(new Date(r.fecha).toLocaleString('es-ES', { dateStyle: 'short', timeStyle: 'short' }))}).</p>
      <div class="field"><label>Tu contraseña del cuaderno</label><input type="password" name="pw" autocomplete="current-password"></div>
      <p class="muted tiny">Es la contraseña que pones para abrir la app, no la de Google. Desde ahora se guardará solo en la nube también desde aquí.</p><p class="error" id="rec-err"></p>`,
    alAceptar: async dlg => {
      const err = dlg.querySelector('#rec-err'); err.textContent = 'Abriendo…';
      const x = await window.api.recuperar(r.texto, dlg.querySelector('[name=pw]').value);
      if (!x.ok) { err.textContent = 'Contraseña incorrecta.'; return false; }
      D = x.data; D.ajustes ||= {}; D.ajustes.nube = true;
      localStorage.setItem('nube-fecha', r.fecha);
      normalizar(); await window.api.save(D);
      entrarEnApp();
      toast('✅ Cuaderno recuperado de Google Drive');
    },
  });
}

// ======================= Acceso =======================
let creando = false;
async function pantallaLogin() {
  D = null;
  pintarNube('');
  $('#brand-centro').textContent = '';
  $('#app').classList.add('hidden');
  $('#login').classList.remove('hidden');
  creando = !(await window.api.exists());
  $('#login-sub').textContent = creando ? 'Bienvenida. Elige una contraseña para proteger el cuaderno.' : 'Introduce tu contraseña para abrir el cuaderno.';
  $('#pw2').classList.toggle('hidden', !creando);
  $('#login-warning').classList.toggle('hidden', !creando);
  $('#login-btn').textContent = creando ? 'Crear cuaderno' : 'Entrar';
  $('#nube-recuperar').classList.toggle('hidden', !(creando && window.api.drive?.configurado));
  $('#login-error').textContent = '';
  $('#pw1').value = ''; $('#pw2').value = '';
  const conHuella = !creando && window.api.huella && await window.api.huella.activa();
  $('#huella-btn').classList.toggle('hidden', !conHuella);
  if (conHuella) entrarConHuella(); else $('#pw1').focus();
}

let huellaEnCurso = false;
async function entrarConHuella() {
  if (huellaEnCurso) return;
  huellaEnCurso = true;
  $('#login-error').textContent = '';
  try {
    const pw = await window.api.huella.desbloquear();
    if (pw) { $('#pw1').value = pw; $('#login-form').requestSubmit(); }
    else $('#login-error').textContent = 'No se ha podido usar la huella. Prueba otra vez o escribe la contraseña.';
  } finally { huellaEnCurso = false; }
}
$('#huella-btn').addEventListener('click', entrarConHuella);

$('#login-form').addEventListener('submit', async e => {
  e.preventDefault();
  const pw = $('#pw1').value, err = $('#login-error');
  err.textContent = '';
  $('#login-btn').disabled = true;
  const textoBtn = $('#login-btn').textContent;
  $('#login-btn').textContent = 'Abriendo…';
  await new Promise(r => setTimeout(r, 30)); // que se vea el «Abriendo…»
  try {
    if (creando) {
      if (pw.length < 6) { err.textContent = 'Usa al menos 6 caracteres.'; return; }
      if (pw !== $('#pw2').value) { err.textContent = 'Las contraseñas no coinciden.'; return; }
      D = await window.api.create(pw);
    } else {
      const r = await window.api.unlock(pw);
      if (!r.ok) { err.textContent = 'Contraseña incorrecta.'; $('#pw1').select(); return; }
      D = r.data;
    }
    normalizar();
    entrarEnApp();
  } finally { $('#login-btn').disabled = false; $('#login-btn').textContent = textoBtn; }
});

// ======================= Actualizar la versión web =======================
// La web mira cada rato si hay una versión nueva publicada (version.json). Si la hay, sale un aviso
// con «🔄 Actualizar»: guarda, borra la copia sin internet y recarga. Los datos no se tocan.
const esWebPura = () => window.api.esWeb && !window.nativo && location.protocol.startsWith('http');
const cmpVersion = (a, b) => { const x = String(a).split('.').map(Number), y = String(b).split('.').map(Number);
  for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) - (y[i] || 0); return 0; };
let versionNueva = null;
async function buscarVersionWeb() {
  if (!esWebPura()) return null;
  try { const v = (await (await fetch('version.json?t=' + Date.now(), { cache: 'no-store' })).json()).version;
    return v && cmpVersion(v, VERSION_APP) > 0 ? v : null; } catch (_) { return null; }
}
function pintarAvisoVersion() {
  let b = document.getElementById('aviso-version');
  if (!versionNueva) { b?.remove(); return; }
  if (!b) { b = document.createElement('div'); b.id = 'aviso-version'; document.body.appendChild(b); }
  b.innerHTML = `<span>🆕 Hay una versión nueva de la app (<strong>${esc(versionNueva)}</strong>)</span>
    <button class="btn small primary" data-action="actualizarWeb">🔄 Actualizar</button>
    <button class="btn small" data-action="cerrarAvisoVersion" title="Ahora no">✕</button>`;
}
async function comprobarVersionWeb() {
  const v = await buscarVersionWeb();
  if (v && v !== versionNueva && sessionStorage.getItem('version-cerrada') !== v) { versionNueva = v; pintarAvisoVersion(); }
}
async function actualizarWeb() {
  toast('Actualizando…');
  try { await guardarYa(); } catch (_) {}
  try { const reg = await navigator.serviceWorker?.getRegistration(); await reg?.update(); } catch (_) {}
  try { for (const k of await caches.keys()) await caches.delete(k); } catch (_) {}
  location.reload();
}
if (esWebPura()) {
  setTimeout(comprobarVersionWeb, 5000);
  setInterval(comprobarVersionWeb, 15 * 60 * 1000);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') comprobarVersionWeb(); });
}

function entrarEnApp() {
  if (window.nativo) setTimeout(async () => { const v = await window.nativo.versionNueva(VERSION_APP); if (v) modal({ titulo: '⬇️ Hay una versión nueva', ok: 'Descargar', cuerpo: `<p style="margin-top:0">Está disponible la versión <strong>${esc(v)}</strong> de la app (tienes la ${esc(VERSION_APP)}).</p><p class="muted">Se descarga el archivo; ábrelo y pulsa «Actualizar». Tus datos se conservan.</p>`, alAceptar: () => { window.nativo.descargarApk(); } }); }, 4000);
  $('#login').classList.add('hidden');
  $('#app').classList.remove('hidden');
  S.view = 'inicio';
  if (avisoPendiente != null) { abrirDesdeAviso(avisoPendiente); avisoPendiente = null; }
  render();
  NUBE.sucio = false; pintarNube('');
  if (nubeActiva()) setTimeout(sincronizarNube, 400);
}

function normalizar() {
  D.ninos ||= []; D.notas ||= []; D.recordatorios ||= []; D.borrados ||= []; D.registros ||= []; D.tratamientos ||= []; D.tomas ||= []; D.salidas ||= []; D.partes ||= []; D.turnos ||= [];
  // El recuento diario se guarda 120 días (para que el archivo no crezca sin fin)
  const limiteRec = addDays(hoyISO(), -120);
  D.registros = D.registros.filter(r => r.fecha >= limiteRec);
  D.partes = D.partes.filter(p => p.fecha >= limiteRec);
  // Las tomas de medicación se guardan más tiempo (un año y poco)
  D.tomas = D.tomas.filter(x => x.fecha >= addDays(hoyISO(), -400));
  D.salidas = D.salidas.filter(x => !x.vuelta || x.fecha >= addDays(hoyISO(), -400));
  D.ajustes ||= {}; D.ajustes.bloqueoMin ??= 10;
  // Una vez: los turnos con los horarios de prueba de antes (07–15, 15–23, 23–07) pasan a los del centro
  if (!D.ajustes.turnosHorario2) {
    const VIEJO = { M: ['07:00', '15:00'], T: ['15:00', '23:00'], N: ['23:00', '07:00'] };
    const t = D.ajustes.turnos;
    for (const k of ['M', 'T', 'N']) if (t?.[k] && t[k].ini === VIEJO[k][0] && t[k].fin === VIEJO[k][1]) t[k] = { ...CFG_TURNOS_DEF[k] };
    for (const x of D.turnos || []) { const v = VIEJO[x.tipo];
      if (v && x.ini === v[0] && x.fin === v[1]) { x.ini = CFG_TURNOS_DEF[x.tipo].ini; x.fin = CFG_TURNOS_DEF[x.tipo].fin; x.mod = new Date().toISOString(); } }
    D.ajustes.turnosHorario2 = 1;
  }
  for (const n of D.ninos) { n.contactos ||= []; n.objetivos ||= []; n.documentos ||= []; n.idiomas ||= ''; n.abandonos ||= []; }
  tomarHuellas();
  espejoAvisos();
}

async function bloquear() {
  await guardarYa();
  if (nubeActiva() && NUBE.sucio) { $('#save-status').textContent = '☁️ Subiendo…'; await Promise.race([sincronizarNube(), new Promise(res => setTimeout(res, 10000))]); }
  clearTimeout(NUBE.timer);
  await window.api.lock();
  if ($('#modal').open) $('#modal').close();
  pantallaLogin();
}

// Bloqueo automático por inactividad
let ultimoMov = Date.now();
// En la ficha de un niño, las flechas ← → del teclado pasan al anterior / siguiente
window.addEventListener('keydown', e => {
  if (S.view !== 'nino' || !D || $('#modal').open || e.altKey || e.ctrlKey || e.metaKey || !['ArrowLeft', 'ArrowRight'].includes(e.key)) return;
  if (e.target.closest?.('input, textarea, select, [contenteditable]')) return;
  const n = nino(S.childId); if (!n) return;
  const x = vecinosNino(n)[e.key === 'ArrowLeft' ? 'ant' : 'sig'];
  if (x) { e.preventDefault(); irANino(x.id, S.tab); }
});
// Al salir de la app: si está fuera más de X minutos, al volver pide contraseña o huella.
// No se bloquea con una ventana abierta (foto con la cámara, elegir un archivo…) para no perder lo escrito,
// ni al volver de conectar con Google Drive (nativo.js marca «fuera-ok»).
function minBloqueoSalir() { const v = localStorage.getItem('bloqueo-salir'); return v == null ? (window.nativo ? 1 : 0) : Number(v); }
let ocultoDesde = 0;
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') { ocultoDesde = Date.now(); return; }
  const fuera = ocultoDesde ? Date.now() - ocultoDesde : 0, min = minBloqueoSalir();
  ocultoDesde = 0;
  if (sessionStorage.getItem('fuera-ok')) { sessionStorage.removeItem('fuera-ok'); return; }
  if (!D || min <= 0 || fuera < min * 60000 || $('#modal').open) return;
  bloquear();
});
['mousemove', 'keydown', 'mousedown', 'wheel', 'touchstart', 'pointerdown'].forEach(ev => window.addEventListener(ev, () => { ultimoMov = Date.now(); }, { passive: true }));
setInterval(() => {
  if (!D) return;
  const min = Number(D.ajustes.bloqueoMin) || 0;
  if (min > 0 && Date.now() - ultimoMov > min * 60000) bloquear();
}, 15000);

// ======================= Navegación =======================
// Buscador de móviles en el Recuento: deja solo las camas cuyo móvil, nombre o cama coincide
document.addEventListener('input', e => {
  if (e.target.id !== 'rec-buscar-movil') return;
  const q = sinTildes(e.target.value).toLowerCase().trim();
  document.querySelectorAll('.rec-grid .rec-tile').forEach(t => { t.hidden = !!q && !(t.dataset.busca || '').includes(q); });
});
document.addEventListener('click', e => {
  const nav = e.target.closest('[data-nav]');
  if (nav) { S.view = nav.dataset.nav; S.childId = null; render(); return; }
  const a = e.target.closest('[data-action]');
  if (a && ACCIONES[a.dataset.action]) { if (a.tagName === 'A') e.preventDefault(); ACCIONES[a.dataset.action](a.dataset, a, e); }
});

function irANino(id, tab = 'ficha') { S.view = 'nino'; S.childId = id; S.tab = tab; S.filtroEtiqueta = ''; render(); }

// Repinta sin mover la pantalla (para listas largas como las tomas)
function renderQuieto() {
  const v = $('#view'), y = v.scrollTop, w = window.scrollY;
  render(); v.scrollTop = y; window.scrollTo(0, w);
}
function render() {
  fotosOcultas();
  document.querySelectorAll('.nav').forEach(b => b.classList.toggle('active', b.dataset.nav === (S.view === 'nino' ? 'ninos' : S.view === 'turnos' ? 'agenda' : S.view)));
  const v = $('#view');
  const vistas = { inicio: vInicio, ninos: vNinos, nino: vNino, recuento: vRecuento, pictos: vPictos, horario: vHorario, agenda: vAgenda, turnos: vTurnos, ayuda: vAyuda, ajustes: vAjustes };
  v.innerHTML = (vistas[S.view] || vInicio)();
  $('#brand-centro').textContent = D?.ajustes?.centro || '';
  if (S.view === 'nino') montarNino();
  if (S.view === 'ninos') montarNinos();
  if (S.view === 'ajustes') pintarHuella();
  if (S.view === 'pictos') montarPictos();
  // Al entrar en el horario, bajar hasta lo que toca ahora
  if (S.view === 'horario' && render.ultima !== 'horario') setTimeout(() => ($('.hz.ahora') || $('.hz.sig'))?.scrollIntoView({ block: 'center' }), 30);
  render.ultima = S.view;
}

// ======================= Vista: Inicio =======================
function alertasDocumentos(dias = 45) {
  const hoy = hoyISO(), lim = addDays(hoy, dias), out = [];
  for (const n of D.ninos.filter(n => !n.baja)) for (const d of n.documentos) {
    if (d.caducidad && d.caducidad <= lim) out.push({ n, d, vencido: d.caducidad < hoy });
  }
  return out.sort((a, b) => a.d.caducidad.localeCompare(b.d.caducidad));
}

// «Ahora / Siguiente» según el horario del centro
function bloqueHorario() {
  const h = horario(); if (!h.length) return '';
  const min = ahoraMin();
  const ahora = h.filter(x => min >= aMin(x.ini) && min < aMin(x.fin));
  const sig = h.find(x => aMin(x.ini) > min);
  const finde = esFinde(hoyISO());
  const enlace = txt => { const s = sinTildes(txt); const k = /desayun/.test(s) ? 'd' : /comida|almuerz/.test(s) ? 'a' : /cena/.test(s) ? 'c' : /fruta/.test(s) ? 'f' : /merienda/.test(s) ? 'm' : /duch/.test(s) ? 'u' : /movil/.test(s) && !finde ? (/entreg/.test(s) ? 'e' : 'p') : '';
    return k ? ` <button class="btn small" data-action="irRecuento" data-k="${k}">Recuento</button>` : ''; };
  return `<div class="horario-hoy">
    <div><span class="muted tiny">AHORA</span><div class="h-act">${ahora.length ? ahora.map(x => `<strong>${esc(x.txt)}</strong> <span class="muted">${x.ini}–${x.fin}</span>${enlace(x.txt)}`).join('<br>') : '<span class="muted">—</span>'}</div></div>
    <div><span class="muted tiny">SIGUIENTE</span><div class="h-act">${sig ? `<strong>${esc(sig.txt)}</strong> <span class="muted">a las ${sig.ini}</span>` : '<span class="muted">Nada más hoy</span>'}</div></div>
    ${finde ? '<div class="h-finde">📱 Fin de semana: tienen el móvil todo el día</div>' : ''}
    <div class="h-ver"><button class="btn small" data-nav="horario">🕘 Ver horario completo</button></div>
  </div>`;
}

function vInicio() {
  const hoy = hoyISO();
  const activos = D.ninos.filter(n => !n.baja);
  const pend = D.recordatorios.filter(r => !r.hecho);
  const atrasados = pend.filter(r => r.fecha < hoy);
  const proximos = pend.filter(r => r.fecha <= addDays(hoy, 7)).sort((a, b) => (a.fecha + (a.hora || '')).localeCompare(b.fecha + (b.hora || '')));
  const docs = alertasDocumentos();
  const ultimas = [...D.notas].sort((a, b) => (b.fecha + (b.creado || '')).localeCompare(a.fecha + (a.creado || ''))).slice(0, 6);
  const sinNotaHoy = activos.filter(n => !D.notas.some(x => x.ninoId === n.id && x.fecha === hoy));
  const incSemana = D.notas.filter(x => x.incidencia && x.fecha >= addDays(hoy, -7)).length;
  const nombre = D.ajustes.educadora ? `, ${esc(D.ajustes.educadora.split(' ')[0])}` : '';

  return `
  <div class="view-head">
    <div><h1>Hola${nombre}</h1><p class="muted" style="margin:4px 0 0">${(f => f[0].toUpperCase() + f.slice(1))(fmtFecha(hoy, true))}${D.ajustes.centro ? ' · <strong class="centro-txt">' + esc(D.ajustes.centro) + '</strong>' : ''}</p></div>
    <div class="actions">
      <button class="btn" data-action="nuevoRecordatorio">+ Recordatorio</button>
      <button class="btn" data-action="parteTeams">📋 Parte Teams</button>
      <button class="btn" data-action="relevo">🔁 Relevo</button>
      <button class="btn" data-action="salidaRapida">🚶 Salida</button>
      <button class="btn" data-action="abandonoRapido">🏃 Abandono</button>
      <button class="btn" data-action="puntual">💊 Medicación puntual</button>
      <button class="btn primary" data-action="notaRapida">+ Nota rápida</button>
    </div>
  </div>
  ${!D.ninos.length ? `<div class="card bienvenida">
    <h2>👋 Primeros pasos</h2>
    <p class="muted">El cuaderno está vacío. Puedes empezar así:</p>
    <div class="row">
      <button class="btn primary" data-action="nuevoNino">+ Crear la primera ficha</button>
      <button class="btn" data-action="pegarTeams">📋 Pegar desde Teams</button>
      <button class="btn" data-nav="ayuda">? Ayuda</button>
    </div>
  </div>` : ''}
  ${tarjetaMiTurno()}
  ${(() => { const ab = activos.filter(n => abandonoAbierto(n)).length, sal = activos.filter(n => !abandonoAbierto(n) && salidaAbierta(n)).length, dentro = activos.length - ab - sal;
    return `<div class="presencia">
      <div class="pres"><b>${activos.length}</b><span>niños activos</span></div>
      <div class="pres dentro"><b>${dentro}</b><span>🏠 en el centro</span></div>
      <div class="pres fuera ${sal ? 'clic' : ''}" ${sal ? 'data-action="irA" data-sel=".sal-inicio"' : ''}><b>${sal}</b><span>🚶 de salida</span></div>
      <div class="pres aband ${ab ? 'clic hay' : ''}" ${ab ? 'data-action="irA" data-sel=".ab-inicio"' : ''}><b>${ab}</b><span>🏃 en abandono</span></div>
    </div>`; })()}
  <div class="stats">
    ${(cc => cc ? `<div class="stat clic" data-action="mapaCamas" title="Ver mapa de camas"><b>${cc.libres.length}</b><span>camas libres de ${cc.total}</span></div>` : '')(camasCentro())}
    <div class="stat ${atrasados.length ? 'alert' : ''}"><b>${proximos.length}</b><span>citas y tareas de la agenda (7 días)${atrasados.length ? ` · ${atrasados.length} sin hacer de días pasados` : ''}</span></div>
    <div class="stat ${docs.length ? 'alert' : ''}"><b>${docs.length}</b><span>documentos por caducar</span></div>
    <div class="stat ${incSemana ? 'alert' : ''}"><b>${incSemana}</b><span>incidencias (7 días)</span></div>
  </div>
  ${bloqueHorario()}
  <div class="dash">
    <div class="dash-col">
      <div class="card">
        <div class="card-title"><h2>Próximos días</h2><button class="btn small" data-nav="agenda">Ver agenda</button></div>
        ${proximos.length ? proximos.map(filaRecordatorio).join('') : '<div class="empty">Nada pendiente para esta semana 🎉</div>'}
      </div>
      <div class="card">
        <div class="card-title"><h2>Últimas notas</h2></div>
        ${ultimas.length ? `<div class="timeline">${ultimas.map(x => tarjetaNota(x, true)).join('')}</div>` : '<div class="empty">Todavía no hay notas.</div>'}
      </div>
    </div>
    <div class="dash-col">
      ${tarjetaFechasMal()}
      ${tarjetaFuera()}
      ${tarjetaSalidas()}
      ${tarjetaMedicacion()}
      ${docs.length ? `<div class="card"><div class="card-title"><h2>Documentos</h2></div>
        <table class="simple">${docs.map(({ n, d, vencido }) => `<tr data-action="abrirNino" data-id="${n.id}" data-tab="ficha" style="cursor:pointer">
          <td>${esc(nombreNino(n))}</td><td>${esc(d.tipo)}</td>
          <td><span class="chip ${vencido ? 'coral' : 'amber'}">${vencido ? 'Caducado' : 'Caduca'} ${fmtFecha(d.caducidad)}</span></td></tr>`).join('')}</table></div>` : ''}
      <div class="card">
        <div class="card-title plegable" data-action="plegarSinNota" title="Desplegar o plegar"><h2>${localStorage.getItem('sinnota-abierta') === '1' ? '▾' : '▸'} Sin nota hoy</h2><span class="muted tiny">${sinNotaHoy.length} de ${activos.length}</span></div>
        ${localStorage.getItem('sinnota-abierta') !== '1' ? '' : sinNotaHoy.length ? sinNotaHoy.map(n => `<div class="rem" data-action="abrirNino" data-id="${n.id}" style="cursor:pointer">${avatar(n, 'sm')}<div class="what">${esc(nombreNino(n))}</div><span class="muted tiny">${ultimoAnimo(n.id)}</span></div>`).join('')
          : `<div class="empty">${activos.length ? 'Has escrito de todos hoy ✓' : 'Añade el primer niño desde «Niños».'}</div>`}
      </div>
    </div>
  </div>`;
}

function ultimoAnimo(id) {
  const x = notasDe(id).find(n => n.animo);
  return x ? `${ANIMOS[x.animo].face} ${fmtFecha(x.fecha)}` : '';
}

// ======================= Vista: Niños =======================
function vNinos() {
  return `
  <div class="view-head">
    <h1>Niños</h1>
    <div class="actions"><button class="btn" data-action="compararWord">📄 Comparar con Word</button><button class="btn" data-action="listaMoviles">📱 Móviles</button><button class="btn" data-action="pdfCaras">🖨 PDF con caras</button><button class="btn" data-action="pegarTeams">📋 Pegar desde Teams</button><button class="btn primary" data-action="nuevoNino">+ Nuevo niño</button></div>
  </div>
  ${(cc => cc ? `<div class="camas-barra">
    <div class="camas-txt">🛏 <strong>${cc.libres.length} camas libres</strong> · ${cc.ocupadas} ocupadas de ${cc.total}${cc.sinCama.length ? ` · <span style="color:var(--coral)">${cc.sinCama.length} sin cama</span>` : ''}</div>
    <div class="camas-prog"><span style="width:${cc.total ? Math.round(cc.ocupadas / cc.total * 100) : 0}%"></span></div>
    <button class="btn small" data-action="mapaCamas">Ver mapa</button></div>` : '')(camasCentro())}
  <div class="toolbar">
    <input id="buscar" type="search" placeholder="Buscar por nombre, cama, NIE, señas… (aunque esté mal escrito)" value="${esc(S.busqueda)}">
    <div class="seg">
      <button data-action="filtroNinos" data-f="activos" class="${S.filtroNinos === 'activos' ? 'on' : ''}">Activos</button>
      <button data-action="filtroNinos" data-f="baja" class="${S.filtroNinos === 'baja' ? 'on' : ''}">Han salido</button>
      ${(k => `<button data-action="filtroNinos" data-f="abandono" class="${S.filtroNinos === 'abandono' ? 'on' : ''}">🏃 Abandonos${k ? ` (${k})` : ''}</button>`)(D.ninos.filter(n => !n.baja && abandonoAbierto(n)).length)}
      <button data-action="filtroNinos" data-f="todos" class="${S.filtroNinos === 'todos' ? 'on' : ''}">Todos</button>
    </div>
    <div class="seg" title="Ordenar">
      <button data-action="ordenNinos" data-o="nombre" class="${S.ordenNinos === 'nombre' ? 'on' : ''}">A‑Z</button>
      <button data-action="ordenNinos" data-o="cama" class="${S.ordenNinos === 'cama' ? 'on' : ''}">🛏 Por cama</button>
      <button data-action="ordenNinos" data-o="caras" class="${S.ordenNinos === 'caras' ? 'on' : ''}">🙂 Caras</button>
    </div>
    ${botonOcultarFotos()}
  </div>
  <div id="busca-parecida"></div>
  <div id="kids" class="kids"></div>`;
}

// La lista de niños tal como se ve en «Niños» (filtro, búsqueda y orden)
// Cada palabra buscada vale si está dentro del texto (aunque sea un trozo: «moha» → Mohamed).
// Si nadie coincide así, vale la palabra más parecida, por si está mal escrita («Mohamad» → Mohammed).
const textoBusquedaNino = n => sinTildes([n.nombre, n.codigo, n.pais, n.lugarNacimiento, n.ubicacion, n.idiomas, n.nie, n.senas].join(' '));
// Mismo nombre escrito de otra forma al pasarlo del árabe: Youssef / Yusef, Mohammed / Mohamed, Hicham / Hisham
const fonetica = w => w.replace(/sh|ch/g, 'x').replace(/ph/g, 'f').replace(/kh/g, 'j').replace(/ou/g, 'u').replace(/y/g, 'i').replace(/e/g, 'a').replace(/(.)\1+/g, '$1');
function parecidoPalabra(p, w) {
  if (p.length < 4) return 0;
  const uno = (a, b) => Math.max(parecido(a, b), b.length > a.length ? parecido(a, b.slice(0, a.length)) : 0);
  return Math.max(uno(p, w), uno(fonetica(p), fonetica(w)));
}
function puntosBusqueda(n, pals) {
  const t = textoBusquedaNino(n);
  if (pals.every(p => t.includes(p))) return 2;
  const ws = t.split(/[^a-z0-9]+/).filter(Boolean);
  let min = 1;
  for (const p of pals) {
    if (t.includes(p)) continue;
    const m = Math.max(0, ...ws.map(w => parecidoPalabra(p, w)));
    if (m < (p.length >= 6 ? 0.65 : 0.74)) return 0;
    min = Math.min(min, m);
  }
  return min;
}
function listaNinos() {
  const pals = sinTildes(S.busqueda || '').split(/\s+/).filter(Boolean);
  const base = D.ninos.filter(n => S.filtroNinos === 'todos' || (S.filtroNinos === 'baja' ? n.baja : S.filtroNinos === 'abandono' ? !n.baja && abandonoAbierto(n) : !n.baja));
  const orden = S.ordenNinos !== 'nombre' ? porCama : (a, b) => nombreNino(a).localeCompare(nombreNino(b), 'es');
  S.busquedaParecida = false;
  if (!pals.length) return base.sort(orden);
  const exactos = base.filter(n => puntosBusqueda(n, pals) === 2);
  if (exactos.length) return exactos.sort(orden);
  const pts = new Map(base.map(n => [n, puntosBusqueda(n, pals)]));
  const parecidos = base.filter(n => pts.get(n) > 0);
  if (parecidos.length) S.busquedaParecida = true;
  return parecidos.sort((a, b) => pts.get(b) - pts.get(a) || orden(a, b));
}
// Anterior / siguiente desde la ficha, en el mismo orden que la lista
function vecinosNino(n) {
  let lista = listaNinos();
  if (!lista.includes(n)) lista = D.ninos.filter(x => !!x.baja === !!n.baja).sort(S.ordenNinos !== 'nombre' ? porCama : (a, b) => nombreNino(a).localeCompare(nombreNino(b), 'es'));
  const i = lista.indexOf(n);
  return { ant: lista[i - 1], sig: lista[i + 1], pos: i + 1, total: lista.length };
}

function montarNinos() {
  const pintar = () => {
    const lista = listaNinos();
    $('#busca-parecida').innerHTML = S.busquedaParecida
      ? `<div class="aviso-fotos" style="margin-bottom:10px">🔎 Nadie se llama exactamente «${esc(S.busqueda.trim())}». Estos son los más parecidos:</div>` : '';
    const tarjeta = n => `
      <div class="kid ${n.baja ? 'baja' : ''}" data-action="abrirNino" data-id="${n.id}">
        ${avatar(n)}
        <div class="info">
          <div class="name">${esc(nombreNino(n))}</div>
          <div class="meta">${esc([edad(n), n.lugarNacimiento || n.pais, n.ubicacion && '🛏 ' + textoCama(n.ubicacion)].filter(Boolean).join(' · '))}</div>
          <div class="mood-last muted">${n.baja ? 'Salió ' + fmtFecha(n.fechaBaja) : abandonoAbierto(n) ? `<span style="color:var(--coral)">🏃 Abandono desde ${esc(cuandoAb(abandonoAbierto(n)))}</span>` : salidaAbierta(n) ? `<span style="color:var(--teal)">🚶 De salida: ${esc(salidaAbierta(n).motivo || '')}</span>` : (ultimoAnimo(n.id) || 'Sin notas')}</div>
        </div>
      </div>`;
    if (!lista.length) {
      $('#kids').innerHTML = `<div class="empty" style="grid-column:1/-1">${D.ninos.length ? 'No hay resultados.' : 'Aún no hay niños. Pulsa «+ Nuevo niño» para crear la primera ficha.'}</div>`;
      return;
    }
    $('#kids').classList.toggle('caras', S.ordenNinos === 'caras');
    if (S.ordenNinos === 'caras') {
      const sinFoto = lista.filter(n => !n.foto && !n.baja);
      $('#kids').innerHTML = (sinFoto.length ? `<div class="aviso-fotos">📷 <strong>${sinFoto.length} ${sinFoto.length === 1 ? 'niño' : 'niños'} sin foto.</strong> Toca su tarjeta para añadirla.</div>` : '')
        + lista.map(n => `<div class="cara ${n.baja ? 'baja' : ''} ${n.foto ? '' : 'sin-foto'}" data-action="${n.foto ? 'abrirNino' : 'fotoNino'}" data-id="${n.id}">
          ${n.foto ? `<img class="fn" src="${esc(srcCara(n))}" alt="">` : `<div class="cara-ini">${esc(iniciales(n))}<span>📷 Añadir foto</span></div>`}
          ${n.ubicacion ? `<span class="cara-cama">${esc(n.ubicacion)}</span>` : ''}
          <div class="cara-nom">${esc(nombreNino(n))}</div>
          <div class="cara-meta">${esc([edad(n), n.lugarNacimiento || n.pais].filter(Boolean).join(' · '))}</div>${n.senas ? `<div class="cara-meta cara-senas">👁 ${esc(n.senas)}</div>` : ''}</div>`).join('');
      return;
    }
    if (S.ordenNinos !== 'cama') { $('#kids').innerHTML = lista.map(tarjeta).join(''); return; }
    // Por literas: cada número tiene la cama A (arriba) y la B (abajo).
    // Si solo una está ocupada por un niño activo, se muestra la otra como libre.
    const grupos = new Map();
    for (const n of lista) { const c = cama(n.ubicacion), k = c ? String(c.num) : ''; (grupos.get(k) || grupos.set(k, []).get(k)).push(n); }
    // Con el número de literas configurado, salen también las literas vacías
    const cc = camasCentro(), mostrarLibres = S.filtroNinos === 'activos' && !S.busqueda;
    if (cc && mostrarLibres) for (let i = 1; i <= Number(D.ajustes.literas); i++)
      if (!grupos.has(String(i)) && !(cc.fuera.has(i + 'A') && cc.fuera.has(i + 'B'))) grupos.set(String(i), []);
    const orden = [...grupos.keys()].sort((a, b) => (a === '' ? Infinity : Number(a)) - (b === '' ? Infinity : Number(b)));
    let html = '';
    for (const num of orden) {
      const ninos = grupos.get(num);
      html += `<div class="grupo-litera">${num ? '🛏 Litera ' + esc(num) : 'Sin cama asignada'}</div>`;
      if (!num) { html += ninos.map(tarjeta).join(''); continue; }
      for (const letra of ['A', 'B']) {
        const aqui = ninos.filter(n => cama(n.ubicacion).letra === letra);
        if (aqui.length) html += aqui.map(tarjeta).join('');
        else if (mostrarLibres && !(cc && cc.fuera.has(num + letra))) html += `<div class="kid libre" data-action="nuevoEnCama" data-cama="${esc(num + letra)}" title="Dar de alta a un niño en esta cama"><div class="avatar" style="background:var(--sand);color:var(--muted)">${letra}</div><div class="info"><div class="name">${esc(num)}${letra} · ${letra === 'A' ? 'arriba' : 'abajo'}</div><div class="meta">Cama libre · toca para asignar</div></div></div>`;
      }
      html += ninos.filter(n => !['A', 'B'].includes(cama(n.ubicacion).letra)).map(tarjeta).join('');
    }
    $('#kids').innerHTML = html;
  };
  $('#buscar').addEventListener('input', e => { S.busqueda = e.target.value; pintar(); });
  pintar();
}

// ======================= Vista: Ficha del niño =======================
function vNino() {
  const n = nino(S.childId);
  if (!n) { S.view = 'ninos'; return vNinos(); }
  const tabs = [['ficha', 'Ficha'], ['diario', 'Diario'], ['animo', 'Ánimo'], ['objetivos', 'Objetivos'], ['agenda', 'Recordatorios']];
  const chips = [
    edad(n) && `<span class="chip">${esc(edad(n))}</span>`,
    n.ubicacion && `<span class="chip teal" title="Cama">🛏 ${esc(textoCama(n.ubicacion))}</span>`,
    (n.lugarNacimiento || n.pais) && `<span class="chip">${esc([n.lugarNacimiento, n.pais].filter(Boolean).join(', '))}</span>`,
    n.resenado && n.resenado !== 'Sí' && `<span class="chip amber">${n.resenado === 'No' ? 'No reseñado' : 'Reseña pendiente'}</span>`,
    n.idiomas && `<span class="chip teal">🗣 ${esc(n.idiomas)}</span>`,
    n.nivelEspanol && `<span class="chip teal">Español: ${esc(n.nivelEspanol)}</span>`,
    n.alergias && `<span class="chip coral">⚠ Alergias: ${esc(n.alergias)}</span>`,
    n.dieta && `<span class="chip amber">🍽 ${esc(n.dieta)}</span>`,
    (c => c && `<span class="chip teal" title="Tratamientos en curso">💊 ${c} ${c === 1 ? 'tratamiento' : 'tratamientos'}</span>`)(tratamientosDe(n.id).filter(t => tratActivo(t, hoyISO())).length),
    n.baja && `<span class="chip coral">Salió el ${fmtFecha(n.fechaBaja)}</span>`,
    chipFuera(n),
    chipSalida(n),
  ].filter(Boolean).join('');
  const v = vecinosNino(n);
  const flecha = (x, d, txt) => x ? `<button class="btn small" data-action="abrirNino" data-id="${x.id}" data-tab="${S.tab}" title="${esc(nombreNino(x))}${x.ubicacion ? ' · ' + esc(textoCama(x.ubicacion)) : ''}">${txt}</button>`
    : `<button class="btn small" disabled>${txt}</button>`;
  return `
  <div class="nino-nav">
    <button class="back" data-nav="ninos">← Todos los niños</button>
    <button class="btn small nino-pegar" data-action="pegarTeams" title="Añadir otro niño pegando su mensaje de ingreso de Teams">📋 <span>Pegar otro de Teams</span></button>
    ${v.total > 1 ? `<div class="nino-pasar">${flecha(v.ant, -1, '‹ Anterior')}<span class="muted tiny">${v.pos} de ${v.total}</span>${flecha(v.sig, 1, 'Siguiente ›')}</div>` : ''}
  </div>
  <div class="kid-head">
    ${avatar(n, 'lg')}
    <div class="titles">
      <h1>${esc(nombreNino(n))}${n.codigo && n.nombre ? ` <span class="muted" style="font-size:15px;font-weight:500">· ${esc(n.codigo)}</span>` : ''}</h1>
      <div class="chips">${chips}</div>
    </div>
    <div class="actions row">
      <button class="btn" data-action="editarNino" data-id="${n.id}">✎ Editar ficha</button>
      ${n.baja || abandonoAbierto(n) ? '' : salidaAbierta(n) ? `<button class="btn" data-action="salVuelta" data-ids="${salidaAbierta(n).id}">✓ Ha vuelto de la salida</button>` : `<button class="btn" data-action="salidaUno" data-id="${n.id}" title="Sale con permiso: médico, playa…">🚶 Salida</button>`}
      ${n.baja ? '' : abandonoAbierto(n) ? `<button class="btn ab-btn-vuelto" data-action="abVuelto" data-id="${n.id}">✓ Ha vuelto</button>` : `<button class="btn" data-action="abNuevo" data-id="${n.id}" title="Apuntar que se ha ido del centro sin permiso">🏃 Abandono</button>`}
      <button class="btn primary" data-action="informe" data-id="${n.id}">📄 Informe PDF</button>
    </div>
  </div>
  <div class="tabs">${tabs.map(([k, t]) => `<button class="tab ${S.tab === k ? 'on' : ''}" data-action="tab" data-tab="${k}">${t}</button>`).join('')}</div>
  <div id="tab-body"></div>`;
}

function montarNino() {
  const n = nino(S.childId); if (!n) return;
  const cuerpos = { diario: tDiario, animo: tAnimo, objetivos: tObjetivos, ficha: tFicha, agenda: tAgendaNino };
  $('#tab-body').innerHTML = cuerpos[S.tab](n);
  if (S.tab === 'diario') montarFormNota(n);
  if (S.tab === 'objetivos') montarObjetivos(n);
}

// ---- Diario ----
function formNotaHTML(x = {}) {
  const tags = x.etiquetas || [];
  return `
  <div class="note-form">
    <div class="row">
      <div style="width:170px"><label>Fecha</label><input type="date" name="fecha" value="${esc(x.fecha || hoyISO())}" max="${addDays(hoyISO(), 1)}"></div>
      <div><label>¿Cómo ha estado?</label>
        <div class="moods">${Object.entries(ANIMOS).map(([k, a]) => `<button type="button" class="mood ${Number(x.animo) === Number(k) ? 'on' : ''}" data-mood="${k}">${a.face}<small>${a.txt}</small></button>`).join('')}</div>
      </div>
    </div>
    <div><label>Etiquetas</label><div class="tagpick">${ETIQUETAS.map(t => `<button type="button" class="${tags.includes(t) ? 'on' : ''}" data-tag="${t}">${t}</button>`).join('')}</div></div>
    <div><label>Nota</label><textarea name="texto" placeholder="¿Qué ha pasado hoy? Cómo se ha relacionado, avances, preocupaciones…">${esc(x.texto || '')}</textarea></div>
    <label class="check"><input type="checkbox" name="incidencia" ${x.incidencia ? 'checked' : ''}> Marcar como <strong style="color:var(--coral)">incidencia</strong> (para comunicar)</label>
  </div>`;
}

function leerFormNota(root) {
  return {
    fecha: root.querySelector('[name=fecha]').value || hoyISO(),
    animo: Number(root.querySelector('.mood.on')?.dataset.mood) || null,
    etiquetas: [...root.querySelectorAll('.tagpick .on')].map(b => b.dataset.tag),
    texto: root.querySelector('[name=texto]').value.trim(),
    incidencia: root.querySelector('[name=incidencia]').checked,
  };
}

function activarFormNota(root) {
  root.addEventListener('click', e => {
    const m = e.target.closest('.mood');
    if (m) { const on = m.classList.contains('on'); root.querySelectorAll('.mood').forEach(b => b.classList.remove('on')); if (!on) m.classList.add('on'); }
    const t = e.target.closest('[data-tag]');
    if (t) t.classList.toggle('on');
  });
}

function tDiario(n) {
  const notas = notasDe(n.id).filter(x => !S.filtroEtiqueta || (S.filtroEtiqueta === '__inc' ? x.incidencia : x.etiquetas?.includes(S.filtroEtiqueta)));
  const usadas = [...new Set(notasDe(n.id).flatMap(x => x.etiquetas || []))];
  return `
  <div class="card" id="nueva-nota">
    <div class="card-title"><h2>Nueva nota</h2></div>
    ${formNotaHTML()}
    <div class="row end" style="margin-top:12px"><button class="btn primary" id="guardar-nota">Guardar nota</button></div>
  </div>
  <div class="row" style="margin:22px 0 12px">
    <h2>Historial</h2><span class="spacer"></span>
    <select id="filtro-etq" style="width:auto">
      <option value="">Todas las notas</option>
      <option value="__inc" ${S.filtroEtiqueta === '__inc' ? 'selected' : ''}>Solo incidencias</option>
      ${usadas.map(t => `<option ${S.filtroEtiqueta === t ? 'selected' : ''}>${esc(t)}</option>`).join('')}
    </select>
  </div>
  <div class="timeline">${notas.length ? notas.map(x => tarjetaNota(x)).join('') : '<div class="empty">No hay notas todavía.</div>'}</div>`;
}

function montarFormNota(n) {
  const root = $('#nueva-nota');
  activarFormNota(root);
  aplicarAyudas(root, AYUDA_NOTA);
  $('#guardar-nota').addEventListener('click', () => {
    const v = leerFormNota(root);
    if (!v.texto && !v.animo) { toast('Escribe algo o elige un estado de ánimo'); return; }
    D.notas.push({ id: uid(), ninoId: n.id, creado: new Date().toISOString(), ...v });
    guardar(); toast('Nota guardada'); montarNino();
  });
  $('#filtro-etq').addEventListener('change', e => { S.filtroEtiqueta = e.target.value; montarNino(); });
}

function tarjetaNota(x, conNombre) {
  const n = nino(x.ninoId);
  return `
  <div class="note ${x.incidencia ? 'incid' : ''}">
    <div class="note-head">
      ${conNombre && n ? `<span data-action="abrirNino" data-id="${n.id}" style="cursor:pointer;display:flex;align-items:center;gap:8px">${avatar(n, 'sm')}<strong>${esc(nombreNino(n))}</strong></span>` : ''}
      <span class="date">${fmtFecha(x.fecha)}</span>
      ${x.animo ? `<span class="face" title="${ANIMOS[x.animo].txt}">${ANIMOS[x.animo].face}</span>` : ''}
      ${x.incidencia ? '<span class="chip coral">Incidencia</span>' : ''}
      ${(x.etiquetas || []).map(t => `<span class="chip">${esc(t)}</span>`).join('')}
      ${conNombre ? '' : `<span class="tools">
        <button class="icon-btn" title="Editar" data-action="editarNota" data-id="${x.id}">✎</button>
        <button class="icon-btn" title="Borrar" data-action="borrarNota" data-id="${x.id}">🗑</button></span>`}
    </div>
    ${x.texto ? `<div class="note-text">${esc(x.texto)}</div>` : ''}
  </div>`;
}

// ---- Ánimo ----
function graficoAnimo(notas, desde, hasta, ancho = 760, alto = 220) {
  const pts = notas.filter(x => x.animo && x.fecha >= desde && x.fecha <= hasta).sort((a, b) => a.fecha.localeCompare(b.fecha));
  // media por día
  const porDia = {};
  for (const x of pts) (porDia[x.fecha] ||= []).push(x.animo);
  const dias = Object.keys(porDia).sort();
  if (!dias.length) return '';
  const total = Math.max(1, diasEntre(desde, hasta));
  const L = 70, R = 40, T = 14, B = 28, W = ancho - L - R, H = alto - T - B;
  const X = f => L + (diasEntre(desde, f) / total) * W;
  const Y = v => T + (5 - v) / 4 * H;
  const vals = dias.map(f => [f, porDia[f].reduce((a, b) => a + b, 0) / porDia[f].length]);
  const linea = vals.map(([f, v], i) => `${i ? 'L' : 'M'}${X(f).toFixed(1)},${Y(v).toFixed(1)}`).join(' ');
  const area = `${linea} L${X(vals.at(-1)[0]).toFixed(1)},${T + H} L${X(vals[0][0]).toFixed(1)},${T + H} Z`;
  let grid = '';
  for (let v = 1; v <= 5; v++) grid += `<line x1="${L}" x2="${L + W}" y1="${Y(v)}" y2="${Y(v)}" stroke="#e4ddd2" stroke-dasharray="${v === 3 ? '' : '3 4'}"/><text x="${L - 8}" y="${Y(v) + 4}" text-anchor="end">${ANIMOS[v].face} ${ANIMOS[v].txt}</text>`;
  const marcas = [desde, addDays(desde, Math.round(total / 2)), hasta].map(f => `<text x="${X(f)}" y="${alto - 8}" text-anchor="middle">${fmtFecha(f)}</text>`).join('');
  const puntos = vals.map(([f, v]) => `<circle cx="${X(f).toFixed(1)}" cy="${Y(v).toFixed(1)}" r="3.5" fill="#fff" stroke="#1f6f6b" stroke-width="2"><title>${fmtFecha(f)}: ${v.toFixed(1)}</title></circle>`).join('');
  return `<svg class="chart" viewBox="0 0 ${ancho} ${alto}" xmlns="http://www.w3.org/2000/svg">
    ${grid}<path d="${area}" fill="#1f6f6b" opacity=".08"/><path d="${linea}" fill="none" stroke="#1f6f6b" stroke-width="2.2" stroke-linejoin="round"/>${puntos}${marcas}</svg>`;
}

function resumenAnimo(notas, desde, hasta) {
  const v = notas.filter(x => x.animo && x.fecha >= desde && x.fecha <= hasta).map(x => x.animo);
  if (!v.length) return null;
  const media = v.reduce((a, b) => a + b, 0) / v.length;
  const cuenta = [1, 2, 3, 4, 5].map(k => v.filter(x => x === k).length);
  return { media, cuenta, total: v.length };
}

function tAnimo(n) {
  const rango = S.rangoAnimo || 30;
  const hasta = hoyISO(), desde = addDays(hasta, -rango);
  const notas = notasDe(n.id);
  const g = graficoAnimo(notas, desde, hasta);
  const r = resumenAnimo(notas, desde, hasta);
  return `
  <div class="card">
    <div class="card-title"><h2>Evolución del estado de ánimo</h2>
      <div class="seg">${[[14, '2 semanas'], [30, '1 mes'], [90, '3 meses'], [365, '1 año']].map(([d, t]) => `<button data-action="rangoAnimo" data-d="${d}" class="${rango === d ? 'on' : ''}">${t}</button>`).join('')}</div>
    </div>
    ${g || '<div class="empty">No hay estados de ánimo registrados en este periodo. Elige una carita al escribir las notas del diario.</div>'}
    ${r ? `<div class="legend"><span>Media: <strong>${ANIMOS[Math.round(r.media)].face} ${r.media.toFixed(1)} / 5</strong></span>
      ${r.cuenta.map((c, i) => c ? `<span>${ANIMOS[i + 1].face} ${c} ${c === 1 ? 'día' : 'días'}</span>` : '').join('')}</div>` : ''}
  </div>`;
}

// ---- Objetivos ----
function tObjetivos(n) {
  const activos = n.objetivos.filter(o => !o.cumplido), hechos = n.objetivos.filter(o => o.cumplido);
  const fila = o => `
    <div class="goal ${o.cumplido ? 'done' : ''}" data-goal="${o.id}">
      <div class="goal-top">
        <span class="chip teal">${esc(o.area)}</span>
        <span class="txt">${esc(o.texto)}</span>
        <span class="muted tiny" style="width:40px;text-align:right" data-pct>${o.progreso}%</span>
        <button class="icon-btn" title="${o.cumplido ? 'Reabrir' : 'Marcar como conseguido'}" data-action="toggleObjetivo" data-id="${o.id}">${o.cumplido ? '↺' : '✓'}</button>
        <button class="icon-btn" title="Editar" data-action="editarObjetivo" data-id="${o.id}">✎</button>
        <button class="icon-btn" title="Borrar" data-action="borrarObjetivo" data-id="${o.id}">🗑</button>
      </div>
      ${o.cumplido ? `<div class="muted tiny" style="margin-top:4px">Conseguido el ${fmtFecha(o.fechaCumplido)}</div>` : `<input type="range" min="0" max="100" step="5" value="${o.progreso}">`}
      ${o.notas ? `<div class="muted tiny" style="margin-top:4px">${esc(o.notas)}</div>` : ''}
    </div>`;
  return `
  <div class="card">
    <div class="card-title"><h2>Objetivos en curso</h2><button class="btn primary small" data-action="nuevoObjetivo">+ Objetivo</button></div>
    ${activos.length ? activos.map(fila).join('') : '<div class="empty">Sin objetivos. Ej.: «Presentarse en español», «Hacer la cama solo», «Asistir a clase toda la semana».</div>'}
  </div>
  ${hechos.length ? `<div class="card"><div class="card-title"><h2>Conseguidos 🌟</h2></div>${hechos.map(fila).join('')}</div>` : ''}`;
}

function montarObjetivos(n) {
  document.querySelectorAll('.goal input[type=range]').forEach(r => {
    const g = r.closest('.goal'), o = n.objetivos.find(x => x.id === g.dataset.goal);
    r.addEventListener('input', () => { g.querySelector('[data-pct]').textContent = r.value + '%'; });
    r.addEventListener('change', () => { o.progreso = Number(r.value); guardar(); });
  });
}

// ---- Ficha ----
function tFicha(n) {
  const fila = (k, v) => v ? `<dt>${k}</dt><dd>${esc(v)}</dd>` : '';
  const hoy = hoyISO();
  return `
  <div class="facts">
    <div class="card"><div class="card-title"><h2>Datos de ingreso</h2><button class="btn small" data-action="mensajeTeams" data-id="${n.id}">📤 Mensaje para Teams</button></div><dl>
      ${fila('Nombre', n.nombre)}
      ${fila('Fecha de nacimiento', textoNacimiento(n))}
      ${fila('Lugar de nacimiento', [n.lugarNacimiento, n.pais].filter(Boolean).join(', '))}
      ${fila('Fecha de entrada (a España)', n.fechaLlegada && fmtNum(n.fechaLlegada) + ` (hace ${diasEntre(n.fechaLlegada, hoy)} días)`)}
      ${fila('Ingreso en este centro', n.alta && `${fmtNum(n.alta.slice(0, 10))}${n.alta.slice(11, 16) && n.alta.slice(11, 16) !== '00:00' ? ' a las ' + n.alta.slice(11, 16) : ''}`)}
      ${fila('Centro de procedencia', n.procedencia)}
      ${fila('Traído por', n.traidoPor)}
      ${fila('Documentación', textoDocs(n))}
      ${fila('Reseñado', textoResena(n) || 'Sin indicar')}
      ${fila('Ubicación (cama)', textoCama(n.ubicacion))}
      ${n.movil ? fila('Móvil', n.movil) : ''}
      ${fila('Señas / apodo', n.senas)}
    </dl>
    ${n.foto ? `<div class="foto-ficha"><img class="fn" src="${esc(n.foto)}" alt="Foto" data-action="verFoto" title="Si las fotos están ocultas, tócala para verla"><span class="muted tiny">${n.fechaFoto ? 'Foto del ' + fmtNum(n.fechaFoto) : ''}</span></div>`
      : `<button class="btn small" style="margin-top:12px" data-action="editarNino" data-id="${n.id}">📷 Añadir foto</button>`}
    </div>
    ${(otros => otros.trim() ? `<div class="card"><div class="card-title"><h2>Otros datos</h2></div><dl>${otros}</dl></div>` : '')(
      fila('Código / expediente', n.codigo) + fila('Edad estimada', !n.fechaNacimiento && !n.anioNacimiento && n.edadEstimada ? n.edadEstimada + ' años' : '') +
      fila('Idiomas', n.idiomas) + fila('Nivel de español', n.nivelEspanol) + fila('Colegio / curso', n.colegio) +
      fila('Decreto de edad', n.decretoEdad) + fila('Doc. de Marruecos', n.docMarruecos) + fila('Desamparo', n.desamparo) + fila('Documentación (trámite)', n.documentacion) + fila('Estado', n.estado))}
    ${recuentoNino(n)}
    <div class="card"><div class="card-title"><h2>Salud y cuidados</h2></div><dl>
      ${fila('Alergias', n.alergias || 'Ninguna conocida')}${fila('Otras indicaciones de medicación', n.medicacion)}${fila('Dieta / religión', n.dieta)}${fila('Observaciones', n.salud)}
    </dl></div>
    ${tarjetaTratamientos(n)}
    ${tarjetaAbandonos(n)}
    ${tarjetaSalidasNino(n)}
    <div class="card"><div class="card-title"><h2>Contactos</h2></div>
      ${n.contactos.length ? `<table class="simple"><tr><th>Rol</th><th>Nombre</th><th>Teléfono / email</th></tr>${n.contactos.map(c => `<tr><td>${esc(c.rol)}</td><td>${esc(c.nombre)}</td><td>${esc(c.telefono)}</td></tr>`).join('')}</table>` : '<div class="empty">Sin contactos. Añádelos en «Editar ficha».</div>'}
    </div>
    ${n.documentos.length ? `<div class="card"><div class="card-title"><h2>Documentación y caducidades</h2></div>
      <table class="simple"><tr><th>Documento</th><th>Caduca</th></tr>${n.documentos.map(d => {
        const est = !d.caducidad ? '' : d.caducidad < hoy ? 'coral' : d.caducidad <= addDays(hoy, 45) ? 'amber' : 'teal';
        return `<tr><td>${esc(d.tipo)}${d.nota ? ` <span class="muted tiny">· ${esc(d.nota)}</span>` : ''}</td><td>${d.caducidad ? `<span class="chip ${est}">${fmtNum(d.caducidad)}</span>` : '<span class="muted">—</span>'}</td></tr>`;
      }).join('')}</table></div>` : ''}
  </div>
  ${n.observaciones ? `<div class="card" style="margin-top:16px"><div class="card-title"><h2>Observaciones generales</h2></div><div class="note-text">${esc(n.observaciones)}</div></div>` : ''}
  <div class="row" style="margin-top:20px">
    <span class="spacer"></span>
    ${n.baja ? `<button class="btn" data-action="reactivarNino" data-id="${n.id}">Volver a activar</button>` : `<button class="btn" data-action="bajaNino" data-id="${n.id}">Registrar salida del centro</button>`}
    <button class="btn danger" data-action="borrarNino" data-id="${n.id}">Borrar ficha y notas</button>
  </div>`;
}

// ---- Recordatorios ----
function filaRecordatorio(r, sinNombre) {
  const hoy = hoyISO(), n = r.ninoId && nino(r.ninoId);
  const cls = r.hecho ? '' : r.fecha < hoy ? 'late' : r.fecha === hoy ? 'today' : '';
  const cuando = r.fecha === hoy ? 'Hoy' : r.fecha === addDays(hoy, 1) ? 'Mañana' : fmtFecha(r.fecha);
  return `
  <div class="rem ${r.hecho ? 'done' : ''}">
    <input type="checkbox" ${r.hecho ? 'checked' : ''} data-action="toggleRecordatorio" data-id="${r.id}" title="Marcar como hecho">
    <div class="when ${cls}">${cuando}${r.hora ? `<br><span class="muted">${esc(r.hora)}</span>` : ''}</div>
    <div class="what">${esc(r.titulo)}${!sinNombre && n ? `<div class="who">${esc(nombreNino(n))}</div>` : ''}${r.nota ? `<div class="who">${esc(r.nota)}</div>` : ''}</div>
    <button class="icon-btn" title="Editar" data-action="editarRecordatorio" data-id="${r.id}">✎</button>
    <button class="icon-btn" title="Borrar" data-action="borrarRecordatorio" data-id="${r.id}">🗑</button>
  </div>`;
}

function listaRecordatorios(lista, sinNombre) {
  const orden = (a, b) => (a.fecha + (a.hora || '')).localeCompare(b.fecha + (b.hora || ''));
  const pend = lista.filter(r => !r.hecho).sort(orden);
  const hechos = lista.filter(r => r.hecho).sort((a, b) => orden(b, a));
  return `
  <div class="card">
    <div class="card-title"><h2>Pendientes</h2><button class="btn primary small" data-action="nuevoRecordatorio">+ Recordatorio</button></div>
    ${pend.length ? pend.map(r => filaRecordatorio(r, sinNombre)).join('') : '<div class="empty">Nada pendiente.</div>'}
  </div>
  ${hechos.length ? `<div class="card"><div class="card-title"><h2>Hechos</h2><button class="btn small" data-action="verHechos">${S.verHechos ? 'Ocultar' : `Mostrar (${hechos.length})`}</button></div>
    ${S.verHechos ? hechos.map(r => filaRecordatorio(r, sinNombre)).join('') : ''}</div>` : ''}`;
}

function tAgendaNino(n) { return listaRecordatorios(D.recordatorios.filter(r => r.ninoId === n.id), true); }

function vAgenda() {
  return `<div class="view-head"><div><h1>Agenda</h1><p class="muted" style="margin:4px 0 0">Citas médicas, juzgado, colegio, documentación, reuniones…</p></div>
    <div class="actions"><button class="btn" data-nav="turnos">🗓 Mis turnos</button><button class="btn" data-nav="horario">🕘 Horario del centro</button></div></div>
  ${listaRecordatorios(D.recordatorios)}`;
}

// ======================= Mis turnos (horario laboral de la educadora) =======================
// D.turnos = [{ id, fecha, tipo, ini, fin, nota }] · un turno por día. Las horas se guardan en cada día
// (si luego cambias el horario por defecto, lo ya apuntado no cambia).
const TIPOS_TURNO = {
  M: { n: 'Mañana', ico: '🌅', c: 't-m', horas: true }, T: { n: 'Tarde', ico: '🌇', c: 't-t', horas: true },
  N: { n: 'Noche', ico: '🌙', c: 't-n', horas: true }, X: { n: 'Otro horario', ico: '🕘', c: 't-x', horas: true },
  L: { n: 'Libre', ico: '🏖️', c: 't-l' }, V: { n: 'Vacaciones', ico: '✈️', c: 't-v' }, B: { n: 'Baja / permiso', ico: '🩺', c: 't-b' },
};
// Horarios del centro (dados por la educadora el 14/12/2026): mañana 07:30–15:00, tarde 15:00–22:30, noche 22:30–07:30
const CFG_TURNOS_DEF = { M: { ini: '07:30', fin: '15:00' }, T: { ini: '15:00', fin: '22:30' }, N: { ini: '22:30', fin: '07:30' }, X: { ini: '09:00', fin: '17:00' }, horasSemana: 38.5 };
// Objetivo de horas: el de cada semana/mes se puede cambiar a mano (D.ajustes.turnos.semanas / .meses);
// si no, se calcula: horas semanales, menos 1/5 por cada día de vacaciones o baja de lunes a viernes.
const esVB = f => ['V', 'B'].includes(turnoDia(f)?.tipo);
function objSemana(l) {
  const c = cfgTurnos(), x = c.semanas?.[l];
  if (x != null) return x;
  const o = Number(c.horasSemana) || 0;
  return Math.max(0, o - [0, 1, 2, 3, 4].filter(i => esVB(addDays(l, i))).length * o / 5);
}
function objMes(ym) {
  const c = cfgTurnos(), x = c.meses?.[ym];
  if (x != null) return x;
  const [y, m] = ym.split('-').map(Number), dias = new Date(y, m, 0).getDate(), porDia = (Number(c.horasSemana) || 0) / 5;
  let h = 0; for (let i = 0; i < dias; i++) { const f = addDays(`${ym}-01`, i); if (!esFinde(f) && !esVB(f)) h += porDia; }
  return Math.round(h * 100) / 100;
}
const difH = (h, obj) => Math.abs(h - obj) < 0.01 ? '<span class="muted">✓ justo</span>' : `<span style="color:${h > obj ? 'var(--coral)' : 'var(--muted)'}">${h > obj ? '+' : '−'}${fmtH(Math.abs(h - obj))}</span>`;
function editarObjetivo(tipo, clave, titulo, actual, auto) {
  modal({
    titulo: '🎯 ' + titulo, ok: 'Guardar',
    cuerpo: `<div class="field" style="max-width:240px"><label>Horas que te tocan</label><input type="number" name="h" step="0.5" min="0" value="${actual}"></div>
      <p class="muted tiny">Calculado automáticamente: ${fmtH(auto)} (según tus horas semanales, quitando vacaciones y bajas).</p>
      ${(cfgTurnos()[tipo] || {})[clave] != null ? '<button type="button" class="btn small" id="obj-auto">↺ Volver al automático</button>' : ''}`,
    alAbrir: dlg => dlg.querySelector('#obj-auto')?.addEventListener('click', () => { const t = D.ajustes.turnos ||= {}; if (t[tipo]) delete t[tipo][clave]; guardar(); dlg.close(); render(); toast('Objetivo automático'); }),
    alAceptar: dlg => {
      const v = Number(String(dlg.querySelector('[name=h]').value).replace(',', '.'));
      if (!(v >= 0)) { toast('Pon un número de horas'); return false; }
      const t = D.ajustes.turnos ||= {}; (t[tipo] ||= {})[clave] = v;
      guardar(); render(); toast('Objetivo guardado');
    },
  });
}
const cfgTurnos = () => { const c = D.ajustes.turnos || {}; return { ...CFG_TURNOS_DEF, ...c, M: { ...CFG_TURNOS_DEF.M, ...c.M }, T: { ...CFG_TURNOS_DEF.T, ...c.T }, N: { ...CFG_TURNOS_DEF.N, ...c.N }, X: { ...CFG_TURNOS_DEF.X, ...c.X } }; };
// Si hay dos del mismo día (dos aparatos a la vez), manda el último cambiado
const turnoDia = f => D.turnos.filter(t => t.fecha === f).sort((a, b) => (b.mod || '').localeCompare(a.mod || ''))[0] || null;
const horasTurno = t => { if (!t || !TIPOS_TURNO[t.tipo]?.horas || !t.ini || !t.fin) return 0; let m = aMin(t.fin) - aMin(t.ini); if (m <= 0) m += 1440; return m / 60; };
const fmtH = h => `${String(Math.round(h * 100) / 100).replace('.', ',')} h`;
const lunesDe = f => { const d = new Date(f + 'T12:00:00'); return addDays(f, -((d.getDay() + 6) % 7)); };
const horasEntre = (desde, hasta) => D.turnos.filter(t => t.fecha >= desde && t.fecha <= hasta && turnoDia(t.fecha) === t).reduce((s, t) => s + horasTurno(t), 0);
const textoTurno = t => !t ? 'Sin apuntar' : `${TIPOS_TURNO[t.tipo]?.ico || ''} ${TIPOS_TURNO[t.tipo]?.n || t.tipo}${TIPOS_TURNO[t.tipo]?.horas ? ` ${t.ini}–${t.fin}` : ''}`;
// Viernes, sábados, domingos y festivos pueden tener otro horario (D.ajustes.turnos.fin; vacío = como de lunes a jueves)
const esDiaFinTurno = f => { const d = new Date(f + 'T12:00:00').getDay(); return d === 5 || d === 6 || d === 0 || (D.ajustes.festivos || []).includes(f); };
function horarioTurno(tipo, f, c = cfgTurnos()) {
  const x = f && esDiaFinTurno(f) && c.fin?.[tipo];
  return x && x.ini && x.fin ? x : (c[tipo] || {});
}
function ponerTurno(f, tipo, extra = {}) {
  D.turnos = D.turnos.filter(t => t.fecha !== f);
  if (!tipo) return;
  const def = horarioTurno(tipo, f);
  D.turnos.push({ id: `turno|${f}|${uid()}`, fecha: f, tipo, ini: TIPOS_TURNO[tipo].horas ? (extra.ini || def.ini) : '', fin: TIPOS_TURNO[tipo].horas ? (extra.fin || def.fin) : '', nota: extra.nota || '' });
}
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
function vTurnos() {
  const hoy = hoyISO(); S.mesTurnos ||= hoy.slice(0, 7);
  const [y, m] = S.mesTurnos.split('-').map(Number), ini = `${S.mesTurnos}-01`, dias = new Date(y, m, 0).getDate(), fin = `${S.mesTurnos}-${String(dias).padStart(2, '0')}`;
  const c = cfgTurnos(), pincel = S.pincelTurno || '';
  const delMes = []; for (let i = 0; i < dias; i++) delMes.push(turnoDia(addDays(ini, i)));
  const cuenta = k => delMes.filter(t => t?.tipo === k).length;
  const hMes = horasEntre(ini, fin);
  // Semanas (lunes a domingo) que tocan este mes
  const semanas = []; for (let l = lunesDe(ini); l <= fin; l = addDays(l, 7)) semanas.push(l);
  const objetivo = Number(c.horasSemana) || 0;
  // Los días de vacaciones o baja entre semana restan su parte del objetivo
  const filaSemana = l => { const obj = objSemana(l), h = horasEntre(l, addDays(l, 6)), dif = h - obj, actual = hoy >= l && hoy <= addDays(l, 6);
    const manual = c.semanas?.[l] != null;
    return `<tr class="t-sem${actual ? ' t-sem-actual' : ''}" data-action="turnoObjSemana" data-l="${l}" title="Toca para cambiar el objetivo de esta semana"><td>${fmtNum(l).slice(0, 5)} – ${fmtNum(addDays(l, 6)).slice(0, 5)}${actual ? ' <span class="chip teal">esta</span>' : ''}</td><td><strong>${fmtH(h)}</strong></td>
      <td>${!D.turnos.some(t => t.fecha >= l && t.fecha <= addDays(l, 6)) ? '<span class="muted">sin apuntar</span>' : obj || manual ? difH(h, obj) : ''}</td><td class="muted tiny">🎯 ${fmtH(obj)}${manual ? ' ✎' : ''}</td></tr>`; };
  // Calendario
  const hueco = (new Date(ini + 'T12:00:00').getDay() + 6) % 7;
  const celdas = [...Array(hueco)].map(() => '<div class="t-dia vacio"></div>').concat(delMes.map((t, i) => {
    const f = addDays(ini, i), ti = t && TIPOS_TURNO[t.tipo];
    return `<button class="t-dia ${ti ? ti.c : ''} ${f === hoy ? 'hoy' : ''} ${esFinde(f) ? 'finde' : ''}" data-action="turnoDia" data-f="${f}" title="${esc(textoTurno(t))}${t?.nota ? ' · ' + esc(t.nota) : ''}">
      <span class="t-num">${i + 1}</span>${ti ? `<span class="t-tipo">${ti.ico}<b>${t.tipo === 'X' ? '' : esc(ti.n.split(' ')[0])}</b></span>${ti.horas ? `<span class="t-h">${t.ini}–${t.fin}</span>` : ''}${t.nota ? '<span class="t-nota">📝</span>' : ''}` : ''}</button>`;
  })).join('');
  const prev = (() => { const d = new Date(y, m - 2, 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; })();
  const next = (() => { const d = new Date(y, m, 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; })();
  const hAno = horasEntre(`${y}-01-01`, `${y}-12-31`);
  return `<div class="view-head"><div><h1>🗓 Mis turnos</h1><p class="muted" style="margin:4px 0 0">Tu horario de trabajo: apunta los turnos y la app cuenta las horas.</p></div>
    <div class="actions"><button class="btn" data-action="turnosCopiar">📋 Copiar resumen</button><button class="btn" data-action="turnosAjustes">⚙ Horarios y horas</button><button class="btn" data-nav="agenda">◷ Agenda</button></div></div>
  <div class="card t-pinceles"><div class="muted tiny" style="margin-bottom:8px">${pincel ? `Toca los días para poner <strong>${pincel === '-' ? 'nada (borrar)' : TIPOS_TURNO[pincel].n}</strong>. Cuando acabes, pulsa «✋ Listo».` : 'Rellenar rápido: elige un turno y ve tocando los días. O toca un día para apuntarlo con detalle.'}</div>
    <div class="row" style="gap:6px">${Object.entries(TIPOS_TURNO).map(([k, t]) => `<button class="btn small t-pincel ${t.c} ${pincel === k ? 'on' : ''}" data-action="turnoPincel" data-k="${k}">${t.ico} ${t.n}${t.horas && k !== 'X' ? ` <span class="muted tiny">${c[k].ini}–${c[k].fin}</span>` : ''}</button>`).join('')}
      <button class="btn small ${pincel === '-' ? 'on' : ''}" data-action="turnoPincel" data-k="-">🧽 Borrar</button>${pincel ? '<button class="btn small primary" data-action="turnoPincel" data-k="">✋ Listo</button>' : ''}</div></div>
  <div class="card" style="margin-top:14px">
    <div class="card-title t-mes-nav"><button class="btn small" data-action="turnoMes" data-m="${prev}">‹</button><h2>${MESES[m - 1][0].toUpperCase() + MESES[m - 1].slice(1)} ${y}</h2><button class="btn small" data-action="turnoMes" data-m="${next}">›</button>
      ${S.mesTurnos !== hoy.slice(0, 7) ? `<button class="btn small" data-action="turnoMes" data-m="${hoy.slice(0, 7)}">Hoy</button>` : ''}</div>
    <div class="t-cal">${['L', 'M', 'X', 'J', 'V', 'S', 'D'].map(d => `<div class="t-cab">${d}</div>`).join('')}${celdas}</div>
  </div>
  <div class="grid2" style="margin-top:14px">
    <div class="card"><div class="card-title"><h2>Resumen del mes</h2></div>
      <div class="t-total"><b>${fmtH(hMes)}</b> <span class="muted">trabajadas en ${MESES[m - 1]}</span></div>
      ${(oM => `<div class="t-obj-mes" data-action="turnoObjMes" title="Toca para cambiar el objetivo del mes">🎯 Te tocan <strong>${fmtH(oM)}</strong>${c.meses?.[S.mesTurnos] != null ? ' <span class="muted tiny">(puesto a mano)</span>' : ''} · ${difH(hMes, oM)} <span class="muted tiny">✎ cambiar</span></div>`)(objMes(S.mesTurnos))}
      <div class="t-cuentas">${Object.entries(TIPOS_TURNO).filter(([k]) => cuenta(k)).map(([k, t]) => `<span class="chip ${t.c}">${t.ico} ${cuenta(k)} ${t.n.toLowerCase()}</span>`).join('') || '<span class="muted">Aún no has apuntado turnos este mes.</span>'}</div>
      ${delMes.filter(t => !t).length && delMes.some(Boolean) ? `<p class="muted tiny">${delMes.filter(t => !t).length} días sin apuntar.</p>` : ''}
      <p class="muted tiny" style="margin-bottom:0">En ${y}: <strong>${fmtH(hAno)}</strong> apuntadas.</p></div>
    <div class="card"><div class="card-title"><h2>Por semanas</h2><span class="muted tiny">toca una semana para cambiar su objetivo</span></div>
      <table class="simple t-semanas">${semanas.map(filaSemana).join('')}</table></div>
  </div>`;
}
function abrirTurnoDia(f) {
  const t = turnoDia(f), c = cfgTurnos();
  let tipo = t?.tipo || '';
  modal({
    titulo: `🗓 ${(x => x[0].toUpperCase() + x.slice(1))(fmtFecha(f, true))}`, ok: 'Guardar',
    cuerpo: `<div class="t-elegir">${Object.entries(TIPOS_TURNO).map(([k, x]) => `<button type="button" class="btn t-pincel ${x.c} ${tipo === k ? 'on' : ''}" data-k="${k}">${x.ico} ${x.n}</button>`).join('')}</div>
      <div class="row t-horas-dia" style="margin-top:12px"><div class="field"><label>Entrada</label><input type="time" name="ini" value="${esc(t?.ini || '')}"></div><div class="field"><label>Salida</label><input type="time" name="fin" value="${esc(t?.fin || '')}"></div><div class="field"><label>Horas</label><div id="t-horas" style="padding:10px 0;font-weight:600"></div></div></div>
      <div class="field"><label>Nota (opcional)</label><input name="nota" value="${esc(t?.nota || '')}" placeholder="Cambio con Laura, refuerzo, formación…"></div>
      ${t ? '<button type="button" class="btn small" id="t-quitar" style="color:var(--coral)">Quitar el turno de este día</button>' : ''}`,
    alAbrir: dlg => {
      const ini = dlg.querySelector('[name=ini]'), fin = dlg.querySelector('[name=fin]');
      const pintar = () => { const con = !!TIPOS_TURNO[tipo]?.horas; dlg.querySelector('.t-horas-dia').style.display = con ? '' : 'none';
        dlg.querySelector('#t-horas').textContent = con && ini.value && fin.value ? fmtH(horasTurno({ tipo, ini: ini.value, fin: fin.value })) : '—'; };
      dlg.querySelectorAll('.t-elegir [data-k]').forEach(b => b.addEventListener('click', () => {
        tipo = b.dataset.k; dlg.querySelectorAll('.t-elegir [data-k]').forEach(x => x.classList.toggle('on', x === b));
        if (TIPOS_TURNO[tipo].horas && (tipo !== t?.tipo || !ini.value)) { const h = horarioTurno(tipo, f, c); ini.value = h.ini; fin.value = h.fin; }
        pintar();
      }));
      ini.addEventListener('input', pintar); fin.addEventListener('input', pintar);
      dlg.querySelector('#t-quitar')?.addEventListener('click', () => { ponerTurno(f, ''); guardar(); dlg.close(); render(); toast('Turno quitado'); });
      pintar();
    },
    alAceptar: dlg => {
      if (!tipo) { toast('Elige el tipo de día'); return false; }
      const ini = dlg.querySelector('[name=ini]').value, fin = dlg.querySelector('[name=fin]').value;
      if (TIPOS_TURNO[tipo].horas && (!ini || !fin)) { toast('Pon la hora de entrada y de salida'); return false; }
      ponerTurno(f, tipo, { ini, fin, nota: dlg.querySelector('[name=nota]').value.trim() });
      guardar(); render();
    },
  });
}
function abrirAjustesTurnos() {
  const c = cfgTurnos();
  modal({
    titulo: '⚙ Horarios de los turnos', ok: 'Guardar',
    cuerpo: `<p class="muted" style="margin-top:0">Las horas que se ponen al marcar cada turno. Lo que ya tengas apuntado no cambia (cada día guarda sus horas; puedes cambiarlas tocando el día).</p>
      <div class="section-label">De lunes a jueves</div>
      ${['M', 'T', 'N', 'X'].map(k => `<div class="row" style="align-items:flex-end"><div class="field" style="min-width:150px"><label>${TIPOS_TURNO[k].ico} ${TIPOS_TURNO[k].n}</label></div>
        <div class="field"><label>Entrada</label><input type="time" name="${k}-ini" value="${c[k].ini}"></div><div class="field"><label>Salida</label><input type="time" name="${k}-fin" value="${c[k].fin}"></div></div>`).join('')}
      <div class="section-label" style="margin-top:14px">Viernes, sábados, domingos y festivos</div>
      <p class="muted tiny" style="margin:0 0 6px">Si esos días el horario es otro, ponlo aquí. Vacío = igual que de lunes a jueves.</p>
      ${['M', 'T', 'N'].map(k => `<div class="row" style="align-items:flex-end"><div class="field" style="min-width:150px"><label>${TIPOS_TURNO[k].ico} ${TIPOS_TURNO[k].n}</label></div>
        <div class="field"><label>Entrada</label><input type="time" name="fin-${k}-ini" value="${esc(c.fin?.[k]?.ini || '')}"></div><div class="field"><label>Salida</label><input type="time" name="fin-${k}-fin" value="${esc(c.fin?.[k]?.fin || '')}"></div></div>`).join('')}
      <div class="field"><label>Festivos (cuentan como fin de semana)</label><textarea name="festivos" rows="2" placeholder="Ej.: 25/12/2026, 01/01/2027, 06/01/2027">${esc((D.ajustes.festivos || []).map(fmtNum).join(', '))}</textarea>
        <div class="hint">Fechas separadas por comas o en líneas. Las de Ceuta cambian cada año (Eid, Virgen de África…).</div></div>
      <label class="check" style="margin:4px 0 12px"><input type="checkbox" name="reaplicar" checked> Cambiar también las horas de los turnos ya apuntados desde hoy, si tenían el horario de antes</label>
      <div class="field" style="max-width:260px"><label>Horas que te tocan a la semana</label><input type="number" name="hs" step="0.5" min="0" value="${c.horasSemana}"><div class="hint">En SAMU, 38,5. Con esto se calcula lo que te toca cada semana y cada mes; luego puedes cambiar a mano el de una semana o un mes concreto tocándolo.</div></div>`,
    alAceptar: dlg => {
      const v = n => dlg.querySelector(`[name="${n}"]`).value;
      const antes = cfgTurnos(), festAntes = D.ajustes.festivos || [];
      D.ajustes.turnos = { ...(D.ajustes.turnos || {}), horasSemana: Number(String(v('hs')).replace(',', '.')) || 0 };
      for (const k of ['M', 'T', 'N', 'X']) D.ajustes.turnos[k] = { ini: v(`${k}-ini`) || CFG_TURNOS_DEF[k].ini, fin: v(`${k}-fin`) || CFG_TURNOS_DEF[k].fin };
      D.ajustes.turnos.fin = {};
      for (const k of ['M', 'T', 'N']) { const i = v(`fin-${k}-ini`), o = v(`fin-${k}-fin`); if (i && o) D.ajustes.turnos.fin[k] = { ini: i, fin: o }; }
      D.ajustes.festivos = [...String(v('festivos')).matchAll(/(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{2,4})/g)]
        .map(([, d, m, y]) => `${y.length === 2 ? '20' + y : y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`).sort();
      // Turnos ya apuntados desde hoy que tenían el horario de antes para ese día → el nuevo
      if (dlg.querySelector('[name=reaplicar]').checked) { const hoy = hoyISO(), festNuevo = D.ajustes.festivos; let n = 0;
        for (const t of D.turnos) { if (t.fecha < hoy || !['M', 'T', 'N', 'X'].includes(t.tipo)) continue;
          D.ajustes.festivos = festAntes; const viejo = horarioTurno(t.tipo, t.fecha, antes);
          D.ajustes.festivos = festNuevo; const nuevo = horarioTurno(t.tipo, t.fecha);
          if (t.ini === viejo.ini && t.fin === viejo.fin && (t.ini !== nuevo.ini || t.fin !== nuevo.fin)) { t.ini = nuevo.ini; t.fin = nuevo.fin; t.mod = new Date().toISOString(); n++; } }
        D.ajustes.festivos = festNuevo;
        if (n) setTimeout(() => toast(`Cambiadas las horas de ${n} ${n === 1 ? 'turno' : 'turnos'} ya apuntados`), 1500); }
      guardar(); render(); toast('Horarios guardados');
    },
  });
}
function textoResumenTurnos() {
  const [y, m] = S.mesTurnos.split('-').map(Number), ini = `${S.mesTurnos}-01`, dias = new Date(y, m, 0).getDate();
  const lineas = [`TURNOS ${MESES[m - 1].toUpperCase()} ${y}${D.ajustes.educadora ? ' · ' + D.ajustes.educadora : ''}`, ''];
  for (let i = 0; i < dias; i++) { const f = addDays(ini, i), t = turnoDia(f); if (!t) continue;
    lineas.push(`${fmtNum(f).slice(0, 5)} ${fmtFecha(f, true).split(',')[0].slice(0, 3)}: ${textoTurno(t).replace(/^\S+ /, '')}${TIPOS_TURNO[t.tipo]?.horas ? ` (${fmtH(horasTurno(t))})` : ''}${t.nota ? ' · ' + t.nota : ''}`); }
  lineas.push('', `Total: ${fmtH(horasEntre(ini, `${S.mesTurnos}-${String(dias).padStart(2, '0')}`))}`);
  return lineas.join('\n');
}
// Tarjeta de Inicio: el turno de hoy y de mañana y las horas de la semana
function tarjetaMiTurno() {
  if (!D.turnos.length) return '';
  const hoy = hoyISO(), t = turnoDia(hoy), m = turnoDia(addDays(hoy, 1)), l = lunesDe(hoy);
  return `<div class="card t-inicio" data-nav="turnos" style="cursor:pointer"><div class="t-inicio-fila">
    <div><span class="muted tiny">HOY</span><div class="t-inicio-txt">${esc(textoTurno(t))}</div></div>
    <div><span class="muted tiny">MAÑANA</span><div class="t-inicio-txt">${esc(textoTurno(m))}</div></div>
    <div><span class="muted tiny">ESTA SEMANA</span><div class="t-inicio-txt">${fmtH(horasEntre(l, addDays(l, 6)))}${objSemana(l) ? ` <span class="muted tiny">de ${fmtH(objSemana(l))}</span>` : ''}</div></div>
    <span class="muted">›</span></div></div>`;
}

// ======================= Vista: Horario del día =======================
function iconoActividad(txt) {
  const s = sinTildes(txt);
  return /desayun/.test(s) ? '☕' : /comida|almuerz/.test(s) ? '🍲' : /cena/.test(s) ? '🍽️' : /duch/.test(s) ? '🚿' : /movil/.test(s) ? '📱'
    : /siesta|descans/.test(s) && !/higien/.test(s) ? '😴' : /despert|camas/.test(s) ? '🛏️' : /refuerzo|formativ|clase|estudi/.test(s) ? '📚'
    : /deporte|futbol|gimnas/.test(s) ? '🏃' : /taller|manualidad|ocio/.test(s) ? '🎨' : /higien|dormir|noche/.test(s) ? '🌙' : '🕘';
}
function vHorario() {
  const h = horario(), min = ahoraMin(), finde = esFinde(hoyISO());
  const citas = D.recordatorios.filter(r => !r.hecho && r.fecha === hoyISO() && r.hora).sort((a, b) => a.hora.localeCompare(b.hora));
  // Se juntan las actividades del horario y las citas de hoy, ordenadas por hora
  const filas = [...h.map(x => ({ ...x, tipo: 'h' })), ...citas.map(r => ({ ini: r.hora, fin: '', txt: r.titulo, tipo: 'c', r }))]
    .sort((a, b) => aMin(a.ini) - aMin(b.ini));
  const sig = h.find(x => aMin(x.ini) > min);
  const fila = x => {
    const ahora = x.tipo === 'h' && min >= aMin(x.ini) && min < aMin(x.fin);
    const pasado = x.tipo === 'h' ? min >= aMin(x.fin) : min > aMin(x.ini) + 30;
    const c = x.tipo === 'h' ? categoriaDe(x.txt) : null;
    const movilFinde = c?.cat === 'moviles' && finde;
    const pct = ahora ? Math.round((min - aMin(x.ini)) / Math.max(1, aMin(x.fin) - aMin(x.ini)) * 100) : 0;
    const boton = c?.k && !movilFinde ? `<button class="btn small" data-action="irRecuento" data-k="${c.k}">Recuento</button>` : '';
    return `<div class="hz ${ahora ? 'ahora' : pasado ? 'pasado' : ''} ${x === sig ? 'sig' : ''} ${x.tipo === 'c' ? 'cita' : ''}">
      <div class="hz-hora">${x.ini}${x.fin ? `<span>${x.fin}</span>` : ''}</div>
      <div class="hz-ico">${x.tipo === 'c' ? '📅' : iconoActividad(x.txt)}</div>
      <div class="hz-txt">
        ${ahora ? '<span class="hz-etq">AHORA</span>' : x === sig ? '<span class="hz-etq sig">SIGUIENTE</span>' : ''}
        <strong>${esc(x.txt)}</strong>${movilFinde ? ' <span class="muted tiny">· fin de semana: tienen el móvil todo el día</span>' : ''}
        ${x.tipo === 'c' ? `<div class="muted tiny">Cita de la agenda${x.r.ninoId ? ' · ' + esc(nombreNino(nino(x.r.ninoId))) : ''}</div>` : ''}
        ${ahora ? `<div class="hz-prog"><span style="width:${pct}%"></span></div><div class="muted tiny">Termina a las ${x.fin} (quedan ${aMin(x.fin) - min} min)</div>` : ''}
      </div>
      <div class="hz-acc">${boton}</div>
    </div>`;
  };
  return `<div class="horario-pag"><div class="view-head"><div><h1>Horario${D.ajustes.centro ? ' · ' + esc(D.ajustes.centro) : ' del centro'}</h1>
      <p class="muted" style="margin:4px 0 0">${fmtFecha(hoyISO(), true).replace(/^./, c => c.toUpperCase())} · son las ${new Date().toTimeString().slice(0, 5)}${finde ? ' · fin de semana' : ''}</p></div>
    <div class="actions"><button class="btn" data-action="editarHorario">✏️ Cambiar horario</button></div></div>
  <div class="card horario-lista">${filas.length ? filas.map(fila).join('') : '<div class="empty">No hay horario. Añádelo en Ajustes.</div>'}</div>
  <p class="muted tiny">Las citas de la agenda de hoy con hora salen también aquí. El horario se cambia en Ajustes → Horario del centro.</p></div>`;
}
// Mientras se ve el horario, se actualiza cada minuto (para que «Ahora» vaya avanzando)
setInterval(() => { if (D && S.view === 'horario' && !$('#modal').open) render(); }, 60000);

// ======================= Recuento: comidas y duchas por cama =======================
// D.registros: un elemento por niño y día → { id: 'fecha|ninoId', fecha, ninoId, d, a, c, u, ut, p }
// d = desayuno, f = fruta, a = comida, m = merienda, c = cena, u = ducha (ut = turno), e = móvil entregado,
// p = móvil recogido; el valor es la hora. l = limpieza: el valor es la tarea (Lavandería, Comedor…).
// Son las mismas casillas que el parte en papel.
const TIPOS_REC = [
  { k: 'd', n: 'Desayuno', ico: '☕' },
  { k: 'f', n: 'Fruta', ico: '🍎' },
  { k: 'a', n: 'Comida', ico: '🍲' },
  { k: 'm', n: 'Merienda', ico: '🥪' },
  { k: 'c', n: 'Cena', ico: '🍽️' },
  { k: 'u', n: 'Ducha', ico: '🚿' },
  { k: 'l', n: 'Limpieza', ico: '🧹', largo: 'con tarea de limpieza' },
  { k: 'e', n: 'Entrega móvil', ico: '📲', largo: 'móvil entregado', movil: true },
  { k: 'p', n: 'Recogida móvil', ico: '📱', largo: 'móvil recogido', movil: true },
];
const esRecMovil = k => k === 'e' || k === 'p';
const TAREAS_LIMPIEZA = ['Lavandería', 'Comedor', 'Habitación', 'Baños', 'Pasillo', 'Patio'];
const tipoRec = k => TIPOS_REC.find(t => t.k === k);
const esFinde = f => [0, 6].includes(new Date(f + 'T12:00:00').getDay());

// ---- Horario del centro (editable en Ajustes; una actividad por línea «HH:MM-HH:MM Texto») ----
const HORARIO_DEF = [
  '08:00-09:00 Despertar, aseo personal, hacer camas y orden',
  '09:00-09:30 Desayuno',
  '12:30-13:30 Duchas · Turno 1',
  '13:00-14:00 Comida',
  '14:00-15:00 Siesta / descanso',
  '15:00-16:30 Refuerzo educativo / talleres / actividades formativas',
  '16:30-17:30 Deporte / actividades organizadas',
  '17:30-19:00 Talleres / manualidades / ocio',
  '19:00-20:00 Duchas · Turno 2',
  '20:00-21:00 Cena',
  '21:00-21:30 Recogida de móviles',
  '22:00-22:30 Higiene, preparación y descanso',
].join('\n');
const aMin = hhmm => { const [h, m] = hhmm.split(':').map(Number); return h * 60 + (m || 0); };
const ahoraMin = () => { const d = new Date(); return d.getHours() * 60 + d.getMinutes(); };
function horario() {
  return String(D?.ajustes?.horario || HORARIO_DEF).split(/\r?\n/).map(l => {
    const m = /^\s*(\d{1,2}[:.]\d{2})\s*[-–a]+\s*(\d{1,2}[:.]\d{2})\s+(.+)$/.exec(l);
    return m && { ini: m[1].replace('.', ':').padStart(5, '0'), fin: m[2].replace('.', ':').padStart(5, '0'), txt: m[3].trim() };
  }).filter(Boolean).sort((a, b) => aMin(a.ini) - aMin(b.ini));
}
const buscarHorario = re => horario().filter(h => re.test(sinTildes(h.txt)));

// La ducha lleva el turno (ut): '1', '2'… según las líneas de «Duchas» del horario, o 'f' (fuera de turno)
function turnosDucha() {
  const t = buscarHorario(/duch/).map((h, i) => ({ k: String(i + 1), n: `Turno ${i + 1}`, ico: `${i + 1}️⃣`, ini: h.ini, fin: h.fin }));
  return [...t, { k: 'f', n: 'Fuera de turno', ico: '🚿' }];
}
const TURNOS_ANTIGUOS = { m: '☀️', t: '🌤️', n: '🌙' };
const turno = k => turnosDucha().find(t => t.k === k) || (TURNOS_ANTIGUOS[k] && { k, n: '', ico: TURNOS_ANTIGUOS[k] });
// Turno que toca a esa hora (con media hora de margen antes y después)
function turnoPorHora(min = ahoraMin()) {
  const t = turnosDucha().find(x => x.ini && min >= aMin(x.ini) - 30 && min < aMin(x.fin) + 30);
  return t ? t.k : 'f';
}
const turnoDe = r => r?.ut || (r?.u ? turnoPorHora(aMin(r.u)) : '');
// Qué recuento toca ahora según el horario (comidas y recogida de móviles)
function tipoPorHora(min = ahoraMin()) {
  if (!esFinde(hoyISO())) for (const movil of buscarHorario(/movil/))
    if (min >= aMin(movil.ini) - 15 && min < aMin(movil.fin) + 60) return /entreg/.test(sinTildes(movil.txt)) ? 'e' : 'p';
  const comidas = [['d', /desayun/], ['f', /fruta/], ['a', /comida|almuerz/], ['m', /merienda/], ['c', /cena/]].map(([k, re]) => ({ k, h: buscarHorario(re)[0] })).filter(x => x.h);
  let k = 'd';
  for (const x of comidas) if (min >= aMin(x.h.ini) - 60) k = x.k;
  return k;
}

// ======================= Avisos (alarmas del horario y de la agenda) =======================
// Para que avisen aunque el cuaderno esté bloqueado, se guarda aparte (sin cifrar) SOLO lo
// necesario: el horario, qué avisar y las HORAS de las citas (nunca títulos ni nombres).
const AVISOS_DEF = { on: false, soloTurno: true, antes: 5, comidas: true, duchas: true, moviles: true, otras: false, agenda: true, medicacion: true, parte: true };
const cfgAvisos = () => ({ ...AVISOS_DEF, ...(D?.ajustes?.avisos || {}) });
function espejoAvisos() {
  if (!D) return;
  try {
    const hoy = hoyISO(), hasta = addDays(hoy, 7);
    const citas = D.recordatorios.filter(r => !r.hecho && r.hora && r.fecha >= hoy && r.fecha <= hasta).map(r => ({ f: r.fecha, h: r.hora, id: r.id }));
    // Medicación: solo las HORAS de las tomas de cada día (sin nombres ni medicamentos)
    const med = [];
    for (let f = hoy; f <= hasta; f = addDays(f, 1)) {
      const hs = new Set();
      for (const t of D.tratamientos || []) if (!t.precisa && tratActivo(t, f) && !nino(t.ninoId)?.baja) (t.horas || []).forEach(h => hs.add(h));
      for (const h of hs) med.push({ f, h });
    }
    // Turnos (solo horas o «libre»; sin notas) desde ayer, por si el turno de noche sigue hoy
    const turnos = {};
    for (let f = addDays(hoy, -1); f <= hasta; f = addDays(f, 1)) { const t = turnoDia(f);
      if (t) turnos[f] = TIPOS_TURNO[t.tipo]?.horas && t.ini && t.fin ? { ini: t.ini, fin: t.fin } : { libre: 1 }; }
    const esp = { cfg: cfgAvisos(), horario: horario(), citas, med, turnos };
    localStorage.setItem('cuaderno-avisos', JSON.stringify(esp));
    // APK: alarmas de Android para los próximos 4 días (se reprograman cada vez que se abre o se guarda)
    if (window.nativo) {
      const lista = [], ahora = Date.now(), antes = Number(esp.cfg.antes) || 0;
      for (let i = 0; i < 4; i++) { const f = addDays(hoy, i);
        for (const ev of eventosAviso(f, esp)) { const cuando = new Date(`${f}T${ev.hora}:00`).getTime() - antes * 60000;
          if (cuando > ahora + 30000) lista.push({ cuando, k: ev.k, ...textoAviso(ev, antes) }); } }
      window.nativo.programarAvisos(lista.sort((a, b) => a.cuando - b.cuando));
      window.nativo.widget?.(datosWidget(esp));
    }
  } catch (_) {}
}
// Widget de Android «Lo que toca»: todo el horario, medicación, parte y citas de 4 días (aunque los avisos
// estén apagados), con la hora de fin de cada actividad y los ratos fuera de turno. Sin nombres.
function datosWidget(esp) {
  const hoy = hoyISO(), cfg = { ...esp.cfg, on: true, comidas: true, duchas: true, moviles: true, otras: true, medicacion: true, agenda: true, parte: true };
  const e2 = { ...esp, cfg }, hz = horario(), ev = [], ICO = { parte: '📋', med: '💊', agenda: '📅', d: '🍽', f: '🍎', a: '🍽', m: '🍽', c: '🍽', u: '🚿', e: '📱', p: '📱' };
  const ms = (f, h) => new Date(`${f}T${h}:00`).getTime();
  for (let i = 0; i < 4; i++) { const f = addDays(hoy, i);
    for (const x of eventosAviso(f, e2)) {
      const t = ms(f, x.hora), h = x.id.startsWith('h-') && hz.find(y => y.ini === x.hora && y.txt === x.titulo);
      let fin = h ? ms(f, h.fin) : 0; if (fin && fin <= t) fin += 86400000;
      ev.push({ t, f: fin, x: x.titulo, i: ICO[x.k] || '🕘', k: x.k || '' });
    } }
  ev.sort((a, b) => a.t - b.t);
  const fuera = [];
  if (cfg.soloTurno && esp.turnos) { let ini = null;
    for (let i = 0; i < 4; i++) { const f = addDays(hoy, i);
      for (let m = 0; m < 1440; m += 15) {
        const hh = String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'), t = ms(f, hh), dentro = enMiTurno(f, hh, esp.turnos);
        if (!dentro && ini == null) ini = t;
        if (dentro && ini != null) { fuera.push({ a: ini, b: t }); ini = null; }
      } }
    if (ini != null) fuera.push({ a: ini, b: ms(addDays(hoy, 4), '00:00') });
  }
  return { ev, fuera, hasta: ms(addDays(hoy, 4), '00:00') };
}
function leerEspejo() { try { return JSON.parse(localStorage.getItem('cuaderno-avisos') || 'null'); } catch (_) { return null; } }
function categoriaDe(txt) {
  const s = sinTildes(txt);
  if (/desayun/.test(s)) return { cat: 'comidas', k: 'd' };
  if (/comida|almuerz/.test(s)) return { cat: 'comidas', k: 'a' };
  if (/cena/.test(s)) return { cat: 'comidas', k: 'c' };
  if (/duch/.test(s)) return { cat: 'duchas', k: 'u' };
  if (/fruta/.test(s)) return { cat: 'comidas', k: 'f' };
  if (/merienda/.test(s)) return { cat: 'comidas', k: 'm' };
  if (/movil/.test(s)) return { cat: 'moviles', k: /entreg/.test(s) ? 'e' : 'p' };
  return { cat: 'otras', k: '' };
}
// Avisos de un día según la configuración
function eventosAviso(fecha, e = leerEspejo()) {
  if (!e?.cfg?.on) return [];
  const finde = esFinde(fecha), out = [];
  for (const h of e.horario || []) {
    const c = categoriaDe(h.txt);
    if (!e.cfg[c.cat] || (c.cat === 'moviles' && finde)) continue;
    out.push({ id: `h-${h.ini}-${h.txt}`, hora: h.ini, titulo: h.txt, k: c.k });
  }
  if (e.cfg.medicacion) for (const m of e.med || []) if (m.f === fecha) out.push({ id: `m-${m.h}`, hora: m.h, titulo: 'Medicación', k: 'med' });
  if (e.cfg.parte) for (const h of HORAS_PARTE) out.push({ id: `p-${h}`, hora: h, titulo: 'Parte de Teams', k: 'parte' });
  if (e.cfg.agenda) for (const c of e.citas || []) if (c.f === fecha) out.push({ id: `c-${c.id}`, hora: c.h, titulo: 'Cita de la agenda', k: 'agenda' });
  return e.cfg.soloTurno && e.turnos ? out.filter(ev => enMiTurno(fecha, ev.hora, e.turnos)) : out;
}
// ¿Esa hora cae dentro de mi turno? Día libre, vacaciones o baja → no. Día sin apuntar → sí (como siempre).
function enMiTurno(fecha, hora, turnos) {
  const m = aMin(hora), cruza = t => t && !t.libre && aMin(t.fin) <= aMin(t.ini);
  const ayer = turnos[addDays(fecha, -1)], hoy = turnos[fecha];
  if (cruza(ayer) && m < aMin(ayer.fin)) return true;
  if (!hoy) return true;
  if (hoy.libre) return false;
  return cruza(hoy) ? m >= aMin(hoy.ini) : m >= aMin(hoy.ini) && m < aMin(hoy.fin);
}
function comprobarAvisos() {
  if (window.nativo) return;
  const e = leerEspejo(); if (!e?.cfg?.on) return;
  const hoy = hoyISO(), min = ahoraMin(), antes = Number(e.cfg.antes) || 0;
  let hechos; try { hechos = JSON.parse(localStorage.getItem('cuaderno-avisos-hechos') || '{}'); } catch (_) { hechos = {}; }
  if (hechos.fecha !== hoy) hechos = { fecha: hoy, ids: [] };
  for (const ev of eventosAviso(hoy, e)) {
    const alarma = aMin(ev.hora) - antes;
    // Se avisa en su minuto o, si la app estaba dormida, hasta 10 minutos tarde
    if (min >= alarma && min < alarma + 10 && !hechos.ids.includes(ev.id)) {
      hechos.ids.push(ev.id);
      lanzarAviso(ev, antes);
    }
  }
  localStorage.setItem('cuaderno-avisos-hechos', JSON.stringify(hechos));
}
function pitido() {
  try {
    const ac = new (window.AudioContext || window.webkitAudioContext)();
    [0, 0.25, 0.5].forEach(t => { const o = ac.createOscillator(), g = ac.createGain(); o.frequency.value = 880; o.connect(g); g.connect(ac.destination);
      g.gain.setValueAtTime(0.0001, ac.currentTime + t); g.gain.exponentialRampToValueAtTime(0.3, ac.currentTime + t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + t + 0.18);
      o.start(ac.currentTime + t); o.stop(ac.currentTime + t + 0.2); });
    setTimeout(() => ac.close(), 1200);
  } catch (_) {}
}
function textoAviso(ev, antes) {
  const titulo = ev.k === 'parte' ? `📋 Toca mandar el parte de las ${ev.hora}` : ev.k === 'agenda' ? '📅 Cita de la agenda' : ev.k === 'med' ? '💊 Toca dar medicación' : `⏰ ${ev.titulo}`;
  const cuerpo = `${antes ? `Dentro de ${antes} min` : 'Ahora'} · ${ev.hora}${ev.k === 'parte' ? ' · Toca para abrirlo' : ev.k === 'med' ? ' · Toca para ver las tomas' : ev.k && ev.k !== 'agenda' ? ' · Toca para abrir el recuento' : ''}`;
  return { titulo, cuerpo };
}
async function lanzarAviso(ev, antes) {
  const { titulo, cuerpo } = textoAviso(ev, antes);
  let notificado = false;
  if ('Notification' in window && Notification.permission === 'granted') {
    try {
      const reg = navigator.serviceWorker && await navigator.serviceWorker.getRegistration();
      if (reg) { await reg.showNotification(titulo, { body: cuerpo, tag: ev.id, icon: 'icons/icon-192.png', badge: 'icons/icon-192.png', vibrate: [300, 150, 300, 150, 300], renotify: true, requireInteraction: true, data: { k: ev.k } }); notificado = true; }
      else { const n = new Notification(titulo, { body: cuerpo, tag: ev.id, requireInteraction: true }); n.onclick = () => { window.focus(); abrirDesdeAviso(ev.k); }; notificado = true; }
    } catch (_) {}
  }
  if (document.visibilityState === 'visible' || !notificado) {
    pitido(); try { navigator.vibrate?.([300, 150, 300]); } catch (_) {}
    toast(`${titulo} — ${cuerpo}`, 9000);
  }
}
let avisoPendiente = null;
function abrirDesdeAviso(k) {
  if (!D) { avisoPendiente = k; return; }
  if (k === 'ir-recuento') { S.view = 'recuento'; S.childId = null; if (!$('#app').classList.contains('hidden')) render(); return; }
  if (k === 'ir-salida' || k === 'ir-abandono') { S.view = 'inicio'; S.childId = null; if (!$('#app').classList.contains('hidden')) render(); setTimeout(k === 'ir-salida' ? abrirSalidaRapida : abrirAbandonoRapido, 80); return; }
  if (k === 'parte') { S.view = 'inicio'; if (!$('#app').classList.contains('hidden')) render(); setTimeout(abrirParteTeams, 60); return; }
  if (k === 'agenda') S.view = 'agenda';
  else if (k) { S.view = 'recuento'; S.recTipo = k; S.recVista = 'camas'; S.recFecha = hoyISO(); if (k === 'u') S.recTurno = turnoPorHora(); }
  else return;
  if (!$('#app').classList.contains('hidden')) render();
}
setInterval(comprobarAvisos, 20000);
setTimeout(comprobarAvisos, 3000);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') comprobarAvisos(); });
navigator.serviceWorker?.addEventListener('message', e => { if (e.data && 'aviso' in e.data) abrirDesdeAviso(e.data.aviso); });
{ const m = /^#aviso-(\w*)$/.exec(location.hash); if (m) { avisoPendiente = m[1]; history.replaceState(null, '', location.pathname + location.search); } }

// Archivo de calendario (.ics) con el horario y alarmas diarias: suena aunque la app esté cerrada
function crearICS() {
  const c = cfgAvisos(), antes = Number(c.antes) || 0, hoy = hoyISO().replace(/-/g, '');
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
  const escI = s => s.replace(/[\\;,]/g, m => '\\' + m);
  const lineas = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Cuaderno Educadora//ES', 'CALSCALE:GREGORIAN', 'X-WR-CALNAME:' + escI('Horario' + (D.ajustes.centro ? ' ' + D.ajustes.centro : ' del centro'))];
  for (const h of horario()) {
    const cat = categoriaDe(h.txt).cat;
    if (!c[cat]) continue;
    lineas.push('BEGIN:VEVENT', `UID:${hoy}-${h.ini.replace(':', '')}-${Math.random().toString(36).slice(2, 8)}@cuaderno`, `DTSTAMP:${stamp}`,
      `DTSTART:${hoy}T${h.ini.replace(':', '')}00`, `DTEND:${hoy}T${h.fin.replace(':', '')}00`,
      cat === 'moviles' ? 'RRULE:FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR' : 'RRULE:FREQ=DAILY',
      `SUMMARY:${escI(h.txt)}`, 'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${escI(h.txt)}`, `TRIGGER:-PT${antes}M`, 'END:VALARM', 'END:VEVENT');
  }
  if (c.parte) for (const h of HORAS_PARTE) {
    lineas.push('BEGIN:VEVENT', `UID:${hoy}-parte-${h.replace(':', '')}-${Math.random().toString(36).slice(2, 8)}@cuaderno`, `DTSTAMP:${stamp}`,
      `DTSTART:${hoy}T${h.replace(':', '')}00`, 'DURATION:PT10M', 'RRULE:FREQ=DAILY',
      `SUMMARY:${escI('📋 Parte de Teams ' + h)}`, 'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${escI('Toca mandar el parte de las ' + h)}`, 'TRIGGER:-PT0M', 'END:VALARM', 'END:VEVENT');
  }
  lineas.push('END:VCALENDAR');
  return lineas.join('\r\n');
}

function tarjetaAvisos() {
  const c = cfgAvisos(), perm = 'Notification' in window ? Notification.permission : 'no';
  const chk = (k, txt) => `<label class="check"><input type="checkbox" class="av-in" data-k="${k}" ${c[k] ? 'checked' : ''}> ${txt}</label>`;
  const hoy = eventosAviso(hoyISO(), { cfg: { ...c, on: true }, horario: horario(), citas: [] });
  return `<div class="card" style="max-width:720px">
    <div class="card-title"><h2>🔔 Avisos</h2></div>
    <label class="check" style="font-weight:600"><input type="checkbox" class="av-in" data-k="on" ${c.on ? 'checked' : ''}> Avisarme de los eventos del horario</label>
    ${c.on && perm === 'denied' ? '<p class="error" style="margin:6px 0">El navegador tiene bloqueadas las notificaciones de esta app. Actívalas en los ajustes del móvil (Chrome → Notificaciones). Mientras tanto solo pitará con la app abierta.</p>' : ''}
    ${c.on && perm === 'default' ? '<p style="margin:6px 0"><button class="btn primary small" data-action="avisosPermiso">Permitir notificaciones</button></p>' : ''}
    <div style="margin:10px 0 0 4px;${c.on ? '' : 'opacity:.5'}">
      ${chk('comidas', '🍲 Comidas (desayuno, comida, cena)')}
      ${chk('duchas', '🚿 Turnos de ducha')}
      ${chk('moviles', '📱 Recogida de móviles (de lunes a viernes)')}
      ${chk('otras', '🗓 El resto de actividades del horario')}
      ${chk('medicacion', '💊 Tomas de medicación (a la hora de cada toma)')}
      ${chk('agenda', '📅 Citas de la agenda que tengan hora')}
      ${chk('soloTurno', '👩‍💼 Solo durante mi turno (según lo apuntado en Turnos). Los días libres, de vacaciones o de baja no avisa; si un día no está apuntado, avisa como siempre')}
      ${chk('parte', '📋 Horas del parte de Teams (07:00, 09:30, 12:30, 15:00…): al tocar el aviso se abre el parte')}
      <div class="field" style="max-width:260px;margin-top:8px"><label>Avisar</label>
        <select id="av-antes">${[[0, 'a la hora justa'], [5, '5 minutos antes'], [10, '10 minutos antes'], [15, '15 minutos antes']].map(([v, t]) => `<option value="${v}" ${Number(c.antes) === v ? 'selected' : ''}>${t}</option>`).join('')}</select></div>
    </div>
    ${c.on ? `<p class="muted tiny" style="margin:4px 0 10px">Hoy avisará de ${hoy.length} eventos del horario. Al tocar el aviso se abre el recuento de lo que toca. Las citas y la medicación avisan sin mostrar títulos, nombres ni medicamentos (por privacidad en la pantalla de bloqueo).</p>
    <div class="row"><button class="btn" data-action="avisoPrueba">🔔 Probar un aviso</button>${window.nativo ? '' : '<button class="btn" data-action="avisosCalendario">📅 Añadir el horario al calendario</button>'}</div>
    <p class="muted tiny" style="margin:10px 0 0">${window.nativo ? '✅ En la app de Android los avisos son alarmas del móvil: suenan aunque la app esté cerrada o el móvil bloqueado. Si no suenan, mira en Ajustes del móvil → Apps → Cuaderno Educadora → Notificaciones y Batería («Sin restricciones»).' : '⚠ ' + (window.api.esWeb ? 'En el móvil, la app solo puede avisar si está abierta o la has usado hace poco: Android la duerme al rato. Para que suene <strong>siempre</strong>, usa «Añadir el horario al calendario»: las alarmas las da el calendario del móvil.' : 'El programa avisa mientras está abierto (aunque esté minimizado o bloqueado). Si lo cierras, no avisa: para eso usa «Añadir el horario al calendario».')}</p>` : ''}
  </div>`;
}

// ======================= Parte diario en papel (A4 apaisado) =======================
// Diseño elegido por la educadora: cabecera azul, casillas pequeñas, filas cebreadas.
// filas: [{cama, nombre, movil, marcas:{d,f,a,m,c,um,ut,e,p}}]
function htmlParte({ fecha = '', filas = [], modulo = '' } = {}) {
  const fechaTxt = fecha ? `${fmtNum(fecha)} <span class="dia">(${esc(fmtFecha(fecha, true).split(',')[0])})</span>` : '_____ / _____ / ________';
  const COLS = [['d', 'Desayuno'], ['f', 'Fruta'], ['a', 'Comida'], ['m', 'Merienda'], ['c', 'Cena'], ['um', 'Ducha<br>mañana'], ['ut', 'Ducha<br>tarde'], ['e', 'Entrega<br>móvil'], ['p', 'Recogida<br>móvil']];
  const caja = si => `<span class="box${si ? ' si' : ''}">${si ? '✓' : ''}</span>`;
  const marca = (r, k) => `<td class="ck">${caja(r.marcas?.[k])}</td>`;
  const fila = r => `<tr><td class="cama">${esc(r.cama || '')}</td><td>${esc(r.nombre || '')}</td><td>${esc(r.movil || '')}</td>
    ${COLS.slice(0, 7).map(([k]) => marca(r, k)).join('')}<td>${esc(r.limpieza || '')}</td>${COLS.slice(7).map(([k]) => marca(r, k)).join('')}</tr>`;
  const th = t => `<th class="pq">${t}</th>`;
  return `<!DOCTYPE html><html lang="es"><head><meta charset="utf-8"><title>Control diario ${fecha}</title><style>
  @page { size: A4 landscape; margin: 8mm 9mm; }
  * { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  body { font-family: "Segoe UI", Roboto, Arial, sans-serif; color: #222; margin: 0; font-size: 9pt; }
  .cab { display: flex; align-items: flex-end; justify-content: space-between; gap: 6mm; border-bottom: 2px solid #1f3a5f; padding-bottom: 1.5mm; margin-bottom: 2.5mm; }
  .cab h1 { font-size: 14pt; margin: 0; color: #1f3a5f; font-weight: 700; letter-spacing: .2px; }
  .cab h1 small { font-size: 9pt; font-weight: 400; color: #555; margin-left: 3mm; }
  .fecha { font-size: 9.5pt; font-weight: 700; white-space: nowrap; } .fecha .dia { font-weight: 400; color: #555; }
  table { width: 100%; border-collapse: collapse; table-layout: fixed; }
  thead { display: table-header-group; }
  th { background: #1f3a5f; color: #fff; font-size: 8.5pt; font-weight: 700; border: 1px solid #c5cfda; padding: 1.4mm .5mm; line-height: 1.15; }
  th.pq { font-size: 6.8pt; }
  td { border: 1px solid #c5cfda; height: 6.5mm; padding: 0 1.5mm; font-size: 9.5pt; overflow: hidden; white-space: nowrap; }
  tr { page-break-inside: avoid; }
  tbody tr:nth-child(even) td { background: #eef2f6; }
  td.cama { text-align: center; font-weight: 700; padding: 0; }
  td.ck { text-align: center; padding: 0; }
  .box { display: inline-block; width: 3.6mm; height: 3.6mm; border: 1px solid #555; background: #fff; vertical-align: middle; line-height: 3.4mm; font-size: 8pt; font-weight: 700; color: #1f3a5f; text-align: center; }
  .pie { page-break-inside: avoid; margin-top: 5mm; }
  .obs { display: flex; align-items: flex-end; gap: 3mm; font-weight: 700; font-size: 9pt; }
  .obs span { flex: 1; border-bottom: 1px solid #c5cfda; height: 5mm; }
  .obs2 { border-bottom: 1px solid #c5cfda; height: 7mm; }
  .ley { margin-top: 3mm; font-size: 8pt; color: #444; display: flex; align-items: center; gap: 1.5mm; }
  </style></head><body>
  <div class="cab"><h1>CONTROL DIARIO – ALIMENTACIÓN, DUCHAS, LIMPIEZA Y MÓVILES${modulo ? `<small>${esc(modulo)}</small>` : ''}</h1>
    <div class="fecha">Fecha: ${fechaTxt}</div></div>
  <table>
    <colgroup><col style="width:6.4%"><col style="width:19.4%"><col style="width:14.2%">${'<col style="width:4.6%">'.repeat(7)}<col style="width:15.2%"><col style="width:4.6%"><col style="width:4.6%"></colgroup>
    <thead><tr><th>Hab./<br>Cama</th><th>Nombre del menor</th><th>Móvil / modelo</th>${COLS.slice(0, 7).map(([, t]) => th(t)).join('')}<th>Limpieza (nombre)</th>${COLS.slice(7).map(([, t]) => th(t)).join('')}</tr></thead>
    <tbody>${filas.map(fila).join('')}</tbody>
  </table>
  <div class="pie"><div class="obs">Observaciones: <span></span></div><div class="obs2"></div>
    <div class="ley">${caja(false)} = realizado / comprobado. La columna «Limpieza» queda libre para escribir el nombre de la persona responsable.</div></div>
  </body></html>`;
}
function abrirParte() {
  const f = S.recFecha || hoyISO();
  modal({
    titulo: '🖨 Imprimir parte diario', ok: 'Generar parte',
    cuerpo: `<p style="margin-top:0">Parte en papel para el día <strong>${fmtFecha(f, true)}</strong>, con las camas y los nombres ya escritos (y el móvil, si lo tiene puesto en la ficha).</p>
      <label class="check"><input type="checkbox" id="pt-camas" ${D.ajustes.literas ? 'checked' : 'disabled'}> Incluir las camas libres (para escribir a mano si entra alguien)${D.ajustes.literas ? '' : ' <span class="muted tiny">— pon el número de literas en Ajustes</span>'}</label>
      <label class="check"><input type="checkbox" id="pt-marcas" checked> Poner ya marcado lo que está apuntado en la app ese día</label>
      <div class="field" style="max-width:200px;margin-top:8px"><label>Filas en blanco al final</label><input type="number" id="pt-blanco" min="0" max="40" value="4"></div>
      ${modulos().length && S.recModulo !== '' ? `<p class="muted tiny">Solo el módulo elegido en el Recuento: ${esc(modulos().find(m => String(m.i) === String(S.recModulo))?.nombre || '')}.</p>` : ''}`,
    alAceptar: async dlg => {
      const conLibres = dlg.querySelector('#pt-camas').checked, conMarcas = dlg.querySelector('#pt-marcas').checked;
      const blanco = Math.max(0, Math.min(40, Number(dlg.querySelector('#pt-blanco').value) || 0));
      const ninos = listaRec(f), filas = [];
      const marcasDe = n => {
        if (!conMarcas) return {};
        const r = registro(f, n.id); if (!r) return {};
        const t = r.u ? turnoDe(r) : '', tarde = t === '2' || t === 'n' || t === 't' || (t === 'f' && aMin(r.u) >= 16 * 60);
        return { d: r.d, f: r.f, a: r.a, m: r.m, c: r.c, e: r.e, p: r.p, um: r.u && !tarde, ut: r.u && tarde };
      };
      const filaN = n => ({ cama: n.ubicacion, nombre: nombreNino(n), movil: n.movil, marcas: marcasDe(n), limpieza: conMarcas ? registro(f, n.id)?.l || '' : '' });
      const mod = S.recModulo !== '' ? modulos().find(m => String(m.i) === String(S.recModulo)) : null;
      const cc = camasCentro();
      if (conLibres && cc) {
        const porCamaMap = new Map(ninos.filter(n => n.ubicacion).map(n => [String(n.ubicacion).toUpperCase(), n]));
        for (const c of cc.todas) {
          const num = parseInt(c, 10);
          if (mod && (num < Number(mod.desde) || num > Number(mod.hasta))) continue;
          if (cc.fuera.has(c)) continue;
          const n = porCamaMap.get(c); filas.push(n ? filaN(n) : { cama: c });
          porCamaMap.delete(c);
        }
        for (const n of porCamaMap.values()) filas.push(filaN(n));
        for (const n of ninos.filter(n => !n.ubicacion)) filas.push(filaN(n));
      } else ninos.forEach(n => filas.push(filaN(n)));
      for (let i = 0; i < blanco; i++) filas.push({});
      const html = htmlParte({ fecha: f, filas, modulo: mod ? `${mod.nombre} (literas ${mod.desde}–${mod.hasta})` : '' });
      const r = await window.api.pdf(html, `Parte diario ${f}.pdf`, { landscape: true });
      if (r) toast('Parte generado');
    },
  });
}

// ---- Módulos (Ajustes): cada uno es un rango de literas ----
const modulos = () => (D.ajustes.modulos || []).map((m, i) => ({ ...m, i, nombre: m.nombre || `Módulo ${i + 1}` }))
  .filter(m => Number(m.desde) && Number(m.hasta));
function moduloDe(n) {
  const c = cama(n.ubicacion); if (!c) return null;
  return modulos().find(m => Number(c.num) >= Number(m.desde) && Number(c.num) <= Number(m.hasta)) || null;
}
// Lista de niños del recuento (todos o los del módulo elegido)
function listaRec(f) {
  const l = ninosDelDia(f);
  if (S.recModulo === '' || S.recModulo == null || !modulos().some(m => String(m.i) === String(S.recModulo))) return l;
  return l.filter(n => String(moduloDe(n)?.i) === String(S.recModulo));
}
const registro = (fecha, id) => D.registros.find(r => r.id === `${fecha}|${id}`);
// Niños que estaban en el centro ese día
function ninosDelDia(fecha) {
  return D.ninos.filter(n => (!n.fechaLlegada || n.fechaLlegada <= fecha) && (!n.baja || (n.fechaBaja && n.fechaBaja > fecha))).sort(porCama);
}
function ultimaDucha(id, hasta) {
  let u = '';
  for (const r of D.registros) if (r.ninoId === id && r.u && r.fecha <= hasta && r.fecha > u) u = r.fecha;
  return u;
}
function cuentaRec(fecha, k, lista = listaRec(fecha)) {
  return { hechos: lista.filter(n => registro(fecha, n.id)?.[k]).length, total: lista.length };
}
function marcarRec(fecha, id, k, valor) {
  let r = registro(fecha, id);
  if (valor) {
    if (!r) { r = { id: `${fecha}|${id}`, fecha, ninoId: id }; D.registros.push(r); }
    r[k] = k === 'l' ? String(valor) : new Date().toTimeString().slice(0, 5);
    if (k === 'u') r.ut = S.recTurno || turnoPorHora();
  } else if (r) {
    delete r[k];
    if (k === 'u') delete r.ut;
    if (!TIPOS_REC.some(t => r[t.k])) D.registros = D.registros.filter(x => x !== r);
  }
}
function vRecuento() {
  S.recFecha ||= hoyISO(); S.recTipo ||= tipoPorHora(); S.recVista ||= 'camas'; S.recTurno ||= turnoPorHora(); S.recModulo ??= '';
  if (!turnosDucha().some(x => x.k === S.recTurno)) S.recTurno = turnoPorHora();
  const f = S.recFecha, k = S.recTipo, lista = listaRec(f), esHoy = f === hoyISO(), finde = esFinde(f);
  const tabs = TIPOS_REC.map(t => { const c = cuentaRec(f, t.k, lista);
    return `<button class="${t.k === k ? 'on' : ''}" data-action="recTipo" data-k="${t.k}">${t.ico} ${t.n} <span class="rec-cnt">${t.movil && finde && !c.hechos ? 'finde' : c.hechos + '/' + c.total}</span></button>`; }).join('')
    + (cm => cm.total || k === 'med' || precisaDelDia(f, lista).length ? `<button class="${k === 'med' ? 'on' : ''} ${cm.atrasadas ? 'med-alerta' : ''}" data-action="recTipo" data-k="med">💊 Medicación <span class="rec-cnt">${cm.dadas}/${cm.total}</span></button>` : '')(cuentaTomas(f, lista));
  const mods = modulos();
  const segMod = mods.length ? `<div class="seg rec-modulos"><button class="${S.recModulo === '' ? 'on' : ''}" data-action="recModulo" data-m="">Todos</button>${mods.map(m => `<button class="${String(S.recModulo) === String(m.i) ? 'on' : ''}" data-action="recModulo" data-m="${m.i}">${esc(m.nombre)} <span class="rec-cnt">${m.desde}–${m.hasta}</span></button>`).join('')}</div>` : '';
  const cab = `
  <div class="view-head"><div><h1>Recuento</h1><p class="muted" style="margin:4px 0 0">Toca cada cama al darle la comida o cuando se duche.</p></div>
    <div class="actions rec-fecha">
      <button class="btn" data-action="recDia" data-d="-1" title="Día anterior">◀</button>
      <input type="date" id="rec-fecha" value="${f}" max="${hoyISO()}">
      <button class="btn" data-action="recDia" data-d="1" title="Día siguiente" ${esHoy ? 'disabled' : ''}>▶</button>
      ${esHoy ? '' : '<button class="btn" data-action="recHoy">Hoy</button>'}
      <button class="btn ${D.ajustes.recFotos ? 'primary' : ''}" data-action="recFotos" title="Ver la foto de cada niño en su cama">📷 Fotos</button>
      ${D.ajustes.recFotos ? botonOcultarFotos() : ''}
      <button class="btn" data-action="parte" title="Parte diario en papel, con camas y nombres">🖨 Parte</button>
    </div></div>
  ${segMod}<div class="seg rec-tipos">${tabs}<button class="${S.recVista === 'tabla' ? 'on' : ''}" data-action="recVista">📋 Tabla del día</button></div>`;
  if (!lista.length) return cab + `<div class="card empty"><p>${S.recModulo !== '' && mods.length ? 'No hay niños en las camas de este módulo.' : 'No hay niños activos ese día.'}</p><button class="btn primary" data-nav="ninos">Ir a Niños</button></div>`;
  if (S.recVista === 'tabla') return cab + tablaRecuento(f, lista);
  if (k === 'med') return cab + vistaMedicacion(f, lista);
  const t = tipoRec(k);
  if (esRecMovil(k) && finde && !S.recForzarMovil && !cuentaRec(f, k, lista).hechos) return cab + `<div class="card empty"><p style="font-size:16px">📱 ${fmtFecha(f, true).replace(/^./, c => c.toUpperCase())}: <strong>fin de semana</strong>, se les deja el móvil todo el día.</p><p class="muted">No hace falta ${k === 'e' ? 'entregarlo' : 'recogerlo'}. Si hoy se ${k === 'e' ? 'entregan' : 'recogen'} igualmente, puedes apuntarlo.</p><button class="btn" data-action="recForzarMovil">Apuntar ${k === 'e' ? 'entrega' : 'recogida'} igualmente</button></div>`;
  const tiles = lista.map(n => tileRec(n, f, k)).join('');
  return cab + `
  <div class="card rec-resumen" id="rec-resumen">${resumenRec(f, k, lista)}</div>
  ${k === 'u' ? `<div class="seg rec-turnos"><span class="muted">Turno:</span>${turnosDucha().map(x => `<button class="${x.k === S.recTurno ? 'on' : ''}" data-action="recTurno" data-t="${x.k}">${x.n}${x.ini ? `<span class="rec-cnt">${x.ini}–${x.fin}</span>` : ''}</button>`).join('')}</div>` : ''}
  ${esRecMovil(k) ? `<div class="row rec-buscar-movil"><input type="search" id="rec-buscar-movil" placeholder="🔎 Busca el móvil: Samsung, iPhone, negro…" autocomplete="off"><button class="btn" data-action="listaMoviles">📋 Lista de móviles</button></div>` : ''}
  <div class="rec-grid ${D.ajustes.recFotos ? 'con-fotos' : ''}" data-tipo="${k}">${tiles}</div>
  ${k === 'l' ? '<p class="muted tiny" style="margin-top:12px">Toca una cama para ponerle su tarea de limpieza. Sale escrita en la columna «Limpieza» del parte.</p>' : `<div class="row" style="margin-top:14px;justify-content:flex-end">
    <button class="btn" data-action="recTodos">Marcar todos: ${t.ico} ${t.n.toLowerCase()}</button>
  </div>`}`;
}
function resumenRec(f, k, lista = listaRec(f)) {
  const t = tipoRec(k), c = cuentaRec(f, k, lista);
  const faltan = lista.filter(n => !registro(f, n.id)?.[k]);
  const porTurno = k === 'u' ? `<span class="rec-por-turno">${turnosDucha().map(x => `<span title="${x.n}">${x.ico} ${lista.filter(n => { const r = registro(f, n.id); return r?.u && turnoDe(r) === x.k; }).length}</span>`).join('')}</span>` : '';
  return `<div class="rec-num"><b>${c.hechos}</b> de ${c.total} <span>${t.ico} ${(t.largo || t.n).toLowerCase()}</span>${porTurno}</div>
    ${faltan.length ? `<div class="rec-faltan"><span class="muted">Faltan ${faltan.length}:</span> ${faltan.slice(0, 40).map(n => `<span class="chip">${esc(n.ubicacion || nombreNino(n))}</span>`).join(' ')}${faltan.length > 40 ? ' …' : ''}</div>`
      : `<div class="rec-faltan" style="color:var(--teal)">✅ Todos</div>`}`;
}
function tileRec(n, f, k) {
  const r = registro(f, n.id), hora = r?.[k];
  let extra = hora ? (k === 'u' ? `${turno(turnoDe(r))?.ico || '✓'} ${hora}` : k === 'l' ? `🧹 ${esc(hora)}` : `✓ ${hora}`) : '';
  if (k === 'u' && !hora) {
    const u = ultimaDucha(n.id, f);
    const dias = u ? diasEntre(u, f) : null;
    extra = u ? `<span class="${dias >= 2 ? 'rec-alerta' : ''}">hace ${dias} d</span>` : '<span class="rec-alerta">sin ducha</span>';
  }
  const foto = D.ajustes.recFotos ? `<span class="rec-foto">${n.foto ? `<img class="fn" src="${esc(srcCara(n))}" alt="">` : `<span class="rec-ini">${esc(iniciales(n))}</span>`}${hora ? '<i class="rec-ok">✓</i>' : ''}</span>` : '';
  return `<button class="rec-tile ${hora ? 'on' : ''} ${foto ? 'con-foto' : ''}" data-action="recToggle" data-id="${n.id}" data-busca="${esc(sinTildes([n.movil, nombreNino(n), n.ubicacion].join(' ')).toLowerCase())}" title="${esc(nombreNino(n))}">${foto}
    <b>${esc(n.ubicacion || iniciales(n))}</b><span class="rec-nom">${abandonoAbierto(n) ? '🏃 ' : salidaAbierta(n) ? '🚶 ' : ''}${esc(nombreNino(n))}</span>${esRecMovil(k) ? `<span class="rec-movil">📱 ${n.movil ? esc(n.movil) : 'sin modelo'}</span>` : ''}<span class="rec-hora">${extra || (abandonoAbierto(n) ? '<span class="rec-alerta">abandono</span>' : salidaAbierta(n) ? `<span class="rec-salida">${esc(salidaAbierta(n).motivo || 'salida')}</span>` : '')}</span></button>`;
}
// ======================= Comparar con el Word del parte (Control diario) =======================
// El .docx se abre y se lee AQUÍ, en el aparato: no se envía a ningún sitio.
async function leerZip(buf, nombre) {
  const v = new DataView(buf), u8 = new Uint8Array(buf);
  let e = -1;
  for (let i = buf.byteLength - 22; i >= Math.max(0, buf.byteLength - 70000); i--) if (v.getUint32(i, true) === 0x06054b50) { e = i; break; }
  if (e < 0) throw new Error('No parece un archivo de Word (.docx).');
  const total = v.getUint16(e + 10, true); let p = v.getUint32(e + 16, true);
  for (let k = 0; k < total; k++) {
    const metodo = v.getUint16(p + 10, true), tam = v.getUint32(p + 20, true), ln = v.getUint16(p + 28, true), lx = v.getUint16(p + 30, true), lc = v.getUint16(p + 32, true), off = v.getUint32(p + 42, true);
    if (new TextDecoder().decode(u8.subarray(p + 46, p + 46 + ln)) === nombre) {
      const ini = off + 30 + v.getUint16(off + 26, true) + v.getUint16(off + 28, true), datos = u8.subarray(ini, ini + tam);
      if (metodo === 0) return new TextDecoder().decode(datos);
      return await new Response(new Blob([datos]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text();
    }
    p += 46 + ln + lx + lc;
  }
  throw new Error('No parece un documento de Word (.docx). Si es un .doc antiguo, ábrelo en Word y guárdalo como .docx.');
}
const normCama = c => String(c || '').toUpperCase().replace(/[\s-]+/g, '');
const normNombre = t => sinTildes(t).replace(/[^a-z\s]/g, ' ').replace(/\s+/g, ' ').trim();
const normMovil = t => sinMovil({ movil: t }) ? 'no tiene' : sinTildes(t).replace(/\s+/g, ' ').trim();
function parecido(a, b) { // 0 a 1, según las letras que hay que cambiar
  a = a.replace(/\s/g, ''); b = b.replace(/\s/g, ''); if (!a || !b) return 0;
  const d = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) { let prev = d[0]; d[0] = i;
    for (let j = 1; j <= b.length; j++) { const t = d[j]; d[j] = Math.min(d[j] + 1, d[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1)); prev = t; } }
  return 1 - d[b.length] / Math.max(a.length, b.length);
}
// Filas con cama («13-B»), nombre y móvil; las tablas que van después de «SECCIÓN n» dan los módulos
async function leerWordParte(file) {
  const xml = await leerZip(await file.arrayBuffer(), 'word/document.xml');
  const doc = new DOMParser().parseFromString(xml, 'application/xml');
  const txt = el => [...el.getElementsByTagName('w:t')].map(t => t.textContent).join('').trim();
  const body = doc.getElementsByTagName('w:body')[0];
  const filas = [], secciones = []; let seccion = '';
  for (const el of body ? body.children : []) {
    if (el.tagName === 'w:p') { const t = txt(el); if (/^(secci[oó]n|m[oó]dulo)\s*\d+/i.test(t)) seccion = t[0].toUpperCase() + t.slice(1).toLowerCase(); continue; }
    if (el.tagName !== 'w:tbl') continue;
    const nums = [];
    for (const tr of el.getElementsByTagName('w:tr')) {
      const c = [...tr.getElementsByTagName('w:tc')].map(txt);
      if (c.length < 2 || !/^\d{1,3}\s*-?\s*[A-Z]$/i.test(c[0])) continue;
      filas.push({ cama: normCama(c[0]), camaTxt: c[0], nombre: c[1], movil: c[2] || '', seccion });
      nums.push(parseInt(c[0], 10));
    }
    if (nums.length && seccion) secciones.push({ nombre: seccion, desde: Math.min(...nums), hasta: Math.max(...nums) });
  }
  return { filas, secciones, listado: leerListadoMenores(body, txt) };
}
// Listado de «Menores presentes» (EXP., DECRETO EDAD, DOC.MARRO, NIE, NOMBRE Y APELLIDOS, FECHA NACIMIENTO, FECHA INGRESO, DESAMP, DOCUMENT., ESTADO ACTUAL)
const siNo = t => /^S[IÍ]$/i.test(t) ? 'Sí' : /^NO$/i.test(t) ? 'No' : t;
function leerListadoMenores(body, txt) {
  const out = [];
  const fecha = t => { const m = String(t).match(/(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{2,4})/); return m ? `${m[3].length === 2 ? '20' + m[3] : m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}` : ''; };
  for (const tbl of body ? body.getElementsByTagName('w:tbl') : []) {
    let col = null;
    for (const tr of tbl.getElementsByTagName('w:tr')) {
      const c = [...tr.getElementsByTagName('w:tc')].map(txt);
      if (!col) { const k = c.map(x => sinTildes(x).toUpperCase().replace(/[^A-Z]/g, ''));
        const i = p => k.findIndex(x => p.test(x));
        if (i(/^NOMBRE/) >= 0 && i(/^NIE$/) >= 0) col = { exp: i(/^EXP/), dec: i(/^DECRETO/), marr: i(/^DOCMARR/), nie: i(/^NIE$/), nom: i(/^NOMBRE/), nac: i(/NACIMIENTO/), ing: i(/INGRESO/), desamp: i(/^DESAMP/), doc: i(/^DOCUMENT/), est: i(/^ESTADO/) };
        continue; }
      const v = k => (col[k] >= 0 ? (c[col[k]] || '').replace(/\s+/g, ' ').trim() : '');
      if (!v('nom')) continue;
      const dec = sinTildes(v('dec')).toUpperCase();
      out.push({ nombre: v('nom'), codigo: v('exp'), nie: v('nie').toUpperCase().replace(/\s/g, ''), fechaNacimiento: fecha(v('nac')), ingreso: fecha(v('ing')),
        decretoEdad: /^SI/.test(dec) ? 'Sí' : /^NO/.test(dec) ? 'No' : /PDTE|PEND/.test(dec) ? 'Pendiente' : v('dec'),
        docMarruecos: siNo(v('marr')), desamparo: siNo(v('desamp')), documentacion: v('doc'), estado: v('est') ? v('est')[0].toUpperCase() + v('est').slice(1).toLowerCase() : '' });
    }
    if (col) break;
  }
  return out;
}
const CAMPOS_LISTADO = [['codigo', 'Expediente', false], ['nie', 'NIE', false], ['fechaNacimiento', 'Fecha de nacimiento', false], ['ingreso', 'Ingreso en este centro', false],
  ['decretoEdad', 'Decreto de edad', true], ['docMarruecos', 'Doc. de Marruecos', true], ['desamparo', 'Desamparo', true], ['documentacion', 'Documentación (trámite)', true], ['estado', 'Estado', true]];
function diferenciasListado(lista) {
  const act = D.ninos.filter(n => !n.baja && !n.ejemplo), usados = new Set(), pares = [], sinPar = [];
  const clave = t => normNombre(t).split(' ').sort().join('');
  for (const f of lista) {
    const n = act.find(x => !usados.has(x.id) && ((f.nie && x.nie && x.nie.toUpperCase().replace(/\s/g, '') === f.nie) || clave(x.nombre) === clave(f.nombre)));
    if (n) { usados.add(n.id); pares.push([f, n]); } else sinPar.push(f);
  }
  const nuevos = [];
  for (const f of sinPar) {
    let mejor = null, pm = 0;
    for (const x of act) { if (usados.has(x.id)) continue;
      const sc = Math.max(parecido(clave(f.nombre), clave(x.nombre)), parecido(normNombre(f.nombre), normNombre(x.nombre))) + (f.fechaNacimiento && f.fechaNacimiento === x.fechaNacimiento ? 0.1 : 0);
      if (sc > pm) { pm = sc; mejor = x; } }
    if (mejor && pm >= 0.8) { usados.add(mejor.id); pares.push([f, mejor]); } else nuevos.push(f);
  }
  const dif = [], valorApp = (n, k) => k === 'ingreso' ? (n.alta || '').slice(0, 10) : (n[k] || '');
  const ver = (k, x) => (['fechaNacimiento', 'ingreso'].includes(k) && x ? fmtNum(x) : x);
  const poner = (n, k, x) => { if (k === 'ingreso') n.alta = `${x}T${(n.alta || '').slice(11, 16) || '00:00'}`; else n[k] = x; if (k === 'nie') n.resenado ||= 'Sí'; };
  for (const [f, n] of pares) {
    if (normNombre(f.nombre) !== normNombre(n.nombre) && clave(f.nombre) !== clave(n.nombre)) dif.push({ g: 'cambios', n, campo: 'Nombre', app: n.nombre, word: f.nombre, on: false, hacer: () => { n.nombre = f.nombre; } });
    for (const [k, t, manda] of CAMPOS_LISTADO) {
      const w = f[k], a = valorApp(n, k);
      if (!w || sinTildes(String(w)).replace(/\s/g, '') === sinTildes(String(a)).replace(/\s/g, '')) continue;
      dif.push({ g: a ? 'cambios' : 'nuevosDatos', n, campo: t, app: a ? ver(k, a) : '(vacío)', word: ver(k, w), on: !a || manda, hacer: () => poner(n, k, w) });
    }
  }
  for (const f of nuevos) dif.push({ g: 'nuevos', campo: 'Crear ficha', word: [f.nombre, f.fechaNacimiento && fmtNum(f.fechaNacimiento), f.nie].filter(Boolean).join(' · '), on: false,
    hacer: () => { const n = { id: uid(), nombre: f.nombre, contactos: [], documentos: [], objetivos: [], abandonos: [] };
      for (const [k] of CAMPOS_LISTADO) if (f[k]) poner(n, k, f[k]);
      D.ninos.push(n); } });
  return { dif, noEsta: act.filter(n => !usados.has(n.id)), pares: pares.length, filas: lista.length, libres: 0, listado: true };
}
// Lista de diferencias entre el Word y la app. Cada una trae si va marcada y qué hacer al aplicarla.
function diferenciasWord(w) {
  const act = D.ninos.filter(n => !n.baja && !n.ejemplo), usados = new Set(), pares = [];
  const conNombre = w.filas.filter(f => f.nombre), sinPar = [];
  for (const f of conNombre) {
    const k = normNombre(f.nombre).replace(/ /g, '');
    const n = act.find(x => !usados.has(x.id) && normNombre(x.nombre).replace(/ /g, '') === k);
    if (n) { usados.add(n.id); pares.push([f, n]); } else sinPar.push(f);
  }
  const nuevos = [];
  for (const f of sinPar) { // nombre escrito distinto: el más parecido (un poco más si está en la misma cama)
    let mejor = null, pm = 0;
    for (const x of act) { if (usados.has(x.id)) continue;
      const sc = parecido(normNombre(f.nombre), normNombre(x.nombre)) + (normCama(x.ubicacion) === f.cama ? 0.15 : 0);
      if (sc > pm) { pm = sc; mejor = x; } }
    if (mejor && pm >= 0.8) { usados.add(mejor.id); pares.push([f, mejor]); } else nuevos.push(f);
  }
  const dif = [];
  for (const [f, n] of pares.sort((a, b) => parseInt(a[0].cama, 10) - parseInt(b[0].cama, 10) || a[0].cama.localeCompare(b[0].cama))) {
    if (normNombre(f.nombre) !== normNombre(n.nombre)) dif.push({ g: 'cambios', n, campo: 'Nombre', app: n.nombre, word: f.nombre, on: false, hacer: () => { n.nombre = f.nombre; } });
    if (normCama(n.ubicacion) !== f.cama) dif.push({ g: 'cambios', n, campo: 'Cama', app: n.ubicacion || '(sin cama)', word: f.camaTxt, on: true, hacer: () => { n.ubicacion = f.cama; } });
    if (f.movil && normMovil(f.movil) !== normMovil(n.movil)) dif.push({ g: 'cambios', n, campo: 'Móvil', app: n.movil || '(vacío)', word: f.movil, on: true, hacer: () => { n.movil = f.movil; } });
  }
  for (const f of nuevos) dif.push({ g: 'nuevos', campo: 'Crear ficha', word: `${f.nombre} · ${f.camaTxt}${f.movil ? ' · ' + f.movil : ''}`, on: false,
    hacer: () => { D.ninos.push({ id: uid(), nombre: f.nombre, ubicacion: f.cama, movil: f.movil, contactos: [], documentos: [], objetivos: [] }); } });
  const noEsta = act.filter(n => !usados.has(n.id));
  // Módulos (secciones del Word) y número de literas
  const secs = w.secciones;
  const modsTxt = l => l.map(m => `${m.nombre} ${m.desde}–${m.hasta}`).join(' · ');
  if (secs.length && modsTxt(secs) !== modsTxt(modulos())) dif.push({ g: 'ajustes', campo: 'Módulos', app: modulos().length ? modsTxt(modulos()) : '(sin módulos)', word: modsTxt(secs), on: !modulos().length,
    hacer: () => { D.ajustes.modulos = secs.map(m => ({ nombre: m.nombre, desde: m.desde, hasta: m.hasta })); } });
  const maxL = Math.max(0, ...w.filas.map(f => parseInt(f.cama, 10)));
  if (maxL && Number(D.ajustes.literas) !== maxL) dif.push({ g: 'ajustes', campo: 'Número de literas', app: D.ajustes.literas || '(sin poner)', word: maxL, on: !D.ajustes.literas, hacer: () => { D.ajustes.literas = maxL; } });
  return { dif, noEsta, pares: pares.length, filas: conNombre.length, libres: w.filas.length - conNombre.length };
}
function abrirCompararWord() {
  let res = null;
  modal({
    titulo: '📄 Comparar con el Word del parte', ok: 'Aplicar lo marcado',
    cuerpo: `<p class="muted" style="margin-top:0">Elige el Word del control diario (camas, nombres y móviles) o el listado de <strong>menores presentes</strong> (expediente, NIE, decreto, documentación…). Se lee <strong>aquí, en este aparato</strong>: no se envía a ningún sitio. Luego te enseña lo que no cuadra con la app y eliges qué cambiar.</p>
      <input type="file" id="cw-file" accept=".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document">
      <div id="cw-res" style="margin-top:12px"></div>`,
    alAbrir: dlg => {
      const cont = dlg.querySelector('#cw-res');
      dlg.querySelector('#cw-file').addEventListener('change', async e => {
        const file = e.target.files[0]; if (!file) return;
        cont.innerHTML = '<p class="muted">Leyendo…</p>';
        try {
          const w = await leerWordParte(file);
          if (w.listado.length) { res = diferenciasListado(w.listado); pintarListado(); return; }
          if (!w.filas.length) { cont.innerHTML = '<p class="error">No he encontrado filas con cama («13-B») y nombre en ese Word.</p>'; res = null; return; }
          res = diferenciasWord(w);
          const fila = (d, i) => `<label class="cw-dif"><input type="checkbox" data-i="${i}" ${d.on ? 'checked' : ''}>
            <span><strong>${d.n ? esc(nombreNino(d.n)) + ' — ' : ''}${esc(d.campo)}</strong>${d.app !== undefined ? `<span class="cw-app">App: ${esc(String(d.app))}</span>` : ''}<span class="cw-word">Word: ${esc(String(d.word))}</span></span></label>`;
          const grupo = (g, t, nota) => { const l = res.dif.map((d, i) => [d, i]).filter(([d]) => d.g === g); return l.length ? `<h3 class="cw-h">${t} (${l.length})</h3>${nota ? `<p class="muted tiny" style="margin:0 0 6px">${nota}</p>` : ''}${l.map(([d, i]) => fila(d, i)).join('')}` : ''; };
          cont.innerHTML = `<div class="parte-info">En el Word: <strong>${res.filas}</strong> niños (${res.libres} camas vacías) · encontrados en la app: <strong>${res.pares}</strong></div>
            ${res.dif.length ? '' : '<p style="color:var(--teal)">✅ Todo cuadra con la app.</p>'}
            ${grupo('cambios', 'Datos distintos', 'Marcado = se cambia por lo del Word. Los nombres vienen sin marcar: puede que el Word los escriba de otra forma.')}
            ${grupo('nuevos', 'Están en el Word y no en la app', 'Si los marcas se crea una ficha con nombre, cama y móvil.')}
            ${grupo('ajustes', 'Ajustes del centro')}
            ${res.noEsta.length ? `<h3 class="cw-h">Están en la app y no en el Word (${res.noEsta.length})</h3><p class="muted tiny" style="margin:0 0 6px">No se cambia nada. Mira si se han ido y hay que darles de baja, o si faltan en el Word.</p>
              <p>${res.noEsta.map(n => `<span class="chip">${esc(nombreNino(n))}${n.ubicacion ? ' · ' + esc(n.ubicacion) : ''}</span>`).join(' ')}</p>` : ''}`;
        } catch (err) { res = null; cont.innerHTML = `<p class="error">${esc(err.message || 'No se ha podido leer el archivo.')}</p>`; }
      });
      function pintarListado() {
        const fila = (d, i) => `<label class="cw-dif"><input type="checkbox" data-i="${i}" ${d.on ? 'checked' : ''}>
          <span><strong>${d.n ? esc(nombreNino(d.n)) + ' — ' : ''}${esc(d.campo)}</strong>${d.app !== undefined ? `<span class="cw-app">App: ${esc(String(d.app))}</span>` : ''}<span class="cw-word">Listado: ${esc(String(d.word))}</span></span></label>`;
        const grupo = (g, t, nota) => { const l = res.dif.map((d, i) => [d, i]).filter(([d]) => d.g === g); return l.length ? `<h3 class="cw-h">${t} (${l.length})</h3>${nota ? `<p class="muted tiny" style="margin:0 0 6px">${nota}</p>` : ''}${l.map(([d, i]) => fila(d, i)).join('')}` : ''; };
        cont.innerHTML = `<div class="parte-info">Listado de menores presentes: <strong>${res.filas}</strong> niños · encontrados en la app: <strong>${res.pares}</strong></div>
          <p class="row" style="gap:6px;margin:8px 0"><button type="button" class="btn small" id="cw-todo">Marcar todo</button><button type="button" class="btn small" id="cw-nada">Desmarcar todo</button></p>
          ${res.dif.length ? '' : '<p style="color:var(--teal)">✅ Las fichas ya tienen todo lo del listado.</p>'}
          ${grupo('nuevosDatos', 'Datos que faltan en las fichas', 'Marcado = se añade a la ficha.')}
          ${grupo('cambios', 'Datos distintos', 'Lo administrativo (decreto, documentación, estado…) viene marcado porque el listado es lo más reciente. El nombre, NIE, fechas y expediente vienen sin marcar: mira cuál está bien.')}
          ${grupo('nuevos', 'Están en el listado y no en la app', 'Si los marcas se crea una ficha con los datos del listado.')}
          ${res.noEsta.length ? `<h3 class="cw-h">Están en la app y no en el listado (${res.noEsta.length})</h3><p class="muted tiny" style="margin:0 0 6px">No se cambia nada. Mira si se han ido o si faltan en el listado.</p>
            <p>${res.noEsta.map(n => `<span class="chip">${esc(nombreNino(n))}</span>`).join(' ')}</p>` : ''}`;
        cont.querySelector('#cw-todo').onclick = () => cont.querySelectorAll('.cw-dif input').forEach(c => { c.checked = true; });
        cont.querySelector('#cw-nada').onclick = () => cont.querySelectorAll('.cw-dif input').forEach(c => { c.checked = false; });
      }
    },
    alAceptar: dlg => {
      if (!res) { toast('Elige primero el Word'); return false; }
      const marcados = [...dlg.querySelectorAll('.cw-dif input:checked')].map(c => res.dif[c.dataset.i]);
      if (!marcados.length) { toast('No has marcado nada'); return false; }
      for (const d of marcados) { d.hacer(); if (d.n) d.n.mod = new Date().toISOString(); }
      const camas = new Map(); for (const n of D.ninos.filter(x => !x.baja && x.ubicacion)) { const k = normCama(n.ubicacion); camas.set(k, (camas.get(k) || 0) + 1); }
      const repetidas = [...camas].filter(([, c]) => c > 1).map(([k]) => k);
      guardar(); render();
      toast(`${marcados.length} ${marcados.length === 1 ? 'cambio hecho' : 'cambios hechos'}${repetidas.length ? ' · ⚠ camas repetidas: ' + repetidas.join(', ') : ''}`);
    },
  });
}
// ---- Lista de móviles: de quién es cada móvil (para entregarlos y recogerlos) ----
const sinMovil = n => !n.movil || /no tiene|sin movil|ninguno/.test(sinTildes(n.movil));
function htmlListaMoviles(f, k, q = '') {
  const qq = sinTildes(q).toLowerCase().trim();
  const lista = ninosDelDia(f).filter(n => !qq || sinTildes([n.movil, nombreNino(n), n.ubicacion].join(' ')).toLowerCase().includes(qq));
  const con = lista.filter(n => !sinMovil(n)).sort((a, b) => sinTildes(a.movil).localeCompare(sinTildes(b.movil)) || porCama(a, b));
  const sin = lista.filter(sinMovil);
  const fila = n => { const r = registro(f, n.id), e = r?.e, p = r?.p;
    return `<button type="button" class="movil-fila ${r?.[k] ? 'on' : ''}" data-mov="${n.id}">${avatar(n, 'sm')}
      <span class="movil-mod">📱 ${esc(n.movil)}</span>
      <span class="movil-quien"><strong>${esc(nombreNino(n))}</strong><span class="muted">${esc(n.ubicacion || 'sin cama')}${abandonoAbierto(n) ? ' · 🏃 abandono' : salidaAbierta(n) ? ' · 🚶 fuera' : ''}</span></span>
      <span class="movil-est">${e ? `📲 ${e}` : ''}${p ? ` 📱 ${p}` : ''}</span></button>`; };
  return `${con.length ? con.map(fila).join('') : '<p class="muted">Ningún móvil coincide.</p>'}
    ${sin.length ? `<p class="muted tiny" style="margin:12px 0 4px">Sin móvil apuntado (${sin.length}): ${sin.map(n => esc(nombreNino(n)) + (n.ubicacion ? ` (${esc(n.ubicacion)})` : '')).join(', ')}. Ponlo en su ficha, en «Móvil (marca / modelo)».</p>` : ''}`;
}
function abrirListaMoviles() {
  const f = S.view === 'recuento' && S.recFecha ? S.recFecha : hoyISO();
  const k = S.view === 'recuento' && esRecMovil(S.recTipo) ? S.recTipo : 'e';
  const t = tipoRec(k);
  modal({
    titulo: '📱 De quién es cada móvil', ok: 'Cerrar',
    cuerpo: `<p class="muted" style="margin-top:0">Ordenados por modelo. Toca una fila para apuntar <strong>${t.ico} ${t.n.toLowerCase()}</strong> (${esc(fmtFecha(f))}). Vuelve a tocarla para quitarlo.</p>
      <input type="search" id="mov-buscar" placeholder="🔎 Escribe lo que ves en el móvil: Samsung, A07, iPhone, negro…" autocomplete="off" style="width:100%;margin-bottom:10px">
      <div id="mov-lista" class="movil-lista">${htmlListaMoviles(f, k)}</div>`,
    alAbrir: dlg => {
      const inp = dlg.querySelector('#mov-buscar'), cont = dlg.querySelector('#mov-lista');
      const pintar = () => { cont.innerHTML = htmlListaMoviles(f, k, inp.value); };
      inp.addEventListener('input', pintar);
      cont.addEventListener('click', e => { const b = e.target.closest('[data-mov]'); if (!b) return;
        marcarRec(f, b.dataset.mov, k, !registro(f, b.dataset.mov)?.[k]); guardar(); pintar(); if (S.view === 'recuento') render(); });
    },
  });
}
// Tarea de limpieza de un niño ese día (texto libre o una de las habituales)
function abrirLimpieza(n, f) {
  const ya = registro(f, n.id)?.l || '';
  const usadas = [...new Set(D.registros.filter(r => r.l).map(r => r.l))];
  const opciones = [...new Set([...TAREAS_LIMPIEZA, ...usadas])];
  modal({
    titulo: `🧹 Limpieza · ${esc(n.ubicacion ? n.ubicacion + ' · ' : '')}${esc(nombreNino(n))}`, ok: 'Guardar',
    cuerpo: `<p class="muted" style="margin-top:0">${esc(fmtFecha(f, true))}. Elige la tarea o escríbela.</p>
      <div class="row" style="flex-wrap:wrap;gap:6px;margin-bottom:10px">${opciones.map(o => `<button type="button" class="btn small ${o === ya ? 'primary' : ''}" data-limp="${esc(o)}">${esc(o)}</button>`).join('')}</div>
      <div class="field"><label>Tarea</label><input id="limp-txt" value="${esc(ya)}" placeholder="Ej.: Lavandería"></div>
      ${ya ? '<button type="button" class="btn small" id="limp-quitar">Quitar la tarea</button>' : ''}`,
    alAbrir: dlg => {
      const inp = dlg.querySelector('#limp-txt');
      dlg.querySelectorAll('[data-limp]').forEach(b => b.onclick = () => { inp.value = b.dataset.limp; dlg.querySelectorAll('[data-limp]').forEach(x => x.classList.toggle('primary', x === b)); });
      const q = dlg.querySelector('#limp-quitar'); if (q) q.onclick = () => { inp.value = ''; };
      setTimeout(() => inp.focus(), 50);
    },
    alAceptar: dlg => {
      const v = dlg.querySelector('#limp-txt').value.trim();
      marcarRec(f, n.id, 'l', v || false); guardar(); render();
    },
  });
}
function tablaRecuento(f, lista) {
  const celda = (n, t) => { const h = registro(f, n.id)?.[t.k];
    const ico = t.k === 'u' && h ? (turno(turnoDe(registro(f, n.id)))?.ico || '✓') : '✓';
    return `<td><button class="rec-cel ${h ? 'on' : ''}" data-action="recCelda" data-id="${n.id}" data-k="${t.k}">${h ? (t.k === 'l' ? esc(h) : ico + ' ' + h) : '—'}</button></td>`; };
  return `<div class="card" style="padding:0;overflow-x:auto"><table class="simple rec-tabla">
    <thead><tr><th>Cama</th><th>Nombre</th>${TIPOS_REC.map(t => `<th>${t.ico} ${t.n}</th>`).join('')}</tr></thead>
    <tbody>${lista.map(n => `<tr><td><strong>${esc(n.ubicacion || '—')}</strong></td><td><a href="#" data-action="abrirNino" data-id="${n.id}">${esc(nombreNino(n))}</a></td>${TIPOS_REC.map(t => celda(n, t)).join('')}</tr>`).join('')}</tbody>
    <tfoot><tr><td colspan="2"><strong>Total</strong></td>${TIPOS_REC.map(t => { const c = cuentaRec(f, t.k, lista); return `<td><strong>${c.hechos}/${c.total}</strong></td>`; }).join('')}</tr></tfoot>
  </table></div>`;
}
// Resumen de los últimos 7 días para la ficha del niño
function recuentoNino(n) {
  const hoy = hoyISO(), dias = Array.from({ length: 7 }, (_, i) => addDays(hoy, i - 6));
  if (!D.registros.some(r => r.ninoId === n.id && r.fecha >= dias[0])) return '';
  const u = ultimaDucha(n.id, hoy);
  return `<div class="card"><div class="card-title"><h2>Recuento (últimos 7 días)</h2>
      <span class="muted tiny">Última ducha: ${u ? (u === hoy ? 'hoy' : `hace ${diasEntre(u, hoy)} días`) : '—'}</span></div>
    <div style="overflow-x:auto"><table class="simple rec-mini"><thead><tr><th></th>${dias.map(d => `<th>${esc(fmtFecha(d).split(' ').slice(0, 2).join(' '))}</th>`).join('')}</tr></thead>
    <tbody>${TIPOS_REC.map(t => `<tr><td>${t.ico} ${t.n}</td>${dias.map(d => { const h = registro(d, n.id)?.[t.k]; return `<td class="${h ? 'si' : 'no'}" title="${h ? esc(h) : ''}">${h ? (t.k === 'u' ? turno(turnoDe(registro(d, n.id)))?.ico || '✓' : '✓') : '·'}</td>`; }).join('')}</tr>`).join('')}</tbody></table></div></div>`;
}

// ======================= Tratamientos y tomas de medicación =======================
// D.tratamientos: { id, ninoId, med, dosis, horas: ['09:00', '21:00'], precisa, desde, hasta, motivo, pautado, nota }
//   precisa = «si precisa» (sin horario fijo). hasta vacío = sin fecha de fin.
// D.tomas: { id, fecha, tratId, ninoId, prog, hora, estado: 'si' | 'no', motivo }
//   prog = hora programada ('' en las de «si precisa»); hora = cuándo se apuntó.
const AYUDA_TRAT = {
  med: 'Nombre del medicamento. Ej.: Amoxicilina, Ventolín, Dalsy',
  dosis: 'Cantidad en cada toma. Ej.: 5 ml, 1 comprimido, 2 inhalaciones',
  horas: 'Horas de cada toma, separadas por comas. Ej.: 09:00, 21:00. Puedes usar los botones de las comidas.',
  precisa: 'Márcalo si no tiene horario fijo y solo se da cuando hace falta (fiebre, dolor, tos…).',
  desde: 'El primer día del tratamiento.',
  hasta: 'El último día. Déjalo vacío si es un tratamiento continuo.',
  motivo: 'Para qué es. Ej.: Otitis, asma, fiebre',
  pautado: 'Quién lo ha recetado. Ej.: Pediatra del centro de salud, urgencias del hospital',
  nota: 'Ej.: Con comida. Agitar antes. Guardar en la nevera.',
};
const parseHoras = s => [...new Set((String(s || '').match(/\d{1,2}[:.h]\d{2}/g) || []).map(h => { const [a, b] = h.split(/[:.h]/); return `${a.padStart(2, '0')}:${b}`; })
  .filter(h => aMin(h) < 1440))].sort();
const tratActivo = (t, f) => (!t.desde || t.desde <= f) && (!t.hasta || t.hasta >= f);
const tratamientosDe = id => D.tratamientos.filter(t => t.ninoId === id);
const idToma = (f, t, prog) => `${f}|${t.id}|${prog}`;
const toma = (f, t, prog) => D.tomas.find(x => x.id === idToma(f, t, prog));
function textoTrat(t) {
  return [t.med, t.dosis].filter(Boolean).join(' · ');
}
function textoPauta(t) {
  const h = t.precisa ? 'Si precisa' : (t.horas || []).join(', ');
  const fechas = t.hasta ? `del ${fmtNum(t.desde)} al ${fmtNum(t.hasta)}` : t.desde ? `desde el ${fmtNum(t.desde)}` : '';
  return [h, fechas].filter(Boolean).join(' · ');
}
// Tomas programadas de un día para una lista de niños (las de horario fijo)
function tomasDelDia(f, lista = listaRec(f)) {
  const ids = new Map(lista.map(n => [n.id, n])), out = [];
  for (const t of D.tratamientos) {
    const n = ids.get(t.ninoId);
    if (!n || t.precisa || !tratActivo(t, f)) continue;
    for (const prog of t.horas || []) out.push({ t, n, prog, x: toma(f, t, prog) });
  }
  return out.sort((a, b) => a.prog.localeCompare(b.prog) || porCama(a.n, b.n));
}
// Tratamientos «si precisa» activos ese día
function precisaDelDia(f, lista = listaRec(f)) {
  const ids = new Map(lista.map(n => [n.id, n]));
  return D.tratamientos.filter(t => t.precisa && ids.has(t.ninoId) && tratActivo(t, f)).map(t => ({ t, n: ids.get(t.ninoId) }))
    .sort((a, b) => porCama(a.n, b.n));
}
const tomaAtrasada = (f, prog) => f < hoyISO() || (f === hoyISO() && ahoraMin() > aMin(prog) + 30);
function cuentaTomas(f, lista) {
  const p = tomasDelDia(f, lista);
  return { hechos: p.filter(x => x.x).length, dadas: p.filter(x => x.x?.estado === 'si').length, total: p.length, atrasadas: p.filter(x => !x.x && tomaAtrasada(f, x.prog)).length };
}
function marcarToma(f, t, prog, estado, motivo = '') {
  const id = idToma(f, t, prog);
  D.tomas = D.tomas.filter(x => x.id !== id);
  if (estado) D.tomas.push({ id, fecha: f, tratId: t.id, ninoId: t.ninoId, prog, hora: new Date().toTimeString().slice(0, 5), estado, ...(motivo ? { motivo } : {}) });
}

// ---- Medicación puntual: una toma suelta sin tratamiento (un paracetamol por fiebre, etc.) ----
// Se guarda en D.tomas con tratId 'puntual' y los datos del medicamento en la propia toma.
const MEDS_COMUNES = ['Paracetamol', 'Ibuprofeno', 'Dalsy (ibuprofeno jarabe)', 'Apiretal (paracetamol jarabe)', 'Antihistamínico', 'Suero oral', 'Pomada', 'Colirio'];
const MOTIVOS_PUNTUAL = ['Fiebre', 'Dolor de cabeza', 'Dolor de barriga', 'Dolor de muelas', 'Dolor de garganta', 'Golpe / dolor muscular', 'Tos', 'Mocos / congestión', 'Alergia / picor', 'Vómitos / diarrea'];
const puntualesDe = (ninoId, desde, hasta) => D.tomas.filter(x => x.tratId === 'puntual' && (!ninoId || x.ninoId === ninoId) && (!desde || x.fecha >= desde) && (!hasta || x.fecha <= hasta))
  .sort((a, b) => (b.fecha + b.hora).localeCompare(a.fecha + a.hora));
const textoPuntual = x => [x.med, x.dosis].filter(Boolean).join(' ');
function abrirPuntual(ninoId, fecha = hoyISO()) {
  const activos = D.ninos.filter(n => !n.baja).sort(porCama);
  const usados = [...new Set(D.tomas.filter(x => x.tratId === 'puntual').map(x => x.med).filter(Boolean))];
  const meds = [...new Set([...usados, ...MEDS_COMUNES])];
  const dosisDe = med => [...new Set(D.tomas.filter(x => x.tratId === 'puntual' && x.med === med && x.dosis).map(x => x.dosis))];
  modal({
    titulo: '💊 Medicación puntual', ok: 'Apuntar',
    cuerpo: `<p class="muted" style="margin-top:0">Para una toma suelta (un paracetamol por fiebre, por ejemplo). Si va a tomarlo varios días, mejor «+ Tratamiento» en su ficha.</p>
      <div class="field"><label>Niño</label><select name="nino" required><option value="">Elige…</option>${activos.map(n => `<option value="${n.id}" ${n.id === ninoId ? 'selected' : ''}>${esc((n.ubicacion ? n.ubicacion + ' · ' : '') + nombreNino(n))}</option>`).join('')}</select></div>
      <div id="punt-alergia" class="aviso-alergia hidden"></div>
      <div class="grid2"><div class="field"><label>Medicamento</label><input name="med" list="punt-meds" placeholder="Paracetamol" autocomplete="off" required>
        <datalist id="punt-meds">${meds.map(m => `<option value="${esc(m)}">`).join('')}</datalist></div>
      <div class="field"><label>Dosis</label><input name="dosis" list="punt-dosis" placeholder="250 mg · 5 ml · 1 comprimido" autocomplete="off"><datalist id="punt-dosis"></datalist></div></div>
      <div class="grid2"><div class="field"><label>Hora</label><input type="time" name="hora" value="${new Date().toTimeString().slice(0, 5)}" required></div>
      <div class="field"><label>Motivo</label><input name="motivo" list="punt-motivos" placeholder="Fiebre 38,2 °C" autocomplete="off">
        <datalist id="punt-motivos">${MOTIVOS_PUNTUAL.map(m => `<option value="${m}">`).join('')}</datalist></div></div>
      <div class="field"><label>Nota (opcional)</label><input name="nota" placeholder="Autorizado por… · Se avisa al turno de noche…"></div>
      <div id="punt-hoy" class="muted tiny"></div>`,
    alAbrir: dlg => {
      const el = dlg.querySelector('form').elements;
      const pintar = () => {
        const n = nino(el.nino.value), al = dlg.querySelector('#punt-alergia');
        al.classList.toggle('hidden', !n?.alergias); al.textContent = n?.alergias ? `⚠ Alergias: ${n.alergias}` : '';
        const hoyN = n ? puntualesDe(n.id, fecha, fecha) : [];
        dlg.querySelector('#punt-hoy').innerHTML = hoyN.length ? `Hoy ya se le ha dado: ${hoyN.map(x => `<strong>${esc(textoPuntual(x))}</strong> a las ${esc(x.hora)}`).join(' · ')}` : '';
      };
      el.nino.addEventListener('change', pintar);
      el.med.addEventListener('input', () => { dlg.querySelector('#punt-dosis').innerHTML = dosisDe(el.med.value.trim()).map(d => `<option value="${esc(d)}">`).join(''); });
      pintar();
      setTimeout(() => (ninoId ? el.med : el.nino).focus(), 50);
    },
    alAceptar: dlg => {
      const el = dlg.querySelector('form').elements, n = nino(el.nino.value);
      if (!n) { toast('Elige el niño'); return false; }
      if (!el.med.value.trim()) { toast('Escribe el medicamento'); return false; }
      const x = { id: `${fecha}|puntual|${uid()}`, fecha, tratId: 'puntual', ninoId: n.id, prog: '', hora: el.hora.value, estado: 'si',
        med: el.med.value.trim(), dosis: el.dosis.value.trim() };
      for (const k of ['motivo', 'nota']) if (el[k].value.trim()) x[k] = el[k].value.trim();
      D.tomas.push(x); guardar(); renderQuieto();
      toast(`💊 Apuntado: ${textoPuntual(x)} a ${nombreNino(n)} (${x.hora})`);
    },
  });
}
function filaPuntual(x, conNino) {
  const n = nino(x.ninoId);
  return `<div class="med-fila si">${conNino && n ? (n.foto ? `<img class="med-foto fn" src="${esc(srcCara(n))}" alt="">` : avatar(n, 'sm')) : ''}
    <div class="med-quien">${conNino && n ? `${n.ubicacion ? `<b>🛏 ${esc(n.ubicacion)}</b> ` : ''}<a href="#" data-action="abrirNino" data-id="${n.id}" data-tab="ficha">${esc(nombreNino(n))}</a>` : ''}
      <div class="med-que">💊 ${esc(textoPuntual(x))}${x.motivo ? ` <span class="muted">· ${esc(x.motivo)}</span>` : ''}${x.nota ? ` <span class="muted">· ${esc(x.nota)}</span>` : ''}</div></div>
    <div class="med-estado"><span class="chip teal">✓ ${conNino ? '' : esc(x.fecha === hoyISO() ? 'hoy' : fmtNum(x.fecha)) + ' · '}${esc(x.hora)}</span></div>
    <div class="med-acc"><button class="btn small" data-action="tomaPrecisaBorrar" data-id="${esc(x.id)}" title="Borrar">🗑</button></div>
  </div>`;
}
function bloquePuntualesDia(f, lista) {
  const ids = new Set(lista.map(n => n.id));
  const l = puntualesDe('', f, f).filter(x => ids.has(x.ninoId)).reverse();
  return `<div class="card med-grupo"><div class="card-title"><h2>💊 Medicación puntual</h2><button class="btn small primary" data-action="puntual">+ Apuntar</button></div>
    ${l.length ? l.map(x => filaPuntual(x, true)).join('') : `<div class="empty">Nada ${f === hoyISO() ? 'hoy' : 'ese día'}. Para un paracetamol suelto, una pomada…</div>`}</div>`;
}

// ---- Pestaña «💊 Medicación» del Recuento ----
function filaToma({ t, n, prog, x }, f) {
  const foto = n.foto ? `<img class="med-foto fn" src="${esc(srcCara(n))}" alt="">` : avatar(n, 'sm');
  const estado = x ? (x.estado === 'si' ? `<span class="chip teal">✓ Dada${x.hora ? ' · ' + esc(x.hora) : ''}</span>` : `<span class="chip coral">✗ No tomada${x.motivo ? ': ' + esc(x.motivo) : ''}</span>`)
    : tomaAtrasada(f, prog) ? '<span class="chip coral">Pendiente</span>' : '';
  const botones = x ? `<button class="btn small" data-action="tomaDeshacer" data-t="${t.id}" data-p="${prog}" title="Deshacer">↺</button>`
    : `<button class="btn small primary" data-action="tomaSi" data-t="${t.id}" data-p="${prog}">✓ Dada</button><button class="btn small" data-action="tomaNo" data-t="${t.id}" data-p="${prog}">✗ No</button>`;
  return `<div class="med-fila ${x ? (x.estado === 'si' ? 'si' : 'no') : ''}">
    ${foto}
    <div class="med-quien">${n.ubicacion ? `<b>🛏 ${esc(n.ubicacion)}</b> ` : ''}<a href="#" data-action="abrirNino" data-id="${n.id}" data-tab="ficha">${esc(nombreNino(n))}</a>
      <div class="med-que">💊 ${esc(textoTrat(t))}${t.nota ? ` <span class="muted">· ${esc(t.nota)}</span>` : ''}</div>
      ${n.alergias ? `<div class="tiny" style="color:var(--coral)">⚠ Alergias: ${esc(n.alergias)}</div>` : ''}</div>
    <div class="med-estado">${estado}</div>
    <div class="med-acc">${botones}</div>
  </div>`;
}
function vistaMedicacion(f, lista) {
  const prog = tomasDelDia(f, lista), prec = precisaDelDia(f, lista), c = cuentaTomas(f, lista);
  if (!prog.length && !prec.length) return `${bloquePuntualesDia(f, lista)}<div class="card empty"><p style="font-size:16px">💊 Ningún niño tiene tratamiento ${f === hoyISO() ? 'hoy' : 'ese día'}.</p>
    <p class="muted">Los tratamientos se añaden en la ficha de cada niño → pestaña <strong>Ficha</strong> → <strong>«+ Tratamiento»</strong>.</p></div>`;
  const horas = [...new Set(prog.map(x => x.prog))];
  const ninosCon = new Set([...prog, ...prec].map(x => x.n.id)).size;
  const tomasPrecisa = D.tomas.filter(x => x.fecha === f && !x.prog);
  return `
  <div class="card rec-resumen"><div class="rec-num"><b>${c.dadas}</b> de ${c.total} <span>💊 tomas dadas</span>
    <span class="rec-por-turno"><span>🧒 ${ninosCon} con tratamiento</span>${c.hechos - c.dadas ? `<span>✗ ${c.hechos - c.dadas} no tomadas</span>` : ''}</span></div>
    ${c.atrasadas ? `<div class="rec-faltan" style="color:var(--coral)">⚠ ${c.atrasadas} ${c.atrasadas === 1 ? 'toma pasada sin apuntar' : 'tomas pasadas sin apuntar'}</div>`
      : c.total && c.hechos === c.total ? '<div class="rec-faltan" style="color:var(--teal)">✅ Todas apuntadas</div>' : ''}</div>
  ${horas.map(h => { const g = prog.filter(x => x.prog === h), hechas = g.filter(x => x.x).length;
    const cls = hechas === g.length ? 'hecha' : tomaAtrasada(f, h) ? 'tarde' : f === hoyISO() && Math.abs(ahoraMin() - aMin(h)) <= 30 ? 'ahora' : '';
    return `<div class="card med-grupo ${cls}"><div class="card-title"><h2>🕘 ${h}</h2><span class="muted tiny">${hechas} de ${g.length}</span></div>
      ${g.map(x => filaToma(x, f)).join('')}</div>`; }).join('')}
  ${prec.length ? `<div class="card med-grupo"><div class="card-title"><h2>Si precisa</h2><span class="muted tiny">sin horario fijo</span></div>
    ${prec.map(({ t, n }) => { const hoyT = tomasPrecisa.filter(x => x.tratId === t.id);
      return `<div class="med-fila">${n.foto ? `<img class="med-foto fn" src="${esc(srcCara(n))}" alt="">` : avatar(n, 'sm')}
        <div class="med-quien">${n.ubicacion ? `<b>🛏 ${esc(n.ubicacion)}</b> ` : ''}<a href="#" data-action="abrirNino" data-id="${n.id}" data-tab="ficha">${esc(nombreNino(n))}</a>
          <div class="med-que">💊 ${esc(textoTrat(t))}${t.motivo ? ` <span class="muted">· ${esc(t.motivo)}</span>` : ''}</div>
          ${hoyT.length ? `<div class="tiny">${hoyT.map(x => `<span class="chip teal">✓ ${esc(x.hora)}${x.motivo ? ' · ' + esc(x.motivo) : ''} <a href="#" data-action="tomaPrecisaBorrar" data-id="${esc(x.id)}" title="Borrar">✕</a></span>`).join(' ')}</div>` : ''}</div>
        <div class="med-acc"><button class="btn small primary" data-action="tomaPrecisa" data-t="${t.id}">+ Apuntar toma</button></div></div>`; }).join('')}</div>` : ''}
  ${bloquePuntualesDia(f, lista)}
  <p class="muted tiny">Los tratamientos se añaden y se cambian en la ficha de cada niño (pestaña Ficha). Si avisos está activado en Ajustes, avisa a la hora de cada toma.</p>`;
}

// ---- Tarjeta en Inicio ----
function tarjetaMedicacion() {
  const f = hoyISO(), lista = ninosDelDia(f), prog = tomasDelDia(f, lista), prec = precisaDelDia(f, lista);
  if (!prog.length && !prec.length) return '';
  const c = cuentaTomas(f, lista), min = ahoraMin();
  const pend = prog.filter(x => !x.x);
  const atras = pend.filter(x => tomaAtrasada(f, x.prog));
  const prox = pend.filter(x => !tomaAtrasada(f, x.prog));
  const sigHora = prox[0]?.prog;
  const fila = (x, rojo) => `<div class="rem" data-action="irRecuento" data-k="med" style="cursor:pointer">${avatar(x.n, 'sm')}<div class="what">${esc(nombreNino(x.n))}<div class="who">💊 ${esc(textoTrat(x.t))}</div></div><span class="${rojo ? 'chip coral' : 'muted tiny'}">${x.prog}</span></div>`;
  const ninos = [...new Map([...prog, ...prec].map(x => [x.n.id, x.n])).values()];
  return `<div class="card"><div class="card-title"><h2>💊 Medicación hoy</h2><button class="btn small" data-action="irRecuento" data-k="med">Ver tomas</button></div>
    <p class="muted tiny" style="margin:0 0 6px">${ninos.length} ${ninos.length === 1 ? 'niño' : 'niños'} con tratamiento · ${c.dadas} de ${c.total} tomas dadas${prec.length ? ` · ${prec.length} «si precisa»` : ''}</p>
    ${atras.map(x => fila(x, true)).join('')}
    ${sigHora ? `<div class="section-label" style="margin-top:8px">Próxima: ${sigHora}${aMin(sigHora) - min > 0 ? ` (dentro de ${aMin(sigHora) - min} min)` : ''}</div>${prox.filter(x => x.prog === sigHora).map(x => fila(x)).join('')}`
      : !atras.length && c.total ? '<div class="empty">Todas las tomas de hoy apuntadas ✓</div>' : ''}
    <div class="chips" style="margin-top:8px">${ninos.map(n => `<span class="chip" data-action="abrirNino" data-id="${n.id}" data-tab="ficha" style="cursor:pointer">${esc(n.ubicacion ? n.ubicacion + ' · ' : '')}${esc(nombreNino(n))}</span>`).join('')}</div>
  </div>`;
}

// ---- Tarjeta en la ficha del niño ----
function tarjetaTratamientos(n) {
  const hoy = hoyISO(), todos = tratamientosDe(n.id);
  const activos = todos.filter(t => !t.hasta || t.hasta >= hoy).sort((a, b) => (a.desde || '').localeCompare(b.desde || ''));
  const acabados = todos.filter(t => t.hasta && t.hasta < hoy).sort((a, b) => b.hasta.localeCompare(a.hasta));
  const resumen7 = t => {
    if (t.precisa) { const u = D.tomas.filter(x => x.tratId === t.id).sort((a, b) => (b.fecha + b.hora).localeCompare(a.fecha + a.hora))[0];
      return u ? `Última toma: ${u.fecha === hoy ? 'hoy' : fmtNum(u.fecha)} a las ${esc(u.hora)}` : 'Sin tomas apuntadas'; }
    let tot = 0, dadas = 0, no = 0;
    for (let i = 0; i < 7; i++) { const f = addDays(hoy, -i); if (!tratActivo(t, f)) continue;
      for (const p of t.horas || []) { if (f === hoy && aMin(p) > ahoraMin()) continue; tot++; const x = toma(f, t, p); if (x?.estado === 'si') dadas++; else if (x) no++; } }
    return tot ? `Últimos 7 días: ${dadas} de ${tot} tomas dadas${no ? ` · <span style="color:var(--coral)">${no} no tomadas</span>` : ''}${tot - dadas - no ? ` · ${tot - dadas - no} sin apuntar` : ''}` : '';
  };
  const item = (t, fin) => `<div class="trat ${fin ? 'fin' : ''}">
    <div class="trat-txt"><b>💊 ${esc(textoTrat(t))}</b>${t.motivo ? ` <span class="muted">· ${esc(t.motivo)}</span>` : ''}
      <div class="tiny">${esc(textoPauta(t))}${!fin && t.desde > hoy ? ' · <span class="chip amber">Empieza más adelante</span>' : ''}</div>
      ${t.pautado || t.nota ? `<div class="tiny muted">${[t.pautado && 'Pautado por: ' + esc(t.pautado), t.nota && esc(t.nota)].filter(Boolean).join(' · ')}</div>` : ''}
      ${!fin ? `<div class="tiny muted">${resumen7(t)}</div>` : ''}</div>
    <div class="trat-acc">
      <button class="icon-btn" title="Editar" data-action="editarTrat" data-id="${t.id}">✎</button>
      ${fin ? '' : `<button class="btn small" title="Poner hoy como último día" data-action="terminarTrat" data-id="${t.id}">Terminar</button>`}
      <button class="icon-btn" title="Borrar" data-action="borrarTrat" data-id="${t.id}">🗑</button></div>
  </div>`;
  const punt = puntualesDe(n.id);
  return `<div class="card"><div class="card-title"><h2>💊 Tratamientos</h2><div class="row" style="gap:6px"><button class="btn small" data-action="puntual" data-id="${n.id}" title="Una toma suelta: un paracetamol, una pomada…">+ Puntual</button><button class="btn small primary" data-action="nuevoTrat" data-id="${n.id}">+ Tratamiento</button></div></div>
    ${activos.length ? activos.map(t => item(t)).join('') : '<div class="empty">Sin tratamientos en curso.</div>'}
    ${acabados.length ? `<details style="margin-top:8px"><summary class="muted tiny" style="cursor:pointer">Tratamientos terminados (${acabados.length})</summary>${acabados.map(t => item(t, true)).join('')}</details>` : ''}
    ${punt.length ? `<div class="section-label" style="margin-top:12px">Medicación puntual</div>${punt.slice(0, 5).map(x => filaPuntual(x, false)).join('')}${punt.length > 5 ? `<details><summary class="muted tiny" style="cursor:pointer">Ver todas (${punt.length})</summary>${punt.slice(5).map(x => filaPuntual(x, false)).join('')}</details>` : ''}` : ''}
  </div>`;
}

// ---- Formulario de tratamiento ----
function abrirFormTrat(n, t) {
  const x = t || { desde: hoyISO(), horas: [] };
  const comidas = [['☕ Desayuno', /desayun/], ['🍲 Comida', /comida|almuerz/], ['🍽️ Cena', /cena/]].map(([txt, re]) => ({ txt, h: buscarHorario(re)[0]?.ini })).filter(c => c.h);
  modal({
    titulo: t ? 'Editar tratamiento' : `Nuevo tratamiento · ${esc(nombreNino(n))}`, ayudas: AYUDA_TRAT,
    cuerpo: `
      ${n.alergias ? `<p class="error" style="margin-top:0">⚠ Alergias: ${esc(n.alergias)}</p>` : ''}
      <div class="grid2">
        <div class="field"><label>Medicamento</label><input name="med" value="${esc(x.med)}" required placeholder="Amoxicilina"></div>
        <div class="field"><label>Dosis</label><input name="dosis" value="${esc(x.dosis)}" placeholder="5 ml"></div>
      </div>
      <label class="check"><input type="checkbox" name="precisa" ${x.precisa ? 'checked' : ''}> Si precisa (sin horario fijo)</label>
      <div class="field" id="campo-horas"><label>Horas de las tomas</label><input name="horas" value="${esc((x.horas || []).join(', '))}" placeholder="09:00, 21:00">
        ${comidas.length ? `<div class="row" style="margin-top:6px;gap:6px">${comidas.map(c => `<button type="button" class="btn small" data-hora="${c.h}">${c.txt} ${c.h}</button>`).join('')}</div>` : ''}</div>
      <div class="grid2">
        <div class="field"><label>Desde</label><input type="date" name="desde" value="${esc(x.desde)}" required></div>
        <div class="field"><label>Hasta (opcional)</label><input type="date" name="hasta" value="${esc(x.hasta)}"></div>
      </div>
      <div class="grid2">
        <div class="field"><label>Motivo</label><input name="motivo" value="${esc(x.motivo)}" placeholder="Otitis"></div>
        <div class="field"><label>Pautado por</label><input name="pautado" value="${esc(x.pautado)}" placeholder="Pediatra del centro de salud"></div>
      </div>
      <div class="field"><label>Indicaciones</label><input name="nota" value="${esc(x.nota)}" placeholder="Con comida"></div>`,
    alAbrir: dlg => {
      const f = dlg.querySelector('form').elements, campo = dlg.querySelector('#campo-horas');
      const ver = () => { campo.style.display = f.precisa.checked ? 'none' : ''; };
      f.precisa.addEventListener('change', ver); ver();
      dlg.querySelectorAll('[data-hora]').forEach(b => b.addEventListener('click', () => { f.horas.value = parseHoras(f.horas.value + ', ' + b.dataset.hora).join(', '); }));
    },
    alAceptar: dlg => {
      const f = dlg.querySelector('form').elements;
      const v = { med: f.med.value.trim(), dosis: f.dosis.value.trim(), precisa: f.precisa.checked, horas: f.precisa.checked ? [] : parseHoras(f.horas.value),
        desde: f.desde.value, hasta: f.hasta.value, motivo: f.motivo.value.trim(), pautado: f.pautado.value.trim(), nota: f.nota.value.trim() };
      if (!v.med) return false;
      if (!v.precisa && !v.horas.length) { toast('Pon al menos una hora (ej.: 09:00) o marca «Si precisa»'); f.horas.focus(); return false; }
      if (v.hasta && v.hasta < v.desde) { toast('La fecha «hasta» es anterior a «desde»'); return false; }
      if (t) Object.assign(t, v); else D.tratamientos.push({ id: uid(), ninoId: n.id, creado: hoyISO(), ...v });
      guardar(); toast(t ? 'Tratamiento actualizado' : 'Tratamiento añadido'); render();
    },
  });
}

// ---- Para el informe PDF ----
function htmlTratInforme(n, op) {
  const trats = tratamientosDe(n.id).filter(t => (!t.desde || t.desde <= op.hasta) && (!t.hasta || t.hasta >= op.desde));
  const punt = puntualesDe(n.id, op.desde, op.hasta).reverse();
  const htmlPunt = punt.length ? `<h2>Medicación puntual</h2><table>${punt.map(x => `<tr><th>${fmtNum(x.fecha)} ${esc(x.hora)}</th><td>${esc(textoPuntual(x))}${x.motivo ? ' · ' + esc(x.motivo) : ''}${x.nota ? ' · ' + esc(x.nota) : ''}</td></tr>`).join('')}</table>` : '';
  if (!trats.length) return '<h2>Tratamientos</h2><p>Sin tratamientos en este periodo.</p>' + htmlPunt;
  const filas = trats.map(t => {
    let tot = 0, dadas = 0; const noT = [];
    if (!t.precisa) for (let f = [op.desde, t.desde || op.desde].sort()[1]; f <= op.hasta && f <= hoyISO() && (!t.hasta || f <= t.hasta); f = addDays(f, 1))
      for (const p of t.horas || []) { if (f === hoyISO() && aMin(p) > ahoraMin()) continue; tot++; const x = toma(f, t, p); if (x?.estado === 'si') dadas++; else if (x) noT.push(`${fmtNum(f)} ${p}${x.motivo ? ' (' + x.motivo + ')' : ''}`); }
    const prec = t.precisa ? D.tomas.filter(x => x.tratId === t.id && x.fecha >= op.desde && x.fecha <= op.hasta).length : 0;
    return `<tr><th>${esc(textoTrat(t))}${t.motivo ? `<br><span style="font-weight:400">${esc(t.motivo)}</span>` : ''}</th><td>${esc(textoPauta(t))}${t.pautado ? `<br>Pautado por: ${esc(t.pautado)}` : ''}${t.nota ? `<br>${esc(t.nota)}` : ''}
      <br><b>${t.precisa ? `${prec} tomas en el periodo` : `${dadas} de ${tot} tomas dadas`}</b>${noT.length ? `<br><span style="color:#c9533d">No tomadas: ${esc(noT.join(' · '))}</span>` : ''}</td></tr>`;
  }).join('');
  return `<h2>Tratamientos</h2><table>${filas}</table>` + htmlPunt;
}

// ======================= Pictogramas (ARASAAC) para comunicarse =======================
// Los pictogramas van dentro de la app (app/pictos/), así funciona sin internet y no se envía nada.
// Pictogramas: Sergio Palao. Origen: ARASAAC (https://arasaac.org). Licencia: CC (BY-NC-SA). Propiedad: Gobierno de Aragón (España).
const PICTOS_OK = typeof PICTOS !== 'undefined';
const pictoPorId = id => PICTOS_OK && PICTOS.find(p => p.id === id);
const pictoPorTexto = es => PICTOS_OK && PICTOS.find(p => p.es === es);
const imgPicto = p => `${window.PICTO_BASE || ''}pictos/${p.id}.png`;
const CREDITO_ARASAAC = 'Pictogramas: Sergio Palao. Origen: ARASAAC (https://arasaac.org). Licencia: CC (BY-NC-SA). Propiedad: Gobierno de Aragón (España).';
// Pictograma para cada actividad del horario
function pictoActividad(txt) {
  const s = sinTildes(txt);
  const m = [[/desayun/, 'Desayuno'], [/merienda/, 'Merienda'], [/comida|almuerz/, 'Comida'], [/cena/, 'Cena'], [/duch/, 'Ducharse'], [/despert/, 'Despertarse'],
    [/siesta|descanso/, 'Siesta'], [/refuerzo|clase|formativ|estudi/, 'Clase'], [/colegio/, 'Colegio'], [/deporte|futbol|gimnas/, 'Deporte'], [/taller|manualidad/, 'Taller'],
    [/ocio|jugar|juego/, 'Jugar'], [/movil/, 'Móvil'], [/higien/, 'Lavarse los dientes'], [/dormir|noche/, 'Dormir'], [/camas|orden/, 'Hacer la cama']];
  const r = m.find(([re]) => re.test(s));
  return r ? pictoPorTexto(r[1]) : null;
}

// ---- Voz (la del propio dispositivo; sin internet si tiene voces instaladas) ----
const vozDe = lang => (window.speechSynthesis?.getVoices() || []).find(v => v.lang.toLowerCase().startsWith(lang));
window.speechSynthesis?.addEventListener?.('voiceschanged', () => { if (S.view === 'pictos') pintarFrase(); });
function hablar(texto, lang = 'es') {
  if (!window.speechSynthesis || !texto) return;
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(texto);
  const v = vozDe(lang); if (v) u.voice = v;
  u.lang = v?.lang || (lang === 'ar' ? 'ar-SA' : lang === 'fr' ? 'fr-FR' : 'es-ES');
  u.rate = 0.9;
  speechSynthesis.speak(u);
}
const textoFrase = (lang = 'es') => (S.frase || []).map(id => pictoPorId(id)?.[lang]).filter(Boolean).join(lang === 'ar' ? ' ، ' : ', ');

// Darija (zona norte de Marruecos) — PROPUESTA para revisar con los niños. Se puede corregir en la app.
// Escrito como lo escriben ellos en el móvil (arabizi): 3 = ع, 7 = ح, 9 = ق, ch = ش, kh = خ, gh = غ, j = ج, ou = و.
const DARIJA = {
  'Sí': ['iyeh', 'إيه'], 'No': ['la', 'لا'], 'Hola': ['salam', 'سلام'], 'Adiós': ['bslama', 'بسلامة'], 'Gracias': ['chokran', 'شكرا'],
  'Por favor': ['3afak', 'عفاك'], 'Ayuda': ['3awenni', 'عاونّي'], 'No entiendo': ['ma fhemtch', 'ما فهمتش'], 'Esperar': ['tsenna', 'تسنّى'],
  'Bien': ['mezyan', 'مزيان'], 'Mal': ['khayeb', 'خايب'], 'Ven': ['aji', 'أجي'], 'Para': ['wqef', 'وقف'], 'Más': ['zid', 'زيد'],
  'Ya está': ['safi', 'صافي'], 'Me gusta': ['3jebni', 'عجبني'], 'No me gusta': ['ma 3jebnich', 'ما عجبنيش'],
  'Tengo hambre': ['ana ji3an', 'أنا جيعان'], 'Tengo sed': ['ana 3atchan', 'أنا عطشان'], 'Agua': ['lma', 'الما'], 'Comer': ['nakoul', 'ناكل'],
  'Beber': ['nchreb', 'نشرب'], 'Ir al baño': ['nmchi l bit lma', 'نمشي لبيت الما'], 'Lavarse las manos': ['ghsel yeddik', 'غسل يدّيك'],
  'Lavarse los dientes': ['ghsel snanek', 'غسل سنانك'], 'Ducharse': ['douch', 'دوش'], 'Dormir': ['n3ess', 'نعس'],
  'Tengo frío': ['fiya lberd', 'فيا البرد'], 'Tengo calor': ['fiya skhana', 'فيا السخانة'], 'Cansado': ['3iyyan', 'عيّان'],
  'Ropa': ['l7wayej', 'الحوايج'], 'Zapatos': ['sebbat', 'صبّاط'], 'Toalla': ['lfouta', 'الفوطة'], 'Jabón': ['sabon', 'صابون'],
  'Papel higiénico': ['kaghet dyal twalet', 'كاغيط ديال الطواليط'], 'Cambiarse de ropa': ['beddel 7wayjek', 'بدّل حوايجك'],
  'Contento': ['fer7an', 'فرحان'], 'Triste': ['7zin', 'حزين'], 'Enfadado': ['m3esseb', 'معصّب'], 'Miedo': ['khayef', 'خايف'],
  'Nervioso': ['mtnervi', 'متنرفي'], 'Aburrido': ['m9elle9', 'مقلّق'], 'Preocupado': ['mchghoul lbal', 'مشغول البال'], 'Tranquilo': ['hani', 'هاني'],
  'Llorar': ['kaybki', 'كيبكي'], 'Echo de menos': ['twa7cht', 'توحّشت'], 'Solo': ['bou7di', 'بوحدي'], 'Avergonzado': ['7echman', 'حشمان'],
  'Sorprendido': ['mstaghreb', 'مستغرب'], 'Abrazo': ['3en9a', 'عنقة'],
  'Me duele': ['kayderrni', 'كيضرّني'], 'Dolor de cabeza': ['rasi kayderrni', 'راسي كيضرّني'], 'Dolor de barriga': ['kerchi katderrni', 'كرشي كتضرّني'],
  'Dolor de muelas': ['dersi kayderrni', 'ضرسي كيضرّني'], 'Dolor de garganta': ['7el9i kayderrni', 'حلقي كيضرّني'], 'Fiebre': ['l7emma', 'الحمّى'],
  'Tos': ['so3al', 'سعال'], 'Vomitar': ['rejje3t', 'رجّعت'], 'Diarrea': ['kerchi katjri', 'كرشي كتجري'], 'Mareo': ['dayekh', 'دايخ'],
  'Herida': ['jer7', 'جرح'], 'Sangre': ['ddem', 'الدم'], 'Medicina': ['ddwa', 'الدوا'], 'Pastilla': ['7abba', 'حبّة'], 'Jarabe': ['sirou', 'سيرو'],
  'Tirita': ['sparadra', 'صبارادرا'], 'Médico': ['tbib', 'الطبيب'], 'Hospital': ['sbitar', 'السبيطار'], 'Alergia': ['l7assasiya', 'الحساسية'],
  'Picor': ['kay7ekkni', 'كيحكّني'],
  'Despertarse': ['fi9', 'فيق'], 'Hacer la cama': ['retteb lfrach', 'رتّب الفراش'], 'Desayuno': ['lftour', 'الفطور'], 'Comida': ['lghda', 'الغدا'],
  'Merienda': ['lmerienda', 'الميريندا'], 'Cena': ['l3cha', 'العشا'], 'Siesta': ['n3ess chwiya', 'نعس شوية'], 'Colegio': ['lmedrasa', 'المدرسة'],
  'Clase': ['l9ism', 'القسم'], 'Estudiar': ['9ra', 'قرا'], 'Deporte': ['sport', 'سبور'], 'Fútbol': ['lkoura', 'الكورة'], 'Taller': ['warcha', 'ورشة'],
  'Jugar': ['l3eb', 'لعب'], 'Ver la tele': ['tferrej f tilfaza', 'تفرّج فالتلفازة'], 'Móvil': ['tilifoun', 'تيليفون'],
  'Llamar por teléfono': ['3eyyet f tilifoun', 'عيّط فالتيليفون'], 'Salir': ['khrej', 'خرج'], 'Ordenar': ['jme3', 'جمع'], 'Habitación': ['lbit', 'البيت'],
  'Rezar': ['salli', 'صلّي'],
  'No pegar': ['ma tedrebch', 'ما تضربش'], 'No gritar': ['ma tghewwetch', 'ما تغوّتش'], 'Silencio': ['skout', 'سكوت'], 'Compartir': ['9essem', 'قسّم'],
  'Pedir perdón': ['sme7 lia', 'سمح ليا'], 'Esperar el turno': ['tsenna nobtek', 'تسنّى نوبتك'], 'Respetar': ['7terem', 'احترم'], 'Escuchar': ['sme3', 'سمع'],
  'Hablar': ['hder', 'هدر'], 'Prohibido': ['mamnou3', 'ممنوع'], 'Peligro': ['khatar', 'خطر'], 'Amigos': ['s7abi', 'صحابي'], 'Pelea': ['mdabza', 'مدابزة'],
  '¿Qué?': ['chnou?', 'شنو؟'], '¿Dónde?': ['fin?', 'فين؟'], '¿Cuándo?': ['imta?', 'إمتى؟'], '¿Quién?': ['chkoun?', 'شكون؟'], '¿Por qué?': ['3lach?', 'علاش؟'],
  'Hoy': ['lyoum', 'اليوم'], 'Mañana': ['ghedda', 'غدّا'], 'Ayer': ['lbare7', 'البارح'], 'Ahora': ['daba', 'دابا'], 'Después': ['men b3d', 'من بعد'],
  'Noche': ['lil', 'الليل'], 'Día': ['nhar', 'النهار'],
  'Yo': ['ana', 'أنا'], 'Tú': ['nta', 'نتا'], 'Educador': ['lmourabbi', 'المربّي'], 'Familia': ['l3a2ila', 'العائلة'], 'Madre': ['mmi', 'مّي'], 'Padre': ['bba', 'بّا'],
  'Hermano': ['khouya', 'خويا'], 'Hermana': ['khti', 'ختي'], 'Policía': ['lboulis', 'البوليس'], 'Juez': ['l9adi', 'القاضي'], 'Abogado': ['lmou7ami', 'المحامي'],
  'Trabajador social': ['l assistant social', 'لاسيستون سوسيال'], 'Pasaporte': ['lpaspor', 'الباسبور'], 'Foto': ['tswira', 'تصويرة'], 'Firmar': ['siyni', 'سيني'],
  'Autobús': ['tobis', 'طوبيس'], 'Coche': ['tomobil', 'طوموبيل'], 'Dinero': ['flous', 'فلوس'],
};
const GUIA_DARIJA = [['3', 'ع, sonido de garganta (como una «a» apretada)'], ['7', 'ح, «h» fuerte, como un suspiro'], ['9', 'ق, «k» muy atrás en la garganta'],
  ['kh', 'خ, como la «j» española'], ['gh', 'غ, como la «r» francesa'], ['ch', 'ش, como «sh»'], ['j', 'ج, como la «j» francesa (o la «ll» argentina)'], ['ou', 'و, «u»']];
// Darija de un pictograma: la corrección de la educadora (si la hay) o la propuesta
function darija(p) {
  const c = D?.ajustes?.picDarija?.[p.id];
  if (c) return { lat: c.lat || '', ar: c.ar || '', propio: true };
  const d = DARIJA[p.es];
  return d ? { lat: d[0], ar: d[1] } : { lat: '', ar: '' };
}
const verIdioma = k => ({ dar: D.ajustes.picDar !== false, msa: !!D.ajustes.picMsa, fr: D.ajustes.picFr !== false })[k];
// Líneas de idiomas bajo el texto en español
function lineasIdiomas(p, grande) {
  const d = darija(p), out = [];
  if (verIdioma('dar') && (d.lat || d.ar)) out.push(`<span class="pi-dar">${d.lat ? `<span class="pi-lat">${esc(d.lat)}</span>` : ''}${d.ar ? `<span dir="rtl" lang="ar">${esc(d.ar)}</span>` : ''}</span>`);
  if (verIdioma('msa') && p.ar) out.push(`<span class="pi-msa" dir="rtl" lang="ar">${esc(p.ar)}</span>`);
  if (verIdioma('fr') && p.fr) out.push(`<span class="pi-fr" lang="fr">${esc(p.fr)}</span>`);
  return out.length ? `<span class="picto-otros ${grande ? 'grande' : ''}">${out.join('')}</span>` : '';
}

function tilePicto(p, grande) {
  const ed = S.picEditar;
  return `<button class="picto ${grande ? 'grande' : ''} ${ed ? 'editando' : ''}" data-action="${ed ? 'pictoEditar' : 'pictoAdd'}" data-id="${p.id}" title="${esc(p.es)}">
    <img src="${imgPicto(p)}" alt="${esc(p.es)}" loading="lazy">
    <b>${esc(p.es)}</b>${lineasIdiomas(p)}${ed ? `<span class="picto-ed">✎${darija(p).propio ? ' corregido' : ''}</span>` : ''}</button>`;
}
function htmlFrase() {
  const f = S.frase || [];
  return `<div class="frase-items">${f.length ? f.map((id, i) => { const p = pictoPorId(id); return p ? `<button class="frase-item" data-action="pictoQuitar" data-i="${i}" title="Quitar"><img src="${imgPicto(p)}" alt=""><span>${esc(p.es)}</span></button>` : ''; }).join('')
      : '<span class="muted">Toca los pictogramas para formar una frase. Luego pulsa «Enseñar» para mostrársela en grande.</span>'}</div>
    <div class="frase-acc">
      <button class="btn primary" data-action="pictoEnsenar" ${f.length ? '' : 'disabled'}>⛶ Enseñar</button>
      <button class="btn" data-action="pictoHablar" ${f.length && window.speechSynthesis ? '' : 'disabled'}>🔊 Leer</button>
      <button class="btn" data-action="pictoBorrarUno" ${f.length ? '' : 'disabled'} title="Quitar el último">⌫</button>
      <button class="btn" data-action="pictoBorrar" ${f.length ? '' : 'disabled'} title="Borrar la frase">✕</button>
    </div>`;
}
function pintarFrase() { const el = $('#frase'); if (el) el.innerHTML = htmlFrase(); }

function vPictos() {
  if (!PICTOS_OK) return '<div class="card empty">No se han encontrado los pictogramas.</div>';
  S.picCat ||= 'basico'; S.picVista ||= 'tablero'; S.frase ||= [];
  const cab = `<div class="view-head"><div><h1>Pictogramas</h1><p class="muted" style="margin:4px 0 0">Para entenderte con los niños que todavía no hablan español.</p></div>
    <div class="actions"><div class="seg"><button class="${S.picVista === 'tablero' ? 'on' : ''}" data-action="picVista" data-v="tablero">💬 Tablero</button><button class="${S.picVista === 'horario' ? 'on' : ''}" data-action="picVista" data-v="horario">🕘 Horario con pictogramas</button></div></div></div>`;
  const pie = `<p class="muted tiny picto-credito">${esc(CREDITO_ARASAAC)}</p>`;
  if (S.picVista === 'horario') {
    const h = horario(), min = ahoraMin();
    return cab + `<p class="muted" style="margin-top:0">Enséñaselo para que sepa qué toca a cada hora. «⛶ Enseñar» lo muestra a pantalla completa.</p>
      <div class="row" style="margin-bottom:12px"><button class="btn primary" data-action="horarioEnsenar">⛶ Enseñar el horario</button></div>
      <div class="horario-pictos">${h.map(x => { const p = pictoActividad(x.txt), ahora = min >= aMin(x.ini) && min < aMin(x.fin);
        return `<div class="hp ${ahora ? 'ahora' : min >= aMin(x.fin) ? 'pasado' : ''}"><div class="hp-hora">${x.ini}</div>${p ? `<img src="${imgPicto(p)}" alt="">` : `<div class="hp-ico">${iconoActividad(x.txt)}</div>`}
          <div class="hp-txt"><b>${esc(x.txt)}</b>${p ? lineasIdiomas(p) : ''}${ahora ? '<span class="hz-etq">AHORA</span>' : ''}</div></div>`; }).join('')}</div>${pie}`;
  }
  const q = sinTildes(S.picBusca || '').trim();
  const lista = q ? PICTOS.filter(p => { const d = darija(p); return sinTildes(`${p.es} ${p.fr} ${d.lat}`).includes(q) || `${p.ar} ${d.ar}`.includes(S.picBusca.trim()); }) : PICTOS.filter(p => p.cat === S.picCat);
  return cab + `
  <div class="card frase" id="frase">${htmlFrase()}</div>
  <div class="row picto-filtros">
    <input type="search" id="picto-busca" placeholder="🔎 Buscar (español, darija, francés o árabe)…" value="${esc(S.picBusca || '')}">
    <span class="picto-idiomas"><span class="muted tiny">Ver:</span>
      <label class="check tiny"><input type="checkbox" data-action="picLengua" data-k="picDar" ${verIdioma('dar') ? 'checked' : ''}> Darija</label>
      <label class="check tiny"><input type="checkbox" data-action="picLengua" data-k="picMsa" ${verIdioma('msa') ? 'checked' : ''}> Árabe estándar</label>
      <label class="check tiny"><input type="checkbox" data-action="picLengua" data-k="picFr" ${verIdioma('fr') ? 'checked' : ''}> Francés</label></span>
    <label class="check tiny"><input type="checkbox" data-action="picVoz" ${D.ajustes.picVoz ? 'checked' : ''}> Leer en voz alta al tocar</label>
  </div>
  ${verIdioma('dar') ? `<details class="guia-darija"><summary>🗣 Darija del norte: cómo se lee · ${S.picEditar ? '<strong>tocando un pictograma corriges su darija</strong>' : 'si algo no se dice así, corrígelo'}</summary>
    <p class="tiny">Está escrito como lo escriben ellos en el móvil. Es una propuesta: <strong>pregúntales cómo lo dicen</strong> y corrígelo (en Tánger, Tetuán o Castillejos a veces se dice distinto).</p>
    <table class="simple tiny">${GUIA_DARIJA.map(([l, t]) => `<tr><td><b>${esc(l)}</b></td><td>${esc(t)}</td></tr>`).join('')}</table>
    <button class="btn small ${S.picEditar ? 'primary' : ''}" data-action="picEditarModo">${S.picEditar ? '✓ Terminar de corregir' : '✎ Corregir el darija'}</button></details>` : ''}
  ${S.picEditar ? '<p class="aviso-editar">✎ Modo corregir: toca un pictograma para cambiar su darija. <button class="btn small primary" data-action="picEditarModo">Terminar</button></p>' : ''}
  ${q ? '' : `<div class="seg picto-cats">${Object.entries(PICTO_CATS).map(([k, t]) => `<button class="${k === S.picCat ? 'on' : ''}" data-action="picCat" data-k="${k}">${t}</button>`).join('')}</div>`}
  <div class="picto-grid">${lista.length ? lista.map(p => tilePicto(p)).join('') : '<div class="empty">No hay ninguno con esa palabra.</div>'}</div>
  ${pie}`;
}
function montarPictos() {
  const b = $('#picto-busca');
  if (b) b.addEventListener('input', () => {
    S.picBusca = b.value; const pos = b.selectionStart;
    render(); const nb = $('#picto-busca'); nb.focus(); nb.setSelectionRange(pos, pos);
  });
}
// Pantalla completa para enseñar al niño (se cierra tocando)
function ensenarPictos(items, titulo = '') {
  const capa = document.createElement('div');
  capa.className = 'picto-full';
  const ar = vozDe('ar'), fr = vozDe('fr');
  capa.innerHTML = `${titulo ? `<div class="pf-titulo">${esc(titulo)}</div>` : ''}
    <div class="pf-items ${items.length > 4 ? 'muchos' : ''}">${items.map(({ p, extra, texto }) => `<div class="pf-item">${extra ? `<div class="pf-extra">${esc(extra)}</div>` : ''}${p ? `<img src="${imgPicto(p)}" alt="">` : ''}
      <b>${esc(texto || p?.es || '')}</b>${p ? lineasIdiomas(p, true) : ''}</div>`).join('')}</div>
    <div class="pf-acc">
      ${window.speechSynthesis ? `<button class="btn" data-l="es">🔊 Español</button>${ar ? '<button class="btn" data-l="ar">🔊 عربي</button>' : ''}${fr ? '<button class="btn" data-l="fr">🔊 Français</button>' : ''}` : ''}
      <button class="btn primary" data-cerrar>✕ Cerrar</button></div>`;
  capa.addEventListener('click', e => {
    const l = e.target.closest('[data-l]');
    if (l) { hablar(items.map(x => x.p && (l.dataset.l === 'ar' ? (darija(x.p).ar || x.p.ar) : x.p[l.dataset.l])).filter(Boolean).join(l.dataset.l === 'ar' ? ' ، ' : ', '), l.dataset.l); return; }
    if (e.target.closest('[data-cerrar]') || e.target === capa) { capa.remove(); try { document.fullscreenElement && document.exitFullscreen(); } catch (_) {} }
  });
  document.body.appendChild(capa);
  try { capa.requestFullscreen?.().catch(() => {}); } catch (_) {}
}

// ======================= Abandonos (fugas) =======================
// Cada niño guarda su historial en n.abandonos = [{ id, fecha, hora, nota, policia, coordinacion, vuelta, horaVuelta, notaVuelta }].
// Mientras no tiene «vuelta», el niño está «fuera»: sigue activo (no es una salida del centro).
const abandonosDe = n => (n.abandonos || []).slice().sort((a, b) => (b.fecha + (b.hora || '')).localeCompare(a.fecha + (a.hora || '')));
const abandonoAbierto = n => (n.abandonos || []).find(a => !a.vuelta);
const ninosFuera = () => D.ninos.filter(n => !n.baja && abandonoAbierto(n));
const horasFuera = a => Math.max(0, (new Date() - new Date(`${a.fecha}T${a.hora || '12:00'}:00`)) / 3600000);
function tiempoFuera(a, hastaF, hastaH) {
  const ini = new Date(`${a.fecha}T${a.hora || '12:00'}:00`);
  const fin = hastaF ? new Date(`${hastaF}T${hastaH || '12:00'}:00`) : new Date();
  const h = Math.max(0, Math.round((fin - ini) / 3600000));
  return h < 48 ? `${h} h` : `${Math.floor(h / 24)} días`;
}
const cuandoAb = a => `${fmtNum(a.fecha)}${a.hora ? ' a las ' + a.hora : ''}`;
function textoAbandono(a) {
  const avisos = [a.policia && 'Policía avisada', a.coordinacion && 'coordinación avisada'].filter(Boolean).join(', ');
  return `Salió el ${cuandoAb(a)}` + (a.vuelta ? ` · volvió el ${fmtNum(a.vuelta)}${a.horaVuelta ? ' a las ' + a.horaVuelta : ''} (${tiempoFuera(a, a.vuelta, a.horaVuelta)} fuera)` : ` · sigue fuera (${tiempoFuera(a)})`)
    + (avisos ? ` · ${avisos}` : '');
}
function chipFuera(n) {
  const a = abandonoAbierto(n);
  return a && !n.baja ? `<span class="chip coral" title="Abandono sin vuelta registrada">🏃 Abandono desde ${esc(cuandoAb(a))} (${tiempoFuera(a)})</span>` : '';
}
function abrirFormAbandono(n, a) {
  const nuevo = !a;
  a = a ? { ...a } : { id: uid(), fecha: hoyISO(), hora: new Date().toTimeString().slice(0, 5) };
  modal({
    titulo: nuevo ? `🏃 Abandono de ${nombreNino(n)}` : 'Editar abandono', ok: 'Guardar',
    cuerpo: `<div class="grid2"><div class="field"><label>Fecha en que se fue</label><input type="date" name="fecha" value="${esc(a.fecha)}"></div>
      <div class="field"><label>Hora</label><input type="time" name="hora" value="${esc(a.hora || '')}"></div></div>
      <div class="field"><label>Qué pasó</label><textarea name="nota" style="min-height:70px" placeholder="Ej.: No volvió del colegio · Saltó la valla del patio · Se fue con otros chicos…">${esc(a.nota || '')}</textarea></div>
      <label class="check"><input type="checkbox" name="policia" ${a.policia ? 'checked' : ''}> Se ha avisado a la Policía (denuncia / comunicación)</label>
      <label class="check"><input type="checkbox" name="coordinacion" ${a.coordinacion ? 'checked' : ''}> Se ha avisado a coordinación</label>
      <div class="section-label" style="margin-top:14px">Vuelta (déjalo vacío si sigue fuera)</div>
      <div class="grid2"><div class="field"><label>Fecha de vuelta</label><input type="date" name="vuelta" value="${esc(a.vuelta || '')}"></div>
      <div class="field"><label>Hora</label><input type="time" name="horaVuelta" value="${esc(a.horaVuelta || '')}"></div></div>
      <div class="field"><label>Cómo volvió</label><input name="notaVuelta" value="${esc(a.notaVuelta || '')}" list="como-vuelve" placeholder="Vino solo · Traído por la Policía…">
      <datalist id="como-vuelve">${['Vino solo', 'Traído por la Policía Nacional (CNP)', 'Traído por la Guardia Civil', 'Traído por la Policía Local', 'Localizado por el personal del centro'].map(x => `<option value="${x}">`).join('')}</datalist></div>
      <p class="muted tiny" style="margin:6px 0 0">Si no va a volver, usa «Registrar salida del centro» en su ficha.</p>`,
    alAceptar: dlg => {
      const f = dlg.querySelector('form').elements;
      if (!f.fecha.value) { toast('Pon la fecha'); return false; }
      if (f.vuelta.value && (f.vuelta.value + (f.horaVuelta.value || '23:59')) < (f.fecha.value + (f.hora.value || '00:00'))) { toast('La vuelta no puede ser antes de la salida'); return false; }
      Object.assign(a, { fecha: f.fecha.value, hora: f.hora.value, nota: f.nota.value.trim(), policia: f.policia.checked, coordinacion: f.coordinacion.checked,
        vuelta: f.vuelta.value, horaVuelta: f.vuelta.value ? f.horaVuelta.value : '', notaVuelta: f.vuelta.value ? f.notaVuelta.value.trim() : '' });
      n.abandonos ||= [];
      const i = n.abandonos.findIndex(x => x.id === a.id);
      if (i >= 0) n.abandonos[i] = a; else { n.abandonos.push(a); const s = !a.vuelta && salidaAbierta(n); if (s) { s.vuelta = a.fecha; s.horaVuelta = a.hora; s.noVolvio = true; } }
      guardar(); render(); toast(nuevo ? '🏃 Abandono apuntado' : 'Guardado');
    },
  });
}
function haVuelto(n) {
  const a = abandonoAbierto(n); if (!a) return;
  const ahora = new Date().toTimeString().slice(0, 5);
  modal({
    titulo: `✓ ${nombreNino(n)} ha vuelto`, ok: 'Guardar vuelta',
    cuerpo: `<p class="muted" style="margin-top:0">Se fue el ${esc(cuandoAb(a))}.</p>
      <div class="grid2"><div class="field"><label>Fecha de vuelta</label><input type="date" name="vuelta" value="${hoyISO()}"></div>
      <div class="field"><label>Hora</label><input type="time" name="horaVuelta" value="${ahora}"></div></div>
      <div class="field"><label>Cómo volvió</label><input name="notaVuelta" list="como-vuelve2" placeholder="Vino solo · Traído por la Policía…">
      <datalist id="como-vuelve2">${['Vino solo', 'Traído por la Policía Nacional (CNP)', 'Traído por la Guardia Civil', 'Traído por la Policía Local', 'Localizado por el personal del centro'].map(x => `<option value="${x}">`).join('')}</datalist></div>`,
    alAceptar: dlg => {
      const f = dlg.querySelector('form').elements;
      if ((f.vuelta.value + (f.horaVuelta.value || '23:59')) < (a.fecha + (a.hora || '00:00'))) { toast('La vuelta no puede ser antes de la salida'); return false; }
      a.vuelta = f.vuelta.value || hoyISO(); a.horaVuelta = f.horaVuelta.value; a.notaVuelta = f.notaVuelta.value.trim();
      guardar(); render(); toast(`✓ Vuelta apuntada (${tiempoFuera(a, a.vuelta, a.horaVuelta)} fuera)`);
    },
  });
}
// Tarjeta en la ficha del niño
function tarjetaAbandonos(n) {
  const lista = abandonosDe(n), abierto = abandonoAbierto(n);
  const boton = n.baja ? '' : abierto ? `<button class="btn small primary" data-action="abVuelto" data-id="${n.id}">✓ Ha vuelto</button>`
    : `<button class="btn small" data-action="abNuevo" data-id="${n.id}">🏃 Apuntar abandono</button>`;
  return `<div class="card"><div class="card-title"><h2>🏃 Abandonos${lista.length ? ` <span class="muted" style="font-size:14px;font-weight:500">(${lista.length})</span>` : ''}</h2>${boton}</div>
    ${lista.length ? lista.map(a => `<div class="ab-fila ${a.vuelta ? '' : 'abierto'}">
      <div><strong>${a.vuelta ? '' : '🏃 '}${esc(cuandoAb(a))}</strong> · ${a.vuelta ? `volvió el ${esc(fmtNum(a.vuelta))}${a.horaVuelta ? ' a las ' + esc(a.horaVuelta) : ''} <span class="muted">(${tiempoFuera(a, a.vuelta, a.horaVuelta)} fuera)</span>` : `<span style="color:var(--coral)">sigue fuera (${tiempoFuera(a)})</span>`}
        ${a.nota ? `<div class="muted tiny">${esc(a.nota)}</div>` : ''}${a.notaVuelta ? `<div class="muted tiny">Vuelta: ${esc(a.notaVuelta)}</div>` : ''}
        ${a.policia || a.coordinacion ? `<div class="tiny">${a.policia ? '<span class="chip">👮 Policía avisada</span> ' : ''}${a.coordinacion ? '<span class="chip">Coordinación avisada</span>' : ''}</div>` : ''}</div>
      <div class="ab-acc"><button class="btn small" data-action="abEditar" data-id="${n.id}" data-ab="${a.id}" title="Editar">✎</button><button class="btn small" data-action="abBorrar" data-id="${n.id}" data-ab="${a.id}" title="Borrar">🗑</button></div>
    </div>`).join('') : '<div class="empty">Ningún abandono apuntado.</div>'}
  </div>`;
}
// Tarjeta en Inicio: quién está fuera ahora
const diasBajaAb = () => Number(D.ajustes.diasBajaAb) || 3;
// Fechas imposibles en una ficha (p. ej. «2036» por una errata): una entrada futura hace que no cuente en el parte
function fechasMal(n) {
  const hoy = hoyISO(), mal = [];
  if (n.fechaLlegada && (n.fechaLlegada > hoy || n.fechaLlegada < '2000-01-01')) mal.push(['fechaLlegada', `fecha de entrada ${fmtNum(n.fechaLlegada)}`]);
  if (n.alta && (n.alta.slice(0, 10) > hoy || n.alta < '2000-01-01')) mal.push(['ingresoF', `ingreso en el centro ${fmtNum(n.alta.slice(0, 10))}`]);
  if (n.fechaNacimiento && (n.fechaNacimiento > hoy || n.fechaNacimiento < addDays(hoy, -365 * 30))) mal.push(['fechaNacimiento', `nacimiento ${fmtNum(n.fechaNacimiento)}`]);
  if (n.fechaResena && n.fechaResena > hoy) mal.push(['fechaResena', `reseña ${fmtNum(n.fechaResena)}`]);
  return mal;
}
function tarjetaFechasMal() {
  const l = D.ninos.filter(n => !n.baja && !n.ejemplo).map(n => [n, fechasMal(n)]).filter(([, m]) => m.length);
  if (!l.length) return '';
  return `<div class="card"><div class="card-title"><h2>⚠ Fechas que no cuadran</h2></div>
    <p class="muted tiny" style="margin:0 0 8px">Seguramente es una errata en el año. Una fecha de entrada o de ingreso futura hace que el niño no cuente en el parte.</p>
    ${l.map(([n, m]) => `<div class="ab-aviso" style="cursor:pointer" data-action="abrirNino" data-id="${n.id}">${esc(nombreNino(n))}: ${esc(m.map(x => x[1]).join(', '))} → toca para abrir la ficha</div>`).join('')}</div>`;
}
function tarjetaFuera() {
  const fuera = ninosFuera(); if (!fuera.length) return '';
  const sinPol = fuera.filter(n => !abandonoAbierto(n).policia).length;
  const largos = fuera.filter(n => horasFuera(abandonoAbierto(n)) >= 24).length;
  const diasB = diasBajaAb(), paraBaja = fuera.filter(n => horasFuera(abandonoAbierto(n)) >= diasB * 24).length;
  const avisos = [sinPol && `👮 ${sinPol === 1 ? '1 sin avisar a la Policía' : sinPol + ' sin avisar a la Policía'}`, largos && `⏰ ${largos === 1 ? '1 lleva' : largos + ' llevan'} más de 24 h fuera: comunícalo a coordinación`,
    paraBaja && `📋 ${paraBaja === 1 ? '1 lleva' : paraBaja + ' llevan'} ${diasB} días o más: si ya no va a volver, dale de baja (pulsa «Dar de baja»). Mientras no vuelva ni tenga baja, resta en el parte.`].filter(Boolean);
  return `<div class="card ab-inicio"><div class="card-title"><h2>🏃 Abandonos: no han vuelto (${fuera.length})</h2></div>
    ${avisos.map(t => `<div class="ab-aviso">⚠ ${t}</div>`).join('')}
    ${fuera.map(n => { const a = abandonoAbierto(n); return `<div class="rem">${avatar(n, 'sm')}<div class="what" data-action="abrirNino" data-id="${n.id}" style="cursor:pointer">${esc(nombreNino(n))}${n.ubicacion ? ` <span class="muted">· ${esc(n.ubicacion)}</span>` : ''}
      <div class="who">Desde ${esc(cuandoAb(a))} · <span ${horasFuera(a) >= 24 ? 'style="color:var(--coral);font-weight:600"' : ''}>${tiempoFuera(a)}</span>${a.policia ? ' · 👮 avisada' : ' · <span style="color:var(--coral)">Policía sin avisar</span>'}</div></div>
      ${a.policia ? '' : `<button class="btn small" data-action="abPolicia" data-id="${n.id}" title="Apuntar que ya se ha avisado a la Policía">👮 Avisada</button>`}
      ${horasFuera(a) >= diasB * 24 ? `<button class="btn small danger" data-action="bajaNino" data-id="${n.id}" data-motivo="Abandono: no ha vuelto (desde el ${esc(fmtNum(a.fecha))})" title="Lleva ${Math.floor(horasFuera(a) / 24)} días fuera">Dar de baja</button>` : ''}
      <button class="btn small primary" data-action="abVuelto" data-id="${n.id}">✓ Ha vuelto</button></div>`; }).join('')}
    <p class="muted tiny" style="margin:8px 0 0">«Dar de baja» sale a partir de ${diasB} días fuera. <a href="#" data-action="diasBajaAb">Cambiar</a></p>
  </div>`;
}
function htmlSalidasInforme(n, op) {
  const l = salidasDe(n).filter(x => x.fecha <= op.hasta && (!x.vuelta || x.vuelta >= op.desde));
  if (!l.length) return '';
  const vuelta = x => x.vuelta ? `Vuelta: ${fmtNum(x.vuelta)}${x.horaVuelta ? ' a las ' + x.horaVuelta : ''}` : 'Sin vuelta apuntada';
  return `<h2>Salidas</h2><table>${l.map(x => `<tr><th>${esc(fmtNum(x.fecha))}${x.hora ? ' a las ' + esc(x.hora) : ''}</th><td>${esc(x.motivo || 'Salida')}${x.con ? ` · con ${esc(x.con)}` : ''}<br>${esc(vuelta(x))}</td></tr>`).join('')}</table>`;
}
function htmlAbandonosInforme(n, op) {
  const l = abandonosDe(n).filter(a => a.fecha <= op.hasta && (!a.vuelta || a.vuelta >= op.desde));
  if (!l.length) return '';
  return `<h2>Abandonos</h2><table>${l.slice().reverse().map(a => `<tr><th>${esc(cuandoAb(a))}</th><td>${esc(textoAbandono(a))}${a.nota ? `<br>${esc(a.nota)}` : ''}${a.notaVuelta ? `<br>Vuelta: ${esc(a.notaVuelta)}` : ''}</td></tr>`).join('')}</table>`;
}

// ======================= Salidas (actividades fuera: playa, excursión, médico…) =======================
// Distinto de un abandono: es una salida con permiso. D.salidas = [{ id, grupo, ninoId, fecha, hora, motivo, con, vuelta, horaVuelta }]
const MOTIVOS_SALIDA = ['Playa', 'Excursión', 'Paseo', 'Parque', 'Piscina', 'Fútbol / deporte', 'Médico / hospital', 'Colegio', 'Juzgado / Fiscalía', 'Policía (documentación)', 'Visita familiar', 'Compras'];
const salidaAbierta = n => D.salidas.find(s => s.ninoId === n.id && !s.vuelta);
const salidasDe = n => D.salidas.filter(s => s.ninoId === n.id).sort((a, b) => (b.fecha + b.hora).localeCompare(a.fecha + a.hora));
const ahoraHM = () => new Date().toTimeString().slice(0, 5);
function chipSalida(n) {
  const s = salidaAbierta(n);
  return s && !n.baja ? `<span class="chip teal" title="Salida con permiso">🚶 De salida: ${esc(s.motivo || 'actividad')} · desde ${s.fecha === hoyISO() ? '' : esc(fmtNum(s.fecha)) + ' '}${esc(s.hora)}</span>` : '';
}
// Selector de niños con su cara/cama: se tocan para marcarlos
function selectorNinos(lista, { ocupado = () => '' } = {}) {
  return `<div class="sel-barra"><input type="search" class="sel-buscar" placeholder="Buscar nombre o cama…"><button type="button" class="btn small sel-todos">Marcar todos</button><span class="muted tiny sel-cuenta">0 marcados</span></div>
    <div class="sel-ninos">${lista.map(n => { const oc = ocupado(n); return `<button type="button" class="sel-nino ${oc ? 'ocupado' : ''}" data-id="${n.id}" ${oc ? `disabled title="${esc(oc)}"` : ''} data-txt="${esc((nombreNino(n) + ' ' + (n.ubicacion || '')).toLowerCase())}">
      ${n.foto ? `<img class="fn" src="${esc(srcCara(n))}" alt="">` : `<span class="sel-ini" style="background:${colorNino(n)}">${esc(iniciales(n))}</span>`}
      <b>${esc(n.ubicacion || '')}</b><span>${esc(nombreNino(n))}</span>${oc ? `<i>${esc(oc)}</i>` : ''}</button>`; }).join('')}</div>`;
}
function montarSelector(dlg) {
  const cuenta = () => { const k = dlg.querySelectorAll('.sel-nino.on').length; dlg.querySelector('.sel-cuenta').textContent = `${k} ${k === 1 ? 'marcado' : 'marcados'}`; };
  dlg.querySelectorAll('.sel-nino:not([disabled])').forEach(b => b.addEventListener('click', () => { b.classList.toggle('on'); cuenta(); }));
  dlg.querySelector('.sel-buscar').addEventListener('input', e => { const q = e.target.value.toLowerCase().trim(); dlg.querySelectorAll('.sel-nino').forEach(b => b.classList.toggle('hidden', !!q && !b.dataset.txt.includes(q))); });
  dlg.querySelector('.sel-todos').addEventListener('click', () => {
    const vis = [...dlg.querySelectorAll('.sel-nino:not([disabled]):not(.hidden)')], todos = vis.every(b => b.classList.contains('on'));
    vis.forEach(b => b.classList.toggle('on', !todos)); cuenta();
  });
  return () => [...dlg.querySelectorAll('.sel-nino.on')].map(b => b.dataset.id);
}
const motivoOcupado = n => abandonoAbierto(n) ? 'abandono' : salidaAbierta(n) ? 'de salida' : '';
function abrirSalidaRapida(preId) {
  const lista = D.ninos.filter(n => !n.baja).sort(porCama);
  let elegidos;
  modal({
    titulo: '🚶 Salida', ok: 'Marcar salida',
    cuerpo: `<p class="muted" style="margin-top:0">Para cuando salen con permiso (playa, excursión, médico…). Marca quién sale; al volver, en Inicio pulsas «Han vuelto».</p>
      <div class="grid2"><div class="field"><label>A dónde / para qué</label><input name="motivo" list="motivos-salida" placeholder="Playa" autocomplete="off" required>
        <datalist id="motivos-salida">${MOTIVOS_SALIDA.map(m => `<option value="${m}">`).join('')}</datalist></div>
      <div class="field"><label>Hora de salida</label><input type="time" name="hora" value="${ahoraHM()}"></div></div>
      <div class="field"><label>Con quién van (opcional)</label><input name="con" placeholder="Educadores que acompañan"></div>
      ${selectorNinos(lista, { ocupado: motivoOcupado })}`,
    alAbrir: dlg => { elegidos = montarSelector(dlg); if (preId) dlg.querySelector(`.sel-nino[data-id="${preId}"]:not([disabled])`)?.click(); },
    alAceptar: dlg => {
      const f = dlg.querySelector('form').elements, ids = elegidos();
      if (!ids.length) { toast('Marca quién sale'); return false; }
      if (!f.motivo.value.trim()) { toast('Pon a dónde van'); return false; }
      const grupo = uid();
      for (const id of ids) D.salidas.push({ id: uid(), grupo, ninoId: id, fecha: hoyISO(), hora: f.hora.value || ahoraHM(), motivo: f.motivo.value.trim(), con: f.con.value.trim() });
      guardar(); render(); toast(`🚶 ${ids.length} ${ids.length === 1 ? 'niño' : 'niños'} de salida: ${f.motivo.value.trim()}`);
    },
  });
}
function abrirAbandonoRapido() {
  const lista = D.ninos.filter(n => !n.baja).sort(porCama);
  let elegidos;
  modal({
    titulo: '🏃 Abandono', ok: 'Apuntar abandono',
    cuerpo: `<p class="muted" style="margin-top:0">Para cuando se van <strong>sin permiso</strong>. Marca quién se ha ido.</p>
      <div class="grid2"><div class="field"><label>Fecha</label><input type="date" name="fecha" value="${hoyISO()}"></div>
      <div class="field"><label>Hora</label><input type="time" name="hora" value="${ahoraHM()}"></div></div>
      <div class="field"><label>Qué pasó (opcional)</label><input name="nota" placeholder="No volvió del colegio · Saltó la valla…"></div>
      <label class="check"><input type="checkbox" name="policia"> Se ha avisado a la Policía</label>
      <label class="check" style="margin-bottom:10px"><input type="checkbox" name="coordinacion"> Se ha avisado a coordinación</label>
      ${selectorNinos(lista, { ocupado: n => abandonoAbierto(n) ? 'ya apuntado' : '' })}`,
    alAbrir: dlg => { elegidos = montarSelector(dlg); },
    alAceptar: dlg => {
      const f = dlg.querySelector('form').elements, ids = elegidos();
      if (!ids.length) { toast('Marca quién se ha ido'); return false; }
      for (const id of ids) {
        const n = nino(id);
        // si estaba de salida, esa salida se cierra (no volvió con el grupo)
        const s = salidaAbierta(n); if (s) { s.vuelta = f.fecha.value; s.horaVuelta = f.hora.value; s.noVolvio = true; }
        (n.abandonos ||= []).push({ id: uid(), fecha: f.fecha.value || hoyISO(), hora: f.hora.value, nota: f.nota.value.trim(), policia: f.policia.checked, coordinacion: f.coordinacion.checked });
      }
      guardar(); render(); toast(`🏃 ${ids.length === 1 ? 'Abandono apuntado' : ids.length + ' abandonos apuntados'}`);
    },
  });
}
function volverSalida(ids) {
  const h = ahoraHM();
  for (const s of D.salidas) if (ids.includes(s.id) && !s.vuelta) { s.vuelta = hoyISO(); s.horaVuelta = h; }
  guardar(); renderQuieto(); toast(ids.length === 1 ? '✓ Ha vuelto' : `✓ Han vuelto ${ids.length}`);
}
// Tarjetas de Inicio: abandonos en curso (rojo) y salidas en curso (verde)
function tarjetaSalidas() {
  const abiertas = D.salidas.filter(s => !s.vuelta && nino(s.ninoId) && !nino(s.ninoId).baja);
  if (!abiertas.length) return '';
  const grupos = new Map();
  for (const s of abiertas) { const k = s.grupo || s.id; if (!grupos.has(k)) grupos.set(k, []); grupos.get(k).push(s); }
  return `<div class="card sal-inicio"><div class="card-title"><h2>🚶 De salida (${abiertas.length})</h2></div>
    ${[...grupos.values()].map(g => { const s0 = g[0];
      return `<div class="sal-grupo"><div class="sal-cab"><div><strong>${esc(s0.motivo || 'Salida')}</strong> <span class="muted">· desde ${s0.fecha === hoyISO() ? '' : esc(fmtNum(s0.fecha)) + ' '}${esc(s0.hora)}${s0.con ? ' · con ' + esc(s0.con) : ''}</span></div>
        ${g.length > 1 ? `<button class="btn small primary" data-action="salVuelta" data-ids="${g.map(s => s.id).join(',')}">✓ Han vuelto todos (${g.length})</button>` : ''}</div>
        ${g.map(s => { const n = nino(s.ninoId); return `<div class="sal-fila">${avatar(n, 'sm')}<span data-action="abrirNino" data-id="${n.id}" style="cursor:pointer">${n.ubicacion ? `<b>${esc(n.ubicacion)}</b> ` : ''}${esc(nombreNino(n))}</span>
          <span class="spacer"></span><button class="btn small" data-action="salVuelta" data-ids="${s.id}">✓ Ha vuelto</button><button class="btn small" data-action="salAbandono" data-id="${n.id}" title="No ha vuelto: apuntar abandono">🏃</button></div>`; }).join('')}
      </div>`; }).join('')}
  </div>`;
}
function tarjetaSalidasNino(n) {
  const l = salidasDe(n); if (!l.length) return '';
  const fila = s => `<div class="ab-fila"><div><strong>🚶 ${esc(s.motivo || 'Salida')}</strong> · ${esc(fmtNum(s.fecha))} ${esc(s.hora)}${s.vuelta ? ` → ${s.noVolvio ? '<span style="color:var(--coral)">no volvió (abandono)</span>' : `vuelta ${s.vuelta === s.fecha ? '' : esc(fmtNum(s.vuelta)) + ' '}${esc(s.horaVuelta || '')}`}` : ' · <span style="color:var(--teal)">fuera ahora</span>'}${s.con ? `<div class="muted tiny">Con ${esc(s.con)}</div>` : ''}</div>
    <div class="ab-acc"><button class="btn small" data-action="salBorrar" data-id="${s.id}" title="Borrar">🗑</button></div></div>`;
  return `<div class="card"><div class="card-title"><h2>🚶 Salidas <span class="muted" style="font-size:14px;font-weight:500">(${l.length})</span></h2></div>
    ${l.slice(0, 5).map(fila).join('')}${l.length > 5 ? `<details><summary class="muted tiny" style="cursor:pointer">Ver todas (${l.length})</summary>${l.slice(5).map(fila).join('')}</details>` : ''}</div>`;
}

// ======================= Pasar los niños a una compañera =======================
// Archivo cifrado con una contraseña aparte, solo con los datos de los niños (sin ajustes ni nada personal).
// Ella lo abre con «Abrir una copia» y se combina con lo suyo; sus ajustes y su contraseña no cambian.
function abrirPasarCompanera() {
  // El niño de ejemplo (inventado) no se pasa nunca
  const reales = D.ninos.filter(n => !n.ejemplo), activos = reales.filter(n => !n.baja), bajas = reales.length - activos.length;
  const op = (name, txt, sub, checked = true) => `<label class="check" style="align-items:flex-start;margin-bottom:8px"><input type="checkbox" name="${name}" ${checked ? 'checked' : ''}><span>${txt}${sub ? `<br><span class="muted tiny">${sub}</span>` : ''}</span></label>`;
  modal({
    titulo: '📤 Pasar los niños a una compañera', ok: 'Crear archivo',
    cuerpo: `<p class="muted" style="margin-top:0">Se crea un archivo cifrado <strong>solo con los datos de los niños</strong>. No lleva tu contraseña, tu nombre ni tus ajustes.</p>
      <div class="section-label">Qué niños</div>
      ${op('bajas', `Incluir también los que ya no están (${bajas})`, '', false)}
      <div class="section-label">Qué datos (las fichas con fotos, documentos y abandonos van siempre)</div>
      ${op('trat', 'Tratamientos y medicación', 'Tratamientos, tomas y medicación puntual')}
      ${op('sal', 'Salidas')}
      ${op('agenda', 'Recordatorios de esos niños', 'Citas, juzgado, médico…')}
      ${op('rec', 'Recuento diario', 'Comidas, sueño, ducha… de los últimos meses', false)}
      ${op('diario', 'Diario, ánimo y notas', 'Lo que has escrito tú de cada niño. Mira si quieres pasarlo.', false)}
      <div class="section-label">Contraseña del archivo</div>
      <p class="muted tiny" style="margin-top:0">Pon una <strong>distinta de la tuya</strong> y díselas a ella en persona, no por el mismo sitio por donde le mandes el archivo.</p>
      <div class="grid2"><div class="field"><input type="password" name="pw1" placeholder="Contraseña (mín. 6)" autocomplete="new-password"></div>
      <div class="field"><input type="password" name="pw2" placeholder="Repítela" autocomplete="new-password"></div></div>
      <p class="error" id="paq-err"></p>`,
    alAceptar: async dlg => {
      const f = dlg.querySelector('form').elements, err = dlg.querySelector('#paq-err');
      if (f.pw1.value.length < 6) { err.textContent = 'La contraseña debe tener al menos 6 caracteres.'; return false; }
      if (f.pw1.value !== f.pw2.value) { err.textContent = 'Las dos contraseñas no coinciden.'; return false; }
      const ninos = f.bajas.checked ? reales : activos, ids = new Set(ninos.map(n => n.id)), de = l => l.filter(x => ids.has(x.ninoId));
      const paq = { formatoPaquete: 1, paquete: true, creado: new Date().toISOString(), ninos, borrados: [],
        notas: f.diario.checked ? de(D.notas) : [], recordatorios: f.agenda.checked ? de(D.recordatorios) : [],
        registros: f.rec.checked ? de(D.registros) : [], tratamientos: f.trat.checked ? de(D.tratamientos) : [],
        tomas: f.trat.checked ? de(D.tomas) : [], salidas: f.sal.checked ? de(D.salidas) : [] };
      err.textContent = 'Cifrando…';
      await guardarYa();
      const r = await window.api.exportPaquete(paq, f.pw1.value);
      if (!r) { err.textContent = ''; return false; }
      modal({ titulo: '✅ Archivo creado', ok: 'Entendido', cuerpo: `<p style="margin-top:0">Con ${ninos.length} ${ninos.length === 1 ? 'niño' : 'niños'}. ${window.api.esWeb ? 'Está en la carpeta <strong>Descargas</strong>' : 'Está donde lo has guardado'} y se llama <strong>ninos-para-companera-….enc</strong>.</p>
        <p><strong>Qué tiene que hacer ella:</strong></p>
        <ol><li>Instalar la app y crear <strong>su propio cuaderno</strong> con su contraseña (si no lo tiene ya).</li>
        <li>Ir a <strong>Ajustes → Copias de seguridad → «Abrir una copia»</strong>, elegir el archivo y escribir la contraseña del archivo.</li>
        <li>Los niños se añaden a lo suyo. Sus ajustes y su contraseña no cambian.</li></ol>
        <p class="muted tiny">Pásaselo en mano o por un medio del centro, y bórralo de Descargas cuando lo tenga.</p>` });
    },
  });
}

// ======================= Parte de recuento por horas para Teams =======================
// «CENTRO … / fecha / 07:00: 113 menores / … / ABANDONOS: n / 1. Nombre desde el … a las …»
// Los números de cada hora se guardan en D.partes (uno por día) para ir completándolo durante el turno.
const HORAS_PARTE = ['07:00', '09:30', '12:30', '15:00', '17:00', '20:00', '22:00', '23:00', '03:00', '05:00'];
const minHP = h => { const [a, b] = h.split(':').map(Number); return (a < 7 ? a + 24 : a) * 60 + b; };
function diaParte(ahora = new Date()) { // de 07:00 a 06:59 del día siguiente es el mismo parte
  const d = new Date(ahora); if (d.getHours() < 7) d.setDate(d.getDate() - 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
function horaParteActual(ahora = new Date()) {
  const m = minHP(ahora.toTimeString().slice(0, 5));
  return HORAS_PARTE.reduce((x, h) => Math.abs(minHP(h) - m) < Math.abs(minHP(x) - m) ? h : x); // la más cercana
}
const parteDe = f => D.partes.find(p => p.fecha === f);
// Momento real (fecha y hora) de cada casilla del parte: 03:00 y 05:00 son ya del día siguiente
const momentoHP = (f, h) => `${minHP(h) >= 24 * 60 ? addDays(f, 1) : f}T${h}`;
// Quién ha entrado, se ha ido y ha vuelto entre la hora anterior del parte y esta.
// Sin hora apuntada cuenta en las 07:00 (el número de menores también lo resta desde primera hora).
function movimientosParte(f, h) {
  const i = HORAS_PARTE.indexOf(h);
  const desde = i > 0 ? momentoHP(f, HORAS_PARTE[i - 1]) : `${f}T05:00`, hasta = momentoHP(f, h);
  const dentro = (fe, ho) => { if (!fe) return false; const m = `${fe}T${ho || '07:00'}`; return m > desde && m <= hasta; };
  const ing = [], ab = [], re = [], orden = (a, b) => (a.h || '').localeCompare(b.h || '');
  for (const n of D.ninos) { if (n.ejemplo) continue;
    const ha = (n.alta || '').slice(11, 16).replace('00:00', ''); // 00:00 = sin hora apuntada
    if (n.alta && dentro(n.alta.slice(0, 10), ha)) ing.push({ n, h: ha });
    for (const x of n.abandonos || []) { if (dentro(x.fecha, x.hora)) ab.push({ n, h: x.hora }); if (x.vuelta && dentro(x.vuelta, x.horaVuelta)) re.push({ n, h: x.horaVuelta }); } }
  return { ing: ing.sort(orden), ab: ab.sort(orden), re: re.sort(orden) };
}
function eventosParte(f, h) {
  const m = movimientosParte(f, h);
  const bloque = (l, ico, uno, varios) => l.length ? [`${ico}${l.length} ${l.length === 1 ? uno : varios}`,
    ...l.map(x => `- ${nombreNino(x.n)}${x.n.ubicacion ? ` (${x.n.ubicacion})` : ''}${x.h ? ` a las ${x.h}` : ''}`)] : [];
  return [...bloque(m.ab, '🔴', 'abandono', 'abandonos'), ...bloque(m.re, '🟢', 'reingreso', 'reingresos'), ...bloque(m.ing, '🟣', 'nuevo ingreso', 'nuevos ingresos')];
}
// Notas debajo de cada hora: se ponen solas y se ponen al día si luego se apunta otro abandono, reingreso o ingreso.
// Lo que ha escrito o borrado la educadora no se toca (p.notasAuto guarda lo último que puso la app).
function autoNotasParte(p, f, actual) {
  p.notas ||= {}; p.notasAuto ||= {}; let cambio = false;
  const deAntes = t => t.split('\n').every(l => /^(🟣\d+ nuevos? ingresos?|🔴\d+ abandonos?|🟢Reingreso .+ \d+\.\d+h)$/u.test(l.trim())); // formato sin nombres (hasta la 1.44.0)
  for (const h of HORAS_PARTE.slice(0, HORAS_PARTE.indexOf(actual) + 1)) {
    const ev = eventosParte(f, h).join('\n'), nota = (p.notas[h] || '').trim(), antes = p.notasAuto[h] || '';
    if (ev === antes || (nota && nota !== antes && !deAntes(nota))) continue;
    if (ev) p.notas[h] = ev; else delete p.notas[h];
    p.notasAuto[h] = ev; cambio = true;
  }
  if (cambio) { p.mod = new Date().toISOString(); guardar(); }
}
// Cuántos han entrado, se han ido y han vuelto entre la hora anterior del parte y esta
function cambiosParte(f, h) {
  const m = movimientosParte(f, h); return { ing: m.ing.length, ab: m.ab.length, re: m.re.length };
}
// Menores en el centro en un momento dado ('YYYY-MM-DDTHH:MM'): los que estaban ingresados (sin baja)
// menos los que estaban en abandono. Un abandono resta hasta que vuelve o se le da de baja.
// Desde cuándo cuenta un niño en el centro: «Ingreso en este centro» de su ficha (n.alta, fecha y hora).
// Al crear la ficha se rellena con el momento actual, y se puede cambiar si ya estaba antes.
// «Fecha de entrada» (n.fechaLlegada) es la llegada a España: solo se usa si no hay ingreso apuntado.
function desdeCuandoCuenta(n) {
  if (n.alta) return n.alta.slice(0, 16);
  return n.fechaLlegada ? n.fechaLlegada + 'T00:00' : '';
}
function desgloseCentro(m) {
  const f = m.slice(0, 10), noCuentan = [], act = [];
  for (const n of D.ninos) {
    if (n.ejemplo) continue;
    if (n.baja && !(n.fechaBaja && n.fechaBaja > f)) { if (n.fechaBaja === f) noCuentan.push({ n, por: `baja el ${fmtNum(n.fechaBaja)}` }); continue; }
    const desde = desdeCuandoCuenta(n);
    if (desde && desde > m) { noCuentan.push({ n, por: n.alta ? `ingresa ${desde.slice(0, 10) === f ? 'a las ' + desde.slice(11, 16) : 'el ' + fmtNum(desde.slice(0, 10))} según su ficha (si ya estaba, cámbialo en su ficha → «Ingreso en este centro»)` : `fecha de entrada ${fmtNum(desde.slice(0, 10))}` }); continue; }
    act.push(n);
  }
  const fuera = act.filter(n => (n.abandonos || []).some(x => x.fecha && `${x.fecha}T${x.hora || '00:00'}` <= m
    && !(x.vuelta && `${x.vuelta}T${x.horaVuelta || '00:00'}` <= m)));
  return { act, fuera, noCuentan };
}
function enCentroEn(m) {
  const d = desgloseCentro(m);
  return { total: d.act.length, fuera: d.fuera.length, dentro: d.act.length - d.fuera.length };
}
// «¿De dónde sale este número?» para una hora del parte
function htmlDesglose(f, h) {
  const m = momentoHP(f, h), d = desgloseCentro(m), nom = n => esc(nombreNino(n)) + (n.ubicacion ? ` (${esc(n.ubicacion)})` : '');
  return `<strong>${h}:</strong> ${d.act.length} ingresados − ${d.fuera.length} en abandono = <strong>${d.act.length - d.fuera.length}</strong>`
    + (d.fuera.length ? `<br>🏃 En abandono a esa hora: ${d.fuera.map(nom).join(', ')}` : '')
    + (d.noCuentan.length ? `<br>➖ No cuentan a esa hora: ${d.noCuentan.map(x => `${nom(x.n)}: ${esc(x.por)}`).join('; ')}` : '');
}
// Las horas que tocan y están vacías (o que se rellenaron solas antes) se calculan con la app:
// ingresados − en abandono en ese momento. Las que has escrito tú no se tocan.
function autoRellenarParte(p, f, actual) {
  if (!actual) return [];
  autoNotasParte(p, f, actual);
  const hechas = [], hasta = HORAS_PARTE.indexOf(actual);
  const vacia = h => p.horas[h] === undefined || p.horas[h] === '';
  p.auto ||= {};
  for (let i = 0; i <= hasta; i++) {
    const h = HORAS_PARTE[i];
    if (!vacia(h) && !p.auto[h]) continue;
    const e = enCentroEn(momentoHP(f, h));
    if (!e.total) continue;
    const c = cambiosParte(f, h), v = e.dentro;
    if (p.horas[h] === String(v)) continue;
    p.horas[h] = String(v); p.auto[h] = true;
    hechas.push({ h, v, c });
  }
  if (hechas.length) { p.mod = new Date().toISOString(); guardar(); }
  return hechas;
}
// El último número del parte escrito a mano (hoy o ayer), para compararlo con lo que calcula la app
function ultimoManualParte(f) {
  for (const dia of [f, addDays(f, -1)]) { const p = parteDe(dia); if (!p) continue;
    for (const h of [...HORAS_PARTE].reverse()) { const v = p.horas[h];
      if (v !== undefined && v !== '' && !p.auto?.[h] && !isNaN(Number(v))) return { f: dia, h, v: Number(v) }; } }
  return null;
}
function cuentaCentro() {
  const act = D.ninos.filter(n => !n.baja && !n.ejemplo);
  const ab = act.filter(n => abandonoAbierto(n));
  return { dentro: act.length - ab.length, salida: act.filter(n => !abandonoAbierto(n) && salidaAbierta(n)).length, ab };
}
function textoParte(f, horas, notas = {}) {
  const cent = (D.ajustes.centro || '').trim();
  const cab = !cent ? 'CENTRO' : /^centro\b/i.test(cent) ? cent.toUpperCase() : 'CENTRO ' + cent.toUpperCase();
  const lineas = HORAS_PARTE.flatMap(h => { const v = horas[h], nota = (notas[h] || '').trim();
    // Como el parte real: una línea en blanco antes de cada hora
    return ['', v === undefined || v === '' ? `${h}:` : `${h}: ${v} menores`, ...(nota ? nota.split(/\r?\n/) : [])]; });
  const ab = cuentaCentro().ab.map(n => abandonoAbierto(n)).map(a => ({ a, n: D.ninos.find(x => (x.abandonos || []).includes(a)) }))
    .sort((x, y) => (x.a.fecha + x.a.hora).localeCompare(y.a.fecha + y.a.hora));
  return [cab, fmtNum(f), ...lineas, '', `ABANDONOS: ${ab.length}`,
    ...ab.map(({ a, n }, i) => `${i + 1}. ${nombreNino(n)}${n.ubicacion ? ` (${n.ubicacion})` : ''} desde el ${fmtNum(a.fecha)}${a.hora ? ` a las ${a.hora}` : ''}`)].join('\n');
}
function abrirParteTeams() {
  const f = diaParte(), actual = f === diaParte() ? horaParteActual() : '';
  let p = parteDe(f);
  if (!p) { p = { id: 'parte|' + f, fecha: f, horas: {} }; D.partes.push(p); }
  const c = cuentaCentro();
  const puedeCompartir = !!navigator.share;
  const auto = autoRellenarParte(p, f, actual);
  const txtCambio = x => [x.c.ing && `+${x.c.ing} ${x.c.ing === 1 ? 'ingreso' : 'ingresos'}`, x.c.re && `+${x.c.re} ${x.c.re === 1 ? 'reingreso' : 'reingresos'}`, x.c.ab && `−${x.c.ab} ${x.c.ab === 1 ? 'abandono' : 'abandonos'}`].filter(Boolean).join(', ');
  modal({
    titulo: '📋 Parte de recuento para Teams', ok: '📋 Copiar texto',
    cuerpo: `<p class="muted" style="margin-top:0">Apunta cuántos menores hay en cada hora; se queda guardado y vas completándolo durante el día. Al abrirlo, la hora que toca se rellena sola con el número anterior y los cambios que tengas apuntados (ingresos, abandonos, reingresos). Los abandonos salen solos de la app.</p>
      <div class="parte-info">En la app ahora: <strong>${c.dentro + c.ab.length}</strong> ingresados − <strong>${c.ab.length}</strong> en abandono = <strong>${c.dentro}</strong> en el centro${c.salida ? ` (de ellos ${c.salida} de salida)` : ''}</div>
      ${(() => { const m = ultimoManualParte(f); if (!m) return '';
        const calc = enCentroEn(momentoHP(m.f, m.h)).dentro; if (calc === m.v) return '';
        return `<div class="ab-aviso">⚠ ${m.f === f ? '' : 'Ayer '}a las ${m.h} pusiste <strong>${m.v}</strong> y la app calcula <strong>${calc}</strong> para esa hora. ${calc < m.v ? 'Puede que falten fichas de niños en la app.' : 'Puede que falten abandonos por apuntar o bajas por registrar.'} Mientras no cuadre, revisa los números que se rellenan solos.</div>`; })()}
      ${auto.length ? `<div class="parte-auto">✨ Rellenado solo: ${auto.map(x => `<strong>${x.h}</strong> → ${x.v}${txtCambio(x) ? ` (${txtCambio(x)})` : ''}`).join(' · ')}. Son los ingresados menos los que están en abandono a esa hora. Si no cuadra con el recuento, cámbialo.</div>` : ''}
      <div class="parte-horas">${HORAS_PARTE.map(h => `<label class="parte-h ${h === actual ? 'ahora' : ''} ${auto.some(x => x.h === h) ? 'auto' : ''}"><span>${h}${h === actual ? ' · ahora' : ''}</span>
        <input type="number" inputmode="numeric" min="0" data-h="${h}" value="${esc(p.horas[h] ?? '')}" placeholder="—"></label>`).join('')}</div>
      ${actual ? `<div class="row" style="margin:8px 0 12px"><button type="button" class="btn small" id="parte-rellenar">Poner ${c.dentro} a las ${actual}</button>
        ${HORAS_PARTE.some(h => p.horas[h] !== undefined && p.horas[h] !== '') ? `<button type="button" class="btn small" id="parte-repetir">Repetir el último número</button>` : ''}</div>` : ''}
      <details class="parte-desglose"><summary>🔍 ¿De dónde sale el número de las <span class="pd-h">${actual || '07:00'}</span>?</summary><div class="muted tiny" id="parte-desglose"></div></details>
      <div class="field" style="margin-bottom:10px"><label>Notas debajo de las <span id="parte-nota-h">${actual || '07:00'}</span> <span class="muted tiny">(toca otra hora para cambiar)</span></label>
        <textarea id="parte-nota" rows="3" style="min-height:84px" placeholder="Vacío. Escribe lo que ha pasado a esta hora, o pulsa ✨ abajo."></textarea>
        <div class="row" style="margin-top:6px;align-items:center"><button type="button" class="btn small" id="parte-eventos">✨ Poner lo que ha pasado (según la app)</button><span class="muted tiny" id="parte-eventos-info"></span></div></div>
      <textarea id="parte-txt" style="min-height:260px;font-family:inherit"></textarea>
      <p class="muted tiny" style="margin:6px 0 0">Puedes retocar el texto antes de copiarlo.</p>
      ${puedeCompartir ? '<div class="row" style="margin-top:12px"><button type="button" class="btn primary" id="parte-compartir">📤 Compartir</button></div>' : ''}`,
    alAbrir: dlg => {
      const txt = dlg.querySelector('#parte-txt');
      p.notas ||= {};
      let sel = actual || '07:00';
      const pintar = () => { txt.value = textoParte(f, p.horas, p.notas); };
      const notaEl = dlg.querySelector('#parte-nota');
      const elegir = h => {
        sel = h; dlg.querySelector('#parte-nota-h').textContent = h; notaEl.value = p.notas[h] || '';
        dlg.querySelector('.pd-h').textContent = h; dlg.querySelector('#parte-desglose').innerHTML = htmlDesglose(f, h);
        dlg.querySelectorAll('.parte-h').forEach(l => l.classList.toggle('sel', l.querySelector('input').dataset.h === h));
        const ev = eventosParte(f, h); dlg.querySelector('#parte-eventos-info').textContent = ev.length ? ev.join(' · ') : 'La app no tiene nada apuntado en ese rato.';
        dlg.querySelector('#parte-eventos').disabled = !ev.length;
      };
      notaEl.addEventListener('input', () => { if (notaEl.value.trim()) p.notas[sel] = notaEl.value; else delete p.notas[sel]; p.mod = new Date().toISOString(); guardar(); pintar(); });
      dlg.querySelector('#parte-eventos').addEventListener('click', () => {
        const ev = eventosParte(f, sel).filter(l => !(notaEl.value || '').includes(l));
        notaEl.value = [notaEl.value.trim(), ...ev].filter(Boolean).join('\n'); notaEl.dispatchEvent(new Event('input'));
      });
      dlg.querySelectorAll('[data-h]').forEach(i => i.addEventListener('focus', () => elegir(i.dataset.h)));
      elegir(sel);
      const fijar = (h, v) => { if (v === '' || v === null) delete p.horas[h]; else p.horas[h] = String(v); if (p.auto) delete p.auto[h]; p.mod = new Date().toISOString(); guardar(); };
      dlg.querySelectorAll('[data-h]').forEach(i => i.addEventListener('input', () => { fijar(i.dataset.h, i.value.trim()); pintar(); }));
      const poner = v => { const i = dlg.querySelector(`[data-h="${actual}"]`); i.value = v; fijar(actual, v); pintar(); };
      dlg.querySelector('#parte-rellenar')?.addEventListener('click', () => poner(c.dentro));
      dlg.querySelector('#parte-repetir')?.addEventListener('click', () => { const ult = [...HORAS_PARTE].reverse().find(h => minHP(h) < minHP(actual) && p.horas[h]); if (ult) poner(p.horas[ult]); });
      dlg.querySelector('#parte-compartir')?.addEventListener('click', async () => {
        try { await navigator.share({ text: txt.value }); dlg.close(); } catch (e) { if (e.name !== 'AbortError') toast('No se ha podido compartir. Usa «Copiar texto».'); }
      });
      pintar();
      setTimeout(() => dlg.querySelector(`[data-h="${actual}"]`)?.focus(), 50);
    },
    alAceptar: async dlg => {
      const ok = await copiarTexto(dlg.querySelector('#parte-txt').value);
      toast(ok ? 'Parte copiado: pégalo en Teams' : 'No se ha podido copiar; selecciónalo y cópialo a mano');
      return ok ? undefined : false;
    },
  });
}

// ======================= Resumen para el cambio de turno (relevo) =======================
// Texto para pasar a la compañera que entra: quién falta, qué ha pasado en el turno y qué queda pendiente.
const fechaHoraDe = (f, h) => f ? new Date(`${f}T${h || '00:00'}:00`) : null;
function textoRelevo(horasTurno) {
  const ahora = new Date(), desde = new Date(ahora - horasTurno * 3600000), hoy = hoyISO();
  const enTurno = d => d && d >= desde && d <= ahora;
  const hm = d => d.toTimeString().slice(0, 5);
  const cama = n => n.ubicacion ? ` (${n.ubicacion})` : '';
  const act = D.ninos.filter(n => !n.baja);
  const c = cuentaCentro();
  const cent = (D.ajustes.centro || '').trim();
  const out = [`RELEVO${cent ? ' · ' + cent.toUpperCase() : ''} · ${fmtNum(hoy)} ${hm(ahora)}`];
  if (D.ajustes.educadora) out.push(`Educadora: ${D.ajustes.educadora}`);
  out.push(`Turno: desde las ${hm(desde)}${desde.toDateString() !== ahora.toDateString() ? ' de ayer' : ''}`, '',
    `👥 En el centro: ${c.dentro}${c.salida ? ` (${c.salida} de salida)` : ''} · 🏃 En abandono: ${c.ab.length}`);
  const sec = (titulo, lineas) => { if (lineas.length) out.push('', titulo, ...lineas.map(l => '- ' + l)); };
  // Abandonos abiertos
  sec('🏃 ABANDONOS SIN VOLVER', c.ab.sort(porCama).map(n => { const a = abandonoAbierto(n);
    return `${nombreNino(n)}${cama(n)} desde el ${cuandoAb(a)} (${tiempoFuera(a)})${a.policia ? '' : ' · ⚠ Policía sin avisar'}`; }));
  // Lo que ha pasado en el turno
  sec('🔴 SE HAN IDO EN EL TURNO', act.flatMap(n => (n.abandonos || []).filter(a => enTurno(fechaHoraDe(a.fecha, a.hora))).map(a => `${nombreNino(n)}${cama(n)} a las ${a.hora}${a.nota ? ' · ' + a.nota : ''}`)));
  sec('🟢 HAN VUELTO EN EL TURNO', act.flatMap(n => (n.abandonos || []).filter(a => a.vuelta && enTurno(fechaHoraDe(a.vuelta, a.horaVuelta))).map(a => `${nombreNino(n)}${cama(n)} a las ${a.horaVuelta}`)));
  sec('🟣 INGRESOS EN EL TURNO', D.ninos.filter(n => n.alta && enTurno(new Date(n.alta))).map(n => `${nombreNino(n)}${cama(n)}${n.procedencia ? ' · de ' + n.procedencia : ''}`));
  sec('⚪ BAJAS DE HOY', D.ninos.filter(n => n.baja && n.fechaBaja === hoy).map(n => `${nombreNino(n)}${n.motivoBaja ? ' · ' + n.motivoBaja : ''}`));
  // Salidas en curso
  const grupos = new Map();
  for (const s of D.salidas.filter(s => !s.vuelta && nino(s.ninoId) && !nino(s.ninoId).baja)) { const k = s.grupo || s.id; if (!grupos.has(k)) grupos.set(k, []); grupos.get(k).push(s); }
  sec('🚶 DE SALIDA AHORA', [...grupos.values()].map(g => `${g[0].motivo || 'Salida'} desde las ${g[0].hora}${g[0].con ? ' con ' + g[0].con : ''}: ${g.map(s => nombreNino(nino(s.ninoId)) + cama(nino(s.ninoId))).join(', ')}`));
  // Medicación
  const med = [];
  for (const x of D.tomas.filter(x => x.tratId === 'puntual' && enTurno(fechaHoraDe(x.fecha, x.hora)))) { const n = nino(x.ninoId); if (n) med.push(`Dado: ${nombreNino(n)}${cama(n)} · ${textoPuntual(x)} a las ${x.hora}${x.motivo ? ' (' + x.motivo + ')' : ''}`); }
  const prog = tomasDelDia(hoy, act), minAhora = ahoraMin();
  for (const t of prog.filter(t => !t.x && aMin(t.prog) < minAhora && enTurno(fechaHoraDe(hoy, t.prog)))) med.push(`⚠ Sin apuntar: ${nombreNino(t.n)}${cama(t.n)} · ${t.t.med} de las ${t.prog}`);
  for (const t of prog.filter(t => !t.x && aMin(t.prog) >= minAhora)) med.push(`Pendiente: ${nombreNino(t.n)}${cama(t.n)} · ${t.t.med}${t.t.dosis ? ' ' + t.t.dosis : ''} a las ${t.prog}`);
  sec('💊 MEDICACIÓN', med);
  // Incidencias escritas en el turno
  sec('⚠️ INCIDENCIAS', D.notas.filter(x => x.incidencia && enTurno(new Date(x.creado || `${x.fecha}T12:00`))).map(x => { const n = nino(x.ninoId), t = (x.texto || '').replace(/\s+/g, ' ').trim();
    return `${n ? nombreNino(n) + cama(n) : 'General'}: ${t.length > 160 ? t.slice(0, 157) + '…' : t}`; }));
  // Pendiente de la agenda (hoy lo que queda y mañana)
  const man = addDays(hoy, 1);
  sec('📅 PENDIENTE', D.recordatorios.filter(r => !r.hecho && (r.fecha === man || (r.fecha === hoy && (!r.hora || aMin(r.hora) >= minAhora)) || (r.fecha < hoy && r.fecha >= addDays(hoy, -7))))
    .sort((a, b) => (a.fecha + (a.hora || '')).localeCompare(b.fecha + (b.hora || '')))
    .map(r => { const n = r.ninoId && nino(r.ninoId); return `${r.fecha < hoy ? '⚠ atrasado ' + fmtNum(r.fecha) : r.fecha === hoy ? 'Hoy' : 'Mañana'}${r.hora ? ' ' + r.hora : ''} · ${r.titulo}${n ? ' (' + nombreNino(n) + ')' : ''}`; }));
  if (out.length <= 5) out.push('', 'Sin novedades en el turno.');
  return out.join('\n');
}
function abrirRelevo() {
  const puedeCompartir = !!navigator.share;
  let horas = Number(localStorage.getItem('relevo-horas')) || 8;
  modal({
    titulo: '🔁 Resumen para el relevo', ok: '📋 Copiar texto',
    cuerpo: `<p class="muted" style="margin-top:0">Lo importante del turno para pasárselo a la compañera que entra. Sale de lo que has apuntado en la app; revísalo y añade lo que falte.</p>
      <div class="field" style="max-width:280px"><label>Mi turno ha durado</label><select id="relevo-horas">${[6, 7, 8, 10, 12, 24].map(h => `<option value="${h}" ${h === horas ? 'selected' : ''}>las últimas ${h} horas</option>`).join('')}</select></div>
      <textarea id="relevo-txt" style="min-height:300px;font-family:inherit"></textarea>
      ${puedeCompartir ? '<div class="row" style="margin-top:12px"><button type="button" class="btn primary" id="relevo-compartir">📤 Compartir</button></div>' : ''}`,
    alAbrir: dlg => {
      const txt = dlg.querySelector('#relevo-txt'), sel = dlg.querySelector('#relevo-horas');
      const pintar = () => { txt.value = textoRelevo(horas); };
      sel.addEventListener('change', () => { horas = Number(sel.value); localStorage.setItem('relevo-horas', horas); pintar(); });
      dlg.querySelector('#relevo-compartir')?.addEventListener('click', async () => {
        try { await navigator.share({ text: txt.value }); dlg.close(); } catch (e) { if (e.name !== 'AbortError') toast('No se ha podido compartir. Usa «Copiar texto».'); }
      });
      pintar();
    },
    alAceptar: async dlg => {
      const ok = await copiarTexto(dlg.querySelector('#relevo-txt').value);
      toast(ok ? 'Relevo copiado: pégalo en Teams' : 'No se ha podido copiar; selecciónalo y cópialo a mano');
      return ok ? undefined : false;
    },
  });
}

// ======================= Pegar ficha de ingreso desde Teams =======================
// «Traslado procedente de Giralda traído por CNP» → «Giralda». Admite faltas («procendente») y corta
// lo que va detrás del centro (traído por…, acompañado de…, el día…, a las…).
function procedenciaDe(t) {
  const m = /\bproc[a-zñ]{0,5}d[a-zñ]{0,3}nte\s+(?:de\s+|del\s+|desde\s+)?([^\n\r]+)/i.exec(t || '');
  if (!m) return '';
  return m[1].split(/\s+(?:tra[ií]d[oa]s?|trasladad[oa]s?|llevad[oa]s?|acompa[ñn]ad[oa]s?|por|con|el d[ií]a|a las|sobre las|hoy|ayer)\b|[,(.;:–—]|\s-\s/i)[0].trim();
}
// Entiende textos tipo: «nombre: adam atlantida, fecha nacimiento: 05/09/2012, lugar de nacimiento: fes,
// fecha de entrada: 01/12/2026, documentación: pasaporte, reseñado: si, ubicación: 54a». Varios niños = varios «nombre:».
const sinTildes = s => (s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
function claveCampo(etq) {
  const e = sinTildes(etq).replace(/[^a-z ]/g, ' ').replace(/\s+/g, ' ').trim();
  if (/procedencia|procede de|centro (de )?(origen|anterior)/.test(e)) return 'procedencia';
  if (/^(traid[oa]|trasladad[oa]|acompanad[oa]|llevad[oa])( por)?$|^quien (lo|la) (trajo|trae)/.test(e)) return 'traidoPor';
  if (/lugar( de)? n|nacid[oa] en|ciudad/.test(e)) return 'lugarNacimiento';
  // admite erratas: «F.nscimiento», «F nac», «Fecha nacim.»…
  if (/^(f|fecha|fec|fch|fha)( de)? ?n[a-z]*$|nacimiento|nascimiento|nscimiento/.test(e)) return 'fechaNacimiento';
  if (/^(f|fecha|fec|fch|fha)( de)? ?(e|entr|entrada|ingreso|llegada)[a-z]*$|^entrada$|^ingreso$|^llegada$/.test(e)) return 'fechaLlegada';
  if (/^doc/.test(e)) return 'documentacion';
  if (/^rese/.test(e)) return 'resenado';
  if (/^ubic|^cama$|^litera$|^habitacion$/.test(e)) return 'ubicacion';
  if (/nacionalidad|^pais$/.test(e)) return 'pais';
  if (/^(nombre|nombre y apellidos|nombre completo|menor)$/.test(e)) return 'nombre';
  return null;
}
function fechaDeTexto(s) {
  const m = /(\d{1,2})\s*[\/\-.]\s*(\d{1,2})\s*[\/\-.]\s*(\d{2,4})/.exec(s || '');
  if (!m) return '';
  let [, d, mes, a] = m; if (a.length === 2) a = (Number(a) > 40 ? '19' : '20') + a;
  if (Number(mes) > 12 || Number(d) > 31 || !Number(mes) || !Number(d)) return '';
  return `${a}-${mes.padStart(2, '0')}-${d.padStart(2, '0')}`;
}
const capitalizar = s => s.toLowerCase().replace(/(^|[\s\-'])\p{L}/gu, c => c.toUpperCase());
// Erratas habituales de lugares → nombre correcto
const ALIAS_LUGAR = { fes: 'Fez', fest: 'Fez', fez: 'Fez', fess: 'Fez', tanger: 'Tánger', tanja: 'Tánger', tetuan: 'Tetuán', tetouan: 'Tetuán',
  castillejos: 'Castillejos (Fnideq)', fnideq: 'Castillejos (Fnideq)', fnidek: 'Castillejos (Fnideq)', rincon: "Rincón (M'diq)", mdiq: "Rincón (M'diq)",
  alhucemas: 'Alhucemas', hoceima: 'Alhucemas', alhoceima: 'Alhucemas', kenitra: 'Kenitra', oujda: 'Uchda', meknes: 'Mequinez', chefchaouen: 'Chauen', xauen: 'Chauen',
  larache: 'Larache', nador: 'Nador', casablanca: 'Casablanca', casa: 'Casablanca', rabat: 'Rabat', sale: 'Salé', marrakech: 'Marrakech', agadir: 'Agadir', taza: 'Taza' };
function distancia(a, b) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++)
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[a.length][b.length];
}
function lugarConocido(txt) {
  const k = sinTildes(txt).replace(/[^a-z]/g, '');
  if (!k) return null;
  if (ALIAS_LUGAR[k]) return ALIAS_LUGAR[k];
  const exacto = LUGARES.find(l => sinTildes(l).replace(/[^a-z]/g, '').startsWith(k));
  if (exacto && k.length >= 3) return exacto;
  if (k.length >= 4) { const cerca = LUGARES.find(l => distancia(sinTildes(l.split(' ')[0]).replace(/[^a-z]/g, ''), k) <= 1); if (cerca) return cerca; }
  return null;
}
// Fecha del encabezado de Teams/WhatsApp: «[11/12, 21:20] Nombre:» o «11/12/2026 21:20»
function fechaMensaje(trozo) {
  const ms = [...trozo.matchAll(/\[?(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?,?\s+\d{1,2}:\d{2}\]?/g)];
  const m = ms[ms.length - 1]; if (!m) return '';
  const hoy = new Date();
  let a = m[3] ? (m[3].length === 2 ? '20' + m[3] : m[3]) : String(hoy.getFullYear());
  let iso = `${a}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  if (!m[3] && iso > hoyISO()) iso = `${Number(a) - 1}${iso.slice(4)}`;
  return Number(m[2]) <= 12 && Number(m[1]) <= 31 ? iso : '';
}
function leerTeams(texto) {
  texto = (texto || '').replace(/ /g, ' ');
  const re = /([A-Za-zÁÉÍÓÚÜáéíóúüÑñ.][A-Za-zÁÉÍÓÚÜáéíóúüÑñ. ]{1,30}?)[ \t]*[:=][ \t]*/g;
  // Si no hay coma entre campos («nombre: adam atlantida fecha nacimiento: …») la etiqueta capturada
  // arrastra palabras del valor anterior: se quitan las del principio que no son de etiqueta.
  const VOCAB = new Set('nombre y apellidos completo fecha f fec fch de del nacimiento nac lugar entrada ingreso llegada documentacion documentos documento resenado resenada resena ubicacion cama litera habitacion pais nacionalidad menor ciudad procedencia nacido nacida en centro origen anterior traido traida acompanado acompanada trasladado trasladada'.split(' '));
  const marcas = [];
  let m;
  while ((m = re.exec(texto))) {
    const palabras = m[1].trim().split(/\s+/);
    let i = 0;
    while (i < palabras.length - 1 && !VOCAB.has(sinTildes(palabras[i]).replace(/\./g, ''))) i++;
    const etq = palabras.slice(i).join(' '), k = claveCampo(etq);
    if (k) marcas.push({ k, desde: m.index + m[0].length, inicio: m.index + m[0].indexOf(palabras[i]) });
  }
  const crudas = [];
  let actual = null, finAnterior = 0;
  marcas.forEach((mk, i) => {
    const fin = i + 1 < marcas.length ? marcas[i + 1].inicio : texto.length;
    const valor = texto.slice(mk.desde, fin).split(/\r?\n/)[0].replace(/[\s,;·|]+$/, '').trim();
    if (mk.k === 'nombre' || !actual) {
      const antes = texto.slice(finAnterior, mk.inicio);
      actual = { _fechaMsg: fechaMensaje(antes), _procede: procedenciaDe(antes), _traido: traidoPorDe(antes) };
      crudas.push(actual);
    }
    if (valor && !(mk.k in actual)) actual[mk.k] = valor;
    // Lo que haya después de la línea del valor (p. ej. «Nuevo ingreso procedente de…» del siguiente mensaje) cuenta para el siguiente
    const salto = texto.slice(mk.desde, fin).search(/\r?\n/);
    finAnterior = salto < 0 ? fin : mk.desde + salto;
  });
  const fichas = crudas.filter(f => f.nombre || f.fechaNacimiento || f.ubicacion).map(f => {
    const n = { id: uid(), contactos: [], documentos: [], objetivos: [] };
    if (f.nombre) n.nombre = capitalizar(f.nombre);
    if (f.fechaNacimiento) {
      n.fechaNacimiento = fechaDeTexto(f.fechaNacimiento);
      const anio = !n.fechaNacimiento && /\b(19[89]\d|20[0-3]\d)\b/.exec(f.fechaNacimiento);
      if (anio) n.anioNacimiento = anio[1]; // «2014 (pendiente)»: solo se sabe el año
    }
    n.fechaLlegada = fechaDeTexto(f.fechaLlegada) || f._fechaMsg || '';
    if (f.lugarNacimiento) {
      const [lugar, pais] = f.lugarNacimiento.split(/\s*[,(]\s*/);
      const conocido = lugarConocido(lugar);
      n.lugarNacimiento = conocido || capitalizar(lugar);
      if (pais) n.pais = capitalizar(pais.replace(/\)$/, ''));
      else if (conocido) n.pais = 'Marruecos';
    }
    if (f.pais) n.pais = capitalizar(f.pais);
    if (f.ubicacion) n.ubicacion = f.ubicacion.toUpperCase().replace(/\s+/g, '');
    if (f.resenado) {
      const r = sinTildes(f.resenado);
      n.resenado = /^(si|s|x|ok|hecho|yes)\b/.test(r) ? 'Sí' : /^no\b/.test(r) ? 'No' : /pend/.test(r) ? 'Pendiente' : '';
      const fr = fechaDeTexto(f.resenado); if (fr) { n.fechaResena = fr; n.resenado ||= 'Sí'; }
      // «Reseñado: Z5516877X» → está reseñado y ese es su NIE
      const nie = nieDeTexto(f.resenado); if (nie) { n.nie = nie; n.resenado ||= 'Sí'; }
    }
    if (f.documentacion && !/^(no|ninguna?|sin\b|nada|-)/.test(sinTildes(f.documentacion))) {
      n.documentos = f.documentacion.split(/\s*(?:,|;|\by\b|\+)\s*/).filter(Boolean).map(p => {
        const s = sinTildes(p);
        const tipo = /pasaporte/.test(s) ? 'Pasaporte' : /\bnie\b|\btie\b|residencia/.test(s) ? 'NIE / TIE'
          : /tarjeta sanitaria|sip|cip/.test(s) ? 'Tarjeta sanitaria' : /empadron/.test(s) ? 'Empadronamiento'
          : /cedula/.test(s) ? 'Cédula de inscripción' : 'Otro';
        return { tipo, nota: tipo === 'Otro' ? p : '', caducidad: '' };
      });
    }
    if (f.procedencia || f._procede) n.procedencia = f.procedencia || f._procede;
    if (f.traidoPor || f._traido) n.traidoPor = quienTrajo(f.traidoPor) || f._traido;
    return n;
  });
  // Lista de abandonos del parte: «1. Nombre Apellido desde 11/12/2026 a las 15:15»
  const abandonos = [];
  const bloque = /abandonos?\s*:?[^\n]*\n([\s\S]*)/i.exec(texto);
  if (bloque) for (const l of bloque[1].split(/\r?\n/)) {
    const a = /^\s*\d+\s*[.)-]\s*(.+?)\s+(?:desde(?:\s+el)?|el|-)\s+(\d{1,2}\s*\/\s*\d{1,2}\s*\/\s*\d{2,4})(?:\s+a\s+las\s+(\d{1,2}[:.]\d{2}))?/i.exec(l);
    if (a) abandonos.push({ nombre: a[1].replace(/\s*\([^)]*\)/g, '').trim(), fecha: fechaDeTexto(a[2]), hora: (a[3] || '').replace('.', ':') });
    else if (/^\s*\[\d/.test(l)) break; // empieza otro mensaje
  }
  // «🟢Reingreso Ismael El Yebiri 16.25h»
  const reingresos = [];
  for (const m of texto.matchAll(/reingreso\s+(?:de(?:l)?\s+(?:menor\s+)?)?([^\n\d(]+?)\s+(?:\([^)\n]*\)\s*)?(\d{1,2})[:.](\d{2})\s*h?/gi))
    reingresos.push({ nombre: m[1].trim(), hora: `${m[2].padStart(2, '0')}:${m[3]}` });
  // «🟢2 reingresos» y debajo «- Nombre (cama) a las 16:25»
  for (const b of texto.matchAll(/\d+\s*reingresos?[ \t]*\r?\n((?:[ \t]*-[^\n]*(?:\n|$))+)/gi)) for (const l of b[1].split(/\r?\n/)) {
    const m = /^\s*-\s*(.+?)\s*(?:\([^)]*\)\s*)?a las (\d{1,2})[:.](\d{2})/i.exec(l);
    if (m) reingresos.push({ nombre: m[1].trim(), hora: `${m[2].padStart(2, '0')}:${m[3]}` });
  }
  return { fichas, abandonos, reingresos };
}
// Busca un niño del cuaderno por nombre (sin tildes, mayúsculas ni orden de palabras)
function buscarPorNombre(nombre) {
  const p = sinTildes(nombre).split(/\s+/).filter(Boolean);
  if (!p.length) return null;
  const c = D.ninos.filter(x => { const q = sinTildes(x.nombre).split(/\s+/); return p.every(w => q.includes(w)) && q.length === p.length; });
  return c.length === 1 ? c[0] : null;
}
function abrirPegarTeams() {
  let res = { fichas: [], abandonos: [], reingresos: [] }, foto = null;
  const existe = n => n.nombre && !!buscarPorNombre(n.nombre);
  const pintar = dlg => {
    const v = dlg.querySelector('#teams-vista');
    if (!res.fichas.length && !res.abandonos.length && !res.reingresos.length) { v.innerHTML = '<p class="muted">Cuando pegues el texto, aquí verás lo que la app ha entendido.</p>'; return; }
    const fichas = res.fichas.map(n => `<div class="card" style="padding:12px 14px;margin-top:10px">
      <strong>${esc(n.nombre || '(sin nombre)')}</strong> ${existe(n) ? '<span class="chip amber">Ya existe: no se creará</span>' : '<span class="chip teal">Nueva ficha</span>'}
      <dl style="margin-top:8px">${[['Fecha de nacimiento', textoNacimiento(n)], ['Lugar de nacimiento', [n.lugarNacimiento, n.pais].filter(Boolean).join(', ')],
        ['Fecha de entrada', fmtNum(n.fechaLlegada)], ['Documentación', textoDocs(n)], ['Reseñado', textoResena(n)], ['Ubicación (cama)', textoCama(n.ubicacion)],
        ['Centro de procedencia', n.procedencia], ['Traído por', n.traidoPor]]
        .map(([k, x]) => `<dt>${k}</dt><dd>${x ? esc(x) : '<span class="muted">—</span>'}</dd>`).join('')}</dl></div>`).join('');
    const ab = res.abandonos.length ? `<div class="section-label" style="margin-top:16px">Abandonos en el mensaje</div>` + res.abandonos.map((a, i) => {
      const n = buscarPorNombre(a.nombre);
      const cuando = `${fmtNum(a.fecha)}${a.hora ? ' a las ' + a.hora : ''}`;
      if (!n) return `<p class="muted tiny" style="margin:6px 0">${esc(a.nombre)} (${esc(cuando)}) — no está en tu cuaderno.</p>`;
      if (n.baja) return `<p class="muted tiny" style="margin:6px 0">${esc(n.nombre)} — ya tiene registrada la salida.</p>`;
      if (abandonoAbierto(n)) return `<p class="muted tiny" style="margin:6px 0">${esc(n.nombre)} — ya tiene apuntado un abandono sin vuelta (desde ${esc(cuandoAb(abandonoAbierto(n)))}).</p>`;
      return `<label class="check"><input type="checkbox" data-ab="${i}" checked> Apuntar el abandono de <strong>${esc(n.nombre)}</strong> el ${esc(cuando)}</label>`;
    }).join('') : '';
    const re = res.reingresos.length ? `<div class="section-label" style="margin-top:16px">Reingresos en el mensaje</div>` + res.reingresos.map((x, i) => {
      const n = buscarPorNombre(x.nombre);
      if (!n) return `<p class="muted tiny" style="margin:6px 0">${esc(x.nombre)} (${esc(x.hora)}) — no está en tu cuaderno.</p>`;
      if (!abandonoAbierto(n)) return `<p class="muted tiny" style="margin:6px 0">${esc(n.nombre)} — no tiene ningún abandono abierto.</p>`;
      return `<label class="check"><input type="checkbox" data-re="${i}" checked> Marcar que <strong>${esc(n.nombre)}</strong> ha vuelto a las ${esc(x.hora)}</label>`;
    }).join('') : '';
    v.innerHTML = fichas + ab + re;
    const nuevas = res.fichas.filter(n => !existe(n)).length;
    dlg.querySelector('#teams-foto-nota').textContent = !foto ? '' : nuevas === 1 ? 'Esta foto se pondrá en la ficha nueva.' : nuevas > 1 ? 'Hay varias fichas: la foto no se pondrá (pégala luego en «Editar ficha»).' : 'Pega también el texto del ingreso.';
  };
  modal({
    titulo: '📋 Pegar desde Teams', ok: 'Aplicar',
    cuerpo: `<p class="muted" style="margin-top:0">En Teams, copia los mensajes (de ingreso o el parte con los abandonos) y pégalos aquí. Revisa lo que ha entendido antes de aplicar. Después podrás corregir cualquier dato en «Editar ficha».</p>
      <div class="row" style="align-items:center;margin-bottom:10px"><button type="button" class="btn small" id="teams-pegar-foto">📋 Pegar foto</button>
        <span id="teams-foto"></span><span class="muted tiny" id="teams-foto-nota">Si tienes la foto, cópiala en Teams («Copiar imagen») y pégala aquí.</span></div>
      <textarea id="teams-texto" style="min-height:120px" placeholder="Nuevo ingreso procedente de …&#10;Nombre: Adam Atlantida&#10;F.nacimiento: 5/09/2012&#10;Lugar nacimiento: Fez&#10;F.entrada:&#10;Documentación:&#10;Reseñado:&#10;Ubicación: 54A"></textarea>
      <div id="teams-vista"></div>`,
    alAbrir: dlg => {
      const ta = dlg.querySelector('#teams-texto');
      ta.addEventListener('input', () => { res = leerTeams(ta.value); pintar(dlg); });
      const ponerFoto = url => { foto = url; dlg.querySelector('#teams-foto').innerHTML = `<img src="${esc(url)}" alt="" class="teams-foto">`; pintar(dlg); };
      dlg.querySelector('#teams-pegar-foto').addEventListener('click', async () => { const url = await fotoDelPortapapeles(); if (url) ponerFoto(url); });
      escucharPegarFoto(dlg, ponerFoto);
      pintar(dlg);
    },
    alAceptar: dlg => {
      const nuevas = res.fichas.filter(n => !existe(n));
      const salidas = [...dlg.querySelectorAll('[data-ab]:checked')].map(c => res.abandonos[c.dataset.ab]);
      const vueltas = [...dlg.querySelectorAll('[data-re]:checked')].map(c => res.reingresos[c.dataset.re]);
      for (const x of vueltas) { const n = buscarPorNombre(x.nombre), ab = n && abandonoAbierto(n); if (ab) { ab.vuelta = hoyISO(); ab.horaVuelta = x.hora; ab.notaVuelta = 'Reingreso (parte de Teams)'; } }
      if (!nuevas.length && !salidas.length && !vueltas.length) { toast(res.fichas.length ? 'Esos niños ya existen' : 'No se ha encontrado ningún dato. Revisa el texto pegado.'); return false; }
      if (foto && nuevas.length === 1) { nuevas[0].foto = foto; nuevas[0].fechaFoto = hoyISO(); }
      for (const n of nuevas) { n.fechaLlegada ||= hoyISO(); n.alta = `${hoyISO()}T${ahoraHM()}`; D.ninos.push(n); }
      for (const a of salidas) {
        const n = buscarPorNombre(a.nombre); if (!n || n.baja || abandonoAbierto(n)) continue;
        (n.abandonos ||= []).push({ id: uid(), fecha: a.fecha || hoyISO(), hora: a.hora || '', nota: 'Apuntado desde el parte de Teams' });
      }
      guardar();
      const partes = [];
      if (nuevas.length) partes.push(nuevas.length === 1 ? '1 ficha creada' : `${nuevas.length} fichas creadas`);
      if (salidas.length) partes.push(salidas.length === 1 ? '1 abandono apuntado' : `${salidas.length} abandonos apuntados`);
      if (vueltas.length) partes.push(vueltas.length === 1 ? '1 reingreso' : `${vueltas.length} reingresos`);
      toast(partes.join(' · '));
      if (nuevas.length === 1 && !salidas.length) irANino(nuevas[0].id, 'ficha'); else { S.view = 'ninos'; render(); }
    },
  });
}

// ======================= Mensaje de ingreso para Teams =======================
// Mismo formato que los mensajes de ingreso que se mandan en Teams
function mensajeTeams(n) {
  return [
    `🟣Nuevo ingreso${n.procedencia ? ' procedente de ' + n.procedencia : ''}${n.traidoPor ? ' traído por ' + n.traidoPor.replace(/^Policía Nacional \(CNP\)$/, 'CNP') : ''}`,
    `Nombre: ${n.nombre || n.codigo || ''}`,
    `F.nacimiento: ${n.fechaNacimiento ? fmtNum(n.fechaNacimiento) : n.anioNacimiento ? `${n.anioNacimiento} (pendiente)` : (n.edadEstimada ? `(${n.edadEstimada} años aprox.)` : '')}`,
    `Lugar nacimiento: ${[n.lugarNacimiento, n.pais && n.pais !== 'Marruecos' ? n.pais : ''].filter(Boolean).join(', ')}`,
    `F.entrada: ${fmtNum(n.fechaLlegada)}`,
    `Documentación: ${textoDocs(n)}`,
    `Reseñado: ${n.nie || textoResena(n)}`,
    `Ubicación: ${n.ubicacion || ''}`,
  ].join('\n');
}
function dataUrlAFile(url, nombre) {
  const [cab, datos] = url.split(','), tipo = /data:([^;]+)/.exec(cab)?.[1] || 'image/jpeg';
  const bin = atob(datos), u = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
  return new File([u], nombre, { type: tipo });
}
async function copiarTexto(txt) {
  try { await navigator.clipboard.writeText(txt); return true; }
  catch (_) {
    const ta = document.createElement('textarea'); ta.value = txt; ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.select();
    let ok = false; try { ok = document.execCommand('copy'); } catch (__) {}
    ta.remove(); return ok;
  }
}
function abrirMensajeTeams(n, nuevo) {
  const txt = mensajeTeams(n);
  const foto = n.foto ? dataUrlAFile(n.foto, `${(n.ubicacion || 'ingreso')}.jpg`) : null;
  const puedeCompartir = !!navigator.share;
  const conFoto = foto && navigator.canShare?.({ files: [foto] });
  modal({
    titulo: nuevo ? '✅ Ficha creada · ¿Avisar en Teams?' : '📤 Mensaje para Teams', ok: '📋 Copiar texto',
    cuerpo: `<p class="muted" style="margin-top:0">${puedeCompartir
        ? 'Pulsa <strong>Compartir</strong> y elige <strong>Teams</strong>, o copia el texto y pégalo en el chat.'
        : 'Copia el texto y pégalo en el chat de Teams.'}${n.foto && !conFoto ? ' La foto la tienes que adjuntar aparte en Teams.' : ''}</p>
      <textarea id="msg-teams" style="min-height:190px;font-family:inherit">${esc(txt)}</textarea>
      <p class="muted tiny" style="margin:6px 0 0">Puedes retocar el texto antes de copiarlo.</p>
      ${puedeCompartir ? `<div class="row" style="margin-top:12px">
        <button type="button" class="btn primary" id="msg-compartir">📤 Compartir${conFoto ? ' con foto' : ''}</button>
        ${conFoto ? '<button type="button" class="btn" id="msg-compartir-txt">Compartir solo texto</button>' : ''}</div>` : ''}`,
    alAbrir: dlg => {
      const texto = () => dlg.querySelector('#msg-teams').value;
      const compartir = async files => {
        try { await navigator.share(files ? { files, text: texto() } : { text: texto() }); dlg.close(); }
        catch (e) { if (e.name !== 'AbortError') toast('No se ha podido compartir. Usa «Copiar texto».'); }
      };
      dlg.querySelector('#msg-compartir')?.addEventListener('click', () => compartir(conFoto ? [foto] : null));
      dlg.querySelector('#msg-compartir-txt')?.addEventListener('click', () => compartir(null));
    },
    alAceptar: async dlg => {
      const ok = await copiarTexto(dlg.querySelector('#msg-teams').value);
      toast(ok ? 'Texto copiado: pégalo en Teams' : 'No se ha podido copiar; selecciónalo y cópialo a mano');
      return ok ? undefined : false;
    },
  });
}

// ======================= Niño de ejemplo (inventado) =======================
function crearEjemplo() {
  const hoy = hoyISO(), id = uid();
  D.ninos.push({
    id, ejemplo: true, nombre: 'Youssef (EJEMPLO)', codigo: 'EJEMPLO',
    fechaNacimiento: addDays(hoy, -Math.round(11.5 * 365)), lugarNacimiento: 'Tánger', pais: 'Marruecos',
    fechaLlegada: addDays(hoy, -20), ubicacion: '99A', resenado: 'Sí', fechaResena: addDays(hoy, -18),
    idiomas: 'Darija, algo de francés', nivelEspanol: 'A1 – Inicial', colegio: 'CEIP Ejemplo · 5º Primaria',
    dieta: 'Halal', salud: 'Revisión del pediatra pendiente. Le cuesta dormir los primeros días.',
    contactos: [{ rol: 'Trabajador/a social', nombre: 'Laura (ejemplo)', telefono: '600 000 000' }],
    documentos: [{ tipo: 'Pasaporte', caducidad: addDays(hoy, 30), nota: 'copia en el expediente' }],
    objetivos: [
      { id: uid(), area: 'Idioma', texto: 'Presentarse en español (nombre, edad, de dónde es)', progreso: 60, cumplido: false, notas: 'Practicar 5 minutos cada tarde.' },
      { id: uid(), area: 'Autonomía', texto: 'Hacer la cama cada mañana', progreso: 100, cumplido: true, fechaCumplido: addDays(hoy, -3) },
    ],
    observaciones: 'Ficha de EJEMPLO, inventada, para ver cómo funciona la app. Bórrala cuando quieras (pestaña Ficha → «Borrar ficha y notas»).',
  });
  const notas = [
    [-19, 2, ['Emocional'], 'Primer día. Muy callado, no ha querido cenar. Ha dormido con la luz encendida.', false],
    [-17, 3, ['Idioma'], 'Ha aprendido a decir «hola», «gracias» y su nombre en español.', false],
    [-15, 2, ['Convivencia'], 'Discusión con un compañero por el balón. Se ha resuelto hablando con los dos; se han dado la mano.', true],
    [-12, 4, ['Ocio', 'Convivencia'], 'Ha jugado al fútbol con el grupo, muy participativo.', false],
    [-9, 3, ['Escuela'], 'Primer día de colegio. Nervioso por la mañana, contento a la vuelta.', false],
    [-6, 4, ['Logro', 'Autonomía'], 'Ya hace la cama solo todas las mañanas.', false],
    [-3, 5, ['Familia', 'Emocional'], 'Ha podido hablar por videollamada con su madre. Muy contento el resto del día.', false],
    [-1, 4, ['Idioma', 'Escuela'], 'En clase de español ha aprendido los colores y los números hasta 20.', false],
  ];
  for (const [d, animo, etiquetas, texto, incidencia] of notas)
    D.notas.push({ id: uid(), ninoId: id, fecha: addDays(hoy, d), animo, etiquetas: etiquetas.filter(e => ETIQUETAS.includes(e)), texto, incidencia, creado: new Date().toISOString() });
  D.tratamientos.push({ id: uid(), ninoId: id, med: 'Jarabe para la tos (ejemplo)', dosis: '5 ml', horas: ['09:00', '21:00'], desde: addDays(hoy, -2), hasta: addDays(hoy, 3), motivo: 'Tos', pautado: 'Pediatra (ejemplo)', nota: 'Después de comer', creado: hoy });
  D.recordatorios.push({ id: uid(), ninoId: id, titulo: 'Cita pediatra (ejemplo)', fecha: addDays(hoy, 2), hora: '10:30', nota: 'Llevar la tarjeta sanitaria', hecho: false });
  guardar();
  toast('Niño de ejemplo creado');
  irANino(id, 'ficha');
}

// ======================= Vista: Ayuda =======================
function vAyuda() {
  const s = (titulo, html, abierto) => `<details class="ayuda" ${abierto ? 'open' : ''}><summary>${titulo}</summary><div class="ayuda-body">${html}</div></details>`;
  const t = filas => `<table class="simple">${filas.map(([c, q, e]) => `<tr><td><strong>${c}</strong></td><td>${q}${e ? `<br><span class="muted">Ej.: ${e}</span>` : ''}</td></tr>`).join('')}</table>`;
  return `
  <div class="view-head"><div><h1>Ayuda</h1><p class="muted" style="margin:4px 0 0">Para qué sirve cada parte y cómo sacarle partido.</p></div>
    <div class="actions"><button class="btn primary" data-action="ejemplo">👀 Crear un niño de ejemplo</button></div></div>
  <div class="card" style="max-width:820px">
  ${s('🚀 Primeros pasos', `<ol>
      <li>En <strong>Ajustes</strong>, escribe tu nombre y el del centro (salen en los informes).</li>
      <li>En <strong>Niños</strong>, pulsa <strong>«+ Nuevo niño»</strong> y rellena los datos de ingreso. O usa <strong>«📋 Pegar desde Teams»</strong> para rellenarlos solos.</li>
      <li>Cada día, en el <strong>Diario</strong> de cada niño, escribe una nota corta y elige una carita.</li>
      <li>Apunta citas y trámites en la <strong>Agenda</strong>.</li>
      <li>Cuando te pidan un informe, pulsa <strong>«📄 Informe PDF»</strong> en su ficha.</li>
    </ol><p>¿Quieres ver cómo queda todo antes de empezar? Pulsa <strong>«Crear un niño de ejemplo»</strong> (es inventado y lo puedes borrar después).</p>`, true)}
  ${s('🧒 La ficha del niño: qué va en cada campo', t([
      ['Nombre', 'Nombre y apellidos del ingreso.', 'Adam Atlantida'],
      ['Fecha de nacimiento', 'La de su documentación. La edad se calcula sola.', '05/09/2012'],
      ['Lugar de nacimiento', 'Ciudad y país.', 'Fez, Marruecos'],
      ['Fecha de entrada', 'El día que llegó a España (el día del salto o de la llegada).', '01/12/2026'],
      ['Ingreso en este centro', 'Día y hora en que entró en este centro. Al crear la ficha se pone la hora de ese momento; cámbialo si ya estaba antes. El parte de Teams lo cuenta desde ahí.', '14/12/2026 10:30'],
      ['Centro de procedencia', 'El centro de acogida donde estaba antes de venir a este (si viene de otro).', 'Centro Ejemplo'],
      ['Documentación', 'Cada documento con su caducidad. La app avisa 45 días antes de que caduque. Vacío = «Sin documentación».', 'Pasaporte · caduca 31/05/2027'],
      ['Reseñado', 'Si ya tiene hecha la reseña policial. Si está pendiente, sale un aviso en su ficha.', 'Sí (12/12/2026)'],
      ['Ubicación (cama)', 'Número de litera + letra. A = arriba, B = abajo.', '54A'],
      ['Foto', 'En el móvil, «📷 Hacer foto» abre la cámara. Si la foto está en Teams: «Copiar imagen» allí y «📋 Pegar foto» aquí. Sale debajo de los datos de ingreso y en el informe.', ''],
      ['Código', 'Nº de expediente, o un código si prefieres no poner el nombre.', 'EXP-014'],
      ['Idiomas / nivel de español', 'Lo que habla y cuánto español entiende.', 'Darija, francés · A1'],
      ['Alergias, dieta', 'Lo importante para su cuidado. Las alergias salen en rojo.', 'Frutos secos · Halal'],
      ['Tratamientos', 'Cada medicamento con su dosis, horas y fechas (ver «💊 Tratamientos y medicación»).', 'Amoxicilina 5 ml · 09:00, 21:00 · 7 días'],
      ['Contactos', 'Tutor/a legal, trabajador/a social, colegio…', 'Trabajadora social · 600 000 000'],
      ['Observaciones', 'Lo que ayuda a conocerle.', 'Le encanta el fútbol; se calma dibujando'],
    ]))}
  ${s('📓 Diario y estado de ánimo', `<p>Una nota por día y niño basta. Escribe <strong>hechos concretos</strong> (qué pasó, cuándo, con quién, cómo se resolvió), no opiniones.</p>
      <p class="muted">Ej.: «En la comida se negó a sentarse; tras hablar con él 5 minutos se sentó y comió bien.»</p>
      <ul><li><strong>Carita:</strong> cómo le has visto en general. Con ellas se dibuja el gráfico de la pestaña <strong>Ánimo</strong>.</li>
      <li><strong>Etiquetas:</strong> para filtrar el historial y para el resumen del informe.</li>
      <li><strong>Incidencia:</strong> márcala si hay que comunicarlo (peleas, fugas, autolesiones, salud…). Sale en rojo y se cuenta en Inicio.</li>
      <li><strong>Nota rápida</strong> (en Inicio): para escribir sin entrar en la ficha.</li></ul>`)}
  ${s('🎯 Objetivos', `<p>Metas concretas que se puedan comprobar, con una barra de progreso. Cuando lo consiga, pulsa ✓ y pasa a «Conseguidos».</p>
      <p class="muted">Ej.: Idioma — «Pedir las cosas en español en el comedor» · Autonomía — «Ducharse solo cada día» · Escuela — «Ir a clase toda la semana».</p>`)}
  ${s('📅 Agenda', `<p>Citas y trámites, de un niño o generales. Los de los próximos 7 días salen en Inicio; los atrasados, en rojo.</p>
      <p class="muted">Ej.: Cita pediatra · Renovar NIE · Reunión con el colegio · Juzgado.</p>`)}
  ${s('✓ Recuento de comidas y duchas', `<ol>
      <li>Entra en <strong>Recuento</strong> (o pulsa «Recuento» en el horario de Inicio). Sale ya elegido lo que toca según el horario: desayuno, comida, cena, ducha o recogida de móviles.</li>
      <li>Toca la cama de cada niño al darle la comida: se pone en verde con la hora. Si te equivocas, tócala otra vez.</li>
      <li>Arriba ves cuántos van y <strong>qué camas faltan</strong>.</li></ol>
      <ul><li>En Ducha eliges el turno (<strong>Turno 1, Turno 2 o fuera de turno</strong>; sale solo según la hora). Cada cama muestra en qué turno se duchó, y las que faltan, hace cuántos días (en rojo si son 2 o más).</li>
      <li><strong>📷 Fotos:</strong> pulsa «📷 Fotos» arriba y cada cama mostrará la cara del niño, para reconocerlo de un vistazo. En <strong>Niños → 🙂 Caras</strong> tienes todas las fotos con su cama, y te avisa de quién no tiene foto.</li>
      <li>Están las mismas casillas que el parte en papel: <strong>desayuno, fruta, comida, merienda, cena, ducha, limpieza, entrega y recogida del móvil</strong>.</li>
      <li><strong>📲 Entrega / 📱 Recogida móvil:</strong> en cada cama sale el modelo de su móvil. Arriba puedes <strong>buscar</strong> («Samsung», «negro»…) y solo quedan las camas de ese móvil. <strong>«📋 Lista de móviles»</strong> (también en Niños → «📱 Móviles») los muestra ordenados por modelo, con la foto y la cama de cada uno: tocas la fila y queda apuntado. Los sábados y domingos no hace falta: tienen el móvil todo el día.</li>
      <li><strong>🧹 Limpieza:</strong> toca la cama y elige la tarea (Lavandería, Comedor, Habitación…). Sale escrita en la columna «Limpieza» del parte.</li>
      <li>Si en Ajustes indicas los <strong>módulos</strong> (qué literas van en cada uno), arriba podrás elegir hacer el recuento solo de tu módulo.</li>
      <li>El <strong>horario del centro</strong> se cambia en Ajustes; con él se ve en Inicio qué toca ahora y qué viene después.</li>
      <li><strong>🖨 Parte (el parte en papel):</strong>
        <ol style="margin:4px 0 0;padding-left:20px">
          <li>En Recuento, si solo quieres el de tu módulo, elígelo arriba (si no, sale el de todos).</li>
          <li>Pulsa <strong>«🖨 Parte»</strong>, arriba, junto a «📷 Fotos».</li>
          <li>Elige si incluir las <strong>camas libres</strong> (hace falta el número de literas en Ajustes), si poner ya <strong>marcado lo apuntado</strong> en la app y cuántas <strong>filas en blanco</strong> añadir.</li>
          <li>Pulsa <strong>«Generar parte»</strong>. En el PC te pide dónde guardar el PDF; en el móvil se abre la pantalla de imprimir (impresora o «Guardar como PDF»).</li>
        </ol>
        Sale del día que tengas en el Recuento (para otro día, cámbialo antes con ◀ ▶). Para que salga el modelo de móvil, ponlo en la ficha del niño, en «Móvil (marca / modelo)».</li>
      <li><strong>«Tabla del día»</strong> muestra todo el día junto, con los totales.</li>
      <li>Con las flechas ◀ ▶ puedes ver o corregir días anteriores.</li>
      <li>En la ficha de cada niño sale su recuento de los últimos 7 días. Se guarda 120 días.</li></ul>`)}
  ${s('🚶 Salidas y 🏃 abandonos', `<p><strong>Son dos cosas distintas:</strong> una <strong>salida</strong> es con permiso (playa, excursión, médico, juzgado…); un <strong>abandono</strong> es cuando se va sin permiso.</p>
      <ol><li><strong>Salida:</strong> en Inicio, <strong>«🚶 Salida»</strong> → a dónde van, la hora y con quién, y tocas las caras de los que salen (hay «Marcar todos» y buscador). Para uno solo, también desde su ficha → «🚶 Salida».</li>
      <li>Mientras están fuera salen en <strong>Inicio → «🚶 De salida»</strong>, agrupados. Al volver: <strong>«✓ Han vuelto todos»</strong> o «✓ Ha vuelto» uno a uno. Si alguno no vuelve, el botón 🏃 lo pasa a abandono.</li>
      <li><strong>Abandono:</strong> en Inicio, <strong>«🏃 Abandono»</strong> → tocas quién se ha ido, la hora, qué pasó y si se ha avisado a la Policía y a coordinación. También desde su ficha → «🏃 Abandono».</li>
      <li>Los abandonos sin vuelta salen en <strong>Inicio → «🏃 Abandonos: no han vuelto»</strong> (te avisa si la Policía no está avisada). Cuando vuelva: <strong>«✓ Ha vuelto»</strong>, con la hora y cómo volvió.</li></ol>
      <ul><li>En su ficha queda el historial de salidas y de abandonos (con cuánto tiempo estuvo fuera). Los abandonos salen en el informe PDF.</li>
      <li>En el Recuento, los que están fuera llevan 🚶 o 🏃.</li>
      <li>Si pegas el parte de Teams con la lista de abandonos, se apuntan solos.</li>
      <li>Si ya no va a volver, usa «Registrar salida del centro».</li></ul>`)}
  ${s('💊 Tratamientos y medicación', `<ol>
      <li>En la ficha del niño (pestaña <strong>Ficha</strong>), en <strong>«💊 Tratamientos»</strong>, pulsa <strong>«+ Tratamiento»</strong>.</li>
      <li>Escribe el medicamento, la dosis y las <strong>horas de las tomas</strong> (los botones ☕ 🍲 🍽️ ponen la hora de las comidas). Si solo se da cuando hace falta (fiebre, dolor…), marca <strong>«Si precisa»</strong>.</li>
      <li>Pon desde qué día y, si tiene fin, hasta qué día. Al pasar esa fecha deja de salir solo.</li></ol>
      <p><strong>💊 Medicación puntual</strong> (una toma suelta: un paracetamol por fiebre, una pomada…): botón <strong>«💊 Medicación puntual»</strong> en Inicio, <strong>«+ Apuntar»</strong> en Recuento → Medicación o <strong>«+ Puntual»</strong> en la ficha. Eliges niño, medicamento, dosis, hora y motivo; avisa de sus alergias y de lo que ya se le ha dado hoy. Sale en su ficha y en el informe.</p>
      <ul><li><strong>Dar las tomas:</strong> en <strong>Recuento → 💊 Medicación</strong> salen las tomas del día agrupadas por hora, con la foto, la cama y las alergias. Pulsa <strong>«✓ Dada»</strong> al darla o <strong>«✗ No»</strong> si no se ha tomado (y el motivo). ↺ deshace.</li>
      <li>Las tomas pasadas sin apuntar salen en rojo, aquí y en <strong>Inicio → «💊 Medicación hoy»</strong>, donde ves también la próxima toma y quién tiene tratamiento.</li>
      <li>En los de «si precisa», pulsa <strong>«+ Apuntar toma»</strong> cada vez que se dé, con la hora y el porqué (ej.: fiebre 38,2 °C).</li>
      <li><strong>Avisos:</strong> en Ajustes → Avisos, marca «Tomas de medicación» y avisará a la hora de cada toma (el aviso no dice nombres ni medicamentos).</li>
      <li>Cuando acabe, pulsa <strong>«Terminar»</strong>: queda en el historial y en los informes. «🗑» lo borra del todo con sus tomas.</li>
      <li>En el <strong>informe PDF</strong> puedes incluir los tratamientos del periodo con cuántas tomas se dieron y cuáles no.</li></ul>`)}
  ${s('💬 Pictogramas para comunicarse', `<p>Para entenderte con los niños que todavía no hablan español. Son pictogramas de <strong>ARASAAC</strong> y van dentro de la app: funcionan sin internet.</p><ol>
      <li>Entra en <strong>Pictos</strong>. Elige un tema arriba (Básico, Necesito, Cómo me siento, Salud…) o busca una palabra en español, francés o árabe.</li>
      <li>Toca los pictogramas para formar una frase (ej.: <em>Me duele</em> + <em>Dolor de barriga</em>). Si te equivocas, toca el pictograma en la frase para quitarlo.</li>
      <li>Pulsa <strong>«⛶ Enseñar»</strong>: sale en grande, con el texto en español y en <strong>darija</strong> (y francés), para enseñárselo al niño. Él también puede señalar uno para decirte lo que quiere.</li></ol>
      <ul><li><strong>🔊 Leer</strong> lo dice en voz alta en español (y en árabe o francés si el móvil tiene esas voces instaladas).</li>
      <li><strong>Horario con pictogramas:</strong> el horario del centro con un dibujo en cada actividad, para que sepan qué toca. «⛶ Enseñar el horario» lo pone a pantalla completa.</li>
      <li><strong>Darija del norte:</strong> debajo de cada pictograma sale cómo se dice, escrito como lo escriben ellos en el móvil (<em>chokran</em>, <em>3afak</em>, <em>fin?</em>) y en letras árabes. En «🗣 Darija del norte: cómo se lee» tienes la guía de pronunciación (3, 7, 9, kh, ch…).</li>
      <li>El darija es una <strong>propuesta</strong>: pregunta a los niños cómo lo dicen ellos. Con «✎ Corregir el darija» tocas un pictograma y lo cambias (mejor si un niño te lo escribe). Se guarda en tu cuaderno.</li>
      <li>Arriba eliges qué idiomas ver: darija, árabe estándar (el de ARASAAC) y francés. Si algún niño habla tamazight o no sabe leer, el dibujo es lo que más ayuda.</li></ul>
      <p class="muted tiny">${esc(CREDITO_ARASAAC)}</p>`)}
  ${s('🛏 Camas y literas', `<p>Cada litera tiene un número y dos camas: <strong>A arriba</strong> y <strong>B abajo</strong> (54A, 54B). En <strong>Niños → «🛏 Por cama»</strong> los ves agrupados por litera, con las camas libres. Si pones una cama ya ocupada, la app avisa.</p>
      <p>En <strong>Ajustes → Camas del centro</strong> pon cuántas literas hay (y las camas fuera de uso, si hay). Así la app te dice cuántas <strong>camas libres</strong> quedan (en Inicio y en Niños), te las sugiere al dar de alta a un niño y tienes un <strong>mapa de camas</strong>: tocando una libre das de alta a un niño directamente en ella.</p>`)}
  ${s('📋 Pegar desde Teams', `<p>Si el ingreso llega como mensaje de Teams:</p><ol>
      <li>En Teams, mantén pulsado el mensaje (o selecciona el texto) y <strong>copia</strong>.</li>
      <li>En la app: <strong>Niños → «📋 Pegar desde Teams»</strong> y pega.</li>
      <li>Revisa lo que ha entendido y pulsa <strong>Crear</strong>. Si hay varios niños en el texto, crea una ficha para cada uno.</li>
      <li>La foto: en Teams, clic derecho en la foto (en el móvil, mantenla pulsada) → <strong>«Copiar imagen»</strong>, y en la app <strong>«📋 Pegar foto»</strong> (en «Pegar desde Teams» o en «Editar ficha»). En el ordenador también vale Ctrl+V.</li></ol>
      <p>Entiende el formato de los mensajes de ingreso (Nombre, F. nacimiento, Lugar nacimiento, F. entrada, Documentación, Reseñado, Ubicación), aunque tengan erratas. Si la fecha de entrada está vacía, usa la fecha del mensaje. «Procedente de…» se guarda como <strong>centro de procedencia</strong>.</p>
      <p>Si pegas también el <strong>parte con los ABANDONOS</strong>, la app busca a esos niños en tu cuaderno y te ofrece registrarles la salida.</p>`)}
  ${s('📄 Informes', `<p>En Niños, <strong>«🖨 PDF con caras»</strong>: hojas A4 con la cara, el nombre, la cama y la sección de cada niño, para imprimir.</p><p>En la ficha, <strong>«📄 Informe PDF»</strong>: elige las fechas y qué incluir. Puedes añadir una valoración final. ${window.api.esWeb ? 'En el móvil se abre el informe y eliges <strong>«Guardar como PDF»</strong>.' : 'Se guarda donde elijas y se abre solo.'}</p>`)}
  ${s('🔒 Seguridad, huella y copias', `<ul>
      <li>Todo se guarda <strong>cifrado en este dispositivo</strong>. Solo sale a internet si activas «Guardar en la nube» (Google Drive), y sale cifrado: nadie puede leerlo sin tu contraseña.</li>
      <li><strong>Si olvidas la contraseña, no se pueden recuperar los datos.</strong> Apúntala en un sitio seguro.</li>
      <li>Se bloquea sola tras unos minutos sin usarla (se cambia en Ajustes).</li>
      <li>En el móvil puedes activar la <strong>huella</strong> en Ajustes → Seguridad.</li>
      <li>Guarda una <strong>copia</strong> a menudo (Ajustes → «Guardar copia»), sobre todo en el móvil: si se borran los datos de Chrome, se pierde lo que hay en él.</li>
      <li>Para pasar datos entre el ordenador y el móvil: «Guardar copia» en uno → pasa el archivo → «Abrir una copia…» → <strong>Combinar</strong> en el otro.</li></ul>`)}
  ${window.api.esWeb && !window.nativo ? s('🔄 Actualizar la app (web)', `<p>Cuando se publica una versión nueva, abajo sale <strong>«🆕 Hay una versión nueva · 🔄 Actualizar»</strong>. Púlsalo: se recarga la app y pides la contraseña otra vez. Tus datos no se tocan. También puedes hacerlo a mano en <strong>Ajustes</strong>, abajo del todo: «🔄 Buscar actualización y recargar».</p>`) : ''}
  ${s('🏃 Abandonos que no vuelven', `<p>En Inicio, la tarjeta de abandonos avisa de la Policía y de los que llevan más de 24 h. A partir de <strong>3 días</strong> fuera (lo puedes cambiar con «Cambiar») sale el botón <strong>«Dar de baja»</strong>: si ya no va a volver, dale de baja y deja de contar en el parte de Teams.</p>`)}
  ${s('📄 Comparar con el Word del parte', `<ol><li>En <strong>Niños</strong>, pulsa <strong>«📄 Comparar con Word»</strong> y elige el Word del control diario (el de las secciones, con cama, nombre y móvil).</li><li>El Word se lee <strong>en el propio aparato</strong>: no se envía a ningún sitio.</li><li>Te enseña lo que no cuadra: <strong>camas, móviles y nombres</strong> distintos, niños que están en el Word y no en la app (y al revés), y las <strong>secciones</strong> como módulos.</li><li>Marca lo que quieras cambiar y pulsa <strong>«Aplicar lo marcado»</strong>. Los nombres vienen sin marcar, por si el Word los escribe de otra forma. Si al final dos niños quedan en la misma cama, te avisa.</li></ol>`)}
  ${s('📋 Parte de recuento para Teams', `<ol><li>En Inicio, <strong>«📋 Parte Teams»</strong>.</li><li>Al abrirlo, <strong>la hora que toca se rellena sola</strong>: los niños ingresados en la app <strong>menos los que están en abandono</strong> a esa hora (p. ej. 115 − 5 = 110). Un abandono resta hasta que vuelve o se le da de baja. Los ingresos, abandonos y reingresos de ese rato se ponen debajo, <strong>con el nombre y la hora de cada niño</strong>; si apuntas uno tarde, también se añade. Las horas vacías también se rellenan, y las que se rellenaron solas se recalculan si apuntas algo tarde; las que escribes tú no se tocan. Si no cuadra con el recuento, cambia el número.</li><li>Los <strong>abandonos</strong> sin vuelta salen solos, con el día y la hora en que se fueron.</li><li>Debajo de cada hora puedes poner notas (🟣 ingresos, 🔴 abandonos, 🟢 reingresos). <strong>«✨ Poner lo que ha pasado»</strong> las escribe sola con lo que tienes apuntado en la app entre la hora anterior y esa.</li><li><strong>«Copiar texto»</strong> y pégalo en Teams (en el móvil, «Compartir» → Teams).</li></ol><p class="muted">Los números se quedan guardados: en la siguiente hora abres el parte y solo añades el nuevo. El parte va de 07:00 a 05:00 del día siguiente. El nombre del centro sale de Ajustes.</p><p><strong>Aviso a las horas del parte:</strong> en Ajustes → Avisos, marca «Horas del parte de Teams». A cada hora te avisa y, al tocar el aviso, se abre el parte.</p>`)}
  ${s('🗓 Mis turnos (tu horario de trabajo)', `<ol><li>En <strong>Agenda → «🗓 Mis turnos»</strong> (o tocando la tarjeta del turno en Inicio).</li><li><strong>Rellenar rápido:</strong> elige un turno arriba (🌅 Mañana, 🌇 Tarde, 🌙 Noche, 🏖️ Libre, ✈️ Vacaciones, 🩺 Baja…) y ve tocando los días del calendario. Pulsa «✋ Listo» al acabar.</li><li><strong>Un día especial</strong> (otras horas, un cambio con una compañera, formación): toca el día sin nada elegido arriba y pon la entrada, la salida y una nota.</li><li>Abajo ves las <strong>horas del mes</strong>, cuántas mañanas, tardes y noches, y las <strong>horas de cada semana</strong> comparadas con las que te tocan.</li></ol><p>En <strong>«⚙ Horarios y horas»</strong> pones a qué hora empieza y acaba cada turno y las horas semanales. Los días de vacaciones o baja entre semana restan su parte. Si una semana o un mes concreto te tocan otras horas, <strong>toca esa semana</strong> (o el «🎯 Te tocan…» del mes) y cambia el objetivo; «Volver al automático» lo deja como estaba. <strong>«📋 Copiar resumen»</strong> copia la lista del mes con el total, para comprobar la nómina o mandarla.</p>`)}
  ${s('🔁 Resumen para el relevo', `<p>En Inicio, <strong>«🔁 Relevo»</strong>. Prepara un texto con lo importante de tu turno para la compañera que entra: cuántos hay, quién está en abandono, quién se ha ido o ha vuelto, ingresos, quién está de salida, medicación dada y pendiente, incidencias y citas de hoy y mañana.</p><p>Elige cuántas horas ha durado tu turno, revisa el texto, añade lo que falte y cópialo en Teams.</p>`)}
  ${s('📤 Pasar los niños a una compañera', `<ol><li>Ajustes → Copias de seguridad → <strong>«📤 Pasar los niños a una compañera»</strong>.</li><li>Elige qué pasar (las fichas con fotos van siempre; el diario y tus notas solo si lo marcas) y pon una <strong>contraseña solo para ese archivo</strong>, distinta de la tuya.</li><li>Dale el archivo y, por otro lado, la contraseña.</li><li>Ella crea su cuaderno con su contraseña y va a Ajustes → <strong>«Abrir una copia»</strong>. Los niños se añaden a lo suyo; <strong>no se lleva tu contraseña ni tus ajustes</strong>.</li></ol><p class="muted">Son datos de menores: que coordinación lo sepa, y borra el archivo de Descargas cuando ella lo tenga.</p>`)}
  ${s('☁️ Guardar en la nube (Google Drive)', `<ol>
      <li>En <strong>Ajustes → «☁️ Guardar en la nube»</strong>, pulsa <strong>«Activar con mi cuenta de Google»</strong>, entra con tu cuenta y da permiso.</li>
      <li>Ya está: cada cambio se sube solo a los pocos segundos, y al entrar en la app se trae lo que hayas hecho en el otro aparato. Abajo en el menú (en el ordenador) ves «☁️ En la nube · hora».</li>
      <li>En un <strong>móvil u ordenador nuevo</strong> (o si se te rompe el móvil): al abrir la app por primera vez, pulsa <strong>«☁️ Ya tengo un cuaderno en Google Drive»</strong>, entra con Google y escribe la contraseña del cuaderno. Aparece todo.</li></ol>
      <ul><li>Se sube el archivo <strong>cifrado</strong> con la contraseña del cuaderno: en Drive verás «cuaderno-educadora.enc» y nadie puede abrirlo sin tu contraseña, tampoco Google.</li>
      <li>La app solo puede ver ese archivo, no tus fotos ni tus documentos.</li>
      <li>Usa la <strong>misma contraseña</strong> en el móvil y en el ordenador.</li>
      <li>En el móvil, Google da permiso para una hora. Cuando caduca sale arriba <strong>«☁️ Toca para guardar en la nube»</strong>: tócalo y sigue. Mientras tanto todo se guarda en el móvil y se sube después.</li>
      <li>Sin internet no pasa nada: se sube cuando vuelva la conexión.</li>
      <li>Si se cambia la contraseña en un aparato, en el otro saldrá «La nube tiene otra contraseña»: tócalo y escribe la nueva.</li></ul>`)}
  ${s('❓ Preguntas frecuentes', `
      <p><strong>Un niño se ha ido del centro.</strong> En su ficha → pestaña Ficha → «Registrar salida». Pasa a «Han salido» y no se borra nada.</p>
      <p><strong>¿Puedo borrar a un niño?</strong> Sí, en su ficha. Antes, saca un informe PDF si lo puedes necesitar.</p>
      <p><strong>No quiero poner nombres.</strong> Deja el nombre vacío y usa solo el código.</p>
      <p><strong>Ya me sé los campos.</strong> Oculta estas ayudas en Ajustes.</p>
      <p><strong>He cambiado de móvil.</strong> Guarda una copia en el viejo, pásala al nuevo, instala la app y usa «Abrir una copia…» → «Sustituir todo».</p>`)}
  </div>`;
}

// ======================= Vista: Ajustes =======================
function vAjustes() {
  const a = D.ajustes;
  return `
  <div class="view-head"><h1>Ajustes</h1></div>
  <div class="card" style="max-width:720px">
    <div class="card-title"><h2>Tus datos y tu centro</h2></div>
    <p class="muted tiny" style="margin:0 0 10px">Salen en Inicio, en el menú, en el horario y en los informes. Se guardan cifrados dentro del cuaderno: no se ven en la pantalla de contraseña ni en la web.</p>
    <div class="grid2">
      <div class="field"><label>Nombre de la educadora</label><input id="aj-edu" value="${esc(a.educadora)}"></div>
      <div class="field"><label>Nombre del centro</label><input id="aj-centro" value="${esc(a.centro)}" placeholder="Ej.: Centro de menores…"></div>
    </div>
    <div class="field" style="max-width:340px"><label>Bloquear automáticamente tras</label>
      <select id="aj-bloqueo">${[[2, '2 minutos'], [3, '3 minutos'], [5, '5 minutos'], [10, '10 minutos'], [20, '20 minutos'], [30, '30 minutos'], [0, 'Nunca (no recomendado)']].map(([v, t]) => `<option value="${v}" ${Number(a.bloqueoMin) === v ? 'selected' : ''}>${t} sin usar</option>`).join('')}</select>
    </div>
    <div class="field" style="max-width:420px"><label>Al salir de la app (WhatsApp, una llamada…), bloquear si estás fuera más de</label>
      <select id="aj-bloqueo-salir">${[[0, 'No bloquear al salir'], [0.25, '15 segundos'], [1, '1 minuto'], [5, '5 minutos'], [15, '15 minutos']].map(([v, t]) => `<option value="${v}" ${minBloqueoSalir() === v ? 'selected' : ''}>${t}</option>`).join('')}</select>
      <small class="hint">Solo en este dispositivo. Si estás rellenando una ventana (por ejemplo, haciendo una foto con la cámara), no se bloquea para no perder lo escrito.</small></div>
    <div class="section-label" style="margin-top:10px">🌙 Apariencia (solo en este dispositivo)</div>
    ${botonTema()}
    <div class="section-label" style="margin-top:10px">🛏 Camas del centro</div>
    <div class="grid2">
      <div class="field"><label>Número de literas</label><input id="aj-literas" type="number" min="0" max="500" inputmode="numeric" value="${esc(a.literas || '')}" placeholder="Ej.: 55">
        <small class="hint">Cada litera tiene cama A (arriba) y B (abajo), numeradas del 1 al que pongas. ${a.literas ? `Total: <strong>${Number(a.literas) * 2} camas</strong>.` : ''}</small></div>
      <div class="field"><label>Camas fuera de uso (opcional)</label><input id="aj-fuera" value="${esc(a.camasFuera || '')}" placeholder="Ej.: 12B, 30A" style="text-transform:uppercase">
        <small class="hint">Camas que no se pueden usar (rotas, que no existen…). Separadas por comas.</small></div>
    </div>
    ${a.literas ? `<button class="btn" data-action="mapaCamas">🛏 Ver mapa de camas</button>` : ''}
    <div class="section-label" style="margin-top:18px">Módulos</div>
    <p class="muted tiny" style="margin:0 0 8px">Qué literas van en cada módulo. Sirve para hacer el recuento solo de tu módulo. Si todavía no lo sabes, déjalo vacío.</p>
    ${(a.modulos?.length ? a.modulos : [{}, {}]).map((m, i) => `<div class="row modulo-fila">
      <input class="mod-in" data-i="${i}" data-f="nombre" value="${esc(m.nombre || '')}" placeholder="Módulo ${i + 1}" style="flex:1 1 140px">
      <span class="muted">literas del</span><input class="mod-in" data-i="${i}" data-f="desde" type="number" min="1" inputmode="numeric" value="${esc(m.desde || '')}" style="width:80px">
      <span class="muted">al</span><input class="mod-in" data-i="${i}" data-f="hasta" type="number" min="1" inputmode="numeric" value="${esc(m.hasta || '')}" style="width:80px">
      ${a.modulos?.length > 1 ? `<button class="icon-btn" data-action="moduloMenos" data-i="${i}" title="Quitar módulo">✕</button>` : ''}</div>`).join('')}
    <button class="btn small" data-action="moduloMas" style="margin-top:6px">+ Añadir módulo</button>
    <div class="section-label" style="margin-top:18px">Horario del centro</div>
    <p class="muted tiny" style="margin:0 0 8px">Una actividad por línea: <code>09:00-09:30 Desayuno</code>. Se usa para «Ahora / Siguiente» en Inicio y para elegir sola la comida y el turno de ducha en el Recuento (las líneas con «Duchas» son los turnos).</p>
    <textarea id="aj-horario" style="min-height:220px;font-size:14px">${esc(a.horario || HORARIO_DEF)}</textarea>
    <button class="btn small" data-action="horarioDef" style="margin-top:6px">Restablecer el de ejemplo</button>
    <label class="check" style="margin-top:12px"><input type="checkbox" id="aj-ayudas" ${a.ayudas !== false ? 'checked' : ''}> Mostrar ayudas y ejemplos debajo de cada campo</label>
  </div>
  <div class="card" style="max-width:720px">
    <div class="card-title"><h2>Seguridad</h2></div>
    <p class="muted" style="margin-top:0">Los datos están cifrados (AES‑256) con tu contraseña. Sin ella no se pueden abrir.</p>
    <button class="btn" data-action="cambiarPw">Cambiar contraseña</button>
    ${window.nativo?.privacidad ? `<div class="section-label" style="margin-top:18px">Apps recientes y capturas</div>
    <label class="check"><input type="checkbox" data-action="privacidadApk" ${localStorage.getItem('privacidad-apk') === '1' ? 'checked' : ''}> Ocultar el cuaderno en «apps recientes» (se ve en blanco) y no dejar hacer capturas de pantalla</label>
    <p class="muted tiny" style="margin:4px 0 0">Si lo activas, para mandar una captura de un fallo tendrás que quitarlo antes.</p>` : ''}
    <div class="section-label" style="margin-top:18px">Fotos de los niños</div>
    <p class="muted" style="margin-top:0">Para que no se vean las caras si alguien mira la pantalla. Solo en este dispositivo; los informes en PDF las llevan igual. Con las fotos ocultas, en la ficha puedes tocar la foto para verla un momento.</p>
    ${botonOcultarFotos()}
    ${window.api.huella ? `<div class="section-label" style="margin-top:18px">Desbloqueo con huella</div><div id="huella-estado" class="muted">Comprobando…</div>` : ''}
  </div>
  <div class="card" style="max-width:720px">
    <div class="card-title"><h2>Copias de seguridad</h2></div>
    <p class="muted" style="margin-top:0">La app guarda una copia automática cada día (las últimas 15). Además, puedes guardar una copia ${window.api.esWeb ? 'en la carpeta Descargas del móvil' : 'en un USB'}. La copia va cifrada con tu contraseña.</p>
    <div class="row">
      <button class="btn" data-action="exportar">💾 Guardar copia${window.api.esWeb ? '' : '…'}</button>
      <button class="btn" data-action="importar">Abrir una copia…</button>
      <button class="btn" data-action="pasarCompanera">📤 Pasar los niños a una compañera</button>
      ${window.api.dataFolder ? '<button class="btn" data-action="carpeta">Abrir carpeta de datos</button>' : ''}
    </div>
  </div>
  ${tarjetaAvisos()}
  <div class="card" style="max-width:720px">
    <div class="card-title"><h2>☁️ Guardar en la nube (Google Drive)</h2></div>
    ${!window.api.drive?.configurado ? '<p class="muted" style="margin:0">La conexión con Google Drive todavía no está activada en esta versión.</p>'
    : a.nube ? `
    <p style="margin-top:0"><strong>✅ Activado.</strong> Cada cambio se guarda solo en tu Google Drive y, al entrar, se trae lo que hayas hecho en el otro aparato.</p>
    <p class="muted tiny" style="margin:0 0 10px">${localStorage.getItem('nube-fecha') ? 'Última vez en la nube: ' + esc(new Date(localStorage.getItem('nube-fecha')).toLocaleString('es-ES', { dateStyle: 'short', timeStyle: 'short' })) + '. ' : ''}Se sube el archivo <strong>cifrado</strong> con tu contraseña: ni Google puede leerlo.${window.api.esWeb ? ' En el móvil, Google pide permiso cada hora: si ves «☁️ Toca para guardar en la nube», tócalo.' : ''}</p>
    <div class="row">
      <button class="btn primary" data-action="nubeAhora">🔄 Sincronizar ahora</button>
      <button class="btn" data-action="nubeDesactivar">Dejar de guardar en la nube</button>
    </div>
    <details style="margin-top:10px"><summary class="muted tiny" style="cursor:pointer">Opciones avanzadas</summary>
      <div class="row" style="margin-top:8px"><button class="btn small" data-action="driveBajar">Abrir la copia de la nube con otra contraseña…</button>
      <button class="btn small" data-action="driveDesconectar">Desconectar la cuenta de Google</button></div></details>`
    : `
    <p class="muted" style="margin-top:0">Guarda todo el cuaderno en tu Google Drive de forma automática: si se pierde o se rompe el móvil, no se pierde nada, y el móvil y el ordenador tienen siempre lo mismo. Se sube <strong>cifrado</strong> con tu contraseña: sin ella nadie puede leerlo, tampoco Google. La app solo ve ese archivo, no el resto de tu Drive.</p>
    <button class="btn primary" data-action="nubeActivar">☁️ Activar con mi cuenta de Google</button>
    <p class="muted tiny" style="margin:10px 0 0">Usa la <strong>misma contraseña</strong> del cuaderno en el móvil y en el ordenador.</p>`}
  </div>
  <div class="card" style="max-width:720px">
    <div class="card-title"><h2>Pasar datos entre el ordenador y el móvil</h2></div>
    <ol class="muted" style="margin:0;padding-left:20px;line-height:1.7">
      <li>En el aparato donde has escrito, pulsa <strong>«Guardar copia»</strong>.</li>
      <li>Pasa el archivo <code>.enc</code> al otro aparato (por cable USB, por ejemplo).</li>
      <li>En el otro aparato, pulsa <strong>«Abrir una copia…»</strong> y elige <strong>«Combinar»</strong>: se añade lo nuevo y se queda lo más reciente de cada ficha y nota, sin perder nada.</li>
    </ol>
  </div>
  <p class="muted tiny" style="text-align:center;margin:18px 0 6px">Cuaderno Educadora · versión ${VERSION_APP}${window.nativo ? ' (app de Android)' : window.api.esWeb ? ' (web)' : ' (programa del ordenador)'}</p>
  ${esWebPura() ? `<div class="row" style="justify-content:center;margin:0 0 10px"><button class="btn small" data-action="buscarActualizacion">🔄 Buscar actualización y recargar</button></div>` : ''}`;
}

document.addEventListener('change', e => {
  if (!D) return;
  const id = e.target.id;
  if (id === 'aj-edu') { D.ajustes.educadora = e.target.value.trim(); guardar(); }
  if (id === 'aj-centro') { D.ajustes.centro = e.target.value.trim(); guardar(); $('#brand-centro').textContent = D.ajustes.centro; toast(D.ajustes.centro ? 'Centro guardado' : 'Centro borrado'); }
  if (id === 'aj-bloqueo') { D.ajustes.bloqueoMin = Number(e.target.value); guardar(); }
  if (id === 'aj-bloqueo-salir') { localStorage.setItem('bloqueo-salir', e.target.value); toast('Guardado en este dispositivo'); }
  if (e.target.classList.contains('av-in')) {
    D.ajustes.avisos = { ...cfgAvisos(), [e.target.dataset.k]: e.target.checked };
    guardar(); render();
    if (e.target.dataset.k === 'on' && e.target.checked && window.nativo) window.nativo.pedirPermiso().then(() => espejoAvisos());
    else if (e.target.dataset.k === 'on' && e.target.checked && 'Notification' in window && Notification.permission === 'default') Notification.requestPermission().then(() => render());
  }
  if (id === 'av-antes') { D.ajustes.avisos = { ...cfgAvisos(), antes: Number(e.target.value) }; guardar(); }
  if (id === 'aj-horario') { const v = e.target.value.trim(); if (v === HORARIO_DEF) delete D.ajustes.horario; else D.ajustes.horario = v; guardar(); toast('Horario guardado'); }
  if (e.target.classList.contains('mod-in')) {
    const i = Number(e.target.dataset.i), k = e.target.dataset.f;
    D.ajustes.modulos ||= [];
    while (D.ajustes.modulos.length <= i) D.ajustes.modulos.push({ nombre: '', desde: '', hasta: '' });
    D.ajustes.modulos[i][k] = k === 'nombre' ? e.target.value.trim() : (parseInt(e.target.value, 10) || '');
    guardar();
  }
  if (id === 'aj-literas') { D.ajustes.literas = Math.max(0, Math.min(500, parseInt(e.target.value, 10) || 0)) || ''; guardar(); render(); }
  if (id === 'aj-fuera') { D.ajustes.camasFuera = e.target.value.toUpperCase().split(/[\s,;]+/).filter(Boolean).join(', '); guardar(); render(); }
  if (id === 'rec-fecha' && e.target.value) { S.recFecha = e.target.value > hoyISO() ? hoyISO() : e.target.value; render(); }
  if (id === 'aj-ayudas') { D.ajustes.ayudas = e.target.checked; guardar(); toast(e.target.checked ? 'Ayudas activadas' : 'Ayudas ocultas'); }
});

// Estado de la huella en Ajustes (solo versión móvil)
async function pintarHuella() {
  const el = $('#huella-estado'); if (!el) return;
  const h = window.api.huella;
  if (!(await h.disponible())) {
    el.innerHTML = h.apk ? 'Este móvil no tiene huella configurada. Añádela en Ajustes del móvil → Seguridad → Huella y vuelve aquí.' : 'Este dispositivo no tiene huella ni desbloqueo biométrico disponible para el navegador.';
  } else if (await h.activa()) {
    el.innerHTML = `<p style="margin:0 0 8px">✅ Activado: puedes entrar con tu huella. La contraseña sigue valiendo.</p><button class="btn" data-action="huellaOff">Desactivar huella</button>`;
  } else {
    el.innerHTML = `<p style="margin:0 0 8px">Entra con tu huella en vez de escribir la contraseña. Los datos siguen igual de cifrados.</p><button class="btn primary" data-action="huellaOn">👆 Activar huella</button>`;
  }
}

// ======================= Modal =======================
// ======================= Ayudas en los formularios =======================
// Clave = name del campo (o selector CSS si empieza por . o #). Se muestran debajo del campo.
const AYUDA_NINO = {
  nombre: 'Nombre y apellidos como figuran en el ingreso. Ej.: Adam Atlantida',
  fechaNacimiento: 'La que consta en la documentación o en el ingreso. Ej.: 05/09/2012. La edad se calcula sola. Si de momento solo se sabe el año (p. ej. «2014 (pendiente)»), déjala vacía y pon el año debajo.',
  traidoPor: 'Quién lo trajo al centro. Ej.: Policía Nacional (CNP). Se rellena solo al pegar «traído por CNP» desde Teams.',
  lugarNacimiento: 'Ciudad o pueblo donde nació. Ej.: Fez',
  pais: 'Ej.: Marruecos',
  fechaLlegada: 'Día en que llegó a España (el día del salto o de la llegada). Ej.: 01/12/2026',
  ingresoF: 'Día y hora en que entró en ESTE centro. El parte de Teams lo cuenta desde ese momento.',
  procedencia: 'Centro de acogida donde estaba antes de venir a este. Vacío si llega directamente.',
  ubicacion: 'Cama asignada: número de la litera + letra. A = arriba, B = abajo. Ej.: 54A',
  resenado: 'Si ya tiene hecha la reseña policial (registro con huellas y foto). «Pendiente» = todavía no.',
  fechaResena: 'Solo si está reseñado.',
  nie: 'El NIE que le dan al reseñarlo. Ej.: Z1234567X. Si se pega del mensaje de Teams («Reseñado: Z5516877X») se rellena solo.',
  '#add-doc': 'Pasaporte, NIE, tarjeta sanitaria… con su fecha de caducidad: la app avisa 45 días antes. Si no tiene ninguno, déjalo vacío.',
  senas: 'Lo que ayuda a reconocerle a simple vista: una cicatriz, un tatuaje, cómo le llaman los demás. Se puede buscar en Niños.',
  codigo: 'Nº de expediente, o un código propio si prefieres no usar el nombre. Ej.: EXP-014',
  edadEstimada: 'Solo si no se conoce la fecha de nacimiento. Ej.: 11',
  colegio: 'Ej.: CEIP Ejemplo · 5º Primaria',
  idiomas: 'Ej.: Darija, tamazight, francés',
  nivelEspanol: 'A1 = palabras sueltas · A2 = frases sencillas · B1 = se defiende en una conversación',
  alergias: 'Ej.: Frutos secos, penicilina. Sale en rojo arriba de su ficha.',
  medicacion: 'Algo general. Los tratamientos con horario se apuntan aparte, en la ficha → «💊 Tratamientos», para llevar el control de las tomas.',
  dieta: 'Ej.: Halal, sin cerdo, hace Ramadán',
  salud: 'Vacunas, revisiones pendientes, problemas de sueño…',
  '#add-contacto': 'Tutor/a legal, trabajador/a social, colegio, abogado/a… con su teléfono o email.',
  observaciones: 'Lo que ayuda a conocerle: gustos, qué le calma, aficiones. Ej.: Le encanta el fútbol; se calma dibujando.',
};
const AYUDA_NOTA = {
  '.moods': 'Cómo le has visto en general. Con esto se dibuja su gráfico de ánimo.',
  '.tagpick': 'Elige uno o varios temas. Sirven para filtrar el diario y salen en el resumen del informe.',
  texto: 'Hechos concretos: qué pasó, cuándo, con quién y cómo se resolvió. Ej.: «En la comida se negó a sentarse; tras hablar con él 5 minutos se sentó y comió bien.»',
  incidencia: 'Márcalo si hay que comunicarlo a coordinación: peleas, fugas, autolesiones, problemas de salud…',
};
const AYUDA_REC = {
  titulo: 'Ej.: Cita pediatra, renovar NIE, reunión con el colegio, juzgado.',
  ninoId: '«General» si no es de un niño concreto (reunión de equipo…).',
  nota: 'Ej.: Llevar la tarjeta sanitaria. Centro de salud del barrio.',
};
const AYUDA_OBJ = {
  area: 'El tipo de objetivo, para agruparlos.',
  texto: 'Algo concreto que se pueda comprobar. Ej.: «Pedir las cosas en español en el comedor», «Ducharse solo cada día».',
  notas: 'Cómo lo vais a trabajar. Ej.: Repasar 5 palabras al día con pictogramas.',
};
function aplicarAyudas(root, mapa) {
  if (!mapa || D?.ajustes?.ayudas === false) return;
  for (const [k, txt] of Object.entries(mapa)) {
    const el = root.querySelector(/^[.#]/.test(k) ? k : `[name="${k}"]`);
    if (!el) continue;
    const ancla = el.closest('label.check') || el;
    ancla.insertAdjacentHTML('afterend', `<small class="hint">${esc(txt)}</small>`);
  }
}

function modal({ titulo, cuerpo, ok = 'Guardar', peligro = false, alAbrir, alAceptar, ayudas }) {
  const dlg = $('#modal');
  dlg.innerHTML = `
    <form method="dialog" id="modal-form">
      <div class="modal-head"><h2>${titulo}</h2><button type="button" class="icon-btn" data-close>✕</button></div>
      <div class="modal-body">${cuerpo}</div>
      <div class="modal-foot"><button type="button" class="btn" data-close>Cancelar</button><button type="submit" class="btn ${peligro ? 'danger' : 'primary'}">${ok}</button></div>
    </form>`;
  dlg.querySelectorAll('[data-close]').forEach(b => b.addEventListener('click', () => dlg.close()));
  dlg.querySelector('form').addEventListener('submit', async e => {
    e.preventDefault();
    const r = await alAceptar?.(dlg);
    if (r !== false) dlg.close();
  });
  dlg.showModal();
  aplicarAyudas(dlg, ayudas);
  alAbrir?.(dlg);
  dlg.querySelector('input:not([type=hidden]):not([type=file]), textarea, select')?.focus();
}

function confirmar(titulo, texto, ok, fn) {
  modal({ titulo, cuerpo: `<p style="margin:0;line-height:1.5">${texto}</p>`, ok, peligro: true, alAceptar: fn });
}

// ---- Formulario de niño ----
function formNinoHTML(n) {
  const opt = (lista, v) => `<option value=""></option>` + lista.map(x => `<option ${x === v ? 'selected' : ''}>${esc(x)}</option>`).join('');
  return `
  <div class="photo-pick">
    <div id="foto-prev">${avatar(n, 'lg')}</div>
    <div>
    <div class="row">
      ${window.api.esWeb ? '<label class="btn small primary" style="margin:0;color:#fff">📷 Hacer foto<input type="file" class="foto-in" accept="image/*" capture="environment" hidden></label>' : ''}
      <label class="btn small" style="margin:0;color:var(--ink)">${window.api.esWeb ? 'Elegir de la galería' : 'Elegir foto'}<input type="file" class="foto-in" accept="image/*" hidden></label>
      <button type="button" class="btn small ${n.foto ? '' : 'hidden'}" id="encuadrar-foto">✂️ Encuadrar la cara</button>
      <button type="button" class="btn small" id="pegar-foto" title="Pega la foto que hayas copiado (por ejemplo, de Teams)">📋 Pegar foto</button>
      <button type="button" class="btn small" id="quitar-foto">Quitar</button>
    </div>
    <p class="muted tiny" style="margin:6px 0 0">¿La foto está en Teams? Clic derecho (o mantenla pulsada) → «Copiar imagen» y aquí «📋 Pegar foto».</p>
    </div>
  </div>
  <div id="encuadre" class="encuadre hidden">
    <div class="enc-vista"><img id="enc-img" alt="" draggable="false"></div>
    <div class="enc-controles">
      <p style="margin:0 0 8px"><strong>Encuadra la cara</strong></p>
      <p class="muted tiny" style="margin:0 0 10px">Arrastra la foto con el dedo o el ratón y usa la barra para acercar. Lo que queda dentro del círculo es lo que se verá.</p>
      <label class="tiny muted">Acercar</label>
      <input type="range" id="enc-zoom" min="1" max="4" step="0.01" value="1" style="width:100%">
      <div class="row" style="margin-top:10px"><button type="button" class="btn small primary" id="enc-ok">✓ Usar este encuadre</button><button type="button" class="btn small" id="enc-no">Cancelar</button></div>
    </div>
  </div>
  <div class="section-label">Datos de ingreso</div>
  <div class="grid2">
    <div class="field"><label>Nombre</label><input name="nombre" value="${esc(n.nombre)}"></div>
    <div class="field"><label>Fecha de nacimiento</label><input type="date" name="fechaNacimiento" value="${esc(n.fechaNacimiento)}">
      <div class="row" style="gap:8px;margin-top:6px;align-items:center;flex-wrap:nowrap"><span class="tiny muted" style="white-space:nowrap">Si solo se sabe el año:</span><input type="number" name="anioNacimiento" min="1990" max="2035" placeholder="2014" value="${esc(n.anioNacimiento)}" style="width:100px"></div></div>
  </div>
  <div class="grid2">
    <div class="field"><label>Lugar de nacimiento</label><input name="lugarNacimiento" value="${esc(n.lugarNacimiento)}" list="lugares" placeholder="Fez, Tánger, Tetuán…"></div>
    <div class="field"><label>País</label><input name="pais" value="${esc(n.pais)}" list="paises"></div>
  </div>
  <div class="grid2">
    <div class="field"><label>Fecha de entrada (llegada a España)</label><input type="date" name="fechaLlegada" value="${esc(n.fechaLlegada || hoyISO())}"></div>
    <div class="field"><label>Centro de procedencia</label><input name="procedencia" value="${esc(n.procedencia)}" placeholder="Si viene de otro centro de acogida"></div>
  </div>
  <div class="grid2">
    <div class="field"><label>Ingreso en este centro</label><input type="date" name="ingresoF" value="${esc(D.ninos.some(x => x.id === n.id) ? (n.alta || '').slice(0, 10) : hoyISO())}"></div>
    <div class="field"><label>Hora del ingreso</label><input type="time" name="ingresoH" value="${esc(D.ninos.some(x => x.id === n.id) ? (n.alta || '').slice(11, 16) : ahoraHM())}">
      <small class="hint">Cuenta en el parte desde este momento. Si ya estaba en el centro antes de hacer la ficha, pon el día que llegó (o déjalo vacío).</small></div>
  </div>
  <div class="grid2">
    <div class="field"><label>Traído por</label><input name="traidoPor" value="${esc(n.traidoPor)}" list="traidos" placeholder="Policía Nacional (CNP), Guardia Civil…">
      <datalist id="traidos">${['Policía Nacional (CNP)', 'Guardia Civil', 'Policía Local', 'Cruz Roja', 'Fiscalía de Menores', 'Personal del centro de procedencia', 'Familia'].map(x => `<option value="${x}">`).join('')}</datalist></div>
    <div></div>
  </div>
  <div class="grid2">
    <div class="field"><label>Ubicación (cama)</label><input name="ubicacion" value="${esc(n.ubicacion)}" placeholder="Ej.: 54A (A = arriba, B = abajo)" style="text-transform:uppercase" autocapitalize="characters" list="camas-libres">${(cc => cc ? `<small class="hint">Quedan <strong>${cc.libres.length}</strong> camas libres de ${cc.total}${cc.libres.length ? `: ${esc(cc.libres.slice(0, 8).join(", "))}${cc.libres.length > 8 ? "…" : ""}` : ""}.</small><datalist id="camas-libres">${cc.libres.map(c => `<option value="${c}">`).join("")}</datalist>` : "")(camasCentro())}</div>
    <div class="field"><label>Móvil (marca / modelo)</label><input name="movil" value="${esc(n.movil)}" placeholder="Ej.: Redmi negro · o «No tiene»"></div>
  </div>
  <div class="grid2">
    <div class="field"><label>Reseñado</label><select name="resenado">${opt(RESENA, n.resenado)}</select></div>
    <div class="field"><label>Fecha de la reseña</label><input type="date" name="fechaResena" value="${esc(n.fechaResena)}"></div>
  </div>
  <div class="grid2">
    <div class="field"><label>NIE (de la reseña)</label><input name="nie" value="${esc(n.nie)}" placeholder="Ej.: Z1234567X" style="text-transform:uppercase" autocapitalize="characters"></div>
    <div class="field"><label>Señas / apodo</label><input name="senas" value="${esc(n.senas)}" placeholder="Ej.: cicatriz en la ceja · le llaman Chico"></div>
  </div>
  <label>Documentación</label>
  <div class="list-edit" id="documentos">${n.documentos.map(d => filaDoc(d)).join('')}</div>
  <button type="button" class="btn small" id="add-doc">+ Añadir documento</button>
  <datalist id="lugares">${LUGARES.map(p => `<option value="${p}">`).join('')}</datalist>
  <datalist id="paises">${['Marruecos', 'Argelia', 'Guinea', 'Mali', 'Senegal', 'Costa de Marfil', 'Gambia', 'Camerún', 'Sudán', 'Siria'].map(p => `<option value="${p}">`).join('')}</datalist>
  <div class="section-label">Otros datos</div>
  <div class="grid3">
    <div class="field"><label>Código / nº expediente</label><input name="codigo" value="${esc(n.codigo)}"></div>
    <div class="field"><label>Edad estimada (si no hay fecha)</label><input type="number" min="0" max="18" name="edadEstimada" value="${esc(n.edadEstimada)}"></div>
    <div class="field"><label>Colegio / curso</label><input name="colegio" value="${esc(n.colegio)}"></div>
  </div>
  <div class="section-label">Situación administrativa</div>
  <div class="grid3">
    <div class="field"><label>Decreto de edad</label><select name="decretoEdad">${opt(['Sí', 'No', 'Pendiente'], n.decretoEdad)}</select></div>
    <div class="field"><label>Doc. de Marruecos</label><input name="docMarruecos" value="${esc(n.docMarruecos)}" list="doc-marr" placeholder="Acta de nacimiento, EAN…">
      <datalist id="doc-marr">${['Sí', 'No', 'Acta de nacimiento', 'EAN'].map(x => `<option value="${x}">`).join('')}</datalist></div>
    <div class="field"><label>Desamparo</label><input name="desamparo" value="${esc(n.desamparo)}" placeholder="Sí, No, fecha…"></div>
  </div>
  <div class="grid2">
    <div class="field"><label>Documentación (trámite)</label><input name="documentacion" value="${esc(n.documentacion)}" placeholder="Pdte. decreto, decreto 666-26 / doc…"></div>
    <div class="field"><label>Estado</label><input name="estado" value="${esc(n.estado)}" list="estados-ac" placeholder="Acogida, acogido…">
      <datalist id="estados-ac">${['Acogida', 'Acogido'].map(x => `<option value="${x}">`).join('')}</datalist></div>
  </div>
  <div class="section-label">Idioma</div>
  <div class="grid2">
    <div class="field"><label>Idiomas que habla</label><input name="idiomas" value="${esc(n.idiomas)}" placeholder="Darija, tamazight, francés…"></div>
    <div class="field"><label>Nivel de español</label><select name="nivelEspanol">${opt(NIVELES_ES, n.nivelEspanol)}</select></div>
  </div>
  <div class="section-label">Salud y cuidados</div>
  <div class="grid2">
    <div class="field"><label>Alergias</label><input name="alergias" value="${esc(n.alergias)}"></div>
    <div class="field"><label>Otras indicaciones de medicación</label><input name="medicacion" value="${esc(n.medicacion)}"></div>
  </div>
  <div class="field"><label>Dieta / restricciones (halal, Ramadán, vegetariano…)</label><input name="dieta" value="${esc(n.dieta)}"></div>
  <div class="field"><label>Otras observaciones de salud</label><textarea name="salud" style="min-height:60px">${esc(n.salud)}</textarea></div>
  <div class="section-label">Contactos</div>
  <div class="list-edit" id="contactos">${n.contactos.map(c => filaContacto(c)).join('')}</div>
  <button type="button" class="btn small" id="add-contacto">+ Añadir contacto</button>
  <div class="section-label">Observaciones generales</div>
  <textarea name="observaciones" placeholder="Historia, intereses, lo que le gusta, lo que le calma…">${esc(n.observaciones)}</textarea>`;
}

function filaContacto(c = {}) {
  return `<div class="li" style="grid-template-columns:150px 1fr 1fr 30px">
    <select data-k="rol">${ROLES.map(r => `<option ${r === c.rol ? 'selected' : ''}>${r}</option>`).join('')}</select>
    <input data-k="nombre" placeholder="Nombre" value="${esc(c.nombre)}"><input data-k="telefono" placeholder="Teléfono / email" value="${esc(c.telefono)}">
    <button type="button" class="icon-btn" data-quitar>✕</button></div>`;
}
function filaDoc(d = {}) {
  return `<div class="li" style="grid-template-columns:170px 150px 1fr 30px">
    <select data-k="tipo">${DOCS.map(r => `<option ${r === d.tipo ? 'selected' : ''}>${r}</option>`).join('')}</select>
    <input type="date" data-k="caducidad" value="${esc(d.caducidad)}" title="Fecha de caducidad"><input data-k="nota" placeholder="Nota (opcional)" value="${esc(d.nota)}">
    <button type="button" class="icon-btn" data-quitar>✕</button></div>`;
}

// ---- Pegar una foto copiada (en Teams: clic derecho o mantener pulsada la foto → «Copiar imagen») ----
const AYUDA_COPIAR_FOTO = 'En Teams: clic derecho en la foto (en el móvil, mantenla pulsada) → «Copiar imagen». Luego vuelve aquí y pulsa «📋 Pegar foto».';
function imagenDePegado(e) {
  const it = [...(e.clipboardData?.items || [])].find(i => i.kind === 'file' && i.type.startsWith('image/'));
  return it ? it.getAsFile() : null;
}
async function fotoDelPortapapeles() {
  if (!navigator.clipboard?.read) { toast('Este navegador no deja leer la foto copiada. Pulsa en un campo y usa «Pegar» (o Ctrl+V).', 7000); return null; }
  try {
    for (const it of await navigator.clipboard.read()) {
      const t = it.types.find(x => x.startsWith('image/'));
      if (t) return await redimensionarFoto(await it.getType(t));
    }
    toast('No hay ninguna foto copiada. ' + AYUDA_COPIAR_FOTO, 8000);
  } catch (e) {
    toast(e && e.name === 'NotAllowedError' ? 'Hay que dar permiso para pegar. Vuelve a pulsar y elige «Permitir».' : 'No se ha podido pegar la foto.', 7000);
  }
  return null;
}
// Ctrl+V (o «Pegar») dentro de una ventana: si lo copiado es una foto, se usa como foto
function escucharPegarFoto(dlg, alPegar) {
  dlg.addEventListener('paste', async e => {
    const f = imagenDePegado(e); if (!f) return;
    const enTexto = e.target.closest?.('input, textarea') && e.clipboardData.types.includes('text/plain');
    if (enTexto) return;
    e.preventDefault();
    try { alPegar(await redimensionarFoto(f)); } catch (_) { toast('No se pudo leer la imagen'); }
  });
}

// ---- Encuadrar la cara: se arrastra y se acerca la foto dentro de un círculo; se guarda un recorte cuadrado (n.cara) ----
function abrirEncuadre(dlg, n, alTerminar) {
  const caja = dlg.querySelector('#encuadre'), img = dlg.querySelector('#enc-img'), zoom = dlg.querySelector('#enc-zoom'), vista = caja.querySelector('.enc-vista');
  caja.classList.remove('hidden');
  let V = 0, w = 0, h = 0, base = 1, x = 0, y = 0;
  const esc_ = () => base * Number(zoom.value);
  const ajustar = () => {
    const s = esc_();
    x = Math.min(0, Math.max(V - w * s, x)); y = Math.min(0, Math.max(V - h * s, y));
    Object.assign(img.style, { width: w * s + 'px', height: h * s + 'px', left: x + 'px', top: y + 'px' });
  };
  img.onload = () => {
    V = vista.clientWidth; w = img.naturalWidth; h = img.naturalHeight; base = V / Math.min(w, h);
    zoom.value = 1.4;
    const s = esc_();
    x = (V - w * s) / 2; y = (V - h * s) * 0.2; // la cara suele estar arriba
    zoom.dataset.s = s;
    ajustar();
    caja.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  };
  img.src = n.foto;
  zoom.oninput = () => {
    const sPrev = Number(zoom.dataset.s || esc_()), s = esc_();
    // acercar manteniendo el centro del círculo
    x = V / 2 - (V / 2 - x) * (s / sPrev); y = V / 2 - (V / 2 - y) * (s / sPrev);
    zoom.dataset.s = s; ajustar();
  };
  zoom.onpointerdown = () => { zoom.dataset.s = esc_(); };
  let arrastre = null;
  vista.onpointerdown = e => { arrastre = { px: e.clientX, py: e.clientY, x, y }; vista.setPointerCapture(e.pointerId); e.preventDefault(); };
  vista.onpointermove = e => { if (!arrastre) return; x = arrastre.x + e.clientX - arrastre.px; y = arrastre.y + e.clientY - arrastre.py; ajustar(); };
  vista.onpointerup = vista.onpointercancel = () => { arrastre = null; };
  vista.onwheel = e => { e.preventDefault(); zoom.dataset.s = esc_(); zoom.value = Math.min(4, Math.max(1, Number(zoom.value) * (e.deltaY < 0 ? 1.08 : 1 / 1.08))); zoom.oninput(); };
  const cerrar = () => { caja.classList.add('hidden'); alTerminar(); };
  dlg.querySelector('#enc-ok').onclick = () => {
    const s = esc_(), L = 320, c = document.createElement('canvas'); c.width = c.height = L;
    c.getContext('2d').drawImage(img, -x / s, -y / s, V / s, V / s, 0, 0, L, L);
    n.cara = c.toDataURL('image/jpeg', 0.88);
    cerrar(); toast('✓ Cara encuadrada');
  };
  dlg.querySelector('#enc-no').onclick = cerrar;
}

function redimensionarFoto(file) {
  return new Promise((res, rej) => {
    // Se lee como data: (la política de seguridad de la página no permite imágenes blob:)
    const img = new Image(), lector = new FileReader();
    lector.onload = () => { img.src = lector.result; };
    lector.onerror = rej;
    img.onload = () => {
      // Se guarda entera (sin recortar), con el lado mayor a 900 px: buena calidad y poco peso
      const k = Math.min(1, 900 / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      res(c.toDataURL('image/jpeg', 0.85));
    };
    img.onerror = rej;
    lector.readAsDataURL(file);
  });
}

function abrirFormNino(existente, inicial = {}) {
  const n = existente ? structuredClone(existente) : { id: uid(), contactos: [], documentos: [], objetivos: [], ...inicial };
  let avisoCama = null;
  modal({
    titulo: existente ? 'Editar ficha' : 'Nuevo niño', ayudas: AYUDA_NINO,
    cuerpo: formNinoHTML(n),
    alAbrir: dlg => {
      dlg.querySelectorAll('.foto-in').forEach(inp => inp.addEventListener('change', async e => {
        const f = e.target.files[0]; if (!f) return;
        try { ponerFoto(await redimensionarFoto(f)); } catch (_) { toast('No se pudo leer la imagen'); return; }
      }));
      const pintarFoto = () => { dlg.querySelector('#foto-prev').innerHTML = avatar(n, 'lg'); dlg.querySelector('#encuadrar-foto').classList.toggle('hidden', !n.foto); };
      const ponerFoto = url => { n.foto = url; n.fechaFoto = hoyISO(); delete n.cara; pintarFoto(); abrirEncuadre(dlg, n, pintarFoto); };
      dlg.querySelector('#encuadrar-foto').addEventListener('click', () => abrirEncuadre(dlg, n, pintarFoto));
      dlg.querySelector('#pegar-foto').addEventListener('click', async () => { const url = await fotoDelPortapapeles(); if (url) ponerFoto(url); });
      escucharPegarFoto(dlg, ponerFoto);
      dlg.querySelector('#quitar-foto').addEventListener('click', () => { delete n.foto; delete n.fechaFoto; delete n.cara; dlg.querySelector('#encuadre').classList.add('hidden'); pintarFoto(); });
      dlg.querySelector('#add-contacto').addEventListener('click', () => dlg.querySelector('#contactos').insertAdjacentHTML('beforeend', filaContacto()));
      dlg.querySelector('#add-doc').addEventListener('click', () => dlg.querySelector('#documentos').insertAdjacentHTML('beforeend', filaDoc()));
      dlg.addEventListener('click', e => { if (e.target.closest('[data-quitar]')) e.target.closest('.li').remove(); });
    },
    alAceptar: dlg => {
      const f = dlg.querySelector('form');
      for (const k of ['nombre', 'codigo', 'fechaNacimiento', 'anioNacimiento', 'edadEstimada', 'fechaLlegada', 'procedencia', 'traidoPor', 'nie', 'senas', 'pais', 'lugarNacimiento', 'ubicacion', 'movil', 'resenado', 'fechaResena', 'colegio', 'decretoEdad', 'docMarruecos', 'desamparo', 'documentacion', 'estado', 'idiomas', 'nivelEspanol', 'alergias', 'medicacion', 'dieta', 'salud', 'observaciones'])
        n[k] = f.elements[k].value.trim();
      if (!n.nombre && !n.codigo) { toast('Pon un nombre o un código'); return false; }
      { const fi = f.elements.ingresoF.value, hi = f.elements.ingresoH.value; n.alta = fi ? `${fi}T${hi || '00:00'}` : ''; }
      { const mal = fechasMal(n);
        if (mal.length) { toast(`Revisa la ${mal[0][1]}: no puede ser${mal[0][0] === 'fechaNacimiento' ? '' : ' del futuro'}. ¿Errata en el año?`, 6000); f.elements[mal[0][0]]?.focus(); return false; } }
      n.ubicacion = n.ubicacion.toUpperCase().replace(/\s+/g, '');
      if (n.fechaNacimiento) n.anioNacimiento = ''; // con la fecha completa ya no hace falta el año suelto
      n.traidoPor = quienTrajo(n.traidoPor);
      n.nie = nieDeTexto(n.nie) || n.nie.toUpperCase().replace(/\s+/g, '');
      if (n.nie && !n.resenado) n.resenado = 'Sí';
      const ocupa = n.ubicacion && D.ninos.find(x => x.id !== n.id && !x.baja && x.ubicacion === n.ubicacion);
      const cc = camasCentro();
      if (cc && n.ubicacion && !cc.todas.includes(n.ubicacion) && avisoCama !== n.ubicacion + '?') {
        avisoCama = n.ubicacion + '?';
        toast(`La cama ${n.ubicacion} no está entre las camas del centro (literas 1–${D.ajustes.literas}${cc.fuera.has(n.ubicacion) ? ', y está fuera de uso' : ''}) — pulsa «Guardar» otra vez si es correcto`, 6000);
        dlg.querySelector('[name=ubicacion]').focus();
        return false;
      }
      if (ocupa && avisoCama !== n.ubicacion) {
        avisoCama = n.ubicacion;
        toast(`La cama ${n.ubicacion} ya la tiene ${nombreNino(ocupa)} — pulsa «Guardar» otra vez si es correcto`);
        dlg.querySelector('[name=ubicacion]').focus();
        return false;
      }
      const leer = sel => [...dlg.querySelectorAll(sel + ' .li')].map(li => Object.fromEntries([...li.querySelectorAll('[data-k]')].map(i => [i.dataset.k, i.value.trim()])));
      n.contactos = leer('#contactos').filter(c => c.nombre || c.telefono);
      n.documentos = leer('#documentos');
      if (existente) Object.assign(existente, n); else D.ninos.push(n);
      guardar(); toast(existente ? 'Ficha actualizada' : 'Ficha creada');
      irANino(n.id, existente ? S.tab : 'ficha');
      if (!existente) setTimeout(() => abrirMensajeTeams(n, true), 50);
    },
  });
}

// ---- Formulario de recordatorio ----
function abrirFormRecordatorio(r) {
  const x = r || { fecha: hoyISO(), ninoId: S.view === 'nino' ? S.childId : '' };
  const activos = D.ninos.filter(n => !n.baja || n.id === x.ninoId).sort((a, b) => nombreNino(a).localeCompare(nombreNino(b), 'es'));
  modal({
    titulo: r ? 'Editar recordatorio' : 'Nuevo recordatorio', ayudas: AYUDA_REC,
    cuerpo: `
      <div class="field"><label>¿Qué hay que hacer?</label><input name="titulo" value="${esc(x.titulo)}" placeholder="Cita pediatra, renovar NIE, reunión con el colegio…" required></div>
      <div class="grid3">
        <div class="field"><label>Fecha</label><input type="date" name="fecha" value="${esc(x.fecha)}" required></div>
        <div class="field"><label>Hora (opcional)</label><input type="time" name="hora" value="${esc(x.hora)}"></div>
        <div class="field"><label>Niño</label><select name="ninoId"><option value="">— General —</option>${activos.map(n => `<option value="${n.id}" ${n.id === x.ninoId ? 'selected' : ''}>${esc(nombreNino(n))}</option>`).join('')}</select></div>
      </div>
      <div class="field"><label>Nota</label><input name="nota" value="${esc(x.nota)}" placeholder="Dirección, qué llevar…"></div>`,
    alAceptar: dlg => {
      const f = dlg.querySelector('form').elements;
      const v = { titulo: f.titulo.value.trim(), fecha: f.fecha.value, hora: f.hora.value, ninoId: f.ninoId.value, nota: f.nota.value.trim() };
      if (!v.titulo || !v.fecha) return false;
      if (r) Object.assign(r, v); else D.recordatorios.push({ id: uid(), hecho: false, ...v });
      guardar(); render();
    },
  });
}

// ---- Formulario de objetivo ----
function abrirFormObjetivo(n, o) {
  const x = o || { area: 'Idioma', progreso: 0 };
  modal({
    titulo: o ? 'Editar objetivo' : 'Nuevo objetivo', ayudas: AYUDA_OBJ,
    cuerpo: `
      <div class="grid2" style="grid-template-columns:180px 1fr">
        <div class="field"><label>Área</label><select name="area">${AREAS.map(a => `<option ${a === x.area ? 'selected' : ''}>${a}</option>`).join('')}</select></div>
        <div class="field"><label>Objetivo</label><input name="texto" value="${esc(x.texto)}" required placeholder="Ej.: Pedir las cosas en español en el comedor"></div>
      </div>
      <div class="field"><label>Cómo trabajarlo / notas</label><textarea name="notas" style="min-height:60px">${esc(x.notas)}</textarea></div>`,
    alAceptar: dlg => {
      const f = dlg.querySelector('form').elements;
      const v = { area: f.area.value, texto: f.texto.value.trim(), notas: f.notas.value.trim() };
      if (!v.texto) return false;
      if (o) Object.assign(o, v); else n.objetivos.push({ id: uid(), progreso: 0, creado: hoyISO(), cumplido: false, ...v });
      guardar(); montarNino();
    },
  });
}

// ======================= PDF con las caras (A4) =======================
// El PDF se escribe aquí mismo, sin librerías: así sale igual en el PC, en la web y en la APK.
const PDF_ANCHOS = {
  F1: '278 278 355 556 556 889 667 191 333 333 389 584 278 333 278 278 556 556 556 556 556 556 556 556 556 556 278 278 584 584 584 556 1015 667 667 722 722 667 611 778 722 278 500 667 556 833 722 778 667 778 722 667 611 722 667 944 667 667 611 278 278 278 469 556 333 556 556 500 556 556 278 556 556 222 222 500 222 833 556 556 556 556 333 500 278 556 500 722 500 500 500 334 260 334 584'.split(' ').map(Number),
  F2: '278 333 474 556 556 889 722 238 333 333 389 584 278 333 278 278 556 556 556 556 556 556 556 556 556 556 333 333 584 584 584 611 975 722 722 722 722 667 611 778 722 278 556 722 611 833 722 778 667 778 722 667 611 722 667 944 667 667 611 333 278 333 584 556 333 556 611 556 611 556 333 611 611 278 278 556 278 889 611 611 611 611 389 556 333 611 556 778 556 556 500 389 280 389 584'.split(' ').map(Number),
};
// Letras que tiene la fuente del PDF (las demás, sin tilde o «?»)
const pdfLetras = t => [...String(t ?? '').normalize('NFC').replace(/[–—]/g, '-').replace(/[‘’]/g, "'").replace(/[“”]/g, '"')].map(c => {
  if (/[\x20-\x7e\xa1-\xff]/.test(c)) return c;
  const raras = { Ł: 'L', ł: 'l', Đ: 'D', đ: 'd', ı: 'i', Œ: 'OE', œ: 'oe' }; if (raras[c]) return raras[c];
  const b = c.normalize('NFD').replace(/[\u0300-\u036f]/g, ''); return /^[\x20-\x7e]+$/.test(b) ? b : '?';
}).join('');
function pdfAncho(t, tam, fu) {
  let w = 0;
  for (const c of pdfLetras(t)) w += PDF_ANCHOS[fu][c.normalize('NFD').charCodeAt(0) - 32] ?? 556;
  return w * tam / 1000;
}
// Parte un texto en líneas que caben; la última se corta con «...» si no hay más sitio
function pdfLineas(t, ancho, tam, fu, max) {
  const out = []; let l = '';
  for (const p of pdfLetras(t).split(/\s+/).filter(Boolean)) {
    if (!l || pdfAncho(l + ' ' + p, tam, fu) <= ancho) l = l ? l + ' ' + p : p;
    else { out.push(l); l = p; }
  }
  if (l) out.push(l);
  const cab = out.slice(0, max); if (out.length > max) cab[max - 1] = out.slice(max - 1).join(' ');
  return cab.map(x => { if (pdfAncho(x, tam, fu) <= ancho) return x; while (x && pdfAncho(x + '...', tam, fu) > ancho) x = x.slice(0, -1); return x.trim() + '...'; });
}
// hojas: [{ ops: [texto de dibujo], fotos: [índices] }] · fotos: [{ bytes, w, h }] (JPEG)
function pdfMontar(hojas, fotos, titulo) {
  const bin = t => Uint8Array.from(t, c => c.charCodeAt(0) & 255), partes = [], pos = []; let largo = 0;
  const echar = x => { const b = typeof x === 'string' ? bin(x) : x; partes.push(b); largo += b.length; };
  const obj = (n, cab, datos) => { pos[n] = largo; echar(n + ' 0 obj\n' + cab); if (datos) { echar('\nstream\n'); echar(datos); echar('\nendstream'); } echar('\nendobj\n'); };
  const F0 = 6, H0 = F0 + fotos.length; // fotos desde el 6; luego hoja y contenido de dos en dos
  echar('%PDF-1.4\n%\xe2\xe3\xcf\xd3\n');
  obj(1, '<< /Type /Catalog /Pages 2 0 R >>');
  obj(2, '<< /Type /Pages /Count ' + hojas.length + ' /Kids [' + hojas.map((_, i) => (H0 + i * 2) + ' 0 R').join(' ') + '] >>');
  obj(3, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
  obj(4, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');
  obj(5, '<< /Title (' + pdfEsc(titulo) + ') >>');
  fotos.forEach((x, i) => obj(F0 + i, '<< /Type /XObject /Subtype /Image /Width ' + x.w + ' /Height ' + x.h + ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ' + x.bytes.length + ' >>', x.bytes));
  hojas.forEach((h, i) => {
    const n = H0 + i * 2, c = bin(h.ops.join('\n'));
    obj(n, '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595.28 841.89] /Contents ' + (n + 1) + ' 0 R /Resources << /Font << /F1 3 0 R /F2 4 0 R >> /XObject << ' + h.fotos.map(k => '/I' + k + ' ' + (F0 + k) + ' 0 R').join(' ') + ' >> >> >>');
    obj(n + 1, '<< /Length ' + c.length + ' >>', c);
  });
  const xref = largo, total = H0 + hojas.length * 2;
  echar('xref\n0 ' + total + '\n0000000000 65535 f \n' + pos.slice(1).map(p => String(p).padStart(10, '0') + ' 00000 n \n').join(''));
  echar('trailer\n<< /Size ' + total + ' /Root 1 0 R /Info 5 0 R >>\nstartxref\n' + xref + '\n%%EOF\n');
  const out = new Uint8Array(largo); let p = 0; for (const b of partes) { out.set(b, p); p += b.length; }
  return out;
}
const pdfEsc = t => pdfLetras(t).replace(/[\\()]/g, '\\$&');
// Cara cuadrada en JPEG: la encuadrada (n.cara) o, si no hay, la parte de arriba de la foto
function caraJpeg(n) {
  const src = srcCara(n); if (!src) return Promise.resolve(null);
  return new Promise(res => {
    const img = new Image();
    img.onerror = () => res(null);
    img.onload = () => {
      const lado = Math.min(img.naturalWidth, img.naturalHeight), L = Math.min(600, lado), c = document.createElement('canvas'); c.width = c.height = L;
      const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, L, L);
      g.drawImage(img, (img.naturalWidth - lado) / 2, (img.naturalHeight - lado) * 0.2, lado, lado, 0, 0, L, L);
      const b = atob(c.toDataURL('image/jpeg', 0.9).split(',')[1]);
      res({ bytes: Uint8Array.from(b, x => x.charCodeAt(0)), w: L, h: L });
    };
    img.src = src;
  });
}
// Tamaños en mm: 12 por hoja (foto de 4,8 cm) o 20 por hoja (foto de 3,8 cm)
const CARAS_TAM = { 12: { col: 3, fil: 4, foto: 48, nom: 11, det: 10 }, 20: { col: 4, fil: 5, foto: 38, nom: 9, det: 8.5 } };
// Niños del PDF en grupos por sección (Módulos de Ajustes), cada uno ordenado por cama
// (los que están en abandono salen igual que los demás, sin ponerlo)
function gruposCaras({ seccion = '' } = {}) {
  const l = D.ninos.filter(n => !n.baja && !n.ejemplo).sort(porCama), g = [];
  for (const m of modulos()) g.push({ k: String(m.i), titulo: m.nombre, sub: 'Literas ' + m.desde + ' a ' + m.hasta, ninos: l.filter(n => moduloDe(n)?.i === m.i) });
  g.push({ k: 'sin', titulo: modulos().length ? 'Sin sección' : '', sub: '', ninos: l.filter(n => !moduloDe(n)) });
  return g.filter(x => x.ninos.length && (seccion === '' || x.k === seccion));
}
async function pdfCaras(grupos, porHoja, avisar = () => {}) {
  const T = CARAS_TAM[porHoja], mm = 72 / 25.4, W = 210, H = 297, M = 10, CAB = 14, PIE = 7;
  const cw = (W - 2 * M) / T.col, ch = (H - 2 * M - CAB - PIE) / T.fil, fotos = [], hojas = [];
  const total = grupos.reduce((a, g) => a + g.ninos.length, 0); let hechos = 0, sinFoto = 0;
  const color = h => [1, 3, 5].map(i => (parseInt(h.slice(i, i + 2), 16) / 255).toFixed(3)).join(' ');
  for (const g of grupos) for (let i = 0; i < g.ninos.length; i += porHoja) {
    const ops = [], usa = [];
    const texto = (t, x, y, tam, fu, col, donde = 'i') => { const a = pdfAncho(t, tam, fu) / mm; if (donde === 'c') x -= a / 2; if (donde === 'd') x -= a;
      ops.push('BT /' + fu + ' ' + tam + ' Tf ' + color(col) + ' rg ' + (x * mm).toFixed(2) + ' ' + ((H - y) * mm).toFixed(2) + ' Td (' + pdfEsc(t) + ') Tj ET'); };
    const caja = (x, y, w, h, como) => ops.push((x * mm).toFixed(2) + ' ' + ((H - y - h) * mm).toFixed(2) + ' ' + (w * mm).toFixed(2) + ' ' + (h * mm).toFixed(2) + ' re ' + como);
    texto(pdfLineas(g.titulo || 'Niños del centro', 115 * mm, 17, 'F2', 1)[0], M, M + 5.5, 17, 'F2', '#154c4a');
    texto([D.ajustes.centro, g.sub, g.ninos.length + (g.ninos.length === 1 ? ' niño' : ' niños')].filter(Boolean).join(' · '), M, M + 10.2, 9, 'F1', '#555555');
    texto('CONFIDENCIAL', W - M, M + 5, 9, 'F2', '#c9533d', 'd'); texto(fmtNum(hoyISO()), W - M, M + 10.2, 9, 'F1', '#555555', 'd');
    ops.push(color('#1f6f6b') + ' rg'); caja(M, M + 12, W - 2 * M, 0.5, 'f');
    for (const [j, n] of g.ninos.slice(i, i + porHoja).entries()) {
      const x = M + (j % T.col) * cw, y = M + CAB + Math.floor(j / T.col) * ch, cx = x + cw / 2, fx = cx - T.foto / 2, fy = y + 1.2;
      const foto = await caraJpeg(n);
      if (foto) { const k = fotos.push(foto) - 1; usa.push(k); const s = (T.foto * mm).toFixed(2);
        ops.push('q ' + s + ' 0 0 ' + s + ' ' + (fx * mm).toFixed(2) + ' ' + ((H - fy - T.foto) * mm).toFixed(2) + ' cm /I' + k + ' Do Q'); }
      else { sinFoto++; ops.push(color('#eeeeee') + ' rg'); caja(fx, fy, T.foto, T.foto, 'f'); texto(iniciales(n), cx, fy + T.foto / 2 + 2, 30, 'F2', '#999999', 'c'); texto('Sin foto', cx, fy + T.foto / 2 + 9, 9, 'F1', '#777777', 'c'); }
      ops.push(color('#999999') + ' RG 0.5 w'); caja(fx, fy, T.foto, T.foto, 'S');
      const alto = T.nom * 0.4; let ty = fy + T.foto + alto;
      let tn = T.nom, ln = pdfLineas(nombreNino(n), (cw - 3) * mm, tn, 'F2', 2); // si no cabe en dos líneas, letra algo más pequeña
      while (ln.at(-1)?.endsWith('...') && tn > T.nom * 0.7) ln = pdfLineas(nombreNino(n), (cw - 3) * mm, tn -= 0.5, 'F2', 2);
      for (const t of ln) { texto(t, cx, ty, tn, 'F2', '#111111', 'c'); ty += alto; }
      const det = [n.ubicacion ? 'Cama ' + n.ubicacion : 'Sin cama', moduloDe(n)?.nombre || (modulos().length ? 'Sin sección' : '')].filter(Boolean).join(' · ');
      texto(pdfLineas(det, (cw - 2) * mm, T.det, 'F1', 1)[0], cx, ty, T.det, 'F1', '#154c4a', 'c');
      avisar(++hechos, total);
    }
    hojas.push({ ops, fotos: usa, texto });
  }
  hojas.forEach((h, i) => h.texto('Hoja ' + (i + 1) + ' de ' + hojas.length, W / 2, H - M + 1, 8, 'F1', '#777777', 'c'));
  return { bytes: pdfMontar(hojas, fotos, 'Caras de los niños'), hojas: hojas.length, sinFoto, total };
}
function abrirPdfCaras() {
  if (!gruposCaras().length) return toast('Todavía no hay niños en el centro');
  const leer = dlg => { const f = dlg.querySelector('form').elements; return { seccion: f.seccion.value, porHoja: Number(f.porHoja.value) }; };
  modal({
    titulo: '🖨 PDF con las caras', ok: 'Crear PDF',
    cuerpo: `<p class="muted" style="margin-top:0">Hojas A4 con la cara, el nombre, la cama y la sección de cada niño, por orden de cama.</p>
      <div class="grid2">
        <div class="field"><label>Sección</label><select name="seccion"><option value="">Todas (cada una empieza en hoja nueva)</option>${gruposCaras().filter(g => g.titulo).map(g => `<option value="${g.k}">${esc(g.titulo)} (${g.ninos.length})</option>`).join('')}</select></div>
        <div class="field"><label>Tamaño</label><select name="porHoja"><option value="12">Grande: 12 por hoja (foto de 4,8 cm)</option><option value="20">Mediano: 20 por hoja (foto de 3,8 cm)</option></select></div>
      </div>
      <div class="parte-info" id="caras-info" style="margin-top:12px"></div>
      ${modulos().length ? '' : '<p class="muted tiny">No hay secciones puestas. Se ponen en Ajustes → Módulos, con las literas de cada una.</p>'}
      <p class="muted tiny">⚠ El PDF no va cifrado: lleva fotos y nombres de menores. Guárdalo en un sitio seguro y bórralo cuando no haga falta.</p>`,
    alAbrir: dlg => {
      const pintar = () => { const o = leer(dlg), g = gruposCaras(o), l = g.flatMap(x => x.ninos), sin = l.filter(n => !srcCara(n));
        dlg.querySelector('#caras-info').innerHTML = `<strong>${l.length}</strong> niños · <strong>${g.reduce((a, x) => a + Math.ceil(x.ninos.length / o.porHoja), 0)}</strong> hojas${sin.length ? `<br>Sin foto (salen con sus iniciales): ${esc(sin.map(nombreNino).join(', '))}` : ''}`; };
      dlg.querySelector('form').addEventListener('change', pintar); pintar();
    },
    alAceptar: async dlg => {
      const o = leer(dlg), g = gruposCaras(o);
      if (!g.length) { toast('No hay niños con esa elección'); return false; }
      try {
        const r = await pdfCaras(g, o.porHoja, (a, b) => { if (a % 10 === 0 || a === b) dlg.querySelector('#caras-info').textContent = `Preparando ${a} de ${b}…`; });
        const ok = await window.api.guardarPdf(r.bytes, `Caras ${o.seccion !== '' ? g[0].titulo + ' ' : ''}${hoyISO()}.pdf`.replace(/[\\/:*?"<>|]/g, ''));
        if (ok) toast(`PDF creado: ${r.total} niños en ${r.hojas} ${r.hojas === 1 ? 'hoja' : 'hojas'}`);
      } catch (e) { toast('No se pudo crear el PDF: ' + (e.message || e), 6000); return false; }
    },
  });
}

// ======================= Informe PDF =======================
function abrirInforme(n) {
  const notas = notasDe(n.id);
  const primera = notas.length ? notas.at(-1).fecha : (n.fechaLlegada || hoyISO());
  modal({
    titulo: 'Informe de seguimiento',
    ok: 'Crear PDF',
    cuerpo: `
      <div class="grid2">
        <div class="field"><label>Desde</label><input type="date" name="desde" value="${esc(addDays(hoyISO(), -30) < primera ? primera : addDays(hoyISO(), -30))}"></div>
        <div class="field"><label>Hasta</label><input type="date" name="hasta" value="${hoyISO()}"></div>
      </div>
      <div class="section-label">Incluir</div>
      <label class="check"><input type="checkbox" name="datos" checked> Datos de ingreso y de salud</label>
      <label class="check"><input type="checkbox" name="aband" ${(n.abandonos || []).length ? 'checked' : ''}> Abandonos</label>
      <label class="check"><input type="checkbox" name="salidas" ${salidasDe(n).length ? 'checked' : ''}> Salidas con permiso (colegio, médico, actividades…)</label>
      <label class="check"><input type="checkbox" name="trat" ${tratamientosDe(n.id).length || puntualesDe(n.id).length ? 'checked' : ''}> Tratamientos, tomas y medicación puntual</label>
      <label class="check"><input type="checkbox" name="objetivos" checked> Objetivos y progreso</label>
      <label class="check"><input type="checkbox" name="animo" checked> Gráfico del estado de ánimo</label>
      <label class="check"><input type="checkbox" name="notas" checked> Notas del diario</label>
      <label class="check"><input type="checkbox" name="contactos"> Contactos</label>
      <div class="field" style="margin-top:12px"><label>Valoración / conclusiones (opcional, aparece al final)</label><textarea name="valoracion"></textarea></div>`,
    alAceptar: async dlg => {
      const f = dlg.querySelector('form').elements;
      const op = { desde: f.desde.value, hasta: f.hasta.value, datos: f.datos.checked, trat: f.trat.checked, aband: f.aband.checked, salidas: f.salidas.checked, objetivos: f.objetivos.checked, animo: f.animo.checked, notas: f.notas.checked, contactos: f.contactos.checked, valoracion: f.valoracion.value.trim() };
      if (op.desde > op.hasta) { toast('La fecha «desde» es posterior a «hasta»'); return false; }
      const nombre = `Informe ${nombreNino(n)} ${op.desde} a ${op.hasta}.pdf`.replace(/[\\/:*?"<>|]/g, '');
      const r = await window.api.pdf(htmlInforme(n, op), nombre);
      if (r) toast('Informe guardado');
    },
  });
}

function htmlInforme(n, op) {
  const notas = notasDe(n.id).filter(x => x.fecha >= op.desde && x.fecha <= op.hasta).reverse();
  const r = resumenAnimo(notas, op.desde, op.hasta);
  const inc = notas.filter(x => x.incidencia);
  const fila = (k, v) => v ? `<tr><th>${k}</th><td>${esc(v)}</td></tr>` : '';
  const etiquetas = {};
  notas.forEach(x => (x.etiquetas || []).forEach(t => { etiquetas[t] = (etiquetas[t] || 0) + 1; }));
  return `<!DOCTYPE html><html lang="es"><head><meta charset="utf-8"><style>
    @page { size: A4; margin: 14mm 14mm 16mm; }
    body { font-family: "Segoe UI", system-ui, sans-serif; color: #222; font-size: 10.5pt; line-height: 1.45; margin: 0; }
    .conf { background: #c9533d; color: #fff; font-size: 8pt; font-weight: 700; letter-spacing: .12em; text-align: center; padding: 4px; border-radius: 3px; }
    header { display: flex; gap: 16px; align-items: center; border-bottom: 2px solid #1f6f6b; padding: 14px 0 12px; margin-bottom: 14px; }
    header img, .av { width: 64px; height: 64px; border-radius: 50%; object-fit: cover; }
    .av { background: ${colorNino(n)}; color: #fff; display: grid; place-items: center; font-weight: 700; font-size: 22pt; }
    h1 { font-size: 18pt; margin: 0; color: #154c4a; } h2 { font-size: 12pt; color: #1f6f6b; margin: 18px 0 6px; border-bottom: 1px solid #e4ddd2; padding-bottom: 3px; }
    .sub { color: #666; font-size: 9.5pt; margin-top: 2px; }
    table { width: 100%; border-collapse: collapse; } th, td { text-align: left; vertical-align: top; padding: 4px 6px; border-bottom: 1px solid #eee; }
    th { width: 34%; color: #555; font-weight: 600; }
    .foto { margin-top: 10px; page-break-inside: avoid; } .foto img { max-width: 190px; max-height: 240px; border-radius: 6px; border: 1px solid #ddd; } .foto div { font-size: 8.5pt; color: #777; margin-top: 2px; }
    .cols { display: grid; grid-template-columns: 1fr 1fr; gap: 18px; }
    .goal { margin: 6px 0 10px; page-break-inside: avoid; } .bar { height: 7px; background: #efe6d6; border-radius: 9px; margin-top: 3px; } .bar i { display: block; height: 100%; background: #1f6f6b; border-radius: 9px; }
    .tag { display: inline-block; background: #efe6d6; border-radius: 9px; padding: 0 7px; font-size: 8.5pt; margin-right: 3px; }
    .note { border-left: 3px solid #dcebe9; padding: 4px 0 4px 10px; margin: 0 0 8px; page-break-inside: avoid; }
    .note.inc { border-left-color: #c9533d; } .note b { font-size: 9.5pt; } .note p { margin: 2px 0 0; white-space: pre-wrap; }
    .inc-tag { color: #c9533d; font-weight: 700; font-size: 8.5pt; }
    .box { background: #f6f3ee; padding: 8px 12px; border-radius: 6px; }
    svg text { font-size: 10px; fill: #777; font-family: "Segoe UI", sans-serif; }
    .firma { margin-top: 36px; display: flex; justify-content: space-between; font-size: 9.5pt; color: #444; }
    .firma div { width: 45%; border-top: 1px solid #999; padding-top: 4px; }
  </style></head><body>
  <div class="conf">CONFIDENCIAL · CONTIENE DATOS DE UN MENOR</div>
  <header>
    ${n.foto ? `<img src="${esc(srcCara(n))}">` : `<div class="av">${esc(iniciales(n))}</div>`}
    <div><h1>Informe de seguimiento — ${esc(nombreNino(n))}</h1>
    <div class="sub">Periodo: ${fmtFecha(op.desde)} – ${fmtFecha(op.hasta)} · Elaborado el ${fmtFecha(hoyISO())}${D.ajustes.educadora ? ' por ' + esc(D.ajustes.educadora) : ''}${D.ajustes.centro ? ' · ' + esc(D.ajustes.centro) : ''}</div></div>
  </header>

  ${op.datos ? `<div class="cols">
    <div><h2>Datos de ingreso</h2><table>
      ${fila('Nombre', n.nombre)}${n.fechaNacimiento || n.anioNacimiento ? fila('Fecha de nacimiento', textoNacimiento(n)) : fila('Edad', edad(n))}
      ${fila('Lugar de nacimiento', [n.lugarNacimiento, n.pais].filter(Boolean).join(', '))}${fila('Fecha de entrada', fmtNum(n.fechaLlegada))}${fila('Centro de procedencia', n.procedencia)}${fila('Traído por', n.traidoPor)}
      ${fila('Documentación', textoDocs(n))}${fila('Reseñado', textoResena(n))}${fila('Ubicación (cama)', textoCama(n.ubicacion))}
      ${fila('Código', n.codigo)}${fila('Idiomas', n.idiomas)}${fila('Nivel de español', n.nivelEspanol)}${fila('Colegio / curso', n.colegio)}
    </table>
    ${n.foto ? `<div class="foto"><img src="${esc(n.foto)}">${n.fechaFoto ? `<div>Foto del ${fmtNum(n.fechaFoto)}</div>` : ''}</div>` : ''}</div>
    <div><h2>Salud y cuidados</h2><table>
      ${fila('Alergias', n.alergias || 'Ninguna conocida')}${fila('Otras indicaciones de medicación', n.medicacion)}${fila('Dieta', n.dieta)}${fila('Observaciones', n.salud)}
    </table></div></div>` : ''}

  ${op.trat ? htmlTratInforme(n, op) : ''}
  ${op.aband ? htmlAbandonosInforme(n, op) : ''}
  ${op.salidas ? htmlSalidasInforme(n, op) : ''}

  ${op.contactos && n.contactos.length ? `<h2>Contactos</h2><table>${n.contactos.map(c => `<tr><th>${esc(c.rol)}</th><td>${esc(c.nombre)} · ${esc(c.telefono)}</td></tr>`).join('')}</table>` : ''}

  <h2>Resumen del periodo</h2>
  <div class="box">${notas.length} notas registradas · ${inc.length} incidencias${r ? ` · Estado de ánimo medio: ${ANIMOS[Math.round(r.media)].face} ${r.media.toFixed(1)} / 5 (${ANIMOS[Math.round(r.media)].txt.toLowerCase()})` : ''}
  ${Object.keys(etiquetas).length ? `<br>Temas: ${Object.entries(etiquetas).sort((a, b) => b[1] - a[1]).map(([t, c]) => `<span class="tag">${esc(t)} (${c})</span>`).join('')}` : ''}</div>

  ${op.animo && r ? `<h2>Evolución del estado de ánimo</h2>${graficoAnimo(notas, op.desde, op.hasta, 700, 200)}` : ''}

  ${op.objetivos && n.objetivos.length ? `<h2>Objetivos</h2>${n.objetivos.map(o => `<div class="goal"><b>${esc(o.area)}:</b> ${esc(o.texto)} — ${o.cumplido ? `<b style="color:#1f6f6b">conseguido${o.fechaCumplido ? ' (' + fmtFecha(o.fechaCumplido) + ')' : ''}</b>` : o.progreso + '%'}
    <div class="bar"><i style="width:${o.cumplido ? 100 : o.progreso}%"></i></div></div>`).join('')}` : ''}

  ${op.notas ? `<h2>Diario</h2>${notas.length ? notas.map(x => `<div class="note ${x.incidencia ? 'inc' : ''}">
    <b>${fmtFecha(x.fecha)}</b> ${x.animo ? ANIMOS[x.animo].face : ''} ${x.incidencia ? '<span class="inc-tag">INCIDENCIA</span>' : ''} ${(x.etiquetas || []).map(t => `<span class="tag">${esc(t)}</span>`).join('')}
    ${x.texto ? `<p>${esc(x.texto)}</p>` : ''}</div>`).join('') : '<p>No hay notas en este periodo.</p>'}` : ''}

  ${op.valoracion ? `<h2>Valoración</h2><p style="white-space:pre-wrap">${esc(op.valoracion)}</p>` : ''}

  <div class="firma"><div>Educador/a: ${esc(D.ajustes.educadora)}</div><div>Fecha y firma</div></div>
  </body></html>`;
}

// ======================= Acciones =======================
const ACCIONES = {
  tema: d => { if (d.t === 'auto') localStorage.removeItem('tema'); else localStorage.setItem('tema', d.t); aplicarTema(); render(); },
  privacidadApk: (d, el) => { const on = el.checked; if (on) localStorage.setItem('privacidad-apk', '1'); else localStorage.removeItem('privacidad-apk'); window.nativo?.privacidad?.(on); toast(on ? 'Oculto en apps recientes y sin capturas' : 'Se ve en apps recientes y se pueden hacer capturas'); },
  ocultarFotos: () => { fotosOcultas(!fotosOcultas()); render(); },
  verFoto: (d, el) => { if (!fotosOcultas()) return; el.classList.add('ver'); clearTimeout(el._t); el._t = setTimeout(() => el.classList.remove('ver'), 5000); },
  lock: bloquear,
  abrirNino: d => irANino(d.id, d.tab),
  tab: d => { S.tab = d.tab; S.filtroEtiqueta = ''; render(); },
  filtroNinos: d => { S.filtroNinos = d.f; render(); },
  relevo: () => abrirRelevo(),
  turnoDia: d => { const p = S.pincelTurno; if (!p) return abrirTurnoDia(d.f); ponerTurno(d.f, p === '-' ? '' : p); guardar(); renderQuieto(); },
  turnoPincel: d => { S.pincelTurno = S.pincelTurno === d.k ? '' : d.k; renderQuieto(); },
  turnoMes: d => { S.mesTurnos = d.m; render(); },
  turnosAjustes: () => abrirAjustesTurnos(),
  turnoObjSemana: d => { const c = cfgTurnos(), l = d.l, auto = (() => { const x = c.semanas?.[l]; if (c.semanas) delete c.semanas[l]; const v = objSemana(l); if (x != null) c.semanas[l] = x; return v; })();
    editarObjetivo('semanas', l, `Semana del ${fmtNum(l).slice(0, 5)} al ${fmtNum(addDays(l, 6)).slice(0, 5)}`, objSemana(l), auto); },
  turnoObjMes: () => { const ym = S.mesTurnos, [y, m] = ym.split('-').map(Number), c = cfgTurnos(), x = c.meses?.[ym];
    if (x != null) delete c.meses[ym]; const auto = objMes(ym); if (x != null) c.meses[ym] = x;
    editarObjetivo('meses', ym, `Mes de ${MESES[m - 1]} ${y}`, objMes(ym), auto); },
  turnosCopiar: async () => { toast(await copiarTexto(textoResumenTurnos()) ? 'Resumen del mes copiado' : 'No se ha podido copiar'); },
  plegarSinNota: () => { localStorage.setItem('sinnota-abierta', localStorage.getItem('sinnota-abierta') === '1' ? '0' : '1'); render(); },
  diasBajaAb: () => modal({
    titulo: 'Días para «Dar de baja»', ok: 'Guardar',
    cuerpo: `<p class="muted" style="margin-top:0">A partir de cuántos días en abandono sale el botón «Dar de baja» en Inicio.</p><div class="field" style="max-width:160px"><label>Días</label><input type="number" name="dias" min="1" max="60" value="${diasBajaAb()}"></div>`,
    alAceptar: dlg => { D.ajustes.diasBajaAb = Math.max(1, Math.min(60, Number(dlg.querySelector('[name=dias]').value) || 3)); guardar(); render(); },
  }),
  abPolicia: d => { const n = nino(d.id), x = n && abandonoAbierto(n); if (x) { x.policia = true; guardar(); render(); toast('Apuntado: Policía avisada'); } },
  ordenNinos: d => { S.ordenNinos = d.o; render(); },
  parte: () => abrirParte(),
  recFotos: () => { D.ajustes.recFotos = !D.ajustes.recFotos; guardar(); render(); },
  fotoNino: d => abrirFormNino(nino(d.id)),
  pegarTeams: () => abrirPegarTeams(),
  mensajeTeams: d => abrirMensajeTeams(nino(d.id)),
  recTipo: d => { S.recTipo = d.k; S.recVista = 'camas'; S.recForzarMovil = false; render(); },
  recTurno: d => { S.recTurno = d.t; render(); },
  pictoAdd: d => {
    S.frase ||= [];
    if (S.frase.length >= 10) return toast('Máximo 10 pictogramas en la frase');
    S.frase.push(Number(d.id)); pintarFrase();
    if (D.ajustes.picVoz) hablar(pictoPorId(Number(d.id))?.es);
  },
  pictoQuitar: d => { S.frase.splice(Number(d.i), 1); pintarFrase(); },
  pictoBorrarUno: () => { S.frase.pop(); pintarFrase(); },
  pictoBorrar: () => { S.frase = []; pintarFrase(); },
  pictoHablar: () => hablar(textoFrase()),
  pictoEnsenar: () => ensenarPictos(S.frase.map(id => ({ p: pictoPorId(id) }))),
  horarioEnsenar: () => ensenarPictos(horario().map(x => ({ p: pictoActividad(x.txt), extra: x.ini, texto: x.txt })), 'Horario de hoy'),
  picVista: d => { S.picVista = d.v; render(); },
  picCat: d => { S.picCat = d.k; render(); },
  picLengua: (d, el) => { D.ajustes[d.k] = el.checked; guardar(); render(); },
  picEditarModo: () => { S.picEditar = !S.picEditar; render(); },
  pictoEditar: d => {
    const p = pictoPorId(Number(d.id)), x = darija(p), prop = DARIJA[p.es] || ['', ''];
    modal({
      titulo: `Darija de «${esc(p.es)}»`, ok: 'Guardar',
      cuerpo: `<div style="display:flex;gap:14px;align-items:center"><img src="${imgPicto(p)}" alt="" style="width:90px;height:90px;object-fit:contain">
        <div class="muted tiny">Propuesta: <b>${esc(prop[0])}</b> <span dir="rtl" lang="ar">${esc(prop[1])}</span>${p.ar ? `<br>Árabe estándar: <span dir="rtl" lang="ar">${esc(p.ar)}</span>` : ''}</div></div>
        <div class="field"><label>Cómo se dice (letras normales, como lo escriben ellos)</label><input name="lat" value="${esc(x.lat)}" placeholder="chokran"></div>
        <div class="field"><label>En letras árabes (opcional)</label><input name="ar" dir="rtl" lang="ar" value="${esc(x.ar)}" placeholder="شكرا"></div>
        <p class="muted tiny">Pídele a un niño que lo escriba él en su móvil o en el tuyo. Se guarda cifrado en tu cuaderno.</p>
        ${x.propio ? '<button type="button" class="btn small" id="dar-prop">↺ Volver a la propuesta</button>' : ''}`,
      alAbrir: dlg => dlg.querySelector('#dar-prop')?.addEventListener('click', () => { delete D.ajustes.picDarija[p.id]; guardar(); dlg.close(); render(); }),
      alAceptar: dlg => {
        const f = dlg.querySelector('form').elements, v = { lat: f.lat.value.trim(), ar: f.ar.value.trim() };
        D.ajustes.picDarija ||= {};
        if (v.lat === prop[0] && v.ar === prop[1]) delete D.ajustes.picDarija[p.id]; else D.ajustes.picDarija[p.id] = v;
        guardar(); toast('Darija guardado'); render();
      },
    });
  },
  picVoz: (d, el) => { D.ajustes.picVoz = el.checked; guardar(); if (el.checked && !window.speechSynthesis) toast('Este dispositivo no permite leer en voz alta'); },
  nuevoTrat: d => abrirFormTrat(nino(d.id)),
  editarTrat: d => { const t = D.tratamientos.find(x => x.id === d.id); abrirFormTrat(nino(t.ninoId), t); },
  terminarTrat: d => {
    const t = D.tratamientos.find(x => x.id === d.id);
    confirmar('Terminar tratamiento', `<strong>${esc(textoTrat(t))}</strong>: hoy será el último día. Las tomas de hoy se pueden seguir apuntando y queda en «Tratamientos terminados».`, 'Terminar', () => {
      t.hasta = hoyISO() < (t.desde || '') ? t.desde : hoyISO(); guardar(); toast('Tratamiento terminado'); render();
    });
  },
  borrarTrat: d => {
    const t = D.tratamientos.find(x => x.id === d.id), c = D.tomas.filter(x => x.tratId === t.id).length;
    confirmar('Borrar tratamiento', `Se borrará <strong>${esc(textoTrat(t))}</strong>${c ? ` y sus ${c} tomas apuntadas` : ''}. No se puede deshacer.<br><br>Si el tratamiento ya ha acabado, mejor usa «Terminar»: así queda en el historial y en los informes.`, 'Borrar', () => {
      D.tratamientos = D.tratamientos.filter(x => x.id !== t.id); D.tomas = D.tomas.filter(x => x.tratId !== t.id); guardar(); render();
    });
  },
  tomaSi: d => { const t = D.tratamientos.find(x => x.id === d.t); marcarToma(S.recFecha, t, d.p, 'si'); guardar(); renderQuieto(); },
  tomaDeshacer: d => { const t = D.tratamientos.find(x => x.id === d.t); marcarToma(S.recFecha, t, d.p, null); guardar(); renderQuieto(); },
  tomaNo: d => {
    const t = D.tratamientos.find(x => x.id === d.t), n = nino(t.ninoId);
    modal({
      titulo: 'Toma no dada', ok: 'Apuntar',
      cuerpo: `<p style="margin-top:0"><strong>${esc(nombreNino(n))}</strong> · ${esc(textoTrat(t))} · ${esc(d.p)}</p>
        <div class="field"><label>Motivo</label><input name="motivo" list="motivos-toma" placeholder="Se ha negado, estaba fuera, lo ha vomitado…">
        <datalist id="motivos-toma"><option>Se ha negado</option><option>No estaba en el centro</option><option>Lo ha vomitado</option><option>Dormido</option><option>No quedaba medicamento</option></datalist></div>
        <p class="muted tiny">Si es importante (se niega varias veces, reacción…), escríbelo también en su diario como incidencia.</p>`,
      alAceptar: dlg => { marcarToma(S.recFecha, t, d.p, 'no', dlg.querySelector('[name=motivo]').value.trim()); guardar(); renderQuieto(); },
    });
  },
  puntual: d => abrirPuntual(d.id || (S.view === 'nino' ? S.childId : ''), S.view === 'recuento' && S.recFecha ? S.recFecha : hoyISO()),
  tomaPrecisa: d => {
    const t = D.tratamientos.find(x => x.id === d.t), n = nino(t.ninoId), f = S.recFecha;
    modal({
      titulo: 'Apuntar toma', ok: 'Apuntar',
      cuerpo: `<p style="margin-top:0"><strong>${esc(nombreNino(n))}</strong> · ${esc(textoTrat(t))}${t.motivo ? ' · ' + esc(t.motivo) : ''}</p>
        <div class="grid2"><div class="field"><label>Hora</label><input type="time" name="hora" value="${new Date().toTimeString().slice(0, 5)}" required></div>
        <div class="field"><label>Por qué (opcional)</label><input name="motivo" placeholder="Fiebre 38,2 °C"></div></div>`,
      alAceptar: dlg => {
        const fe = dlg.querySelector('form').elements, mot = fe.motivo.value.trim();
        D.tomas.push({ id: `${f}|${t.id}|p${uid()}`, fecha: f, tratId: t.id, ninoId: t.ninoId, prog: '', hora: fe.hora.value, estado: 'si', ...(mot ? { motivo: mot } : {}) });
        guardar(); toast('Toma apuntada'); renderQuieto();
      },
    });
  },
  tomaPrecisaBorrar: d => confirmar('Borrar toma', '¿Borrar esta toma apuntada?', 'Borrar', () => { D.tomas = D.tomas.filter(x => x.id !== d.id); guardar(); renderQuieto(); }),
  avisosPermiso: async () => { if ('Notification' in window) await Notification.requestPermission(); render(); },
  avisoPrueba: async () => { if (window.nativo) { toast(await window.nativo.probar() ? 'Sonará un aviso dentro de 5 segundos (puedes cerrar la app)' : 'Android no deja mandar avisos: actívalos en Ajustes del móvil → Apps → Cuaderno Educadora → Notificaciones'); return; } lanzarAviso({ id: 'prueba-' + Date.now(), hora: new Date().toTimeString().slice(0, 5), titulo: 'Aviso de prueba', k: '' }, 0); },
  avisosCalendario: () => {
    const ics = crearICS();
    if ((ics.match(/BEGIN:VEVENT/g) || []).length === 0) return toast('No hay eventos marcados para el calendario');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([ics], { type: 'text/calendar' }));
    a.download = 'horario-centro.ics';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    modal({
      titulo: '📅 Horario para el calendario', ok: 'Entendido',
      cuerpo: `<p style="margin-top:0">Se ha descargado <strong>horario-centro.ics</strong> con el horario y una alarma ${cfgAvisos().antes ? cfgAvisos().antes + ' minutos antes' : 'a la hora'} de cada evento, todos los días.</p>
        <ul style="line-height:1.6;padding-left:20px">
          <li><strong>Móvil Samsung / Xiaomi:</strong> abre el archivo desde Descargas y elige el Calendario para importarlo.</li>
          <li><strong>Google Calendar:</strong> en el ordenador, entra en calendar.google.com → ⚙ Configuración → Importar y exportar → Importar, y elige el archivo. Saldrá en el móvil. <strong>Ojo:</strong> Google no siempre respeta las alarmas del archivo; lo mejor es crear antes un calendario aparte (p. ej. «Centro»), importarlo ahí y en ese calendario poner «Notificaciones predeterminadas: 0 minutos antes».</li>
        </ul>
        <p class="muted tiny">Solo lleva el horario (actividades y horas), ningún dato de los niños. Si cambias el horario, borra los eventos antiguos del calendario e importa el nuevo.</p>`,
    });
  },
  editarHorario: () => { S.view = 'ajustes'; render(); setTimeout(() => { const t = $('#aj-horario'); if (t) { t.scrollIntoView({ block: 'center' }); t.focus(); } }, 50); },
  actualizarWeb: () => actualizarWeb(),
  listaMoviles: () => abrirListaMoviles(),
  pdfCaras: () => abrirPdfCaras(),
  compararWord: () => abrirCompararWord(),
  cerrarAvisoVersion: () => { sessionStorage.setItem('version-cerrada', versionNueva || ''); versionNueva = null; pintarAvisoVersion(); },
  buscarActualizacion: async () => {
    const v = await buscarVersionWeb();
    if (v) confirmar('Versión nueva', `Hay una versión nueva: <strong>${esc(v)}</strong> (tienes la ${esc(VERSION_APP)}). Se recarga la app y tendrás que poner la contraseña otra vez. Tus datos no se tocan.`, '🔄 Actualizar', actualizarWeb);
    else confirmar('Ya está al día', `Tienes la última versión (${esc(VERSION_APP)}). ¿Recargar la app igualmente? Tendrás que poner la contraseña otra vez.`, '🔄 Recargar', actualizarWeb);
  },
  irRecuento: d => { S.view = 'recuento'; S.recTipo = d.k; S.recVista = 'camas'; S.recFecha = hoyISO(); if (d.k === 'u') S.recTurno = turnoPorHora(); render(); },
  horarioDef: () => confirmar('Restablecer horario', 'Se volverá a poner el horario de ejemplo. Lo que hayas cambiado se perderá.', 'Restablecer', () => { delete D.ajustes.horario; guardar(); render(); }),
  moduloMas: () => { D.ajustes.modulos = [...(D.ajustes.modulos || []), { nombre: '', desde: '', hasta: '' }]; guardar(); render(); },
  moduloMenos: d => { D.ajustes.modulos.splice(Number(d.i), 1); guardar(); render(); },
  recModulo: d => { S.recModulo = d.m; render(); },
  recForzarMovil: () => { S.recForzarMovil = true; render(); },
  recVista: () => { S.recVista = S.recVista === 'tabla' ? 'camas' : 'tabla'; render(); },
  recDia: d => { const n = addDays(S.recFecha, Number(d.d)); if (n <= hoyISO()) { S.recFecha = n; S.recForzarMovil = false; render(); } },
  recHoy: () => { S.recFecha = hoyISO(); render(); },
  // Al tocar una cama solo se repinta esa cama y el resumen (para no perder la posición en la lista)
  recToggle: (d, el) => {
    const f = S.recFecha, k = S.recTipo, n = nino(d.id);
    if (k === 'l') return abrirLimpieza(n, f);
    marcarRec(f, d.id, k, !registro(f, d.id)?.[k]);
    guardar();
    el.outerHTML = tileRec(n, f, k);
    $('#rec-resumen').innerHTML = resumenRec(f, k);
    const c = cuentaRec(f, k), cnt = document.querySelector(`.rec-tipos [data-k="${k}"] .rec-cnt`);
    if (cnt) cnt.textContent = `${c.hechos}/${c.total}`;
  },
  recCelda: (d, el) => {
    if (d.k === 'l') return abrirLimpieza(nino(d.id), S.recFecha);
    const f = S.recFecha, ya = !!registro(f, d.id)?.[d.k];
    marcarRec(f, d.id, d.k, !ya); guardar();
    const h = registro(f, d.id)?.[d.k];
    const ico = d.k === 'u' && h ? (turno(turnoDe(registro(f, d.id)))?.ico || '✓') : '✓';
    el.classList.toggle('on', !!h); el.textContent = h ? ico + ' ' + h : '—';
    const i = TIPOS_REC.findIndex(t => t.k === d.k), c = cuentaRec(f, d.k);
    const pie = document.querySelectorAll('.rec-tabla tfoot td')[i + 1]; if (pie) pie.innerHTML = `<strong>${c.hechos}/${c.total}</strong>`;
    const cnt = document.querySelector(`.rec-tipos [data-k="${d.k}"] .rec-cnt`); if (cnt) cnt.textContent = `${c.hechos}/${c.total}`;
  },
  recTodos: () => {
    const f = S.recFecha, t = tipoRec(S.recTipo), faltan = listaRec(f).filter(n => !registro(f, n.id)?.[t.k]);
    if (!faltan.length) return toast('Ya están todos marcados');
    confirmar(`Marcar todos: ${t.n.toLowerCase()}`, `Se marcarán los ${faltan.length} que faltan (${esc(fmtFecha(f))}). Luego puedes desmarcar a quien no ${t.k === 'u' ? 'se haya duchado' : t.k === 'p' ? 'haya entregado el móvil' : t.k === 'e' ? 'haya recibido el móvil' : 'haya comido'} tocando su cama.`, 'Marcar todos', () => {
      for (const n of faltan) marcarRec(f, n.id, t.k, true);
      guardar(); render();
    });
  },
  huellaOn: () => modal({
    titulo: 'Activar huella', ok: 'Activar',
    cuerpo: `<p style="margin-top:0">Escribe tu contraseña una vez. Después el móvil te pedirá la huella (puede pedirla dos veces).</p>
      <div class="field"><label>Contraseña</label><input type="password" name="pw"></div><p class="error" id="h-err"></p>`,
    alAceptar: async dlg => {
      const err = dlg.querySelector('#h-err');
      err.textContent = 'Esperando a la huella…';
      const r = await window.api.huella.activar(dlg.querySelector('[name=pw]').value);
      if (!r.ok) {
        err.textContent = r.error === 'noprf'
          ? 'Este móvil o esta versión de Chrome no permite usar la huella para proteger datos. Actualiza Chrome y los «Servicios de Google Play» y vuelve a probar.'
          : r.error;
        return false;
      }
      toast('Huella activada 👆');
      pintarHuella();
    },
  }),
  huellaOff: () => confirmar('Desactivar huella', 'Para entrar tendrás que escribir la contraseña.', 'Desactivar', async () => {
    await window.api.huella.desactivar(); toast('Huella desactivada'); pintarHuella();
  }),
  ejemplo: () => {
    const ya = D.ninos.find(n => n.ejemplo);
    if (ya) { toast('Ya tienes un niño de ejemplo'); irANino(ya.id, 'ficha'); return; }
    crearEjemplo();
  },
  rangoAnimo: d => { S.rangoAnimo = Number(d.d); montarNino(); },
  verHechos: () => { S.verHechos = !S.verHechos; render(); },
  nuevoNino: () => abrirFormNino(),
  nuevoEnCama: d => { if ($('#modal').open) $('#modal').close(); abrirFormNino(null, { ubicacion: d.cama }); },
  camaANino: d => { if ($('#modal').open) $('#modal').close(); irANino(d.id, 'ficha'); },
  mapaCamas: () => abrirMapaCamas(),
  editarNino: d => abrirFormNino(nino(d.id)),
  informe: d => abrirInforme(nino(d.id)),

  notaRapida: () => {
    const activos = D.ninos.filter(n => !n.baja).sort((a, b) => nombreNino(a).localeCompare(nombreNino(b), 'es'));
    if (!activos.length) { toast('Primero crea la ficha de un niño'); return; }
    modal({
      titulo: 'Nota rápida', ayudas: AYUDA_NOTA,
      cuerpo: `<div class="field"><label>Niño</label><select name="ninoId">${activos.map(n => `<option value="${n.id}">${esc(nombreNino(n))}</option>`).join('')}</select></div>${formNotaHTML()}`,
      alAbrir: dlg => activarFormNota(dlg),
      alAceptar: dlg => {
        const v = leerFormNota(dlg);
        if (!v.texto && !v.animo) { toast('Escribe algo o elige un estado de ánimo'); return false; }
        D.notas.push({ id: uid(), ninoId: dlg.querySelector('[name=ninoId]').value, creado: new Date().toISOString(), ...v });
        guardar(); toast('Nota guardada'); render();
      },
    });
  },
  editarNota: d => {
    const x = D.notas.find(n => n.id === d.id);
    modal({
      titulo: 'Editar nota', ayudas: AYUDA_NOTA, cuerpo: formNotaHTML(x),
      alAbrir: dlg => activarFormNota(dlg),
      alAceptar: dlg => { Object.assign(x, leerFormNota(dlg)); guardar(); render(); },
    });
  },
  borrarNota: d => confirmar('Borrar nota', '¿Seguro que quieres borrar esta nota? No se puede deshacer.', 'Borrar', () => {
    D.notas = D.notas.filter(n => n.id !== d.id); guardar(); render();
  }),

  nuevoObjetivo: () => abrirFormObjetivo(nino(S.childId)),
  editarObjetivo: d => { const n = nino(S.childId); abrirFormObjetivo(n, n.objetivos.find(o => o.id === d.id)); },
  toggleObjetivo: d => {
    const o = nino(S.childId).objetivos.find(o => o.id === d.id);
    o.cumplido = !o.cumplido;
    if (o.cumplido) { o.fechaCumplido = hoyISO(); o.progreso = 100; toast('¡Objetivo conseguido! 🌟'); } else delete o.fechaCumplido;
    guardar(); montarNino();
  },
  borrarObjetivo: d => confirmar('Borrar objetivo', '¿Borrar este objetivo?', 'Borrar', () => {
    const n = nino(S.childId); n.objetivos = n.objetivos.filter(o => o.id !== d.id); guardar(); montarNino();
  }),

  nuevoRecordatorio: () => abrirFormRecordatorio(),
  editarRecordatorio: d => abrirFormRecordatorio(D.recordatorios.find(r => r.id === d.id)),
  toggleRecordatorio: d => { const r = D.recordatorios.find(r => r.id === d.id); r.hecho = !r.hecho; guardar(); render(); },
  borrarRecordatorio: d => confirmar('Borrar recordatorio', '¿Borrar este recordatorio?', 'Borrar', () => {
    D.recordatorios = D.recordatorios.filter(r => r.id !== d.id); guardar(); render();
  }),

  bajaNino: d => {
    const n = nino(d.id);
    modal({
      titulo: 'Registrar salida', ok: 'Registrar salida',
      cuerpo: `<p class="muted" style="margin-top:0">La ficha y las notas se conservan; el niño pasa a la lista «Han salido». Cuando ya no las necesites, puedes generar un informe final y borrar la ficha.</p>
        <div class="grid2"><div class="field"><label>Fecha de salida</label><input type="date" name="fecha" value="${hoyISO()}"></div>
        <div class="field"><label>Motivo / destino</label><input name="motivo" value="${esc(d.motivo || '')}" placeholder="Traslado a otro centro, mayoría de edad…"></div></div>
        ${abandonoAbierto(n) ? '<p class="muted tiny">Está en abandono: al darle de baja deja de contar en el parte (ni como ingresado ni como abandono) desde ese día.</p>' : ''}`,
      alAceptar: dlg => {
        const f = dlg.querySelector('form').elements;
        n.baja = true; n.fechaBaja = f.fecha.value; n.motivoBaja = f.motivo.value.trim();
        if (n.motivoBaja) n.observaciones = ((n.observaciones || '') + `\n\nSalida (${fmtFecha(n.fechaBaja)}): ${n.motivoBaja}`).trim();
        guardar(); render();
      },
    });
  },
  abNuevo: d => abrirFormAbandono(nino(d.id)),
  salidaRapida: () => abrirSalidaRapida(),
  salidaUno: d => abrirSalidaRapida(d.id),
  abandonoRapido: () => abrirAbandonoRapido(),
  salVuelta: d => volverSalida(d.ids.split(',')),
  salAbandono: d => { const n = nino(d.id), s = salidaAbierta(n);
    confirmar('No ha vuelto', `¿Apuntar un <strong>abandono</strong> de ${esc(nombreNino(n))}? Se fue durante la salida «${esc(s?.motivo || '')}».`, 'Apuntar abandono', () => {
      if (s) { s.vuelta = hoyISO(); s.horaVuelta = ahoraHM(); s.noVolvio = true; }
      (n.abandonos ||= []).push({ id: uid(), fecha: hoyISO(), hora: ahoraHM(), nota: s ? `No volvió de la salida: ${s.motivo || ''}` : '' });
      guardar(); render(); toast('🏃 Abandono apuntado');
    }); },
  salBorrar: d => confirmar('Borrar salida', 'Se quita esta salida del historial.', 'Borrar', () => { D.salidas = D.salidas.filter(s => s.id !== d.id); guardar(); render(); }),
  abVuelto: d => haVuelto(nino(d.id)),
  abEditar: d => { const n = nino(d.id); abrirFormAbandono(n, n.abandonos.find(x => x.id === d.ab)); },
  abBorrar: d => confirmar('Borrar abandono', 'Se quita este abandono del historial del niño.', 'Borrar', () => {
    const n = nino(d.id); n.abandonos = n.abandonos.filter(x => x.id !== d.ab); D.borrados.push({ id: d.ab, t: new Date().toISOString() }); guardar(); render();
  }),
  reactivarNino: d => { const n = nino(d.id); n.baja = false; delete n.fechaBaja; guardar(); render(); },
  borrarNino: d => {
    const n = nino(d.id), c = D.notas.filter(x => x.ninoId === n.id).length;
    confirmar('Borrar ficha', `Vas a borrar la ficha de <strong>${esc(nombreNino(n))}</strong>, sus ${c} notas, objetivos, recordatorios, tratamientos y recuentos. <strong>No se puede deshacer.</strong><br><br>Si puedes necesitarlo más adelante, crea antes un informe PDF.`, 'Borrar todo', () => {
      D.ninos = D.ninos.filter(x => x.id !== n.id);
      D.notas = D.notas.filter(x => x.ninoId !== n.id);
      D.recordatorios = D.recordatorios.filter(x => x.ninoId !== n.id);
      D.registros = D.registros.filter(x => x.ninoId !== n.id);
      D.tratamientos = D.tratamientos.filter(x => x.ninoId !== n.id);
      D.tomas = D.tomas.filter(x => x.ninoId !== n.id);
      D.salidas = D.salidas.filter(x => x.ninoId !== n.id);
      guardar(); toast('Ficha borrada'); S.view = 'ninos'; render();
    });
  },

  cambiarPw: () => modal({
    titulo: 'Cambiar contraseña', ok: 'Cambiar',
    cuerpo: `<div class="field"><label>Contraseña actual</label><input type="password" name="a"></div>
      <div class="field"><label>Nueva contraseña</label><input type="password" name="b"></div>
      <div class="field"><label>Repite la nueva</label><input type="password" name="c"></div>
      <p class="warning">Las copias de seguridad anteriores seguirán abriéndose con la contraseña antigua.</p><p class="error" id="pw-err"></p>`,
    alAceptar: async dlg => {
      const f = dlg.querySelector('form').elements, err = dlg.querySelector('#pw-err');
      if (f.b.value !== f.c.value) { err.textContent = 'Las nuevas contraseñas no coinciden.'; return false; }
      await guardarYa();
      const r = await window.api.changePassword(f.a.value, f.b.value, D);
      if (!r.ok) { err.textContent = r.error; return false; }
      toast(r.huellaDesactivada ? 'Contraseña cambiada. Vuelve a activar la huella en Ajustes.' : 'Contraseña cambiada');
      if (S.view === 'ajustes') pintarHuella();
    },
  }),
  exportar: async () => { await guardarYa(); const r = await window.api.exportBackup(); if (r) toast(r === 'apk' ? 'Elige dónde guardar la copia (Drive, Archivos…)' : window.api.esWeb ? 'Copia guardada en Descargas' : 'Copia guardada'); },
  pasarCompanera: () => abrirPasarCompanera(),
  parteTeams: () => abrirParteTeams(),
  irA: d => document.querySelector(d.sel)?.scrollIntoView({ behavior: 'smooth', block: 'start' }),
  importar: async () => {
    const file = await window.api.pickBackup(); if (!file) return;
    abrirImportar(file);
  },
  nubeActivar: async () => {
    if (!(await conectarNube())) return;
    D.ajustes.nube = true; guardar();
    await sincronizarNube();
    if (NUBE.estado === 'ok') toast('✅ Guardado en la nube. A partir de ahora se guarda solo.');
    else if (NUBE.estado === 'otraClave') toast('En tu Drive hay un cuaderno con otra contraseña. Toca el aviso de arriba para abrirlo.', 8000);
    render();
  },
  nubeDesactivar: () => confirmar('Dejar de guardar en la nube', 'Los cambios de este aparato ya no se subirán solos. Lo que ya está en tu Google Drive no se borra.', 'Dejar de guardar', () => {
    D.ajustes.nube = false; clearTimeout(NUBE.timer); guardar(); pintarNube(''); render();
  }),
  nubeAhora: async () => {
    if (!nubeActiva()) { S.view = 'ajustes'; return render(); }
    if (NUBE.estado === 'otraClave') return ACCIONES.driveBajar();
    if (NUBE.estado === 'reconectar' && !(await conectarNube())) return;
    await sincronizarNube();
    if (NUBE.estado === 'ok') toast('☁️ Todo guardado en la nube');
    else if (NUBE.estado === 'error') toast('No hay conexión con Google ahora mismo. Se subirá en cuanto haya internet.');
    if (S.view === 'ajustes') render();
  },
  nubeRecuperar: () => recuperarDeNube(),
  driveSubir: async () => {
    const drv = window.api.drive;
    drv.preparar();
    await guardarYa();
    toast('Subiendo a Google Drive…');
    const r = await llamarDrive(() => drv.subir());
    if (!r.ok) return toast(errorDrive(r.error), 7000);
    D.ajustes.driveSubida = new Date().toISOString(); if (r.fecha) localStorage.setItem('nube-fecha', r.fecha); guardar();
    toast('✅ Copia subida a Google Drive');
    if (S.view === 'ajustes') render();
  },
  driveBajar: async () => {
    const drv = window.api.drive;
    drv.preparar();
    toast('Buscando la copia en Google Drive…');
    const r = await llamarDrive(() => drv.bajar());
    if (!r.ok) return toast(r.vacio ? 'Todavía no hay ninguna copia en tu Google Drive. Súbela primero desde el otro aparato.' : errorDrive(r.error), 7000);
    abrirImportar(r.archivo, {
      titulo: 'Sincronizar desde Google Drive',
      aviso: `Copia de Google Drive subida el ${new Date(r.fecha).toLocaleString('es-ES', { dateStyle: 'short', timeStyle: 'short' })}.`,
      // Tras combinar, se vuelve a subir para que el otro aparato también lo tenga todo
      despues: async modo => {
        if (modo !== 'combinar') return;
        const s = await llamarDrive(() => drv.subir());
        if (s.ok) { D.ajustes.driveSubida = new Date().toISOString(); if (s.fecha) localStorage.setItem('nube-fecha', s.fecha); NUBE.sucio = false; pintarNube('ok'); }
      },
    });
  },
  driveDesconectar: () => confirmar('Desconectar Google Drive', 'La próxima vez que subas o sincronices te pedirá entrar otra vez con tu cuenta de Google. La copia que ya está en Drive no se borra.', 'Desconectar', async () => {
    await window.api.drive.desconectar(); toast('Google Drive desconectado'); if (nubeActiva()) pintarNube('reconectar');
  }),
  carpeta: () => window.api.dataFolder(),
};

async function llamarDrive(fn) {
  try { return await fn(); } catch (e) { return { ok: false, error: e && e.message }; }
}
function errorDrive(e) {
  e = String(e || '');
  if (/popup/.test(e)) return 'El navegador ha bloqueado la ventana de Google. Permite las ventanas emergentes y vuelve a pulsar.';
  if (/reconectar/.test(e)) return 'Hay que volver a conectar con Google: pulsa el botón otra vez.';
  if (/invalid_client|unauthorized_client|redirect_uri/.test(e)) return 'La app todavía no está bien dada de alta en Google (' + e + ').';
  if (/access_denied|cancel/.test(e)) return 'No se ha dado permiso en Google.';
  if (/tiempo/.test(e)) return 'Se ha tardado demasiado en entrar en Google. Vuelve a probar.';
  if (/drive-403/.test(e)) return 'Google no ha dado permiso para guardar en Drive. Desconecta y vuelve a conectar marcando la casilla de Drive.';
  if (/red|fetch|network/i.test(e)) return 'Sin conexión a internet. Prueba cuando tengas cobertura o wifi.';
  return 'No se ha podido conectar con Google Drive (' + e + ').';
}

function abrirImportar(file, { titulo = 'Abrir una copia', aviso = '', despues } = {}) {
    modal({
      titulo, ok: 'Continuar',
      cuerpo: `${aviso ? `<p class="muted" style="margin-top:0">${esc(aviso)}</p>` : ''}
        <div class="field"><label>Contraseña con la que se hizo la copia (o la del archivo que te ha pasado tu compañera)</label><input type="password" name="pw"></div>
        <div class="section-label">¿Qué hacer con los datos?</div>
        <label class="check" style="margin-bottom:10px;align-items:flex-start"><input type="radio" name="modo" value="combinar" checked>
          <span><strong>Combinar</strong> (recomendado)<br><span class="muted tiny">Añade lo nuevo de la copia y se queda con lo más reciente de cada ficha y nota. Para pasar datos entre el ordenador y el móvil.</span></span></label>
        <label class="check" style="align-items:flex-start"><input type="radio" name="modo" value="sustituir">
          <span><strong>Sustituir todo</strong><br><span class="muted tiny">Borra lo que hay aquí y deja solo lo de la copia. Para recuperar el cuaderno tras un problema.</span></span></label>
        <p class="error" id="imp-err"></p>`,
      alAceptar: async dlg => {
        const err = dlg.querySelector('#imp-err');
        err.textContent = 'Abriendo…';
        const r = await window.api.importBackup(file, dlg.querySelector('[name=pw]').value);
        if (!r.ok) { err.textContent = r.antiguo ? 'Esta copia es de una versión anterior del programa de ordenador. Abre el programa del ordenador (se actualiza solo) y vuelve a guardar la copia.' : 'Contraseña incorrecta o archivo dañado.'; return false; }
        await guardarYa();
        if (r.data.paquete) {
          const otro = r.data; delete otro.ajustes;
          const { data, st } = combinar(D, otro);
          D = data; normalizar(); await window.api.save(D);
          toast(`📥 Niños de tu compañera añadidos: ${st.nuevos} nuevos, ${st.actualizados} actualizados`, 6000);
          S.view = 'ninos'; return render();
        }
        if (dlg.querySelector('[name=modo]:checked').value === 'sustituir') {
          D = r.data; normalizar(); await window.api.save(D); toast('Copia restaurada');
        } else {
          const otro = r.data; otro.ninos ||= []; otro.notas ||= []; otro.recordatorios ||= []; otro.borrados ||= [];
          const { data, st } = combinar(D, otro, { ajustes: !!despues });
          D = data; normalizar(); await window.api.save(D);
          toast(st.nuevos + st.actualizados + st.borrados ? `Combinado: ${st.nuevos} nuevos, ${st.actualizados} actualizados, ${st.borrados} borrados` : 'Ya estaba todo al día');
        }
        const modo = dlg.querySelector('[name=modo]:checked').value;
        S.view = 'inicio'; render();
        if (despues) despues(modo);
      },
    });
}

window.addEventListener('beforeunload', () => { if (D) window.api.save(D); });

pantallaLogin();
