/* ============================================================
   HOMELY · auth.js — Sesión, perfil y guardas de ruta
   ============================================================ */
import { sb, guardConfig, relRoot } from './supabase-client.js';
import { toast } from './ui.js';

/** Cache de sesión en memoria (evita round-trips por página). */
let _session = null;

/** Devuelve { user, profile } o null. */
export async function getSession() {
  if (_session) return _session;
  try {
    const { data: { user } } = await sb().auth.getUser();
    if (!user) return null;
    const { data: profile, error } = await sb()
      .from('profiles').select('*').eq('id', user.id).single();
    if (error || !profile) {
      // Trigger falló o perfil aún no replicado: refresca una vez.
      await new Promise((r) => setTimeout(r, 800));
      const retry = await sb().from('profiles').select('*').eq('id', user.id).maybeSingle();
      if (!retry.data) return { user, profile: null };
      _session = { user, profile: retry.data };
      return _session;
    }
    _session = { user, profile };
    return _session;
  } catch {
    return null;
  }
}

export function invalidateSession() { _session = null; }

/**
 * Guarda de página protegida.
 * Redirige a login si no hay sesión; a 403-view si el rol no coincide.
 * Para técnicos: si no está aprobado → verificación.
 */
export async function requireRole(role) {
  if (!guardConfig()) throw new Error('NO_CONFIG');
  const s = await getSession();
  const root = relRoot();
  if (!s || !s.user) {
    location.replace(`${root}acceso/iniciar-sesion.html?next=${encodeURIComponent(location.pathname.split('/').pop() + location.search)}`);
    return null;
  }
  // Espera activa del perfil si el trigger tardó (registro reciente)
  let tries = 0;
  while ((!s.profile) && tries < 3) {
    await new Promise((r) => setTimeout(r, 700));
    invalidateSession();
    const again = await getSession();
    if (!again) break;
    s.profile = again.profile;
    tries++;
  }
  if (!s.profile) {
    document.getElementById('app')?.remove();
    showErrorPage('No pudimos cargar tu perfil', 'Cierra sesión e ingresa de nuevo. Si el problema persiste, revisa que el Bloque 2 (triggers) esté ejecutado en Supabase.');
    return null;
  }
  if (s.profile.role !== role && s.profile.role !== 'admin') {
    location.replace(`${root}404.html`);
    return null;
  }
  if (role === 'tecnico') {
    const tp = await sb().from('technician_profiles').select('verification_status').eq('user_id', s.user.id).single();
    const st = tp?.data?.verification_status || 'not_started';
    const inVerification = /verificacion\.html/.test(location.pathname);
    if (st !== 'approved' && !inVerification) {
      location.replace(`${root}tecnico/verificacion.html`);
      return null;
    }
    if (st === 'approved' && /verificacion\.html/.test(location.pathname)) {
      location.replace(`${root}tecnico/inicio.html`);
      return null;
    }
  }
  return s;
}

/** Páginas públicas: devuelven sesión si existe (o null). */
export async function optionalSession() {
  if (!guardConfig()) return null;
  return getSession();
}

/** Destino post-login según rol y verificación. */
export function homeFor(profile) {
  const root = relRoot();
  if (!profile) return `${root}index.html`;
  if (profile.role === 'tecnico') return `${root}tecnico/verificacion.html`; // requireRole redirige a inicio si ya está aprobado
  if (profile.role === 'admin') return `${root}tecnico/inicio.html`;
  return `${root}cliente/inicio.html`;
}

export async function signOut() {
  await sb().auth.signOut();
  invalidateSession();
  toast('Sesión cerrada', '¡Hasta pronto!', 'info');
  setTimeout(() => { location.replace(`${relRoot()}index.html`); }, 600);
}

function showErrorPage(title, msg) {
  document.body.innerHTML = `
  <main class="min-h-dvh grid place-items-center p-6">
    <div class="card p-8 max-w-md text-center">
      <span class="material-symbols-rounded ms-xl mb-3" style="color:var(--c-amber)">error</span>
      <h1 class="text-xl font-extrabold mb-2">${title}</h1>
      <p class="text-sm mb-6" style="color:var(--c-on-surface-var)">${msg}</p>
      <button class="btn btn-primary" onclick="location.href='${relRoot()}acceso/iniciar-sesion.html'">Ir a iniciar sesión</button>
    </div>
  </main>`;
}
