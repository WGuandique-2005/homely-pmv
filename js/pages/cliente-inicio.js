/* Cliente · Dashboard */
import { guardConfig } from '../supabase-client.js';
import { initTheme, bindThemeToggles } from '../theme.js';
import { requireRole } from '../auth.js';
import { renderChrome } from '../layout.js';
import {
  listClientRequests, getLatestDraft, listCategories,
} from '../api.js';
import {
  money, icon, esc, avatar, stars, requestStatusBadge, requestStatusLabel,
  timeAgo, emptyState, errorState, skeletonCards, urgencyBadge,
} from '../ui.js';
import { TIMELINE, timelineIndex, ACTIVE } from '../state-machine.js';

async function boot() {
  const s = await requireRole('cliente');
  if (!s) return;
  renderChrome({ role: 'cliente', profile: s.profile });

  const first = (s.profile.full_name || 'bienvenido').split(' ')[0];
  document.getElementById('greeting').textContent = `Hola, ${first} 👋`;
  document.getElementById('today').textContent = new Date().toLocaleDateString('es-SV', {
    weekday: 'long', day: 'numeric', month: 'long',
  });

  await Promise.all([
    loadActiveAndDraft(s),
    loadQuickCats(),
    loadHistory(s),
  ]);
}

async function loadActiveAndDraft(s) {
  const box = document.getElementById('active-card');
  try {
    const [requests, draft] = await Promise.all([
      listClientRequests(s.user.id),
      getLatestDraft(s.user.id),
    ]);

    if (draft) {
      document.getElementById('draft-banner').classList.remove('hidden');
      document.getElementById('draft-title').textContent =
        `${draft.title || 'Solicitud sin título'} · empezada ${timeAgo(draft.created_at)}`;
    }

    const active = requests
      .filter((r) => ACTIVE.includes(r.status))
      .sort((a, b) => STATUS_RANK[b.status] - STATUS_RANK[a.status])[0];

    if (!active) {
      box.innerHTML = emptyState({
        icon: 'home_repair_service',
        title: 'Ningún servicio en curso',
        desc: 'Cuando solicites un técnico, aquí verás su progreso en tiempo real.',
        action: '<a href="solicitar-servicio.html" class="btn btn-primary btn-sm">Solicitar servicio</a>',
      });
      return;
    }

    const idx = timelineIndex(active.status);
    const tech = active.technician;
    box.innerHTML = `
      <article class="card overflow-hidden fade-up">
        <div class="p-5 sm:p-6">
          <div class="flex flex-wrap items-start justify-between gap-3 mb-1">
            <div class="flex items-center gap-3 min-w-0">
              <span class="w-11 h-11 rounded-xl grid place-items-center flex-none" style="background:var(--c-action-soft);color:var(--c-on-action-soft)">
                <span class="material-symbols-rounded ms-fill">${esc(active.category?.icon || 'home_repair_service')}</span>
              </span>
              <div class="min-w-0">
                <h3 class="font-extrabold truncate">${esc(active.title)}</h3>
                <p class="text-xs" style="color:var(--c-on-surface-var)">${esc(active.category?.name || '')} · ${timeAgo(active.created_at)}</p>
              </div>
            </div>
            <div class="flex flex-wrap items-center gap-2">
              ${requestStatusBadge(active.status)}
              ${urgencyBadge(active.urgency)}
            </div>
          </div>

          <!-- timeline -->
          <div class="flex items-start mt-6" role="list">
            ${TIMELINE.map((step, i) => `
              ${i > 0 ? `<span class="tl-line ${i <= idx ? 'done' : ''}" style="margin-top:16px;"></span>` : ''}
              <div class="flex flex-col items-center gap-1.5 ${i < idx ? 'done' : i === idx ? 'now' : ''}" style="width:88px" role="listitem">
                <span class="tl-dot"><span class="material-symbols-rounded ms-sm">${i < idx ? 'check' : step.icon}</span></span>
                <span class="text-[11px] font-bold text-center leading-3.5" style="color:${i <= idx ? 'var(--c-on-surface)' : 'var(--c-outline)'}">${step.label}</span>
              </div>`).join('')}
          </div>

          <div class="flex flex-wrap items-center justify-between gap-4 mt-6 pt-5 border-t" style="border-color:var(--c-outline-var)">
            ${
              tech
                ? `<div class="flex items-center gap-3">
                    ${avatar(tech.full_name, tech.avatar_url, 42)}
                    <div>
                      <p class="text-sm font-bold flex items-center gap-1.5">
                        ${esc(tech.full_name)}
                        <span class="badge badge-sage"><span class="material-symbols-rounded ms-sm ms-fill">verified</span> Verificado</span>
                      </p>
                      <p class="text-xs">${stars(4.9, 120)}</p>
                    </div>
                  </div>`
                : `<p class="text-sm flex items-center gap-2" style="color:var(--c-on-surface-var)">
                    <span class="material-symbols-rounded spin" style="color:var(--c-amber)" aria-hidden="true">progress_activity</span>
                    Buscando un técnico disponible para ti…
                  </p>`
            }
            <div class="flex items-center gap-2">
              ${active.conversation?.id || tech ? `<a href="mensajes.html?c=${active.conversation?.id || ''}" class="btn btn-tertiary btn-sm">${icon('chat_bubble')} Chat</a>` : ''}
              <a href="seguimiento.html?id=${active.id}" class="btn btn-primary btn-sm">${icon('visibility')} Seguir servicio</a>
            </div>
          </div>
        </div>
      </article>`;
  } catch (err) {
    box.innerHTML = errorState();
    console.error(err);
  }
}

const STATUS_RANK = { in_progress: 6, on_the_way: 5, accepted: 4, assigned: 3, open: 2 };

async function loadQuickCats() {
  const grid = document.getElementById('quick-cats');
  try {
    const cats = await listCategories();
    grid.innerHTML = cats.map((c) => `
      <a href="solicitar-servicio.html?cat=${c.slug}" class="card p-4 card-hover group text-center" aria-label="Solicitar ${esc(c.name)}">
        <span class="w-10 h-10 rounded-xl grid place-items-center mx-auto mb-2 transition-transform group-hover:scale-110" style="background:var(--c-action-soft);color:var(--c-on-action-soft)">
          <span class="material-symbols-rounded ms-fill">${esc(c.icon || 'home_repair_service')}</span>
        </span>
        <p class="text-xs font-bold leading-4">${esc(c.name)}</p>
        <p class="text-[11px] mt-1 font-semibold" style="color:var(--c-brand)">${money(c.base_price_cents)}</p>
      </a>`).join('');
  } catch { grid.innerHTML = ''; }
}

async function loadHistory(s) {
  const box = document.getElementById('history-list');
  try {
    const requests = await listClientRequests(s.user.id);
    const done = requests.filter((r) => r.status === 'completed').slice(0, 2);
    if (!done.length) {
      box.innerHTML = emptyState({
        icon: 'history',
        title: 'Aún no tienes servicios completados',
        desc: 'Tu historial aparecerá aquí cuando finalicen tus primeros servicios.',
      });
      return;
    }
    box.innerHTML = done.map((r) => requestRow(r, true)).join('');
  } catch {
    box.innerHTML = errorState();
  }
}

export function requestRow(r, showReview = false) {
  const done = r.status === 'completed';
  return `
  <a href="seguimiento.html?id=${r.id}" class="card p-4 card-hover flex items-center gap-4">
    <span class="w-10 h-10 rounded-xl grid place-items-center flex-none" style="background:var(--c-surface-cont);color:var(--c-on-surface-var)">
      <span class="material-symbols-rounded">${esc(r.category?.icon || 'task')}</span>
    </span>
    <div class="min-w-0 flex-1">
      <p class="font-bold text-sm truncate">${esc(r.title)}</p>
      <p class="text-xs" style="color:var(--c-on-surface-var)">
        ${done && r.technician ? `con ${esc(r.technician.full_name)} · ` : ''}${timeAgo(r.created_at)}
      </p>
    </div>
    <div class="text-right">
      ${requestStatusBadge(r.status)}
      <p class="text-xs font-bold mt-1">${money(r.total_cents)}</p>
    </div>
  </a>`;
}

initTheme();
bindThemeToggles();
if (guardConfig()) boot();
