/* Login Homely */
import { guardConfig } from '../supabase-client.js';
import { initTheme, bindThemeToggles } from '../theme.js';
import { signIn } from '../api.js';
import { getSession, homeFor } from '../auth.js';
import { toast, friendlyError, btnBusy, icon } from '../ui.js';

initTheme();
bindThemeToggles();

const params = new URLSearchParams(location.search);
const NEXT = params.get('next');
const CAT = params.get('cat');

document.getElementById('boot-overlay')?.remove();

/* toggle visual cliente/técnico (solo sugiere, el destino real sale del perfil) */
const tabC = document.getElementById('tab-cliente');
const tabT = document.getElementById('tab-tecnico');
tabC.addEventListener('click', () => setTab('cliente'));
tabT.addEventListener('click', () => setTab('tecnico'));
function setTab(which) {
  const isC = which === 'cliente';
  tabC.classList.toggle('active', isC); tabC.setAttribute('aria-selected', isC);
  tabT.classList.toggle('active', !isC); tabT.setAttribute('aria-selected', !isC);
  document.getElementById('email').placeholder = isC ? 'tucorreo@ejemplo.com' : 'tucorreo@ejemplo.com';
}

/* mostrar/ocultar contraseña */
document.getElementById('toggle-pass').addEventListener('click', () => {
  const p = document.getElementById('password');
  const visible = p.type === 'text';
  p.type = visible ? 'password' : 'text';
  document.querySelector('#toggle-pass .material-symbols-rounded').textContent = visible ? 'visibility' : 'visibility_off';
});

/* cuentas demo: rellenan credenciales */
document.querySelectorAll('.demo-account').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.getElementById('email').value = btn.dataset.email;
    document.getElementById('password').value = 'Demo1234!';
    toast('Cuenta demo lista', 'Presiona "Ingresar" para continuar.', 'info', 2500);
  });
});

/* submit */
const form = document.getElementById('login-form');
form.addEventListener('submit', async (e) => {
  e.preventDefault();
  if (!validate()) return;
  const btn = document.getElementById('submit-btn');
  btnBusy(btn, true, 'Ingresando…');
  try {
    await signIn(document.getElementById('email').value, document.getElementById('password').value);
    const s = await getSession();
    if (!s || !s.profile) throw new Error('Perfil no disponible');
    toast(`¡Hola, ${s.profile.full_name.split(' ')[0] || 'bienvenido'}!`, 'Abriendo tu panel…', 'success', 1800);
    setTimeout(() => {
      if (NEXT === 'solicitar' && s.profile.role === 'cliente') {
        location.href = `../cliente/solicitar-servicio.html${CAT ? `?cat=${CAT}` : ''}`;
      } else {
        location.replace(homeFor(s.profile));
      }
    }, 500);
  } catch (err) {
    btnBusy(btn, false);
    toast('No pudimos iniciar sesión', friendlyError(err), 'error');
  }
});

function validate() {
  let ok = true;
  const email = document.getElementById('email');
  const pass = document.getElementById('password');
  const f1 = email.closest('.field'), f2 = pass.closest('.field');
  f1.classList.toggle('invalid', !/^\S+@\S+\.\S+$/.test(email.value.trim()));
  f2.classList.toggle('invalid', pass.value.length < 6);
  if (f1.classList.contains('invalid')) { ok = false; }
  if (f2.classList.contains('invalid')) { ok = false; }
  return ok;
}

void icon;
