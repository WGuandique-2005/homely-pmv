/* ============================================================
   HOMELY · layout.js — Chrome de la aplicación
   Sidebar (desktop) + topbar/bottombar (móvil) según rol,
   footer sticky y toggle de tema. Se inyecta por JS para no
   duplicar markup en 13 páginas (DRY).
   ============================================================ */
import { icon, avatar, esc, demoTag } from './ui.js';
import { relRoot } from './supabase-client.js';
import { signOut } from './auth.js';

const NAV = {
  cliente: [
    { href: 'inicio.html', label: 'Inicio', short: 'Inicio', icon: 'home', match: 'cliente/inicio' },
    { href: 'mis-solicitudes.html', label: 'Mis solicitudes', short: 'Solic.', icon: 'assignment', match: 'cliente/mis-solicitudes' },
    { href: 'mensajes.html', label: 'Mensajes', short: 'Chat', icon: 'chat_bubble', match: 'cliente/mensajes' },
    { href: 'perfil.html', label: 'Perfil', short: 'Perfil', icon: 'person', match: 'cliente/perfil' },
  ],
  tecnico: [
    { href: 'inicio.html', label: 'Inicio', short: 'Inicio', icon: 'home', match: 'tecnico/inicio' },
    { href: 'mis-trabajos.html', label: 'Mis trabajos', short: 'Trabajos', icon: 'assignment', match: 'tecnico/mis-trabajos' },
    { href: 'mensajes.html', label: 'Mensajes', short: 'Chat', icon: 'chat_bubble', match: 'tecnico/mensajes' },
    { href: 'billetera.html', label: 'Billetera', short: 'Billetera', icon: 'account_balance_wallet', match: 'tecnico/billetera' },
    { href: 'configuracion.html', label: 'Configuración', short: 'Ajustes', icon: 'settings', match: 'tecnico/configuracion' },
  ],
};

const CTA = {
  cliente: { href: 'solicitar-servicio.html', label: 'Solicitar servicio', icon: 'add_circle' },
  tecnico: { href: 'inicio.html', label: 'Buscar trabajos', icon: 'work' },
};

function isActive(match) {
  return location.pathname.includes(match);
}

function roleLabel(role) {
  return role === 'tecnico' ? 'Técnico' : role === 'admin' ? 'Administrador' : 'Cliente';
}

/** Inyecta sidebar, topbar y bottombar en páginas autenticadas. */
export function renderChrome({ role, profile }) {
  const nav = NAV[role === 'admin' ? 'tecnico' : role] || NAV.cliente;
  const cta = CTA[role === 'admin' ? 'tecnico' : role] || CTA.cliente;
  const name = profile?.full_name || 'Usuario';
  const root = relRoot();

  /* ---------- Sidebar (desktop) ---------- */
  const sidebar = document.getElementById('sidebar-root');
  if (sidebar) {
    sidebar.innerHTML = `
      <div class="flex items-center gap-2.5 px-5 pt-6 pb-5">
        <a href="${root}index.html" class="flex items-center gap-2.5" aria-label="Homely — inicio">
          <img src="${root}assets/logo.png" alt="Homely" class="h-8 w-auto">
        </a>
      </div>
      <nav class="flex-1 overflow-y-auto scroll-soft px-3 space-y-1" aria-label="Principal">
        ${nav.map((n) => `
          <a href="${n.href}" class="nav-item ${isActive(n.match) ? 'active' : ''}" ${isActive(n.match) ? 'aria-current="page"' : ''}>
            ${icon(n.icon)} ${n.label}
          </a>`).join('')}
        ${role === 'cliente' ? `
        <a href="solicitar-servicio.html" class="nav-item ${isActive('cliente/solicitar') ? 'active' : ''}">
          ${icon('add_circle')} Solicitar servicio
        </a>` : ''}
        <a href="${root}acceso/preguntas-frecuentes.html" class="nav-item">${icon('help')} Ayuda</a>
      </nav>
      <div class="p-3 space-y-2">
        <button class="nav-item w-full" data-theme-toggle>${icon('dark_mode')} <span data-theme-label>Modo oscuro</span></button>
        <div class="flex items-center gap-3 p-3 rounded-xl" style="background:var(--c-surface-low);">
          ${avatar(name, profile?.avatar_url, 38)}
          <div class="min-w-0 flex-1">
            <p class="text-sm font-bold truncate">${esc(name)}</p>
            <p class="text-[11px] font-semibold" style="color:var(--c-on-surface-var)">${roleLabel(profile?.role)}</p>
          </div>
          <button class="btn btn-ghost btn-icon !min-h-9 !min-w-9 !p-2" id="logout-btn" aria-label="Cerrar sesión" title="Cerrar sesión">${icon('logout', 'ms-sm')}</button>
        </div>
      </div>`;
  }

  /* ---------- Topbar (móvil) ---------- */
  const topbar = document.getElementById('topbar-root');
  if (topbar) {
    topbar.innerHTML = `
      <div class="flex items-center gap-3 px-5 h-16 max-w-6xl mx-auto">
        <a href="${root}index.html"><img src="${root}assets/logo.png" alt="Homely" class="h-7 w-auto"></a>
        <div class="flex-1"></div>
        <button class="btn btn-ghost btn-icon !min-h-10 !min-w-10 !p-2" data-theme-toggle aria-label="Cambiar tema">${icon('dark_mode')}</button>
        <a href="${role === 'tecnico' ? 'configuracion.html' : 'perfil.html'}" aria-label="Mi perfil">
          ${avatar(name, profile?.avatar_url, 34)}
        </a>
      </div>`;
  }

  /* ---------- Bottombar (móvil) ---------- */
  const bottom = document.getElementById('bottombar-root');
  if (bottom) {
    bottom.hidden = false;
    bottom.innerHTML = `
      <div class="flex justify-around max-w-md mx-auto px-2">
        ${nav.map((n) => `
          <a href="${n.href}" class="bottom-item ${isActive(n.match) ? 'active' : ''}" ${isActive(n.match) ? 'aria-current="page"' : ''}>
            ${icon(n.icon)} ${n.short || n.label}
          </a>`).join('')}
      </div>`;
  }

  /* ---------- Footer sticky ---------- */
  const main = document.querySelector('.app-main');
  if (main && !document.getElementById('app-footer')) {
    const foot = document.createElement('footer');
    foot.id = 'app-footer';
    foot.className = 'mt-auto border-t px-5 py-4 text-center';
    foot.style.borderColor = 'var(--c-outline-var)';
    foot.innerHTML = `
      <p class="text-xs" style="color:var(--c-on-surface-var)">
        Homely · PMV de demostración para El Salvador ${demoTag('Simulado para PMV')}
      </p>`;
    main.appendChild(foot);
  }

  /* ---------- Logout ---------- */
  document.getElementById('logout-btn')?.addEventListener('click', () => signOut());

  /* ---------- Reveal ---------- */
  const app = document.getElementById('app');
  const boot = document.getElementById('boot-overlay');
  if (app) app.hidden = false;
  if (boot) boot.remove();
}

/** Header para páginas públicas (landing, acceso). */
export function renderPublicHeader({ cta = true } = {}) {
  const root = relRoot();
  const el = document.getElementById('public-header');
  if (!el) return;
  el.innerHTML = `
    <div class="max-w-6xl mx-auto flex items-center gap-4 px-5 h-16">
      <a href="${root}index.html" class="flex items-center" aria-label="Homely — inicio">
        <img src="${root}assets/logo.png" alt="Homely" class="h-7 sm:h-8 w-auto">
      </a>
      <nav class="hidden md:flex items-center gap-1 ml-6" aria-label="Secciones">
        <a href="${root}index.html#categorias" class="nav-item !py-2">Categorías</a>
        <a href="${root}index.html#como-funciona" class="nav-item !py-2">Cómo funciona</a>
        <a href="${root}acceso/preguntas-frecuentes.html" class="nav-item !py-2">Ayuda</a>
      </nav>
      <div class="flex-1"></div>
      <button class="btn btn-ghost btn-icon !min-h-10 !min-w-10 !p-2" data-theme-toggle aria-label="Cambiar tema">${icon('dark_mode')}</button>
      ${cta ? `
        <a href="${root}acceso/iniciar-sesion.html" class="btn btn-ghost btn-sm hidden sm:inline-flex">Ingresar</a>
        <a href="${root}acceso/registro.html" class="btn btn-primary btn-sm">Crear cuenta</a>
      ` : `
        <a href="${root}acceso/iniciar-sesion.html" class="btn btn-primary btn-sm">Iniciar sesión</a>
      `}
    </div>`;
}

/** Ajusta las acciones públicas cuando ya existe una sesión válida. */
export function personalizePublicHeader(session) {
  if (!session?.profile) return;

  const header = document.getElementById('public-header');
  const login = header?.querySelector('a[href*="iniciar-sesion"]');
  const signup = header?.querySelector('a[href*="registro"]');
  if (signup) signup.remove();
  if (!login) return;

  const root = relRoot();
  login.textContent = 'Ir a mi inicio';
  login.className = 'btn btn-primary btn-sm';
  login.href = session.profile.role === 'cliente'
    ? `${root}cliente/inicio.html`
    : `${root}tecnico/inicio.html`;
}

/** Footer público. */
export function renderPublicFooter() {
  const root = relRoot();
  const el = document.getElementById('public-footer');
  if (!el) return;
  el.innerHTML = `
    <div class="max-w-6xl mx-auto px-5 py-10 grid gap-8 sm:grid-cols-3">
      <div>
        <img src="${root}assets/logo.png" alt="Homely" class="h-8 w-auto mb-3">
        <p class="text-sm leading-6" style="color:var(--c-on-surface-var)">Tu casa en buenas manos. Conectamos personas con técnicos verificados de El Salvador.</p>
      </div>
      <div>
        <h4 class="font-bold text-sm mb-3">Producto</h4>
        <ul class="space-y-2 text-sm" style="color:var(--c-on-surface-var)">
          <li><a class="link-brand" href="${root}index.html#categorias">Categorías</a></li>
          <li><a class="link-brand" href="${root}index.html#como-funciona">Cómo funciona</a></li>
          <li><a class="link-brand" href="${root}acceso/registro.html">Únete como técnico</a></li>
        </ul>
      </div>
      <div>
        <h4 class="font-bold text-sm mb-3">Soporte</h4>
        <ul class="space-y-2 text-sm" style="color:var(--c-on-surface-var)">
          <li><a class="link-brand" href="${root}acceso/preguntas-frecuentes.html">Preguntas frecuentes</a></li>
          <li><a class="link-brand" href="${root}acceso/terminos-privacidad.html">Términos y privacidad</a></li>
        </ul>
      </div>
    </div>
    <div class="border-t px-5 py-4 text-center" style="border-color:var(--c-outline-var)">
      <p class="text-xs" style="color:var(--c-on-surface-var)">© ${new Date().getFullYear()} Homely · PMV de demostración · Hecho en El Salvador</p>
    </div>`;
}
