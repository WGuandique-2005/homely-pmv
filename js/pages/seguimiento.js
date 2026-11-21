/* Cliente · Seguimiento de solicitud (todos los estados, realtime) */
import { guardConfig } from '../supabase-client.js';
import { initTheme, bindThemeToggles } from '../theme.js';
import { requireRole } from '../auth.js';
import { renderChrome } from '../layout.js';
import { DemoMap } from '../demo-map.js';
import {
  getRequestDetail, cancelRequest, submitReview, createPaymentDemo, onRequestUpdate,
} from '../api.js';
import {
  money, icon, esc, avatar, stars, toast, friendlyError, btnBusy,
  requestStatusBadge, urgencyBadge, timeAgo, fmtDate, openModal, errorState, emptyState,
} from '../ui.js';
import { TIMELINE, timelineIndex, CLIENT_CANCELLABLE, ACTIVE } from '../state-machine.js';

let session = null;
let request = null;
let map = null;
let unsubRealtime = null;

async function boot() {
  session = await requireRole('cliente');
  if (!session) return;
  renderChrome({ role: 'cliente', profile: session.profile });

  const id = new URLSearchParams(location.search).get('id');
  if (!id) { showNotFound(); return; }

  try {
    request = await getRequestDetail(id);
  } catch {
    document.getElementById('detail').innerHTML = errorState('No pudimos cargar la solicitud o no tienes acceso a ella.');
    return;
  }
  render();
  unsubRealtime = onRequestUpdate(id, (fresh) => {
    request = { ...request, ...fresh };
    render();
  });
}

function showNotFound() {
  document.getElementById('detail').innerHTML = emptyState({
    icon: 'search_off',
    title: 'Solicitud no encontrada',
    desc: 'Puede que el enlace sea incorrecto.',
    action: '<a href="mis-solicitudes.html" class="btn btn-primary btn-sm">Ver mis solicitudes</a>',
  });
}

function render() {
  const r = request;
  const box = document.getElementById('detail');
  const isActive = ACTIVE.includes(r.status);
  const idx = timelineIndex(r.status);

  box.innerHTML = `
    <!-- encabezado -->
    <div class="card p-5 sm:p-6">
      <div class="flex flex-wrap items-start justify-between gap-3">
        <div class="flex items-center gap-3 min-w-0">
          <span class="w-12 h-12 rounded-xl grid place-items-center flex-none" style="background:var(--c-action-soft);color:var(--c-on-action-soft)">
            <span class="material-symbols-rounded ms-fill">${esc(r.category?.icon || 'home_repair_service')}</span>
          </span>
          <div class="min-w-0">
            <h1 class="text-lg sm:text-xl font-extrabold leading-tight">${esc(r.title)}</h1>
            <p class="text-xs mt-0.5" style="color:var(--c-on-surface-var)">
              ${esc(r.category?.name || '')} · creada ${timeAgo(r.created_at)}
            </p>
          </div>
        </div>
        <div class="flex flex-wrap gap-2">
          ${requestStatusBadge(r.status)}
          ${isActive || r.status === 'cancelled' ? urgencyBadge(r.urgency) : ''}
        </div>
      </div>

      ${r.description ? `<p class="text-sm leading-6 mt-4 p-3.5 rounded-xl" style="background:var(--c-surface-low);color:var(--c-on-surface-var)">${esc(r.description)}</p>` : ''}

      <div class="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-5 text-center">
        ${statCell('schedule', 'Horario', r.preferred_schedule || '—')}
        ${statCell('payments', 'Total', money(r.total_cents))}
        ${statCell('location_on', 'Zona', (r.address_text || '—').split(',')[0])}
        ${statCell('calendar_month', 'Fecha', fmtDate(r.created_at))}
      </div>
    </div>

    ${r.status === 'cancelled' ? cancelledBlock(r) : ''}

    ${isActive ? `
      <!-- timeline -->
      <div class="card p-5 sm:p-6">
        <h2 class="font-extrabold text-sm mb-5">Progreso del servicio</h2>
        <div class="flex items-start">
          ${TIMELINE.map((step, i) => `
            ${i > 0 ? `<span class="tl-line ${i <= idx ? 'done' : ''}" style="margin-top:16px;"></span>` : ''}
            <div class="tl-item ${i < idx ? 'done' : i === idx ? 'now' : ''} flex flex-col items-center gap-1.5" style="width:88px">
              <span class="tl-dot"><span class="material-symbols-rounded ms-sm">${i < idx ? 'check' : step.icon}</span></span>
              <span class="text-[11px] font-bold text-center leading-3.5" style="color:${i <= idx ? 'var(--c-on-surface)' : 'var(--c-outline)'}">${step.label}</span>
            </div>`).join('')}
        </div>
      </div>

      ${r.technician ? techBlock(r) : searchingBlock(r)}
    ` : ''}

    ${r.status === 'completed' ? completedBlock(r) : ''}

    <!-- pago -->
    ${paymentBlock(r)}

    <!-- acciones -->
    ${actionButtons(r)}
  `;

  if (isActive && r.technician && (r.status === 'on_the_way' || r.status === 'accepted')) {
    map = new DemoMap(document.getElementById('track-map'), {
      origin: { lat: 13.7120, lng: -89.2310 },
      destination: { lat: Number(r.lat) || 13.7083, lng: Number(r.lng) || -89.2351 },
      etaMinutes: 12,
    });
    if (r.status === 'on_the_way') map.animate(45);
    else map.setProgress(0.1);
  }
}

function statCell(ic, label, value) {
  return `
  <div class="rounded-xl p-3" style="background:var(--c-surface-low)">
    <span class="material-symbols-rounded ms-sm" style="color:var(--c-outline)" aria-hidden="true">${ic}</span>
    <p class="text-[10px] font-bold uppercase tracking-wide mt-1" style="color:var(--c-on-surface-var)">${esc(label)}</p>
    <p class="text-xs font-extrabold truncate" title="${esc(value)}">${esc(value)}</p>
  </div>`;
}

function techBlock(r) {
  return `
  <div class="card p-5 sm:p-6">
    <h2 class="font-extrabold text-sm mb-4">Tu técnico</h2>
    <div class="flex flex-wrap items-center justify-between gap-4">
      <div class="flex items-center gap-3.5">
        ${avatar(r.technician.full_name, r.technician.avatar_url, 54)}
        <div>
          <p class="font-extrabold flex items-center gap-2 flex-wrap">
            ${esc(r.technician.full_name)}
            <span class="badge badge-sage"><span class="material-symbols-rounded ms-sm ms-fill">verified</span> Verificado</span>
          </p>
          <p class="text-xs mt-1">${stars(4.9, 120)} <span class="ml-1" style="color:var(--c-on-surface-var)">· ${esc(r.category?.name || '')}</span></p>
        </div>
      </div>
      ${r.conversation?.id ? `
      <a href="mensajes.html?c=${r.conversation.id}" class="btn btn-tertiary btn-sm">
        ${icon('chat_bubble')} Chat
      </a>` : ''}
    </div>

    ${(r.status === 'accepted' || r.status === 'on_the_way') ? `
    <div id="track-map" class="mt-5"></div>
    <p class="text-[11px] mt-2 text-center" style="color:var(--c-on-surface-var)">
      Ruta y hora estimada de demostración — el técnico avanza de forma simulada en este PMV.
    </p>` : ''}
  </div>`;
}

function searchingBlock(r) {
  return `
  <div class="card p-7 text-center">
    <div class="relative w-20 h-20 mx-auto mb-4">
      <div class="absolute inset-0 rounded-full" style="background:var(--c-action-soft);animation:pulse-dot 1.8s ease infinite;"></div>
      <div class="absolute inset-0 grid place-items-center"><span class="material-symbols-rounded ms-xl ms-fill" style="color:var(--c-brand)">person_search</span></div>
    </div>
    <h2 class="font-extrabold mb-1">Buscando tu técnico…</h2>
    <p class="text-sm max-w-sm mx-auto" style="color:var(--c-on-surface-var)">
      Los técnicos verificados de <b>${esc(r.category?.name || 'la categoría')}</b> ya recibieron tu solicitud.
      Te avisaremos aquí mismo cuando alguien la acepte.
    </p>
  </div>`;
}

function cancelledBlock(r) {
  return `
  <div class="card p-6 text-center" style="border-color:var(--c-error);">
    <span class="material-symbols-rounded ms-xl mb-2" style="color:var(--c-error)" aria-hidden="true">cancel</span>
    <h2 class="font-extrabold mb-1">Solicitud cancelada</h2>
    <p class="text-sm" style="color:var(--c-on-surface-var)">${esc(r.cancel_reason || 'Cancelaste esta solicitud.')}</p>
  </div>`;
}

function completedBlock(r) {
  return `
  <div class="card p-5 sm:p-6">
    <div class="text-center py-3">
      <span class="w-16 h-16 rounded-full grid place-items-center mx-auto mb-3" style="background:var(--c-sage-soft);">
        <span class="material-symbols-rounded ms-xl ms-fill" style="color:var(--c-sage)">task_alt</span>
      </span>
      <h2 class="font-extrabold text-lg mb-1">¡Servicio completado!</h2>
      <p class="text-sm mb-4" style="color:var(--c-on-surface-var)">
        ${r.technician ? `Trabajo realizado por <b>${esc(r.technician.full_name)}</b>.` : ''}
      </p>
      ${r.review ? `
        <div class="rounded-xl p-4 text-left" style="background:var(--c-surface-low)">
          <div class="flex items-center justify-between mb-1.5">
            <p class="text-xs font-extrabold">Tu calificación</p>
            ${stars(r.review.rating)}
          </div>
          ${r.review.comment ? `<p class="text-sm" style="color:var(--c-on-surface-var)">"${esc(r.review.comment)}"</p>` : ''}
        </div>` : `
        <button class="btn btn-primary" id="review-btn">${icon('star')} Calificar servicio</button>`}
    </div>
  </div>`;
}

function paymentBlock(r) {
  const p = r.payment;
  const labels = {
    pending: ['Pendiente', 'badge-amber'],
    authorized_demo: ['Autorizada (demo)', 'badge-petrol'],
    cash_pending: ['Efectivo pendiente', 'badge-amber'],
    paid_demo: ['Pagado (demo)', 'badge-sage'],
    refunded_demo: ['Reembolsado (demo)', 'badge-neutral'],
    cancelled: ['Cancelado', 'badge-error'],
  };
  const [lbl, cls] = labels[p?.status] || ['Sin registro', 'badge-neutral'];
  const method = p?.method === 'card_demo' ? `Tarjeta ${p.card_brand || ''} •••• ${p.card_last4 || '4242'}` : p?.method === 'cash' ? 'Efectivo' : '—';
  return `
  <div class="card p-5 sm:p-6">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <h2 class="font-extrabold text-sm">Pago ${demoTagInline()}</h2>
      <span class="badge ${cls}">${lbl}</span>
    </div>
    <dl class="mt-4 space-y-2 text-sm">
      <div class="flex justify-between"><dt style="color:var(--c-on-surface-var)">Método</dt><dd class="font-bold">${method}</dd></div>
      <div class="flex justify-between"><dt style="color:var(--c-on-surface-var)">Subtotal</dt><dd>${money(r.subtotal_cents)}</dd></div>
      <div class="flex justify-between"><dt style="color:var(--c-on-surface-var)">Tarifa de servicio</dt><dd>${money(r.service_fee_cents)}</dd></div>
      <div class="flex justify-between pt-2 border-t" style="border-color:var(--c-outline-var)"><dt class="font-extrabold">Total</dt><dd class="font-extrabold" style="color:var(--c-brand)">${money(r.total_cents)}</dd></div>
    </dl>
    ${!p && ACTIVE.includes(r.status) ? `
      <button class="btn btn-secondary btn-sm mt-4" id="fix-payment">${icon('credit_card')} Completar pago</button>` : ''}
    ${p?.status === 'cash_pending' ? `
      <p class="text-xs mt-3 flex items-center gap-1.5" style="color:var(--c-on-surface-var)">
        ${icon('info', 'ms-sm')} El técnico confirmará el efectivo recibido al finalizar.
      </p>` : ''}
  </div>`;
}

function demoTagInline() {
  return '<span class="demo-tag">Demo</span>';
}

function actionButtons(r) {
  const cancellable = CLIENT_CANCELLABLE.includes(r.status);
  if (!cancellable) return '';
  return `
  <div class="flex justify-center pb-2">
    <button class="btn btn-ghost btn-sm" id="cancel-btn" style="color:var(--c-error)">
      ${icon('close')} Cancelar solicitud
    </button>
  </div>`;
}

/* ---------- interacciones (delegadas) ---------- */
document.getElementById('detail').addEventListener('click', async (e) => {
  const reviewBtn = e.target.closest('#review-btn');
  if (reviewBtn) return openReviewModal();

  const cancelBtn = e.target.closest('#cancel-btn');
  if (cancelBtn) return openCancelModal();

  const fixBtn = e.target.closest('#fix-payment');
  if (fixBtn) return openPayModal();
});

function openReviewModal() {
  let rating = 5;
  const m = openModal({
    title: 'Calificar servicio',
    body: `
      <p class="text-sm mb-4" style="color:var(--c-on-surface-var)">¿Cómo fue tu experiencia con <b>${esc(request.technician?.full_name || 'el técnico')}</b>?</p>
      <div class="flex justify-center gap-2 mb-5" id="star-picker" role="radiogroup" aria-label="Calificación de 1 a 5">
        ${[1, 2, 3, 4, 5].map((n) => `<button type="button" data-star="${n}" class="p-1.5 rounded-lg transition-transform hover:scale-110" aria-label="${n} estrellas" style="color:var(--c-amber)"><span class="material-symbols-rounded ms-fill" style="font-size:32px;">${n <= rating ? 'star' : 'star'}</span></button>`).join('')}
      </div>
      <div class="field">
        <label for="review-comment">Comentario <span class="font-normal" style="color:var(--c-on-surface-var)">(opcional)</span></label>
        <textarea id="review-comment" class="input !min-h-20" maxlength="300" placeholder="Cuéntale a otras familias cómo fue el servicio…"></textarea>
      </div>`,
    footer: `
      <button class="btn btn-tertiary" data-close>Cancelar</button>
      <button class="btn btn-primary" id="send-review">Publicar reseña</button>`,
  });
  paintStars(m.el, 5);
  m.el.querySelectorAll('[data-star]').forEach((b) => {
    b.addEventListener('click', () => { rating = Number(b.dataset.star); paintStars(m.el, rating); });
  });
  m.el.querySelector('#send-review').addEventListener('click', async () => {
    const btn = m.el.querySelector('#send-review');
    btnBusy(btn, true, 'Enviando…');
    try {
      await submitReview({
        requestId: request.id,
        clientId: session.user.id,
        technicianId: request.technician_id,
        rating,
        comment: m.el.querySelector('#review-comment').value.trim() || null,
      });
      m.close();
      toast('¡Gracias por tu reseña!', 'Ayudas a otras familias a decidir.', 'success');
      request.review = { rating };
      render();
    } catch (err) {
      btnBusy(btn, false);
      toast('No pudimos guardar la reseña', friendlyError(err), 'error');
    }
  });
}

function paintStars(modal, n) {
  modal.querySelectorAll('[data-star]').forEach((b) => {
    const i = Number(b.dataset.star);
    b.querySelector('.material-symbols-rounded').textContent = i <= n ? 'star' : 'star_outline';
  });
}

function openCancelModal() {
  const m = openModal({
    title: '¿Cancelar solicitud?',
    body: `
      <p class="text-sm leading-6 mb-4" style="color:var(--c-on-surface-var)">
        Puedes cancelar porque tu solicitud aún no ha iniciado. Los técnicos dejarán de verla.
      </p>
      <div class="field">
        <label for="cancel-reason">Motivo <span class="font-normal" style="color:var(--c-on-surface-var)">(opcional)</span></label>
        <textarea id="cancel-reason" class="input !min-h-20" maxlength="200" placeholder="Ej. ya lo arreglé yo mismo"></textarea>
      </div>`,
    footer: `
      <button class="btn btn-tertiary" data-close>Conservar</button>
      <button class="btn btn-danger" id="do-cancel">Sí, cancelar</button>`,
  });
  m.el.querySelector('#do-cancel').addEventListener('click', async () => {
    const btn = m.el.querySelector('#do-cancel');
    btnBusy(btn, true, 'Cancelando…');
    try {
      await cancelRequest(request.id, m.el.querySelector('#cancel-reason').value.trim() || null);
      m.close();
      toast('Solicitud cancelada', 'Puedes crear una nueva cuando quieras.', 'info');
    } catch (err) {
      btnBusy(btn, false);
      toast('No se pudo cancelar', friendlyError(err), 'error');
    }
  });
}

function openPayModal() {
  const m = openModal({
    title: 'Completar pago',
    body: `
      <p class="text-sm mb-4" style="color:var(--c-on-surface-var)">Elige cómo pagarás <b>${money(request.total_cents)}</b> al completar el servicio.</p>
      <div class="space-y-2.5">
        <label class="choice"><input type="radio" name="fixpay" value="card_demo" checked><span class="dot"></span>
          <span><b class="block text-sm">Tarjeta •••• 4242</b><span class="text-xs" style="color:var(--c-on-surface-var)">Autorización simulada, sin cargo real</span></span></label>
        <label class="choice"><input type="radio" name="fixpay" value="cash"><span class="dot"></span>
          <span><b class="block text-sm">Efectivo</b><span class="text-xs" style="color:var(--c-on-surface-var)">Al finalizar el trabajo</span></span></label>
      </div>`,
    footer: `
      <button class="btn btn-tertiary" data-close>Después</button>
      <button class="btn btn-primary" id="do-pay">Guardar método</button>`,
  });
  m.el.querySelector('#do-pay').addEventListener('click', async () => {
    const btn = m.el.querySelector('#do-pay');
    btnBusy(btn, true, 'Guardando…');
    try {
      const method = m.el.querySelector('input[name="fixpay"]:checked').value;
      await createPaymentDemo(request, method);
      m.close();
      toast('Método de pago guardado', 'Pago de demostración registrado.', 'success');
      request.payment = { method, status: method === 'card_demo' ? 'authorized_demo' : 'pending' };
      render();
    } catch (err) {
      btnBusy(btn, false);
      toast('No pudimos registrar el pago', friendlyError(err), 'error');
    }
  });
}

window.addEventListener('beforeunload', () => unsubRealtime?.());

initTheme();
bindThemeToggles();
if (guardConfig()) boot();
