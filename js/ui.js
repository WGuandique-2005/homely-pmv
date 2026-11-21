/* ============================================================
   HOMELY · ui.js — Kit de componentes de interfaz
   Render puro (strings HTML) + helpers de feedback.
   ============================================================ */

/* ---------- Dinero: SIEMPRE centavos → string ---------- */
export function money(cents, opts = {}) {
  const v = (Number(cents) || 0) / 100;
  return v.toLocaleString('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: opts.cents === false ? 0 : 2,
  });
}

/* ---------- Iconos ---------- */
export function icon(name, cls = '') {
  return `<span class="material-symbols-rounded ${cls}" aria-hidden="true">${name}</span>`;
}

/* ---------- Tiempo relativo ---------- */
export function timeAgo(iso) {
  if (!iso) return '';
  const s = Math.floor((Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return 'hace instantes';
  const m = Math.floor(s / 60);
  if (m < 60) return `hace ${m} min`;
  const h = Math.floor(m / 60);
  if (h < 24) return `hace ${h} h`;
  const d = Math.floor(h / 24);
  if (d < 30) return `hace ${d} ${d === 1 ? 'día' : 'días'}`;
  return new Date(iso).toLocaleDateString('es-SV', { day: 'numeric', month: 'short' });
}

export function fmtDate(iso) {
  if (!iso) return '';
  return new Date(iso).toLocaleDateString('es-SV', { day: 'numeric', month: 'long', year: 'numeric' });
}

export function fmtDateTime(iso) {
  if (!iso) return '';
  return new Date(iso).toLocaleString('es-SV', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
}

/* ---------- Avatar (iniciales o imagen) ---------- */
export function avatar(name, url, size = 40, cls = '') {
  const dpr = window.devicePixelRatio > 1 ? '2x' : '1x';
  if (url) {
    return `<img src="${url}${url.includes('?') ? '&' : '?'}width=${size * 2}&dpr=${dpr}" alt="${esc(name || 'Usuario')}" class="avatar-img ${cls}" style="width:${size}px;height:${size}px;" loading="lazy">`;
  }
  const initials = (name || 'U')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0])
    .join('')
    .toUpperCase();
  const fs = Math.max(11, Math.round(size * 0.38));
  return `<span class="avatar-img ${cls} grid place-items-center font-extrabold" style="width:${size}px;height:${size}px;font-size:${fs}px;background:var(--c-action-soft);color:var(--c-on-action-soft);" aria-hidden="true">${esc(initials)}</span>`;
}

/* ---------- Escape HTML (seguridad básica XSS) ---------- */
export function esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/* ---------- Estrellas ---------- */
export function stars(rating, count = null) {
  const r = Math.round((Number(rating) || 0) * 2) / 2;
  let html = '<span class="stars" role="img" aria-label="Calificación ' + r + ' de 5">';
  for (let i = 1; i <= 5; i++) {
    const name = r >= i ? 'star' : r >= i - 0.5 ? 'star_half' : 'star';
    const fill = r >= i - 0.5 ? 'ms-fill' : '';
    html += icon(name, fill);
  }
  html += '</span>';
  if (count !== null) html += `<span class="text-xs font-semibold" style="color:var(--c-on-surface-var)">(${count})</span>`;
  return html;
}

/* ---------- Badges de estado ---------- */
const REQ_STATUS = {
  draft:        { label: 'Borrador',   cls: 'badge-neutral', ic: 'edit_note' },
  open:         { label: 'Buscando técnico', cls: 'badge-amber', ic: 'search' },
  assigned:     { label: 'Asignada',   cls: 'badge-petrol', ic: 'assignment_ind' },
  accepted:     { label: 'Aceptada',   cls: 'badge-petrol', ic: 'check_circle' },
  on_the_way:   { label: 'Técnico en camino', cls: 'badge-brand', ic: 'directions_car' },
  in_progress:  { label: 'En progreso', cls: 'badge-brand', ic: 'construction' },
  completed:    { label: 'Completado', cls: 'badge-sage', ic: 'task_alt' },
  cancelled:    { label: 'Cancelada',  cls: 'badge-error', ic: 'cancel' },
};
export function requestStatusBadge(status) {
  const s = REQ_STATUS[status] || { label: status, cls: 'badge-neutral', ic: 'info' };
  return `<span class="badge ${s.cls}">${icon(s.ic)} ${esc(s.label)}</span>`;
}
export function requestStatusLabel(status) {
  return (REQ_STATUS[status] || { label: status }).label;
}

const URGENCY = {
  asap:     { label: 'Lo antes posible', cls: 'badge-error' },
  high:     { label: 'Urgente', cls: 'badge-amber' },
  normal:   { label: 'Normal', cls: 'badge-neutral' },
  flexible: { label: 'Flexible', cls: 'badge-neutral' },
};
export function urgencyBadge(u) {
  const s = URGENCY[u] || URGENCY.normal;
  return `<span class="badge ${s.cls}">${esc(s.label)}</span>`;
}

const VERIFY = {
  not_started:       { label: 'Sin iniciar', cls: 'badge-neutral' },
  pending_documents: { label: 'Documentos pendientes', cls: 'badge-amber' },
  under_review:      { label: 'En revisión', cls: 'badge-petrol' },
  approved:          { label: 'Verificado', cls: 'badge-sage' },
  rejected:          { label: 'Rechazado', cls: 'badge-error' },
};
export function verificationBadge(v) {
  const s = VERIFY[v] || VERIFY.not_started;
  return `<span class="badge ${s.cls}">${s.label}</span>`;
}

const TX = {
  earning:    { label: 'Ingreso', ic: 'trending_up', sign: '+', cls: 'text' },
  withdrawal: { label: 'Retiro', ic: 'south_west', sign: '−', cls: '' },
  adjustment: { label: 'Ajuste', ic: 'balance', sign: '+', cls: '' },
};
export function txTypeMeta(t) { return TX[t] || { label: t, ic: 'receipt_long', sign: '' }; }

export function txStatusBadge(s) {
  return s === 'completed'
    ? '<span class="badge badge-sage">Completado</span>'
    : s === 'pending'
      ? '<span class="badge badge-amber">Pendiente</span>'
      : '<span class="badge badge-error">Fallido</span>';
}

export function verifiedChip() {
  return `<span class="badge badge-sage">${icon('verified')} Verificado</span>`;
}

/* ---------- Skeletons / empty / error ---------- */
export function skeleton(h = 90, cls = '') {
  return `<div class="skeleton ${cls}" style="height:${typeof h === 'number' ? h + 'px' : h};"></div>`;
}
export function skeletonCards(n = 3) {
  return Array.from({ length: n }, () =>
    `<div class="card p-4 flex gap-4 items-center">${skeleton(52, 'avatar-img !rounded-full')}<div class="flex-1 space-y-2">${skeleton(16)}${skeleton(12, 'w-2/3')}</div></div>`
  ).join('');
}

export function emptyState({ icon: ic = 'inbox', title, desc = '', action = '' }) {
  return `
  <div class="text-center py-12 px-6 fade-up">
    <div class="w-16 h-16 rounded-full grid place-items-center mx-auto mb-4" style="background:var(--c-surface-cont);">
      ${icon(ic, 'ms-xl')}
    </div>
    <h3 class="font-bold text-lg mb-1">${esc(title)}</h3>
    ${desc ? `<p class="text-sm max-w-sm mx-auto mb-5" style="color:var(--c-on-surface-var)">${esc(desc)}</p>` : ''}
    ${action}
  </div>`;
}

export function errorState(msg = 'No pudimos cargar la información.', retry = true) {
  return emptyState({
    icon: 'cloud_off',
    title: 'Algo salió mal',
    desc: msg,
    action: retry ? '<button class="btn btn-tertiary btn-sm" onclick="location.reload()">' + icon('refresh') + ' Reintentar</button>' : '',
  });
}

/* ---------- Toasts ---------- */
export function toast(title, msg = '', type = 'info', ms = 3800) {
  let root = document.getElementById('toast-root');
  if (!root) {
    root = document.createElement('div');
    root.id = 'toast-root';
    root.setAttribute('role', 'status');
    root.setAttribute('aria-live', 'polite');
    document.body.appendChild(root);
  }
  const ic = { info: 'info', success: 'check_circle', error: 'error', warning: 'warning' }[type] || 'info';
  const color = { info: 'var(--c-petrol)', success: 'var(--c-sage)', error: 'var(--c-error)', warning: 'var(--c-amber)' }[type] || 'var(--c-petrol)';
  const el = document.createElement('div');
  el.className = 'toast';
  el.innerHTML = `
    ${icon(ic, 'ms-fill')}<span style="color:${color};display:flex;"> </span>
    <div class="min-w-0 flex-1">
      <div class="t-title">${esc(title)}</div>
      ${msg ? `<div class="t-msg">${esc(msg)}</div>` : ''}
    </div>`;
  root.appendChild(el);
  setTimeout(() => {
    el.classList.add('out');
    setTimeout(() => el.remove(), 260);
  }, ms);
}
export const toastError = (t, m) => toast(t, m, 'error');

/** Traduce errores de Supabase/Postgres a mensajes humanos. */
export function friendlyError(err) {
  const raw = err?.message || String(err || '');
  const map = [
    [/Invalid login credentials/i, 'Correo o contraseña incorrectos.'],
    [/User already registered/i, 'Ya existe una cuenta con este correo.'],
    [/Password should be at least/i, 'La contraseña debe tener al menos 6 caracteres.'],
    [/La solicitud acaba de ser tomada/i, 'La solicitud acaba de ser tomada por otro técnico.'],
    [/no corresponde a tu especialidad/i, 'Esta solicitud no corresponde a tu especialidad.'],
    [/Debes ser un técnico verificado/i, 'Debes completar tu verificación para aceptar solicitudes.'],
    [/Solo el cliente puede cancelar/i, 'Solo el cliente puede cancelar esta solicitud.'],
    [/Transición de estado no válida/i, 'No se puede realizar este cambio de estado.'],
    [/Saldo disponible insuficiente/i, 'Saldo disponible insuficiente.'],
    [/ya está en curso y no puede modificarse/i, 'La solicitud ya está en curso y no puede modificarse.'],
    [/Failed to fetch|NetworkError/i, 'Sin conexión. Revisa tu internet e inténtalo de nuevo.'],
    [/row-level security/i, 'No tienes permiso para esta acción.'],
  ];
  for (const [re, msg] of map) if (re.test(raw)) return msg;
  return raw.replace(/^duplicate key value.*$/i, 'Ese registro ya existe.');
}

/* ---------- Modal (promise-based confirm) ---------- */
export function openModal({ title, body = '', footer = '', wide = false, onClose }) {
  const backdrop = document.createElement('div');
  backdrop.className = 'modal-backdrop';
  backdrop.innerHTML = `
    <div class="modal-card ${wide ? 'wide' : ''}" role="dialog" aria-modal="true" aria-label="${esc(title)}">
      <div class="modal-head">
        <h3>${esc(title)}</h3>
        <button class="btn btn-ghost btn-icon !min-h-9 !min-w-9 !p-2" data-close aria-label="Cerrar" style="border-radius:.5rem;">${icon('close')}</button>
      </div>
      <div class="modal-body">${body}</div>
      ${footer ? `<div class="modal-foot">${footer}</div>` : ''}
    </div>`;
  document.body.appendChild(backdrop);
  const close = () => { backdrop.remove(); document.removeEventListener('keydown', onKey); onClose?.(); };
  const onKey = (e) => { if (e.key === 'Escape') close(); };
  document.addEventListener('keydown', onKey);
  backdrop.addEventListener('click', (e) => { if (e.target === backdrop) close(); });
  backdrop.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', close));
  return { el: backdrop, close };
}

export function confirmModal({ title, message, confirmLabel = 'Confirmar', danger = false }) {
  return new Promise((resolve) => {
    const m = openModal({
      title,
      body: `<p class="text-sm leading-6" style="color:var(--c-on-surface-var)">${message}</p>`,
      footer: `
        <button class="btn btn-tertiary" data-close>Cancelar</button>
        <button class="btn ${danger ? 'btn-danger' : 'btn-primary'}" data-ok>${esc(confirmLabel)}</button>`,
      onClose: () => resolve(false),
    });
    m.el.querySelector('[data-ok]').addEventListener('click', () => { m.el.remove(); resolve(true); });
  });
}

/* ---------- Botón con spinner ---------- */
export function btnBusy(btn, busy, busyLabel = 'Procesando…') {
  if (!btn) return;
  if (busy) {
    btn.dataset.label = btn.innerHTML;
    btn.disabled = true;
    btn.innerHTML = `${icon('progress_activity', 'spin')} ${esc(busyLabel)}`;
  } else {
    btn.disabled = false;
    if (btn.dataset.label) btn.innerHTML = btn.dataset.label;
  }
}

/* ---------- Demo tag ---------- */
export function demoTag(text = 'Demo') {
  return `<span class="demo-tag">${icon('science', '!text-[11px]')}${esc(text)}</span>`;
}

/* ---------- Etiqueta "hoy" ---------- */
export function isToday(iso) {
  if (!iso) return false;
  const d = new Date(iso);
  const n = new Date();
  return d.toDateString() === n.toDateString();
}
