/* Técnico · Configuración (perfil profesional) */
import { guardConfig } from '../supabase-client.js';
import { initTheme, bindThemeToggles } from '../theme.js';
import { requireRole, signOut } from '../auth.js';
import { renderChrome } from '../layout.js';
import {
  getTechnicianProfile, updateTechnicianProfile, listCategories, getMySpecialties, setSpecialties,
  getMyDocuments, signedUrl,
} from '../api.js';
import {
  avatar, icon, esc, toast, friendlyError, btnBusy, verificationBadge, timeAgo, emptyState,
} from '../ui.js';

let session = null;
let tp = null;

const DOC_LABEL = {
  cv: 'Currículum',
  police_record: 'Antecedentes penales',
  police_solvency: 'Solvencia PNC',
  dui_front: 'DUI — frente',
  dui_back: 'DUI — reverso',
};

async function boot() {
  session = await requireRole('tecnico');
  if (!session) return;
  renderChrome({ role: 'tecnico', profile: session.profile });

  tp = await getTechnicianProfile(session.user.id).catch(() => null);
  fillIdentity();
  await fillForm();
  await fillDocs();
  bind();
}

function fillIdentity() {
  document.getElementById('p-name').textContent = session.profile.full_name || 'Mi perfil';
  document.getElementById('avatar-box').innerHTML = avatar(session.profile.full_name, session.profile.avatar_url, 84);
  document.getElementById('p-verify').innerHTML = verificationBadge(tp?.verification_status || 'not_started');
}

async function fillForm() {
  document.getElementById('f-bio').value = tp?.bio || '';
  document.getElementById('f-years').value = tp?.years_experience ?? '';
  document.getElementById('f-zone').value = tp?.zone || '';

  const [cats, specs] = await Promise.all([
    listCategories().catch(() => []),
    getMySpecialties(session.user.id).catch(() => []),
  ]);
  const mine = new Set(specs.map((s) => s.category_id));
  document.getElementById('spec-grid').innerHTML = cats.map((c) => `
    <label class="choice">
      <input type="checkbox" value="${c.id}" ${mine.has(c.id) ? 'checked' : ''}>
      <span class="dot !rounded-md" style="border-radius:7px;"></span>
      <span class="min-w-0">
        <b class="block text-xs truncate">${esc(c.name)}</b>
      </span>
    </label>`).join('');
}

async function fillDocs() {
  const box = document.getElementById('docs-list');
  const docs = await getMyDocuments(session.user.id).catch(() => []);
  if (!docs.length) {
    box.innerHTML = emptyState({
      icon: 'folder_off',
      title: 'Sin documentos cargados',
      desc: 'Súbelos desde el flujo de verificación.',
      action: '<a href="verificacion.html" class="btn btn-tertiary btn-sm">Ir a verificación</a>',
    });
    return;
  }
  box.innerHTML = docs.map((d) => `
    <div class="flex items-center gap-3 p-3 rounded-xl" style="background:var(--c-surface-low)">
      <span class="material-symbols-rounded" style="color:var(--c-outline)" aria-hidden="true">description</span>
      <div class="min-w-0 flex-1">
        <p class="text-sm font-bold">${esc(DOC_LABEL[d.doc_type] || d.doc_type)}</p>
        <p class="text-[11px]" style="color:var(--c-on-surface-var)">Subido ${timeAgo(d.created_at)} · ${Math.round((d.file_size || 0) / 1024)} KB</p>
      </div>
      <span class="badge ${d.status === 'approved' ? 'badge-sage' : d.status === 'rejected' ? 'badge-error' : 'badge-petrol'}">${d.status}</span>
      <button class="btn btn-ghost btn-icon !min-h-9 !min-w-9 !p-2" data-view="${esc(d.storage_path)}" aria-label="Ver documento" title="Ver con enlace privado temporal">
        <span class="material-symbols-rounded ms-sm">visibility</span>
      </button>
    </div>`).join('');

  box.querySelectorAll('[data-view]').forEach((b) => {
    b.addEventListener('click', async () => {
      try {
        const url = await signedUrl('technician-documents', b.dataset.view, 120);
        window.open(url, '_blank', 'noopener');
      } catch (err) {
        toast('No se pudo abrir', friendlyError(err), 'error');
      }
    });
  });
}

function bind() {
  document.getElementById('avatar-btn').addEventListener('click', () => document.getElementById('avatar-input').click());
  document.getElementById('avatar-input').addEventListener('change', onAvatar);
  document.getElementById('pro-form').addEventListener('submit', onSave);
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
    const { uploadAvatar } = await import('../api.js');
    const url = await uploadAvatar(session.user.id, file);
    session.profile.avatar_url = url;
    document.getElementById('avatar-box').innerHTML = avatar(session.profile.full_name, url, 84);
    toast('Foto actualizada', '', 'success');
  } catch (err) {
    toast('No se pudo subir', friendlyError(err), 'error');
  }
}

async function onSave(e) {
  e.preventDefault();
  const btn = document.getElementById('save-btn');
  btnBusy(btn, true, 'Guardando…');
  try {
    const cats = Array.from(document.querySelectorAll('#spec-grid input:checked')).map((i) => i.value);
    if (!cats.length) {
      toast('Elige al menos una especialidad', 'De lo contrario no recibirás solicitudes.', 'warning');
      btnBusy(btn, false);
      return;
    }
    tp = await updateTechnicianProfile(session.user.id, {
      bio: document.getElementById('f-bio').value.trim() || null,
      years_experience: Number(document.getElementById('f-years').value) || null,
      zone: document.getElementById('f-zone').value.trim() || null,
    });
    await setSpecialties(session.user.id, cats);
    toast('Perfil actualizado', 'Tus cambios ya están visibles para los clientes.', 'success');
  } catch (err) {
    toast('No se pudo guardar', friendlyError(err), 'error');
  } finally {
    btnBusy(btn, false);
  }
}

initTheme();
bindThemeToggles();
if (guardConfig()) boot();
