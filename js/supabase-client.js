/* ============================================================
   HOMELY · supabase-client.js
   ------------------------------------------------------------
   Único punto donde se instancia el SDK (SRP).
   Además valida el arranque con diagnósticos claros:
   - file://  → guía para servir la app correctamente
   - key/URL  → mensaje exacto del problema detectado
   ============================================================ */
import { SUPABASE_URL, SUPABASE_ANON_KEY } from './config.js';

/** Claves públicas aceptadas (ambas son seguras en el navegador):
 *  - `sb_publishable_…` → sistema nuevo de Supabase (Settings → API Keys)
 *  - `eyJ…`             → clave "anon" JWT legacy (sigue funcionando) */
const KEY_FORMAT_OK =
  SUPABASE_ANON_KEY.startsWith('sb_publishable_') ||
  SUPABASE_ANON_KEY.startsWith('eyJ');

const SDK_LOADED = typeof window.supabase !== 'undefined';
const isConfigured = SUPABASE_URL.startsWith('https://') && KEY_FORMAT_OK && SDK_LOADED;

export const configured = isConfigured;

/**
 * Raíz absoluta de la app. Todos los módulos viven en {raíz}/js/,
 * por lo que la raíz siempre está un nivel arriba del módulo.
 * Funciona igual en servidor local, subdirectorio o GitHub Pages.
 */
export function relRoot() {
  return new URL('../', import.meta.url).pathname;
}

/* ---------- Pantallas de error de arranque ---------- */

const PRE_STYLE =
  'background:var(--c-surface-low);border:1px solid var(--c-outline-var);border-radius:10px;padding:10px 14px;font-family:ui-monospace,monospace;font-size:13px;overflow-x:auto;white-space:nowrap;';
const LIST_STYLE =
  'margin:10px 0 0;padding-left:22px;display:grid;gap:6px;list-style:disc outside;';
const CODE_STYLE =
  'background:var(--c-surface-low);border-radius:6px;padding:1px 6px;font-family:ui-monospace,monospace;font-size:12.5px;';

function bootOverlay({ title, body, retry, tone }) {
  document.getElementById('homely-boot-error')?.remove();
  const ov = document.createElement('div');
  ov.id = 'homely-boot-error';
  ov.style.cssText =
    'position:fixed;inset:0;z-index:999;background:var(--c-bg);display:grid;place-items:center;padding:24px;overflow:auto;';
  ov.innerHTML = `
    <div style="max-width:580px;text-align:center;font-family:inherit;">
      <img src="${relRoot()}assets/logo.png" alt="Homely" style="height:52px;margin:0 auto 20px;display:block;">
      <h1 style="font-size:22px;font-weight:800;margin:0 0 10px;color:${tone === 'error' ? 'var(--c-error)' : 'var(--c-on-surface)'};">${title}</h1>
      <div style="font-size:14.5px;line-height:1.65;color:var(--c-on-surface-var);margin:0 0 20px;text-align:left;">
        ${body.replaceAll('<code>', `<code style="${CODE_STYLE}">`)}
      </div>
      ${retry ? '<button class="btn btn-primary" onclick="location.reload()">Reintentar</button>' : ''}
    </div>`;
  document.body.appendChild(ov);
  return ov;
}

/** Pantalla amable si el sitio se despliega sin configurar. */
export function guardConfig() {
  /* 1 ── Abierta con doble clic (file://). Los navegadores bloquean
         los módulos ES desde file://, así que la app nunca arranca. */
  if (location.protocol === 'file:') {
    bootOverlay({
      title: 'Homely no puede abrirse con doble clic',
      body: `
        <p style="margin:0 0 14px">Los navegadores bloquean este tipo de aplicación cuando se abre directamente
        como archivo (<code>file://…</code>). Hay que servirla por HTTP. Elige una opción:</p>
        <p style="margin:0 0 6px"><b>Opción A · Terminal (Linux/Mac)</b> — dentro de la carpeta del proyecto ejecuta:</p>
        <pre style="${PRE_STYLE}">python3 -m http.server 8080</pre>
        <p style="margin:6px 0 14px">…y abre <code>http://localhost:8080</code> en tu navegador.</p>
        <p style="margin:0 0 6px"><b>Opción B · VS Code</b> — instala la extensión <i>Live Server</i>,
        clic derecho sobre <code>index.html</code> → <i>“Open with Live Server”</i>.</p>
        <p style="margin:14px 0 0"><b>Opción C · GitHub Pages</b> — publique el sitio tal cual (sección 2 del
        <code>README.md</code>): ahí funciona sin instalar nada.</p>`,
      retry: false,
    });
    return false;
  }

  /* 2 ── SDK del CDN sin cargar (sin internet o CDN caído). */
  if (!SDK_LOADED) {
    bootOverlay({
      title: 'No se pudo cargar la librería',
      body: '<p style="margin:0">No pudimos descargar el SDK de Supabase desde el CDN. Revisa tu conexión a internet y recarga.</p>',
      retry: true,
    });
    return false;
  }

  /* 3 ── config.js sin editar o con valores no válidos. */
  if (!isConfigured) {
    const badKey = SUPABASE_URL.startsWith('https://') && !KEY_FORMAT_OK;
    bootOverlay({
      title: 'Falta conectar Supabase',
      body: badKey
        ? `<p style="margin:0 0 8px">La clave pegada en <code>js/config.js</code> no tiene un formato reconocido.</p>
           <ul style="${LIST_STYLE}">
             <li>Usa la <b>Publishable key</b> (<code>sb_publishable_…</code>) de <b>Settings → API Keys</b>. No la <i>Secret</i>.</li>
             <li>Si tu proyecto aún usa claves legacy, también sirve la <code>anon</code> (<code>eyJ…</code>).</li>
           </ul>`
        : `<p style="margin:0 0 8px">Abre <code>js/config.js</code> y pega:</p>
           <ul style="${LIST_STYLE}">
             <li><b>SUPABASE_URL</b> → tu <b>Project URL</b> (<code>https://XXXX.supabase.co</code>).</li>
             <li><b>SUPABASE_ANON_KEY</b> → tu <b>Publishable key</b> (<code>sb_publishable_…</code>), de <b>Settings → API Keys</b> en Supabase.</li>
           </ul>
           <p style="margin:8px 0 0">Luego recarga esta página.</p>`,
      retry: true,
    });
    return false;
  }

  /* 4 ── Configuración con buena pinta: diagnóstico proactivo. */
  pingSupabase();
  return true;
}

/**
 * Diagnóstico en vivo (no bloquea el arranque):
 *  - 401 del proyecto  → la key es inválida (mal copiada o es la Secret)
 *  - error de red      → la URL no responde (error de tipeo o sin internet)
 */
async function pingSupabase() {
  try {
    const res = await fetch(`${SUPABASE_URL}/auth/v1/health`, {
      headers: { apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${SUPABASE_ANON_KEY}` },
    });
    if (res.ok) return;
    if (res.status === 401) {
      bootOverlay({
        title: 'La API key no es válida',
        tone: 'error',
        body: `
          <p style="margin:0 0 8px">Tu proyecto Supabase respondió, pero <b>rechazó la clave</b> de <code>js/config.js</code>. Revisa:</p>
          <ul style="${LIST_STYLE}">
            <li>Copia la <b>Publishable key</b> (<code>sb_publishable_…</code>) completa desde <b>Settings → API Keys</b>. Nunca la <i>Secret</i> (<code>sb_secret_…</code>).</li>
            <li>Cuidado con caracteres casi idénticos: <b>1</b> (uno) ≠ <b>l</b> (ele) y <b>0</b> (cero) ≠ <b>O</b> (o mayúscula).</li>
            <li>Que no queden espacios ni la clave recortada al pegarla.</li>
          </ul>
          <p style="margin:10px 0 0">Corrige el archivo y pulsa <b>Reintentar</b>.</p>`,
        retry: true,
      });
    }
    /* Otros códigos (5xx…): servicio de Supabase caído; los toasts de
       la propia página ya informan el error, no hace falta overlay. */
  } catch {
    bootOverlay({
      title: 'No podemos alcanzar tu proyecto Supabase',
      tone: 'error',
      body: `
        <p style="margin:0 0 8px">El navegador no logra conectarse a <code>${SUPABASE_URL}</code>. Revisa <b>SUPABASE_URL</b> en <code>js/config.js</code>:</p>
        <ul style="${LIST_STYLE}">
          <li>Debe ser exactamente tu <b>Project URL</b>: <code>https://XXXX.supabase.co</code>.</li>
          <li>Un solo carácter cambiado la rompe por completo (compara con Settings → API Keys).</li>
          <li>Si la URL es correcta, revisa tu conexión a internet.</li>
        </ul>`,
      retry: true,
    });
  }
}

if (isConfigured) {
  var _sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
  });
  window.sb = _sb;
}
export const sb = isConfigured
  ? () => window.sb
  : () => { throw new Error('Supabase no configurado'); };
