/* Cliente · Mis solicitudes (tabs por estado) */
import { guardConfig } from '../supabase-client.js';
import { initTheme, bindThemeToggles } from '../theme.js';
import { requireRole } from '../auth.js';
import { renderChrome } from '../layout.js';
import { listClientRequests } from '../api.js';
import {
  money, icon, esc, timeAgo, requestStatusBadge, emptyState, errorState, skeletonCards,
} from '../ui.js';
import { ACTIVE, STATUS_ORDER } from '../state-machine.js';

let all = [];
let tab = 'activas';

async function boot() {
  const s = await requireRole('cliente');
  if (!s) return;
  renderChrome({ role: 'cliente', profile: s.profile });

  const box = document.getElementById('requests-list');
  box.innerHTML = skeletonCards(3);
  try {
    all = await listClientRequests(s.user.id);
  } catch {
    box.innerHTML = errorState();
    return;
  }
  render();

  document.querySelectorAll('[data-tab]').forEach((b) => {
    b.addEventListener('click', () => {
      document.querySelectorAll('[data-tab]').forEach((x) => { x.classList.remove('active'); x.setAttribute('aria-selected', 'false'); });
      b.classList.add('active'); b.setAttribute('aria-selected', 'true');
      tab = b.dataset.tab;
      render();
    });
  });
}

function render() {
  const box = document.getElementById('requests-list');
  let items;
  if (tab === 'activas') items = all.filter((r) => ACTIVE.includes(r.status));
  else if (tab === 'historial') items = all.filter((r) => r.status === 'completed');
  else items = all.filter((r) => r.status === 'cancelled');

  if (!items.length) {
    const copy = {
      activas: ['rocket_launch', 'Sin servicios activos', 'Cuando publiques una solicitud aparecerá aquí su seguimiento en vivo.'],
      historial: ['history', 'Historial vacío', 'Tus servicios completados se guardarán aquí con su calificación.'],
      canceladas: ['cancel', 'Nada por aquí', 'Las solicitudes que cancelas se conservan en esta pestaña.'],
    }[tab];
    box.innerHTML = emptyState({
      icon: copy[0], title: copy[1], desc: copy[2],
      action: tab === 'activas' ? '<a href="solicitar-servicio.html" class="btn btn-primary btn-sm">Solicitar servicio</a>' : '',
    });
    return;
  }

  items.sort((a, b) => STATUS_ORDER.indexOf(a.status) - STATUS_ORDER.indexOf(b.status) || new Date(b.created_at) - new Date(a.created_at));

  box.innerHTML = items.map((r) => `
    <a href="seguimiento.html?id=${r.id}" class="card p-4 card-hover flex items-center gap-4">
      <span class="w-11 h-11 rounded-xl grid place-items-center flex-none" style="background:var(--c-surface-cont);color:var(--c-on-surface-var)">
        <span class="material-symbols-rounded">${esc(r.category?.icon || 'task')}</span>
      </span>
      <div class="min-w-0 flex-1">
        <p class="font-bold text-sm truncate">${esc(r.title)}</p>
        <p class="text-xs mt-0.5" style="color:var(--c-on-surface-var)">
          ${esc(r.category?.name || '')}
          ${r.technician ? ` · técnico: ${esc(r.technician.full_name)}` : ''}
          · ${timeAgo(r.created_at)}
        </p>
        ${r.review ? `<p class="text-[11px] mt-1 font-bold" style="color:var(--c-sage)"><span class="material-symbols-rounded ms-sm ms-fill" style="font-size:13px">star</span> Calificada con ${r.review.rating}/5</p>` : ''}
      </div>
      <div class="text-right flex-none">
        ${requestStatusBadge(r.status)}
        <p class="text-xs font-extrabold mt-1.5">${money(r.total_cents)}</p>
      </div>
      <span class="material-symbols-rounded hidden sm:block" style="color:var(--c-outline)" aria-hidden="true">chevron_right</span>
    </a>`).join('');
}

initTheme();
bindThemeToggles();
if (guardConfig()) boot();
