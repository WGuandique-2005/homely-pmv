/* Cliente · Perfil */
import { guardConfig } from '../supabase-client.js';
import { initTheme, bindThemeToggles } from '../theme.js';
import { requireRole, signOut } from '../auth.js';
import { renderChrome } from '../layout.js';
import { updateProfile, uploadAvatar } from '../api.js';
import { avatar, toast, friendlyError, btnBusy, fmtDate } from '../ui.js';

let session = null;

async function boot() {
  session = await requireRole('cliente');
  if (!session) return;
  renderChrome({ role: 'cliente', profile: session.profile });
  fill();
  bind();
}

function fill() {
  const p = session.profile;
  document.getElementById('p-name').textContent = p.full_name || 'Mi perfil';
  document.getElementById('avatar-box').innerHTML = avatar(p.full_name, p.avatar_url, 84);
  document.getElementById('f-name').value = p.full_name || '';
  document.getElementById('f-phone').value = p.phone || '';
  document.getElementById('a-email').textContent = session.user.email || '—';
  document.getElementById('a-since').textContent = fmtDate(p.created_at);
}

function bind() {
  document.getElementById('avatar-btn').addEventListener('click', () => document.getElementById('avatar-input').click());
  document.getElementById('avatar-input').addEventListener('change', onAvatar);
  document.getElementById('profile-form').addEventListener('submit', onSave);
  document.getElementById('logout-2').addEventListener('click', () => signOut());
}

async function onAvatar(e) {
  const file = e.target.files[0];
  e.target.value = '';
  if (!file) return;
  if (!/^image\/(jpeg|png|webp)$/.test(file.type) || file.size > 2 * 1024 * 1024) {
    toast('Archivo no válido', 'Imagen JPG/PNG hasta 2 MB.', 'warning');
    return;
  }
  try {
    const url = await uploadAvatar(session.user.id, file);
    session.profile.avatar_url = url;
    document.getElementById('avatar-box').innerHTML = avatar(session.profile.full_name, url, 84);
    toast('Foto actualizada', 'Tu nueva foto de perfil ya está lista.', 'success');
  } catch (err) {
    toast('No se pudo subir la foto', friendlyError(err), 'error');
  }
}

async function onSave(e) {
  e.preventDefault();
  const nameEl = document.getElementById('f-name');
  const ok = nameEl.value.trim().length >= 3;
  nameEl.closest('.field').classList.toggle('invalid', !ok);
  if (!ok) return;
  const btn = document.getElementById('save-btn');
  btnBusy(btn, true, 'Guardando…');
  try {
    const updated = await updateProfile(session.user.id, {
      full_name: nameEl.value.trim(),
      phone: document.getElementById('f-phone').value.trim() || null,
    });
    session.profile = { ...session.profile, ...updated };
    document.getElementById('p-name').textContent = updated.full_name;
    toast('Cambios guardados', 'Tu perfil quedó actualizado.', 'success');
  } catch (err) {
    toast('No se pudo guardar', friendlyError(err), 'error');
  } finally {
    btnBusy(btn, false);
  }
}

initTheme();
bindThemeToggles();
if (guardConfig()) boot();
