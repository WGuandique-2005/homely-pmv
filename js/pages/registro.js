/* Registro Homely — signUp con metadata; el trigger crea el perfil */
import { guardConfig } from '../supabase-client.js';
import { initTheme, bindThemeToggles } from '../theme.js';
import { signUp } from '../api.js';
import { APP } from '../config.js';
import { toast, friendlyError, btnBusy } from '../ui.js';

initTheme();
bindThemeToggles();
document.getElementById('boot-overlay')?.remove();

const params = new URLSearchParams(location.search);
if (params.get('rol') === 'tecnico') {
  const r = document.querySelector('input[name="role"][value="tecnico"]');
  if (r) r.checked = true;
}

document.getElementById('toggle-pass').addEventListener('click', () => {
  const p = document.getElementById('password');
  const visible = p.type === 'text';
  p.type = visible ? 'password' : 'text';
  document.querySelector('#toggle-pass .material-symbols-rounded').textContent = visible ? 'visibility' : 'visibility_off';
});

document.getElementById('signup-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  if (!validate()) return;
  const btn = document.getElementById('submit-btn');
  btnBusy(btn, true, 'Creando cuenta…');
  const role = document.querySelector('input[name="role"]:checked').value;
  try {
    const data = await signUp({
      email: document.getElementById('email').value,
      password: document.getElementById('password').value,
      fullName: document.getElementById('fullName').value,
      phone: document.getElementById('phone').value.trim() || null,
      role,
      termsVersion: APP.termsVersion,
    });
    if (!data?.user) throw new Error('No se pudo crear la cuenta.');
    toast('¡Cuenta creada!', role === 'tecnico' ? 'Ahora completaremos tu verificación.' : 'Bienvenido a Homely.', 'success');
    setTimeout(() => {
      location.replace(role === 'tecnico' ? '../tecnico/verificacion.html' : '../cliente/inicio.html');
    }, 700);
  } catch (err) {
    btnBusy(btn, false);
    toast('No pudimos crear tu cuenta', friendlyError(err), 'error', 5000);
  }
});

function validate() {
  let ok = true;
  const mark = (id, bad) => {
    const f = document.getElementById(id).closest('.field');
    f.classList.toggle('invalid', bad);
    if (bad) ok = false;
  };
  mark('fullName', document.getElementById('fullName').value.trim().length < 3);
  mark('email', !/^\S+@\S+\.\S+$/.test(document.getElementById('email').value.trim()));
  mark('password', document.getElementById('password').value.length < 6);
  const terms = document.getElementById('terms');
  terms.closest('.field').classList.toggle('invalid', !terms.checked);
  if (!terms.checked) ok = false;
  return ok;
}
