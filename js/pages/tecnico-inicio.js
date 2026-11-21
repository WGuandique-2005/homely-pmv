/* Técnico · Dashboard */
import { guardConfig } from '../supabase-client.js';
import { initTheme, bindThemeToggles } from '../theme.js';
import { requireRole } from '../auth.js';
import { renderChrome } from '../layout.js';
import {
  getTechnicianProfile, setAvailability, listOpenRequests, acceptRequest,
  listTechnicianJobs, getMonthEarnings, listWalletTransactions, computeBalances,
} from '../api.js';
import {
  money, icon, esc, avatar, stars, toast, friendlyError, btnBusy,
  requestStatusBadge, urgencyBadge, timeAgo, emptyState, errorState,
} from '../ui.js';
import { ACTIVE } from '../state-machine.js';

const REJECTED_KEY = 'homely-rejected';
let session = null;
let tp = null;

async function boot() {
  session = await requireRole('tecnico');
  if (!session) return;
  renderChrome({ role: 'tecnico', profile: session.profile });

  const first = (session.profile.full_name || 'bienvenido').split(' ')[0];
  document.getElementById('greeting').textContent = `Hola, ${first} 👋`;
  document.getElementById('today').textContent = new Date().toLocaleDateString('es-SV', {
    weekday: 'long', day: 'numeric', month: 'long',
  });

  try {
    tp = await getTechnicianProfile(session.user.id);
  } catch { tp = null; }

  bindAvailability();
  await Promise.all([loadActiveJob(), loadRequests(), loadMetrics()]);
}

/* ---------- disponibilidad ---------- */
function bindAvailability() {
  const sw = document.getElementById('avail-switch');
  const label = document.getElementById('avail-label');
  const apply = (on) => {
    sw.setAttribute('aria-checked', on);
    label.textContent = on ? 'Disponible' : 'Desconectado';
    label.style.color = on ? 'var(--c-sage)' : 'var(--c-on-surface-var)';
  };
  apply(!!tp?.is_available);
  sw.addEventListener('click', async () => {
    const next = sw.getAttribute('aria-checked') !== 'true';
    sw.disabled = true;
    try {
      tp = await setAvailability(session.user.id, next);
      apply(tp.is_available);
      toast(
        tp.is_available ? 'Estás disponible' : 'Te desconectaste',
        tp.is_available ? 'Recibirás solicitudes de tus especialidades.' : 'No te llegarán nuevas solicitudes.',
        'success'
      );
      if (tp.is_available) loadRequests();
    } catch (err) {
      toast('No se pudo cambiar', friendlyError(err), 'error');
    } finally {
      sw.disabled = false;
    }
  });
}

/* ---------- trabajo activo ---------- */
async function loadActiveJob() {
  try {
    const jobs = await listTechnicianJobs(session.user.id);
    const active = jobs.find((j) => ACTIVE.includes(j.status));
    const section = document.getElementById('job-section');
    if (!active) { section.hidden = true; return; }
    section.hidden = false;
    document.getElementById('job-icon').textContent = active.category?.icon || 'construction';
    document.getElementById('job-title').textContent = active.title;
    document.getElementById('job-sub').textContent =
      `${active.client?.full_name || 'Cliente'} · ${active.category?.name || ''} · ${timeAgo(active.created_at)}`;
    document.getElementById('job-status').innerHTML = requestStatusBadge(active.status);
    document.getElementById('job-link').href = `servicio-en-curso.html?id=${active.id}`;
  } catch { /* silencioso */ }
}

/* ---------- solicitudes abiertas ---------- */
async function loadRequests() {
  const box = document.getElementById('requests-box');
  try {
    let requests = await listOpenRequests(session.user.id);
    if (!tp?.is_available) {
      box.innerHTML = emptyState({
        icon: 'bedtime',
        title: 'Estás desconectado',
        desc: 'Activa tu disponibilidad para empezar a recibir solicitudes de trabajo.',
      });
      return;
    }
    // descartar las rechazadas en esta sesión
    const rejected = JSON.parse(sessionStorage.getItem(`${REJECTED_KEY}-${session.user.id}`) || '[]');
    requests = requests.filter((r) => !rejected.includes(r.id));

    if (!requests.length) {
      box.innerHTML = emptyState({
        icon: 'notifications_off',
        title: 'Sin solicitudes por ahora',
        desc: 'Cuando un cliente publique algo de tus especialidades, aparecerá aquí al instante.',
      });
      return;
    }

    box.innerHTML = requests.slice(0, 4).map((r) => requestCard(r)).join('');
    box.querySelectorAll('[data-accept]').forEach((btn) => {
      btn.addEventListener('click', () => onAccept(r2id(btn), btn));
    });
    box.querySelectorAll('[data-reject]').forEach((btn) => {
      btn.addEventListener('click', () => onReject(r2id(btn)));
    });
  } catch (err) {
    box.innerHTML = errorState();
    console.error(err);
  }
}

function r2id(btn) { return btn.closest('[data-rid]').dataset.rid; }

function requestCard(r) {
  return `
  <article class="card p-5 fade-up" data-rid="${r.id}">
    <div class="flex flex-wrap items-start justify-between gap-3 mb-3">
      <div class="flex items-center gap-3 min-w-0">
        <span class="w-11 h-11 rounded-xl grid place-items-center flex-none" style="background:var(--c-action-soft);color:var(--c-on-action-soft)">
          <span class="material-symbols-rounded ms-fill">${esc(r.category?.icon || 'bolt')}</span>
        </span>
        <div class="min-w-0">
          <h3 class="font-extrabold truncate">${esc(r.title)}</h3>
          <p class="text-xs" style="color:var(--c-on-surface-var)">${esc(r.category?.name)} · ${timeAgo(r.created_at)}</p>
        </div>
      </div>
      <div class="flex flex-wrap gap-2">${requestStatusBadge(r.status)}${urgencyBadge(r.urgency)}</div>
    </div>
    ${r.description ? `<p class="text-sm leading-6 mb-4 p-3 rounded-xl line-clamp-2" style="background:var(--c-surface-low);color:var(--c-on-surface-var)">${esc(r.description)}</p>` : ''}
    <div class="flex flex-wrap items-center justify-between gap-3">
      <div class="flex items-center gap-4 text-xs font-semibold" style="color:var(--c-on-surface-var)">
        <span class="inline-flex items-center gap-1">${icon('location_on', 'ms-sm')} ${esc((r.address_text || '—').split(',')[0])}</span>
        <span class="inline-flex items-center gap-1">${icon('schedule', 'ms-sm')} ${esc(r.preferred_schedule || 'Flexible')}</span>
      </div>
      <div class="flex items-center gap-2.5">
        <div class="text-right mr-1">
          <p class="text-[10px] font-bold uppercase" style="color:var(--c-on-surface-var)">Ganas</p>
          <p class="font-extrabold" style="color:var(--c-sage)">${money(r.subtotal_cents)}</p>
        </div>
        <button class="btn btn-tertiary btn-sm" data-reject>Rechazar</button>
        <button class="btn btn-primary btn-sm" data-accept>${icon('check')} Aceptar</button>
      </div>
    </div>
  </article>`;
}

async function onAccept(id, btn) {
  btnBusy(btn, true, 'Aceptando…');
  try {
    const accepted = await acceptRequest(id);
    toast('¡Trabajo aceptado!', 'Ya puedes ver los detalles y contactar al cliente.', 'success');
    setTimeout(() => { location.href = `servicio-en-curso.html?id=${accepted.id}`; }, 700);
  } catch (err) {
    btnBusy(btn, false);
    toast('No se pudo aceptar', friendlyError(err), 'error', 5000);
    loadRequests(); // refrescar: pudo haber sido tomada
  }
}

function onReject(id) {
  const key = `${REJECTED_KEY}-${session.user.id}`;
  const list = JSON.parse(sessionStorage.getItem(key) || '[]');
  list.push(id);
  sessionStorage.setItem(key, JSON.stringify(list));
  toast('Solicitud descartada', 'Solo se oculta para ti en esta sesión.', 'info', 2200);
  loadRequests();
}

/* ---------- métricas ---------- */
async function loadMetrics() {
  try {
    const [earnings, txs] = await Promise.all([
      getMonthEarnings(session.user.id),
      listWalletTransactions(session.user.id),
    ]);
    const { available } = computeBalances(txs);
    document.getElementById('m-earnings').textContent = money(earnings);
    document.getElementById('m-rating').textContent = tp ? `${(Number(tp.rating_avg) || 0).toFixed(1)} ★` : '—';
    document.getElementById('m-jobs').textContent = tp?.jobs_completed ?? '—';
    document.getElementById('m-balance').textContent = money(available);
  } catch { /* silencioso */ }
}

initTheme();
bindThemeToggles();
if (guardConfig()) boot();
