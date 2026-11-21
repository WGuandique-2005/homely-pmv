/* ============================================================
   HOMELY · theme.js — Modo claro/oscuro
   Persiste en localStorage; por defecto respeta el sistema.
   Requiere que la página incluya el snippet anti-FOUC.
   ============================================================ */

const KEY = 'homely-theme';

export function currentTheme() {
  return document.documentElement.classList.contains('dark') ? 'dark' : 'light';
}

export function setTheme(theme) {
  const dark = theme === 'dark';
  document.documentElement.classList.toggle('dark', dark);
  localStorage.setItem(KEY, dark ? 'dark' : 'light');
  document.dispatchEvent(new CustomEvent('homely:theme', { detail: { theme } }));
}

export function toggleTheme() {
  setTheme(currentTheme() === 'dark' ? 'light' : 'dark');
}

export function initTheme() {
  // Ya fue aplicado por el snippet inline anti-FOUC del <head>.
  document.addEventListener('homely:theme', () => syncThemeButtons());
  syncThemeButtons();
}

export function themeIcon() {
  return currentTheme() === 'dark' ? 'light_mode' : 'dark_mode';
}

export function themeLabel() {
  return currentTheme() === 'dark' ? 'Modo claro' : 'Modo oscuro';
}

function syncThemeButtons() {
  document.querySelectorAll('[data-theme-toggle]').forEach((btn) => {
    const ic = btn.querySelector('.material-symbols-rounded');
    if (ic) ic.textContent = themeIcon();
    btn.setAttribute('aria-label', themeLabel());
    btn.setAttribute('title', themeLabel());
  });
}

/** Bind global de los botones con atributo data-theme-toggle. */
export function bindThemeToggles() {
  document.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-theme-toggle]');
    if (btn) toggleTheme();
  });
}
