/* Landing Homely — carga categorías reales desde Supabase */
import { guardConfig } from '../supabase-client.js';
import { initTheme, bindThemeToggles } from '../theme.js';
import { renderPublicHeader, renderPublicFooter } from '../layout.js';
import { optionalSession } from '../auth.js';
import { listCategories } from '../api.js';
import { money, icon, esc, friendlyError } from '../ui.js';

initTheme();
bindThemeToggles();
if (guardConfig()) boot();

async function boot() {
  document.getElementById('boot-overlay')?.remove();
  renderPublicHeader();
  renderPublicFooter();
  const session = await optionalSession();
  personalizeHeader(session);
  await loadCategories();
  bindSearch(session);
}

/** Si hay sesión, cambia CTAs del header por "Ir a mi inicio". */
function personalizeHeader(session) {
  if (!session?.profile) return;
  const header = document.getElementById('public-header');
  const login = header.querySelector('a[href*="iniciar-sesion"]');
  const signup = header.querySelector('a[href*="registro"]');
  if (signup) signup.remove();
  if (login) {
    login.textContent = 'Ir a mi inicio';
    login.className = 'btn btn-primary btn-sm';
    login.href = session.profile.role === 'tecnico'
      ? 'tecnico/inicio.html'
      : session.profile.role === 'admin'
        ? 'tecnico/inicio.html'
        : 'cliente/inicio.html';
  }
}

async function loadCategories() {
  const grid = document.getElementById('categories-grid');
  try {
    const cats = await listCategories();
    if (!cats.length) {
      grid.innerHTML = `<div class="col-span-full card p-8 text-center text-sm" style="color:var(--c-on-surface-var)">No hay categorías disponibles. Ejecuta el Bloque 6 (seed) en Supabase.</div>`;
      return;
    }
    grid.innerHTML = cats.map((c) => `
      <a href="#hero-search" class="cat-card card p-5 card-hover group" data-slug="${c.slug}" aria-label="Solicitar servicio de ${esc(c.name)}">
        <span class="w-11 h-11 rounded-xl grid place-items-center mb-3 transition-transform group-hover:scale-110" style="background:var(--c-action-soft);color:var(--c-on-action-soft)">
          <span class="material-symbols-rounded ms-fill">${esc(c.icon || 'home_repair_service')}</span>
        </span>
        <h3 class="font-bold text-sm sm:text-base mb-0.5">${esc(c.name)}</h3>
        <p class="text-xs leading-5 mb-2" style="color:var(--c-on-surface-var)">${esc(c.description || '')}</p>
        <p class="text-xs font-bold" style="color:var(--c-brand)">Desde ${money(c.base_price_cents)}</p>
      </a>`).join('');
    grid.querySelectorAll('.cat-card').forEach((card) => {
      card.addEventListener('click', () => {
        const slug = card.dataset.slug;
        document.getElementById('hero-category').value = slug;
        document.getElementById('hero-search').scrollIntoView({ behavior: 'smooth', block: 'center' });
      });
    });
    // select del hero
    const select = document.getElementById('hero-category');
    select.innerHTML = '<option value="">¿Qué necesitas hoy?</option>' +
      cats.map((c) => `<option value="${c.slug}">${esc(c.name)} · desde ${money(c.base_price_cents)}</option>`).join('');
  } catch (err) {
    grid.innerHTML = `<div class="col-span-full card p-8 text-center">
      <p class="text-sm mb-3" style="color:var(--c-on-surface-var)">${esc(friendlyError(err))}</p>
      <button class="btn btn-tertiary btn-sm" onclick="location.reload()">${icon('refresh')} Reintentar</button>
    </div>`;
  }
}

/** Búsqueda del hero → solicita servicio (cliente) o login. */
function bindSearch(session) {
  const form = document.getElementById('hero-search');
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const slug = document.getElementById('hero-category').value;
    const qs = slug ? `?cat=${slug}` : '';
    if (session?.profile && session.profile.role === 'cliente') {
      location.href = `cliente/solicitar-servicio.html${qs}`;
    } else if (session?.profile && (session.profile.role === 'tecnico' || session.profile.role === 'admin')) {
      location.href = session.profile.role === 'cliente' ? 'cliente/inicio.html' : 'tecnico/inicio.html';
    } else {
      location.href = `acceso/iniciar-sesion.html${slug ? `?next=solicitar&cat=${slug}` : ''}`;
    }
  });
}
