'use strict';
/* Cuaderno Educadora — interfaz. Todo el estado vive en `D` y se guarda cifrado vía window.api. */

// ======================= Constantes =======================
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
const S = { view: 'inicio', childId: null, tab: 'diario', filtroNinos: 'activos', ordenNinos: 'nombre', busqueda: '', filtroEtiqueta: '', verHechos: false };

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
function textoResena(n) { return n.resenado ? n.resenado + (n.resenado === 'Sí' && n.fechaResena ? ` (${fmtNum(n.fechaResena)})` : '') : ''; }
function diasEntre(a, b) { return Math.round((new Date(b + 'T12:00:00') - new Date(a + 'T12:00:00')) / 86400000); }
function edad(n) {
  if (n.fechaNacimiento) {
    const b = new Date(n.fechaNacimiento + 'T12:00:00'), t = new Date();
    let e = t.getFullYear() - b.getFullYear();
    if (t.getMonth() < b.getMonth() || (t.getMonth() === b.getMonth() && t.getDate() < b.getDate())) e--;
    return `${e} años`;
  }
  return n.edadEstimada ? `${n.edadEstimada} años (aprox.)` : '';
}
function nombreNino(n) { return n ? (n.nombre || n.codigo || 'Sin nombre') : ''; }
function iniciales(n) {
  const t = nombreNino(n).trim().split(/\s+/);
  return ((t[0]?.[0] || '?') + (t[1]?.[0] || '')).toUpperCase();
}
function colorNino(n) { let h = 0; for (const c of n.id) h = (h * 31 + c.charCodeAt(0)) >>> 0; return COLORES[h % COLORES.length]; }
function avatar(n, cls = '') {
  if (n.foto) return `<img class="avatar ${cls}" src="${esc(n.foto)}" alt="">`;
  return `<div class="avatar ${cls}" style="background:${colorNino(n)}">${esc(iniciales(n))}</div>`;
}
const nino = id => D.ninos.find(n => n.id === id);
const notasDe = id => D.notas.filter(x => x.ninoId === id).sort((a, b) => (b.fecha + (b.creado || '')).localeCompare(a.fecha + (a.creado || '')));

function toast(msg) {
  const t = $('#toast'); t.textContent = msg; t.classList.add('show');
  clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.remove('show'), 2200);
}

// ======================= Sincronización =======================
// Cada ficha, nota y recordatorio lleva `mod` (cuándo cambió por última vez) y los borrados se
// apuntan en D.borrados. Así, al pasar una copia entre PC y móvil, se pueden combinar sin perder nada.
const COLECCIONES = ['ninos', 'notas', 'recordatorios'];
let huellas = new Map();
const huella = o => { const { mod, ...r } = o; return JSON.stringify(r); };
function tomarHuellas() {
  huellas = new Map();
  for (const c of COLECCIONES) for (const x of D[c]) huellas.set(x.id, huella(x));
}
function sellar() {
  const ahora = new Date().toISOString(), vistos = new Map();
  for (const c of COLECCIONES) for (const x of D[c]) {
    const h = huella(x);
    if (huellas.get(x.id) !== h) x.mod = ahora;
    vistos.set(x.id, h);
  }
  for (const id of huellas.keys()) if (!vistos.has(id)) D.borrados.push({ id, t: ahora });
  const limite = new Date(Date.now() - 400 * 86400000).toISOString();
  D.borrados = D.borrados.filter(b => b.t > limite);
  huellas = vistos;
}
function combinar(A, B) {
  const borr = new Map();
  for (const b of [...(A.borrados || []), ...(B.borrados || [])]) if (!borr.has(b.id) || borr.get(b.id) < b.t) borr.set(b.id, b.t);
  const out = { ...A, borrados: [...borr].map(([id, t]) => ({ id, t })) };
  const st = { nuevos: 0, actualizados: 0, borrados: 0 };
  for (const c of COLECCIONES) {
    const m = new Map((A[c] || []).map(x => [x.id, x])), nuevos = new Set(), cambiados = new Set();
    for (const x of B[c] || []) {
      const a = m.get(x.id);
      if (!a) { m.set(x.id, x); nuevos.add(x.id); }
      else if ((x.mod || '') > (a.mod || '') && huella(x) !== huella(a)) { m.set(x.id, x); cambiados.add(x.id); }
    }
    out[c] = [...m.values()].filter(x => {
      const muerto = borr.has(x.id) && borr.get(x.id) >= (x.mod || '');
      if (muerto) { if (!nuevos.has(x.id)) st.borrados++; }
      else if (nuevos.has(x.id)) st.nuevos++;
      else if (cambiados.has(x.id)) st.actualizados++;
      return !muerto;
    });
  }
  return { data: out, st };
}

// ======================= Guardado =======================
let saveTimer = null;
function guardar() {
  sellar();
  $('#save-status').textContent = 'Guardando…';
  clearTimeout(saveTimer);
  saveTimer = setTimeout(async () => {
    try { await window.api.save(D); $('#save-status').textContent = 'Guardado ✓'; }
    catch (e) { $('#save-status').textContent = '⚠ Error al guardar'; toast('No se pudo guardar: ' + e.message); }
  }, 400);
}
async function guardarYa() { clearTimeout(saveTimer); if (D) await window.api.save(D); }

// ======================= Acceso =======================
let creando = false;
async function pantallaLogin() {
  D = null;
  $('#app').classList.add('hidden');
  $('#login').classList.remove('hidden');
  creando = !(await window.api.exists());
  $('#login-sub').textContent = creando ? 'Bienvenida. Elige una contraseña para proteger el cuaderno.' : 'Introduce tu contraseña para abrir el cuaderno.';
  $('#pw2').classList.toggle('hidden', !creando);
  $('#login-warning').classList.toggle('hidden', !creando);
  $('#login-btn').textContent = creando ? 'Crear cuaderno' : 'Entrar';
  $('#login-error').textContent = '';
  $('#pw1').value = ''; $('#pw2').value = '';
  $('#pw1').focus();
}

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
    $('#login').classList.add('hidden');
    $('#app').classList.remove('hidden');
    S.view = 'inicio';
    render();
  } finally { $('#login-btn').disabled = false; $('#login-btn').textContent = textoBtn; }
});

function normalizar() {
  D.ninos ||= []; D.notas ||= []; D.recordatorios ||= []; D.borrados ||= [];
  D.ajustes ||= {}; D.ajustes.bloqueoMin ??= 10;
  for (const n of D.ninos) { n.contactos ||= []; n.objetivos ||= []; n.documentos ||= []; n.idiomas ||= ''; }
  tomarHuellas();
}

async function bloquear() {
  await guardarYa();
  await window.api.lock();
  if ($('#modal').open) $('#modal').close();
  pantallaLogin();
}

// Bloqueo automático por inactividad
let ultimoMov = Date.now();
['mousemove', 'keydown', 'mousedown', 'wheel'].forEach(ev => window.addEventListener(ev, () => { ultimoMov = Date.now(); }, { passive: true }));
setInterval(() => {
  if (!D) return;
  const min = Number(D.ajustes.bloqueoMin) || 0;
  if (min > 0 && Date.now() - ultimoMov > min * 60000) bloquear();
}, 15000);

// ======================= Navegación =======================
document.addEventListener('click', e => {
  const nav = e.target.closest('[data-nav]');
  if (nav) { S.view = nav.dataset.nav; S.childId = null; render(); return; }
  const a = e.target.closest('[data-action]');
  if (a && ACCIONES[a.dataset.action]) ACCIONES[a.dataset.action](a.dataset, a, e);
});

function irANino(id, tab = 'diario') { S.view = 'nino'; S.childId = id; S.tab = tab; S.filtroEtiqueta = ''; render(); }

function render() {
  document.querySelectorAll('.nav').forEach(b => b.classList.toggle('active', b.dataset.nav === (S.view === 'nino' ? 'ninos' : S.view)));
  const v = $('#view');
  const vistas = { inicio: vInicio, ninos: vNinos, nino: vNino, agenda: vAgenda, ajustes: vAjustes };
  v.innerHTML = (vistas[S.view] || vInicio)();
  if (S.view === 'nino') montarNino();
  if (S.view === 'ninos') montarNinos();
}

// ======================= Vista: Inicio =======================
function alertasDocumentos(dias = 45) {
  const hoy = hoyISO(), lim = addDays(hoy, dias), out = [];
  for (const n of D.ninos.filter(n => !n.baja)) for (const d of n.documentos) {
    if (d.caducidad && d.caducidad <= lim) out.push({ n, d, vencido: d.caducidad < hoy });
  }
  return out.sort((a, b) => a.d.caducidad.localeCompare(b.d.caducidad));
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
    <div><h1>Hola${nombre}</h1><p class="muted" style="margin:4px 0 0">${(f => f[0].toUpperCase() + f.slice(1))(fmtFecha(hoy, true))}</p></div>
    <div class="actions">
      <button class="btn" data-action="nuevoRecordatorio">+ Recordatorio</button>
      <button class="btn primary" data-action="notaRapida">+ Nota rápida</button>
    </div>
  </div>
  <div class="stats">
    <div class="stat"><b>${activos.length}</b><span>niños activos</span></div>
    <div class="stat ${atrasados.length ? 'alert' : ''}"><b>${proximos.length}</b><span>citas y tareas de la agenda (7 días)${atrasados.length ? ` · ${atrasados.length} sin hacer de días pasados` : ''}</span></div>
    <div class="stat ${docs.length ? 'alert' : ''}"><b>${docs.length}</b><span>documentos por caducar</span></div>
    <div class="stat ${incSemana ? 'alert' : ''}"><b>${incSemana}</b><span>incidencias (7 días)</span></div>
  </div>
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
      ${docs.length ? `<div class="card"><div class="card-title"><h2>Documentos</h2></div>
        <table class="simple">${docs.map(({ n, d, vencido }) => `<tr data-action="abrirNino" data-id="${n.id}" data-tab="ficha" style="cursor:pointer">
          <td>${esc(nombreNino(n))}</td><td>${esc(d.tipo)}</td>
          <td><span class="chip ${vencido ? 'coral' : 'amber'}">${vencido ? 'Caducado' : 'Caduca'} ${fmtFecha(d.caducidad)}</span></td></tr>`).join('')}</table></div>` : ''}
      <div class="card">
        <div class="card-title"><h2>Sin nota hoy</h2><span class="muted tiny">${sinNotaHoy.length} de ${activos.length}</span></div>
        ${sinNotaHoy.length ? sinNotaHoy.map(n => `<div class="rem" data-action="abrirNino" data-id="${n.id}" style="cursor:pointer">${avatar(n, 'sm')}<div class="what">${esc(nombreNino(n))}</div><span class="muted tiny">${ultimoAnimo(n.id)}</span></div>`).join('')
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
    <div class="actions"><button class="btn primary" data-action="nuevoNino">+ Nuevo niño</button></div>
  </div>
  <div class="toolbar">
    <input id="buscar" type="search" placeholder="Buscar por nombre, código o país…" value="${esc(S.busqueda)}">
    <div class="seg">
      <button data-action="filtroNinos" data-f="activos" class="${S.filtroNinos === 'activos' ? 'on' : ''}">Activos</button>
      <button data-action="filtroNinos" data-f="baja" class="${S.filtroNinos === 'baja' ? 'on' : ''}">Han salido</button>
      <button data-action="filtroNinos" data-f="todos" class="${S.filtroNinos === 'todos' ? 'on' : ''}">Todos</button>
    </div>
    <div class="seg" title="Ordenar">
      <button data-action="ordenNinos" data-o="nombre" class="${S.ordenNinos === 'nombre' ? 'on' : ''}">A‑Z</button>
      <button data-action="ordenNinos" data-o="cama" class="${S.ordenNinos === 'cama' ? 'on' : ''}">🛏 Por cama</button>
    </div>
  </div>
  <div id="kids" class="kids"></div>`;
}

function montarNinos() {
  const pintar = () => {
    const q = S.busqueda.toLowerCase();
    const lista = D.ninos
      .filter(n => S.filtroNinos === 'todos' || (S.filtroNinos === 'baja' ? n.baja : !n.baja))
      .filter(n => !q || [n.nombre, n.codigo, n.pais, n.lugarNacimiento, n.ubicacion, n.idiomas].join(' ').toLowerCase().includes(q))
      .sort(S.ordenNinos === 'cama' ? porCama : (a, b) => nombreNino(a).localeCompare(nombreNino(b), 'es'));
    const tarjeta = n => `
      <div class="kid ${n.baja ? 'baja' : ''}" data-action="abrirNino" data-id="${n.id}">
        ${avatar(n)}
        <div class="info">
          <div class="name">${esc(nombreNino(n))}</div>
          <div class="meta">${esc([edad(n), n.lugarNacimiento || n.pais, n.ubicacion && '🛏 ' + textoCama(n.ubicacion)].filter(Boolean).join(' · '))}</div>
          <div class="mood-last muted">${n.baja ? 'Salió ' + fmtFecha(n.fechaBaja) : (ultimoAnimo(n.id) || 'Sin notas')}</div>
        </div>
      </div>`;
    if (!lista.length) {
      $('#kids').innerHTML = `<div class="empty" style="grid-column:1/-1">${D.ninos.length ? 'No hay resultados.' : 'Aún no hay niños. Pulsa «+ Nuevo niño» para crear la primera ficha.'}</div>`;
      return;
    }
    if (S.ordenNinos !== 'cama') { $('#kids').innerHTML = lista.map(tarjeta).join(''); return; }
    // Por literas: cada número tiene la cama A (arriba) y la B (abajo).
    // Si solo una está ocupada por un niño activo, se muestra la otra como libre.
    const grupos = new Map();
    for (const n of lista) { const c = cama(n.ubicacion), k = c ? c.num : ''; (grupos.get(k) || grupos.set(k, []).get(k)).push(n); }
    let html = '';
    for (const [num, ninos] of grupos) {
      html += `<div class="grupo-litera">${num ? '🛏 Litera ' + esc(num) : 'Sin cama asignada'}</div>`;
      if (!num) { html += ninos.map(tarjeta).join(''); continue; }
      for (const letra of ['A', 'B']) {
        const aqui = ninos.filter(n => cama(n.ubicacion).letra === letra);
        if (aqui.length) html += aqui.map(tarjeta).join('');
        else if (S.filtroNinos === 'activos' && !S.busqueda) html += `<div class="kid libre"><div class="avatar" style="background:var(--sand);color:var(--muted)">${letra}</div><div class="info"><div class="name">${num}${letra} · ${letra === 'A' ? 'arriba' : 'abajo'}</div><div class="meta">Cama libre</div></div></div>`;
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
  const tabs = [['diario', 'Diario'], ['animo', 'Ánimo'], ['objetivos', 'Objetivos'], ['ficha', 'Ficha'], ['agenda', 'Recordatorios']];
  const chips = [
    edad(n) && `<span class="chip">${esc(edad(n))}</span>`,
    n.ubicacion && `<span class="chip teal" title="Cama">🛏 ${esc(textoCama(n.ubicacion))}</span>`,
    (n.lugarNacimiento || n.pais) && `<span class="chip">${esc([n.lugarNacimiento, n.pais].filter(Boolean).join(', '))}</span>`,
    n.resenado && n.resenado !== 'Sí' && `<span class="chip amber">${n.resenado === 'No' ? 'No reseñado' : 'Reseña pendiente'}</span>`,
    n.idiomas && `<span class="chip teal">🗣 ${esc(n.idiomas)}</span>`,
    n.nivelEspanol && `<span class="chip teal">Español: ${esc(n.nivelEspanol)}</span>`,
    n.alergias && `<span class="chip coral">⚠ Alergias: ${esc(n.alergias)}</span>`,
    n.dieta && `<span class="chip amber">🍽 ${esc(n.dieta)}</span>`,
    n.baja && `<span class="chip coral">Salió el ${fmtFecha(n.fechaBaja)}</span>`,
  ].filter(Boolean).join('');
  return `
  <button class="back" data-nav="ninos">← Todos los niños</button>
  <div class="kid-head">
    ${avatar(n, 'lg')}
    <div class="titles">
      <h1>${esc(nombreNino(n))}${n.codigo && n.nombre ? ` <span class="muted" style="font-size:15px;font-weight:500">· ${esc(n.codigo)}</span>` : ''}</h1>
      <div class="chips">${chips}</div>
    </div>
    <div class="actions row">
      <button class="btn" data-action="editarNino" data-id="${n.id}">✎ Editar ficha</button>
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
    <div class="card"><div class="card-title"><h2>Datos de ingreso</h2></div><dl>
      ${fila('Nombre', n.nombre)}
      ${fila('Fecha de nacimiento', n.fechaNacimiento && `${fmtNum(n.fechaNacimiento)} (${edad(n)})`)}
      ${fila('Lugar de nacimiento', [n.lugarNacimiento, n.pais].filter(Boolean).join(', '))}
      ${fila('Fecha de entrada', n.fechaLlegada && fmtNum(n.fechaLlegada) + ` (hace ${diasEntre(n.fechaLlegada, hoy)} días)`)}
      ${fila('Documentación', textoDocs(n))}
      ${fila('Reseñado', textoResena(n) || 'Sin indicar')}
      ${fila('Ubicación (cama)', textoCama(n.ubicacion))}
    </dl>
    ${n.foto ? `<div class="foto-ficha"><img src="${esc(n.foto)}" alt="Foto"><span class="muted tiny">${n.fechaFoto ? 'Foto del ' + fmtNum(n.fechaFoto) : ''}</span></div>`
      : `<button class="btn small" style="margin-top:12px" data-action="editarNino" data-id="${n.id}">📷 Añadir foto</button>`}
    </div>
    ${(otros => otros.trim() ? `<div class="card"><div class="card-title"><h2>Otros datos</h2></div><dl>${otros}</dl></div>` : '')(
      fila('Código / expediente', n.codigo) + fila('Edad estimada', !n.fechaNacimiento && n.edadEstimada ? n.edadEstimada + ' años' : '') +
      fila('Idiomas', n.idiomas) + fila('Nivel de español', n.nivelEspanol) + fila('Colegio / curso', n.colegio))}
    <div class="card"><div class="card-title"><h2>Salud y cuidados</h2></div><dl>
      ${fila('Alergias', n.alergias || 'Ninguna conocida')}${fila('Medicación', n.medicacion)}${fila('Dieta / religión', n.dieta)}${fila('Observaciones', n.salud)}
    </dl></div>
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
  return `<div class="view-head"><div><h1>Agenda</h1><p class="muted" style="margin:4px 0 0">Citas médicas, juzgado, colegio, documentación, reuniones…</p></div></div>
  ${listaRecordatorios(D.recordatorios)}`;
}

// ======================= Vista: Ajustes =======================
function vAjustes() {
  const a = D.ajustes;
  return `
  <div class="view-head"><h1>Ajustes</h1></div>
  <div class="card" style="max-width:720px">
    <div class="card-title"><h2>Datos para los informes</h2></div>
    <div class="grid2">
      <div class="field"><label>Nombre de la educadora</label><input id="aj-edu" value="${esc(a.educadora)}"></div>
      <div class="field"><label>Centro / recurso</label><input id="aj-centro" value="${esc(a.centro)}"></div>
    </div>
    <div class="field" style="max-width:340px"><label>Bloquear automáticamente tras</label>
      <select id="aj-bloqueo">${[[5, '5 minutos'], [10, '10 minutos'], [20, '20 minutos'], [30, '30 minutos'], [0, 'Nunca (no recomendado)']].map(([v, t]) => `<option value="${v}" ${Number(a.bloqueoMin) === v ? 'selected' : ''}>${t} sin usar</option>`).join('')}</select>
    </div>
  </div>
  <div class="card" style="max-width:720px">
    <div class="card-title"><h2>Seguridad</h2></div>
    <p class="muted" style="margin-top:0">Los datos están cifrados (AES‑256) con tu contraseña. Sin ella no se pueden abrir.</p>
    <button class="btn" data-action="cambiarPw">Cambiar contraseña</button>
  </div>
  <div class="card" style="max-width:720px">
    <div class="card-title"><h2>Copias de seguridad</h2></div>
    <p class="muted" style="margin-top:0">La app guarda una copia automática cada día (las últimas 15). Además, puedes guardar una copia ${window.api.esWeb ? 'en la carpeta Descargas del móvil' : 'en un USB'}. La copia va cifrada con tu contraseña.</p>
    <div class="row">
      <button class="btn" data-action="exportar">💾 Guardar copia${window.api.esWeb ? '' : '…'}</button>
      <button class="btn" data-action="importar">Abrir una copia…</button>
      ${window.api.dataFolder ? '<button class="btn" data-action="carpeta">Abrir carpeta de datos</button>' : ''}
    </div>
  </div>
  <div class="card" style="max-width:720px">
    <div class="card-title"><h2>Pasar datos entre el ordenador y el móvil</h2></div>
    <ol class="muted" style="margin:0;padding-left:20px;line-height:1.7">
      <li>En el aparato donde has escrito, pulsa <strong>«Guardar copia»</strong>.</li>
      <li>Pasa el archivo <code>.enc</code> al otro aparato (por cable USB, por ejemplo).</li>
      <li>En el otro aparato, pulsa <strong>«Abrir una copia…»</strong> y elige <strong>«Combinar»</strong>: se añade lo nuevo y se queda lo más reciente de cada ficha y nota, sin perder nada.</li>
    </ol>
  </div>`;
}

document.addEventListener('change', e => {
  if (!D) return;
  const id = e.target.id;
  if (id === 'aj-edu') { D.ajustes.educadora = e.target.value.trim(); guardar(); }
  if (id === 'aj-centro') { D.ajustes.centro = e.target.value.trim(); guardar(); }
  if (id === 'aj-bloqueo') { D.ajustes.bloqueoMin = Number(e.target.value); guardar(); }
});

// ======================= Modal =======================
function modal({ titulo, cuerpo, ok = 'Guardar', peligro = false, alAbrir, alAceptar }) {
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
    <div class="row">
      ${window.api.esWeb ? '<label class="btn small primary" style="margin:0;color:#fff">📷 Hacer foto<input type="file" class="foto-in" accept="image/*" capture="environment" hidden></label>' : ''}
      <label class="btn small" style="margin:0;color:var(--ink)">${window.api.esWeb ? 'Elegir de la galería' : 'Elegir foto'}<input type="file" class="foto-in" accept="image/*" hidden></label>
      <button type="button" class="btn small" id="quitar-foto">Quitar</button>
    </div>
  </div>
  <div class="section-label">Datos de ingreso</div>
  <div class="grid2">
    <div class="field"><label>Nombre</label><input name="nombre" value="${esc(n.nombre)}"></div>
    <div class="field"><label>Fecha de nacimiento</label><input type="date" name="fechaNacimiento" value="${esc(n.fechaNacimiento)}"></div>
  </div>
  <div class="grid2">
    <div class="field"><label>Lugar de nacimiento</label><input name="lugarNacimiento" value="${esc(n.lugarNacimiento)}" list="lugares" placeholder="Fez, Tánger, Tetuán…"></div>
    <div class="field"><label>País</label><input name="pais" value="${esc(n.pais)}" list="paises"></div>
  </div>
  <div class="grid2">
    <div class="field"><label>Fecha de entrada</label><input type="date" name="fechaLlegada" value="${esc(n.fechaLlegada || hoyISO())}"></div>
    <div class="field"><label>Ubicación (cama)</label><input name="ubicacion" value="${esc(n.ubicacion)}" placeholder="Ej.: 54A (A = arriba, B = abajo)" style="text-transform:uppercase" autocapitalize="characters"></div>
  </div>
  <div class="grid2">
    <div class="field"><label>Reseñado</label><select name="resenado">${opt(RESENA, n.resenado)}</select></div>
    <div class="field"><label>Fecha de la reseña</label><input type="date" name="fechaResena" value="${esc(n.fechaResena)}"></div>
  </div>
  <label>Documentación</label>
  <div class="list-edit" id="documentos">${n.documentos.map(d => filaDoc(d)).join('')}</div>
  <button type="button" class="btn small" id="add-doc">+ Añadir documento</button>
  <span class="muted tiny">&nbsp;Si no tiene ninguno, déjalo vacío (saldrá «Sin documentación»).</span>
  <datalist id="lugares">${LUGARES.map(p => `<option value="${p}">`).join('')}</datalist>
  <datalist id="paises">${['Marruecos', 'Argelia', 'Guinea', 'Mali', 'Senegal', 'Costa de Marfil', 'Gambia', 'Camerún', 'Sudán', 'Siria'].map(p => `<option value="${p}">`).join('')}</datalist>
  <div class="section-label">Otros datos</div>
  <div class="grid3">
    <div class="field"><label>Código / nº expediente</label><input name="codigo" value="${esc(n.codigo)}"></div>
    <div class="field"><label>Edad estimada (si no hay fecha)</label><input type="number" min="0" max="18" name="edadEstimada" value="${esc(n.edadEstimada)}"></div>
    <div class="field"><label>Colegio / curso</label><input name="colegio" value="${esc(n.colegio)}"></div>
  </div>
  <div class="section-label">Idioma</div>
  <div class="grid2">
    <div class="field"><label>Idiomas que habla</label><input name="idiomas" value="${esc(n.idiomas)}" placeholder="Darija, tamazight, francés…"></div>
    <div class="field"><label>Nivel de español</label><select name="nivelEspanol">${opt(NIVELES_ES, n.nivelEspanol)}</select></div>
  </div>
  <div class="section-label">Salud y cuidados</div>
  <div class="grid2">
    <div class="field"><label>Alergias</label><input name="alergias" value="${esc(n.alergias)}"></div>
    <div class="field"><label>Medicación</label><input name="medicacion" value="${esc(n.medicacion)}"></div>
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

function abrirFormNino(existente) {
  const n = existente ? structuredClone(existente) : { id: uid(), contactos: [], documentos: [], objetivos: [] };
  let avisoCama = null;
  modal({
    titulo: existente ? 'Editar ficha' : 'Nuevo niño',
    cuerpo: formNinoHTML(n),
    alAbrir: dlg => {
      dlg.querySelectorAll('.foto-in').forEach(inp => inp.addEventListener('change', async e => {
        const f = e.target.files[0]; if (!f) return;
        try { n.foto = await redimensionarFoto(f); n.fechaFoto = hoyISO(); } catch (_) { toast('No se pudo leer la imagen'); return; }
        dlg.querySelector('#foto-prev').innerHTML = avatar(n, 'lg');
      }));
      dlg.querySelector('#quitar-foto').addEventListener('click', () => { delete n.foto; delete n.fechaFoto; dlg.querySelector('#foto-prev').innerHTML = avatar(n, 'lg'); });
      dlg.querySelector('#add-contacto').addEventListener('click', () => dlg.querySelector('#contactos').insertAdjacentHTML('beforeend', filaContacto()));
      dlg.querySelector('#add-doc').addEventListener('click', () => dlg.querySelector('#documentos').insertAdjacentHTML('beforeend', filaDoc()));
      dlg.addEventListener('click', e => { if (e.target.closest('[data-quitar]')) e.target.closest('.li').remove(); });
    },
    alAceptar: dlg => {
      const f = dlg.querySelector('form');
      for (const k of ['nombre', 'codigo', 'fechaNacimiento', 'edadEstimada', 'fechaLlegada', 'pais', 'lugarNacimiento', 'ubicacion', 'resenado', 'fechaResena', 'colegio', 'idiomas', 'nivelEspanol', 'alergias', 'medicacion', 'dieta', 'salud', 'observaciones'])
        n[k] = f.elements[k].value.trim();
      if (!n.nombre && !n.codigo) { toast('Pon un nombre o un código'); return false; }
      n.ubicacion = n.ubicacion.toUpperCase().replace(/\s+/g, '');
      const ocupa = n.ubicacion && D.ninos.find(x => x.id !== n.id && !x.baja && x.ubicacion === n.ubicacion);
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
      irANino(n.id, existente ? S.tab : 'diario');
    },
  });
}

// ---- Formulario de recordatorio ----
function abrirFormRecordatorio(r) {
  const x = r || { fecha: hoyISO(), ninoId: S.view === 'nino' ? S.childId : '' };
  const activos = D.ninos.filter(n => !n.baja || n.id === x.ninoId).sort((a, b) => nombreNino(a).localeCompare(nombreNino(b), 'es'));
  modal({
    titulo: r ? 'Editar recordatorio' : 'Nuevo recordatorio',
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
    titulo: o ? 'Editar objetivo' : 'Nuevo objetivo',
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
      <label class="check"><input type="checkbox" name="objetivos" checked> Objetivos y progreso</label>
      <label class="check"><input type="checkbox" name="animo" checked> Gráfico del estado de ánimo</label>
      <label class="check"><input type="checkbox" name="notas" checked> Notas del diario</label>
      <label class="check"><input type="checkbox" name="contactos"> Contactos</label>
      <div class="field" style="margin-top:12px"><label>Valoración / conclusiones (opcional, aparece al final)</label><textarea name="valoracion"></textarea></div>`,
    alAceptar: async dlg => {
      const f = dlg.querySelector('form').elements;
      const op = { desde: f.desde.value, hasta: f.hasta.value, datos: f.datos.checked, objetivos: f.objetivos.checked, animo: f.animo.checked, notas: f.notas.checked, contactos: f.contactos.checked, valoracion: f.valoracion.value.trim() };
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
    ${n.foto ? `<img src="${esc(n.foto)}">` : `<div class="av">${esc(iniciales(n))}</div>`}
    <div><h1>Informe de seguimiento — ${esc(nombreNino(n))}</h1>
    <div class="sub">Periodo: ${fmtFecha(op.desde)} – ${fmtFecha(op.hasta)} · Elaborado el ${fmtFecha(hoyISO())}${D.ajustes.educadora ? ' por ' + esc(D.ajustes.educadora) : ''}${D.ajustes.centro ? ' · ' + esc(D.ajustes.centro) : ''}</div></div>
  </header>

  ${op.datos ? `<div class="cols">
    <div><h2>Datos de ingreso</h2><table>
      ${fila('Nombre', n.nombre)}${n.fechaNacimiento ? fila('Fecha de nacimiento', `${fmtNum(n.fechaNacimiento)} (${edad(n)})`) : fila('Edad', edad(n))}
      ${fila('Lugar de nacimiento', [n.lugarNacimiento, n.pais].filter(Boolean).join(', '))}${fila('Fecha de entrada', fmtNum(n.fechaLlegada))}
      ${fila('Documentación', textoDocs(n))}${fila('Reseñado', textoResena(n))}${fila('Ubicación (cama)', textoCama(n.ubicacion))}
      ${fila('Código', n.codigo)}${fila('Idiomas', n.idiomas)}${fila('Nivel de español', n.nivelEspanol)}${fila('Colegio / curso', n.colegio)}
    </table>
    ${n.foto ? `<div class="foto"><img src="${esc(n.foto)}">${n.fechaFoto ? `<div>Foto del ${fmtNum(n.fechaFoto)}</div>` : ''}</div>` : ''}</div>
    <div><h2>Salud y cuidados</h2><table>
      ${fila('Alergias', n.alergias || 'Ninguna conocida')}${fila('Medicación', n.medicacion)}${fila('Dieta', n.dieta)}${fila('Observaciones', n.salud)}
    </table></div></div>` : ''}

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
  lock: bloquear,
  abrirNino: d => irANino(d.id, d.tab),
  tab: d => { S.tab = d.tab; S.filtroEtiqueta = ''; render(); },
  filtroNinos: d => { S.filtroNinos = d.f; render(); },
  ordenNinos: d => { S.ordenNinos = d.o; render(); },
  rangoAnimo: d => { S.rangoAnimo = Number(d.d); montarNino(); },
  verHechos: () => { S.verHechos = !S.verHechos; render(); },
  nuevoNino: () => abrirFormNino(),
  editarNino: d => abrirFormNino(nino(d.id)),
  informe: d => abrirInforme(nino(d.id)),

  notaRapida: () => {
    const activos = D.ninos.filter(n => !n.baja).sort((a, b) => nombreNino(a).localeCompare(nombreNino(b), 'es'));
    if (!activos.length) { toast('Primero crea la ficha de un niño'); return; }
    modal({
      titulo: 'Nota rápida',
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
      titulo: 'Editar nota', cuerpo: formNotaHTML(x),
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
        <div class="field"><label>Motivo / destino</label><input name="motivo" placeholder="Traslado a otro centro, mayoría de edad…"></div></div>`,
      alAceptar: dlg => {
        const f = dlg.querySelector('form').elements;
        n.baja = true; n.fechaBaja = f.fecha.value; n.motivoBaja = f.motivo.value.trim();
        if (n.motivoBaja) n.observaciones = ((n.observaciones || '') + `\n\nSalida (${fmtFecha(n.fechaBaja)}): ${n.motivoBaja}`).trim();
        guardar(); render();
      },
    });
  },
  reactivarNino: d => { const n = nino(d.id); n.baja = false; delete n.fechaBaja; guardar(); render(); },
  borrarNino: d => {
    const n = nino(d.id), c = D.notas.filter(x => x.ninoId === n.id).length;
    confirmar('Borrar ficha', `Vas a borrar la ficha de <strong>${esc(nombreNino(n))}</strong>, sus ${c} notas, objetivos y recordatorios. <strong>No se puede deshacer.</strong><br><br>Si puedes necesitarlo más adelante, crea antes un informe PDF.`, 'Borrar todo', () => {
      D.ninos = D.ninos.filter(x => x.id !== n.id);
      D.notas = D.notas.filter(x => x.ninoId !== n.id);
      D.recordatorios = D.recordatorios.filter(x => x.ninoId !== n.id);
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
      toast('Contraseña cambiada');
    },
  }),
  exportar: async () => { await guardarYa(); const r = await window.api.exportBackup(); if (r) toast(window.api.esWeb ? 'Copia guardada en Descargas' : 'Copia guardada'); },
  importar: async () => {
    const file = await window.api.pickBackup(); if (!file) return;
    modal({
      titulo: 'Abrir una copia', ok: 'Continuar',
      cuerpo: `
        <div class="field"><label>Contraseña con la que se hizo la copia</label><input type="password" name="pw"></div>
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
        if (dlg.querySelector('[name=modo]:checked').value === 'sustituir') {
          D = r.data; normalizar(); await window.api.save(D); toast('Copia restaurada');
        } else {
          const otro = r.data; otro.ninos ||= []; otro.notas ||= []; otro.recordatorios ||= []; otro.borrados ||= [];
          const { data, st } = combinar(D, otro);
          D = data; normalizar(); await window.api.save(D);
          toast(st.nuevos + st.actualizados + st.borrados ? `Combinado: ${st.nuevos} nuevos, ${st.actualizados} actualizados, ${st.borrados} borrados` : 'Ya estaba todo al día');
        }
        S.view = 'inicio'; render();
      },
    });
  },
  carpeta: () => window.api.dataFolder(),
};

window.addEventListener('beforeunload', () => { if (D) window.api.save(D); });

pantallaLogin();
