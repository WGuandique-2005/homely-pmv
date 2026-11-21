/* Técnico · Mis trabajos (historial) */
import { guardConfig } from '../supabase-client.js';
import { initTheme, bindThemeToggles } from '../theme.js';
import { requireRole } from '../auth.js';
import { renderChrome } from '../layout.js';
import { listTechnicianJobs } from '../api.js';
import { money, esc, timeAgo, requestStatusBadge, emptyState, errorState, skeletonCards } from '../ui.js';
import { ACTIVE, STATUS_ORDER } from '../state-machine.js';

let all = [];
let tab = 'activas';

async function boot() {
  const s = await requireRole('tecnico');
  if (!s) return;
  renderChrome({ role: 'tecnico', profile: s.profile });

  // adaptar labels de tabs al rol técnico
  const tabs = document.querySelectorAll('[data-tab]');
  tabs.forEach((t) => {
    if (t.dataset.tab === 'activas') t.textContent = 'En curso';
    if (t.dataset.tab === 'historial') t.textContent = 'Completados';
    if (t.dataset.tab === 'canceladas') t.textContent = 'Canceladas';
  });

  const box = document.getElementById('requests-list');
  box.innerHTML = skeletonCards(3);
  try {
    all = await listTechnicianJobs(s.user.id);
  } catch {
    box.innerHTML = errorState();
    return;
  }
  render();

  tabs.forEach((b) => {
    b.addEventListener('click', () => {
      tabs.forEach((x) => { x.classList.remove('active'); x.setAttribute('aria-selected', 'false'); });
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
      activas: ['construction', 'Sin trabajos en curso', 'Acepta una solicitud desde tu panel para empezar.'],
      historial: ['history', 'Aún sin completados', 'Tus trabajos terminados y sus ganancias aparecerán aquí.'],
      canceladas: ['cancel', 'Nada por aquí', 'Los trabajos cancelados se listan en esta pestaña.'],
    }[tab];
    box.innerHTML = emptyState({
      icon: copy[0], title: copy[1], desc: copy[2],
      action: tab === 'activas' ? '<a href="inicio.html" class="btn btn-primary btn-sm">Ver solicitudes</a>' : '',
    });
    return;
  }

  items.sort((a, b) => STATUS_ORDER.indexOf(a.status) - STATUS_ORDER.indexOf(b.status) || new Date(b.created_at) - new Date(a.created_at));

  box.innerHTML = items.map((r) => `
    <a href="servicio-en-curso.html?id=${r.id}" class="card p-4 card-hover flex items-center gap-4">
      <span class="w-11 h-11 rounded-xl grid place-items-center flex-none" style="background:var(--c-surface-cont);color:var(--c-on-surface-var)">
        <span class="material-symbols-rounded">${esc(r.category?.icon || 'task')}</span>
      </span>
      <div class="min-w-0 flex-1">
        <p class="font-bold text-sm truncate">${esc(r.title)}</p>
        <p class="text-xs mt-0.5" style="color:var(--c-on-surface-var)">
          ${esc(r.client?.full_name || 'Cliente')} · ${esc(r.category?.name || '')} · ${timeAgo(r.created_at)}
        </p>
      </div>
      <div class="text-right flex-none">
        ${requestStatusBadge(r.status)}
        <p class="text-xs font-extrabold mt-1.5" style="color:var(--c-sage)">+${money(r.subtotal_cents)}</p>
      </div>
      <span class="material-symbols-rounded hidden sm:block" style="color:var(--c-outline)" aria-hidden="true">chevron_right</span>
    </a>`).join('');
}

initTheme();
bindThemeToggles();
if (guardConfig()) boot();
