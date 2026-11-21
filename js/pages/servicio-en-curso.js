/* Técnico · Servicio en curso (aceptado → en camino → en progreso → completado) */
import { guardConfig } from '../supabase-client.js';
import { initTheme, bindThemeToggles } from '../theme.js';
import { requireRole } from '../auth.js';
import { renderChrome } from '../layout.js';
import { DemoMap } from '../demo-map.js';
import {
  getRequestDetail, advanceRequest, markCashReceived, saveLocationDemo, onRequestUpdate,
} from '../api.js';
import {
  money, icon, esc, avatar, toast, friendlyError, btnBusy,
  requestStatusBadge, urgencyBadge, timeAgo, fmtDateTime, confirmModal, errorState, emptyState,
} from '../ui.js';
import { nextTechAction } from '../state-machine.js';

let session = null;
let job = null;
let map = null;
let unsub = null;

async function boot() {
  session = await requireRole('tecnico');
  if (!session) return;
  renderChrome({ role: 'tecnico', profile: session.profile });

  const id = new URLSearchParams(location.search).get('id');
  if (!id) { notFound(); return; }
  try {
    job = await getRequestDetail(id);
    if (job.technician_id !== session.user.id) throw new Error('No tienes acceso a este trabajo');
  } catch {
    document.getElementById('job').innerHTML = errorState('No pudimos cargar el trabajo o no te pertenece.');
    return;
  }
  render();
  unsub = onRequestUpdate(id, (fresh) => {
    job = { ...job, ...fresh };
    render();
  });
}

function notFound() {
  document.getElementById('job').innerHTML = emptyState({
    icon: 'search_off', title: 'Trabajo no encontrado',
    action: '<a href="inicio.html" class="btn btn-primary btn-sm">Ir a mi panel</a>',
  });
}

function render() {
  const r = job;
  const box = document.getElementById('job');
  const next = nextTechAction(r.status);
  const cashPending = r.status === 'completed' && r.payment?.method === 'cash' && r.payment?.status === 'cash_pending';

  box.innerHTML = `
    <!-- encabezado -->
    <div class="card p-5 sm:p-6">
      <div class="flex flex-wrap items-start justify-between gap-3">
        <div class="flex items-center gap-3 min-w-0">
          <span class="w-12 h-12 rounded-xl grid place-items-center flex-none" style="background:var(--c-action-soft);color:var(--c-on-action-soft)">
            <span class="material-symbols-rounded ms-fill">${esc(r.category?.icon || 'construction')}</span>
          </span>
          <div class="min-w-0">
            <h1 class="text-lg sm:text-xl font-extrabold leading-tight">${esc(r.title)}</h1>
            <p class="text-xs mt-0.5" style="color:var(--c-on-surface-var)">${esc(r.category?.name || '')} · aceptado ${timeAgo(r.created_at)}</p>
          </div>
        </div>
        <div class="flex flex-wrap gap-2">${requestStatusBadge(r.status)}${urgencyBadge(r.urgency)}</div>
      </div>
      ${r.description ? `<p class="text-sm leading-6 mt-4 p-3.5 rounded-xl" style="background:var(--c-surface-low);color:var(--c-on-surface-var)">${esc(r.description)}</p>` : ''}
    </div>

    <!-- cliente -->
    <div class="card p-5 sm:p-6">
      <h2 class="font-extrabold text-sm mb-4">Datos del cliente</h2>
      <div class="flex flex-wrap items-center justify-between gap-4">
        <div class="flex items-center gap-3.5">
          ${avatar(r.client?.full_name || 'Cliente', r.client?.avatar_url, 50)}
          <div>
            <p class="font-extrabold">${esc(r.client?.full_name || 'Cliente')}</p>
            <p class="text-xs mt-0.5" style="color:var(--c-on-surface-var)">Cliente de Homely</p>
          </div>
        </div>
        ${r.conversation?.id ? `<a href="mensajes.html?c=${r.conversation.id}" class="btn btn-tertiary btn-sm">${icon('chat_bubble')} Chat</a>` : ''}
      </div>
      <div class="grid sm:grid-cols-2 gap-3 mt-5">
        <div class="rounded-xl p-3.5" style="background:var(--c-surface-low)">
          <p class="text-[10px] font-bold uppercase tracking-wide mb-1" style="color:var(--c-on-surface-var)">Dirección</p>
          <p class="text-sm font-semibold">${esc(r.address_text || '—')}</p>
          ${r.address_reference ? `<p class="text-xs mt-1" style="color:var(--c-on-surface-var)">Ref: ${esc(r.address_reference)}</p>` : ''}
        </div>
        <div class="rounded-xl p-3.5" style="background:var(--c-surface-low)">
          <p class="text-[10px] font-bold uppercase tracking-wide mb-1" style="color:var(--c-on-surface-var)">Horario acordado</p>
          <p class="text-sm font-semibold">${esc(r.preferred_schedule || 'Flexible')}</p>
        </div>
      </div>
    </div>

    <!-- mapa de ruta (mientras no está completado) -->
    ${r.status !== 'completed' && r.status !== 'cancelled' ? `
    <div class="card p-5 sm:p-6">
      <div class="flex items-center justify-between mb-4">
        <h2 class="font-extrabold text-sm">Ruta al domicilio</h2>
        <span class="badge badge-brand"><span class="material-symbols-rounded ms-sm">schedule</span> <span id="eta-live">ETA ~12 min</span></span>
      </div>
      <div id="job-map"></div>
      <p class="text-[11px] mt-2 text-center" style="color:var(--c-on-surface-var)">Ruta de demostración — avanza de forma simulada mientras esta pantalla está abierta.</p>
    </div>` : ''}

    <!-- pago / ganancia -->
    <div class="card p-5 sm:p-6">
      <div class="flex flex-wrap items-center justify-between gap-3 mb-4">
        <h2 class="font-extrabold text-sm">Tu ganancia</h2>
        <span class="badge badge-sage"><span class="material-symbols-rounded ms-sm ms-fill">payments</span> ${money(r.subtotal_cents)}</span>
      </div>
      <dl class="space-y-2 text-sm">
        <div class="flex justify-between"><dt style="color:var(--c-on-surface-var)">Método del cliente</dt>
          <dd class="font-bold">${r.payment?.method === 'card_demo' ? `Tarjeta •••• ${r.payment.card_last4 || '4242'}` : r.payment?.method === 'cash' ? 'Efectivo' : 'Sin definir'}</dd></div>
        <div class="flex justify-between"><dt style="color:var(--c-on-surface-var)">Estado del pago</dt>
          <dd class="font-bold">${payLabel(r.payment?.status)}</dd></div>
      </dl>
      ${cashPending ? `
        <button class="btn btn-primary mt-4" id="cash-btn">${icon('point_of_sale')} Confirmar efectivo recibido</button>
        <p class="text-xs mt-2" style="color:var(--c-on-surface-var)">Al confirmar, el pago pasa a "pagado" y tu ingreso queda disponible en la billetera (todo demo).</p>` : ''}
    </div>

    <!-- acciones -->
    ${next ? `
    <div class="card p-5 sm:p-6" style="border-color:var(--c-action);">
      <h2 class="font-extrabold text-sm mb-1">Siguiente paso</h2>
      <p class="text-xs mb-4" style="color:var(--c-on-surface-var)">${nextHelp(r.status)}</p>
      <button class="btn btn-primary w-full" id="advance-btn" data-to="${next.to}">
        ${icon(next.icon)} ${next.label}
      </button>
    </div>` : ''}

    ${r.status === 'completed' ? `
    <div class="card p-6 text-center">
      <span class="w-14 h-14 rounded-full grid place-items-center mx-auto mb-3" style="background:var(--c-sage-soft)">
        <span class="material-symbols-rounded ms-fill" style="color:var(--c-sage);font-size:30px">task_alt</span>
      </span>
      <h2 class="font-extrabold mb-1">Trabajo completado</h2>
      <p class="text-sm" style="color:var(--c-on-surface-var)">
        Ganaste <b style="color:var(--c-sage)">${money(r.subtotal_cents)}</b>${r.payment?.method === 'card_demo' ? ' — ya disponible en tu billetera.' : ' — disponible al confirmar el efectivo.'}
      </p>
      <a href="billetera.html" class="btn btn-tertiary btn-sm mt-4">${icon('account_balance_wallet')} Ver billetera</a>
    </div>` : ''}
  `;

  // mapa
  const mapBox = document.getElementById('job-map');
  if (mapBox) {
    map = new DemoMap(mapBox, {
      origin: { lat: 13.7120, lng: -89.2310 },
      destination: { lat: Number(r.lat) || 13.7083, lng: Number(r.lng) || -89.2351 },
      etaMinutes: 12,
    });
    if (r.status === 'on_the_way') {
      map.animate(40);
      // persistir último punto demo cada cierto avance
      let t = 0;
      const persist = setInterval(() => {
        t += 0.2;
        if (t > 1 || !document.getElementById('job-map')) { clearInterval(persist); return; }
        saveLocationDemo(session.user.id, r.id,
          13.7120 + (13.7083 - 13.7120) * t,
          -89.2310 + (-89.2351 + 89.2310) * t,
          Math.max(1, Math.round(12 * (1 - t)))
        ).catch(() => {});
      }, 8000);
    } else {
      map.setProgress(r.status === 'in_progress' ? 1 : 0.15);
    }
  }
}

function payLabel(st) {
  return {
    pending: 'Pendiente',
    authorized_demo: 'Autorizado (demo)',
    cash_pending: 'Efectivo pendiente',
    paid_demo: 'Pagado (demo)',
    refunded_demo: 'Reembolsado (demo)',
    cancelled: 'Cancelado',
  }[st] || 'Sin registro';
}

function nextHelp(status) {
  return {
    accepted: 'Avisa al cliente que vas en camino; él verá tu avance en el mapa.',
    on_the_way: 'Cuando llegues al domicilio, inicia el trabajo para que el cliente lo sepa.',
    in_progress: 'Al terminar, marca el trabajo como completado para registrar el pago y tu ingreso.',
  }[status] || '';
}

/* ---------- acciones ---------- */
document.getElementById('job').addEventListener('click', async (e) => {
  const adv = e.target.closest('#advance-btn');
  if (adv) {
    const to = adv.dataset.to;
    const meta = nextTechAction(job.status);
    if (meta?.confirm && !(await confirmModal({ title: meta.label, message: meta.confirm, confirmLabel: 'Sí, finalizar', danger: false }))) return;
    btnBusy(adv, true, 'Actualizando…');
    try {
      job = await advanceRequest(job.id, to);
      toast('Estado actualizado', `El trabajo ahora está "${{ on_the_way: 'en camino', in_progress: 'en progreso', completed: 'completado' }[to] || to}".`, 'success');
      render();
    } catch (err) {
      toast('No se pudo actualizar', friendlyError(err), 'error');
      btnBusy(adv, false);
    }
    return;
  }

  const cash = e.target.closest('#cash-btn');
  if (cash) {
    btnBusy(cash, true, 'Confirmando…');
    try {
      await markCashReceived(job.id);
      toast('Efectivo confirmado', 'Tu ingreso quedó disponible en la billetera (demo).', 'success');
      job = await getRequestDetail(job.id);
      render();
    } catch (err) {
      toast('No se pudo confirmar', friendlyError(err), 'error');
      btnBusy(cash, false);
    }
  }
});

window.addEventListener('beforeunload', () => { unsub?.(); map?.stopAnimate(); });

initTheme();
bindThemeToggles();
if (guardConfig()) boot();
