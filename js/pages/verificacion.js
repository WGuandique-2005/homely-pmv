/* Técnico · Verificación (wizard 4 pasos) */
import { guardConfig } from '../supabase-client.js';
import { initTheme, bindThemeToggles } from '../theme.js';
import { requireRole } from '../auth.js';
import { renderChrome } from '../layout.js';
import {
  getTechnicianProfile, getMyDocuments, uploadDocument, generateCvDemoAnalysis,
  getCvAnalysis, savePayoutAccount, submitForReview, setSpecialties, listCategories, getMySpecialties,
} from '../api.js';
import { money, icon, esc, toast, friendlyError, btnBusy, demoTag } from '../ui.js';

const state = { step: 1, s: null, tp: null, docs: {}, cats: [] };

const DOC_META = {
  cv:              { label: 'Currículum', accepts: ['application/pdf', 'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'], max: 10 },
  police_record:   { label: 'Antecedentes penales', accepts: ['application/pdf', 'image/jpeg', 'image/png'], max: 10 },
  police_solvency: { label: 'Solvencia PNC', accepts: ['application/pdf', 'image/jpeg', 'image/png'], max: 10 },
  dui_front:       { label: 'DUI frente', accepts: ['image/jpeg', 'image/png'], max: 10 },
  dui_back:        { label: 'DUI reverso', accepts: ['image/jpeg', 'image/png'], max: 10 },
};

async function boot() {
  state.s = await requireRole('tecnico');
  if (!state.s) return;
  renderChrome({ role: 'tecnico', profile: state.s.profile });

  state.tp = await getTechnicianProfile(state.s.user.id).catch(() => null);
  state.cats = await listCategories().catch(() => []);

  // especialidades por defecto la primera vez: las toma el admin luego
  if (state.tp && !state.tp._specialties_checked) {
    const spec = await getMySpecialties(state.s.user.id).catch(() => []);
    if (!spec.length && state.cats.length) {
      // Sugerencia automática solo para agilizar la demo: electricidad (categoría semilla del pendiente)
      // El técnico puede cambiarla en Configuración.
      await setSpecialties(state.s.user.id, [state.cats[0].id]).catch(() => {});
    }
  }

  await refreshDocs();
  bindDropzones();
  bindNav();

  // estado actual del expediente
  const st = state.tp?.verification_status;
  if (st === 'rejected') {
    document.getElementById('rejected-box').classList.remove('hidden');
    document.getElementById('rejected-reason').textContent =
      state.tp?.rejection_reason || 'Uno o más documentos no fueron legibles.';
    document.getElementById('retry-btn').addEventListener('click', () => {
      document.getElementById('rejected-box').classList.add('hidden');
      goTo(1);
    });
    goTo(1);
  } else if (st === 'under_review' || st === 'approved') {
    goTo(4);
    renderStatus();
  } else {
    goTo(1);
  }
}

async function refreshDocs() {
  const docs = await getMyDocuments(state.s.user.id).catch(() => []);
  state.docs = {};
  docs.forEach((d) => { state.docs[d.doc_type] = d; });
  paintDropzones();
  await paintCvResult();
}

function paintDropzones() {
  document.querySelectorAll('[data-doc]').forEach((dz) => {
    const type = dz.dataset.doc;
    const doc = state.docs[type];
    const ok = !!doc;
    dz.style.borderColor = ok ? 'var(--c-sage)' : '';
    dz.style.background = ok ? 'var(--c-sage-soft)' : '';
    const meta = DOC_META[type];
    const statusHtml = ok
      ? `<p class="text-xs font-extrabold mt-2" style="color:var(--c-on-sage-soft)"><span class="material-symbols-rounded ms-sm ms-fill">check_circle</span> ${meta.label} cargado — reemplazar</p>`
      : '';
    // mantener contenido base + estado
    if (!dz.querySelector('[data-state]')) {
      const s = document.createElement('div');
      s.dataset.state = '1';
      s.innerHTML = statusHtml;
      dz.appendChild(s);
    } else {
      dz.querySelector('[data-state]').innerHTML = statusHtml;
    }
    dz.setAttribute('aria-label', `Subir ${meta.label}${ok ? ' (ya cargado, puede reemplazarse)' : ''}`);
  });
}

function bindDropzones() {
  document.querySelectorAll('[data-doc]').forEach((dz) => {
    const type = dz.dataset.doc;
    const input = document.createElement('input');
    input.type = 'file';
    input.className = 'hidden';
    input.accept = DOC_META[type].accepts.join(',');
    dz.appendChild(input);
    const open = () => input.click();
    dz.addEventListener('click', open);
    dz.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); } });
    input.addEventListener('change', () => {
      if (input.files[0]) uploadDoc(type, input.files[0]);
      input.value = '';
    });
  });
}

async function uploadDoc(type, file) {
  const meta = DOC_META[type];
  if (!meta.accepts.includes(file.type)) {
    toast('Formato no válido', `${meta.label}: ${meta.accepts.includes('image/jpeg') ? 'PDF, JPG o PNG' : 'PDF, DOC o DOCX'}.`, 'warning');
    return;
  }
  if (file.size > meta.max * 1024 * 1024) {
    toast('Archivo muy grande', `Máximo ${meta.max} MB.`, 'warning');
    return;
  }
  toast('Subiendo documento…', meta.label, 'info', 2000);
  try {
    const doc = await uploadDocument(state.s.user.id, type, file);
    state.docs[type] = doc;
    state.tp = await getTechnicianProfile(state.s.user.id).catch(() => state.tp);
    paintDropzones();
    if (type === 'cv') {
      // análisis SIMULADO determinista
      await generateCvDemoAnalysis(state.s.user.id, doc.id);
      await paintCvResult();
      toast('CV recibido', 'Generamos el análisis de perfil (demo).', 'success');
    } else {
      toast('Documento listo', `${meta.label} cargado correctamente.`, 'success');
    }
  } catch (err) {
    toast('No se pudo subir', friendlyError(err), 'error');
  }
}

async function paintCvResult() {
  const box = document.getElementById('cv-result');
  const analysis = await getCvAnalysis(state.s.user.id).catch(() => null);
  if (!analysis) return;
  box.classList.remove('hidden');
  box.innerHTML = `
    <div class="flex items-center justify-between gap-3 mb-3">
      <p class="font-extrabold text-sm flex items-center gap-2">${icon('psychology')} Análisis de perfil</p>
      ${demoTag('Demo')}
    </div>
    <div class="grid sm:grid-cols-2 gap-3 text-sm mb-3">
      <div class="rounded-lg p-3" style="background:var(--c-surface);">
        <p class="text-[11px] font-bold uppercase" style="color:var(--c-on-surface-var)">Especialidades detectadas</p>
        <p class="font-bold">${(analysis.detected_specialties || []).map(esc).join(', ') || '—'}</p>
      </div>
      <div class="rounded-lg p-3" style="background:var(--c-surface);">
        <p class="text-[11px] font-bold uppercase" style="color:var(--c-on-surface-var)">Experiencia estimada</p>
        <p class="font-bold">${analysis.years_experience_estimated} años</p>
      </div>
    </div>
    <p class="text-xs leading-5" style="color:var(--c-on-surface-var)">${esc(analysis.summary || '')}</p>
    <p class="text-[11px] mt-2 flex items-center gap-1.5" style="color:var(--c-on-surface-var)">
      ${icon('info', 'ms-sm')} Confianza del modelo (demo): ${Math.round((analysis.confidence_demo || 0) * 100)}% — requiere revisión humana.
    </p>`;
}

function bindNav() {
  document.getElementById('btn-next').addEventListener('click', next);
  document.getElementById('btn-back').addEventListener('click', back);
}

function stepValid(step) {
  if (step === 1) {
    const need = ['cv', 'police_record', 'police_solvency'];
    const missing = need.filter((k) => !state.docs[k]);
    if (missing.length) {
      toast('Faltan documentos', `Sube: ${missing.map((m) => DOC_META[m].label).join(', ')}.`, 'warning', 4500);
      return false;
    }
    return true;
  }
  if (step === 2) {
    const missing = ['dui_front', 'dui_back'].filter((k) => !state.docs[k]);
    if (missing.length) {
      toast('Falta el DUI', 'Sube ambas caras de tu documento.', 'warning');
      return false;
    }
    return true;
  }
  if (step === 3) {
    const bank = document.getElementById('bank-name');
    const acc = document.getElementById('account-num');
    const okBank = !!bank.value;
    const okAcc = acc.value.replace(/\D/g, '').length >= 4;
    bank.closest('.field').classList.toggle('invalid', !okBank);
    acc.closest('.field').classList.toggle('invalid', !okAcc);
    return okBank && okAcc;
  }
  return true;
}

async function next() {
  if (!stepValid(state.step)) return;
  if (state.step === 3) {
    const btn = document.getElementById('btn-next');
    btnBusy(btn, true, 'Guardando…');
    try {
      const acc = document.getElementById('account-num').value.replace(/\D/g, '');
      await savePayoutAccount(state.s.user.id, document.getElementById('bank-name').value, acc.slice(-4));
      if (document.getElementById('activation-check').checked) {
        toast('Activación registrada', 'Cargo simulado de $15.00 (demo). Ningún dinero real fue cobrado.', 'success', 4200);
      } else {
        toast('Puedes activar después', 'La activación prioriza tu perfil en búsquedas.', 'info');
      }
    } catch (err) {
      btnBusy(btn, false);
      toast('No pudimos guardar tus datos', friendlyError(err), 'error');
      return;
    }
    btnBusy(btn, false);
    goTo(4);
    renderStatus(true);
    return;
  }
  goTo(state.step + 1);
}

function back() { goTo(state.step - 1); }

function goTo(step) {
  state.step = step;
  document.querySelectorAll('[data-pane]').forEach((p) => { p.hidden = Number(p.dataset.pane) !== step; });
  document.querySelectorAll('.wstep').forEach((w) => {
    const n = Number(w.dataset.step);
    w.classList.toggle('active', n === step);
    w.classList.toggle('done', n < step);
    w.querySelector('.n').innerHTML = n < step
      ? '<span class="material-symbols-rounded ms-sm ms-fill">check</span>'
      : String(n);
  });
  document.querySelectorAll('.tl-line').forEach((l, i) => l.classList.toggle('done', step >= i + 2));
  document.getElementById('btn-back').hidden = step === 1 || step === 4;
  document.getElementById('btn-next').hidden = step === 4;
  if (step === 4) renderStatus();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

/* ---------- paso 4: estado ---------- */
async function renderStatus(justSubmitted = false) {
  const box = document.getElementById('status-box');
  const st = state.tp?.verification_status;

  if (justSubmitted && st === 'pending_documents') {
    try {
      state.tp = await submitForReview(state.s.user.id);
    } catch (err) {
      toast('No se pudo enviar', friendlyError(err), 'error');
    }
  }

  const status = state.tp?.verification_status;
  if (status === 'approved') {
    box.innerHTML = `
      <div class="w-20 h-20 rounded-full grid place-items-center mx-auto mb-3" style="background:var(--c-sage-soft)">
        <span class="material-symbols-rounded ms-xl ms-fill" style="color:var(--c-sage)">verified</span>
      </div>
      <h2 class="text-xl font-extrabold">¡Verificación aprobada!</h2>
      <p class="text-sm" style="color:var(--c-on-surface-var)">Ya puedes recibir solicitudes y crecer tu clientela en Homely.</p>
      <a href="inicio.html" class="btn btn-primary">Ir a mi panel</a>`;
    return;
  }

  if (status === 'rejected') {
    document.getElementById('rejected-box').classList.remove('hidden');
    document.getElementById('rejected-reason').textContent = state.tp?.rejection_reason || '';
    box.innerHTML = `
      <span class="material-symbols-rounded ms-xl mb-2" style="color:var(--c-error)" aria-hidden="true">error</span>
      <h2 class="text-xl font-extrabold">Verificación rechazada</h2>
      <p class="text-sm" style="color:var(--c-on-surface-var)">Corrige los documentos señalados arriba y vuelve a enviarlos.</p>
      <button class="btn btn-primary" id="go-fix">Corregir documentos</button>`;
    document.getElementById('go-fix').addEventListener('click', () => goTo(1));
    return;
  }

  // under_review / pending_documents
  box.innerHTML = `
    <div class="relative w-20 h-20 mx-auto mb-3">
      <div class="absolute inset-0 rounded-full" style="background:var(--c-petrol-soft);animation:pulse-dot 1.8s ease infinite;"></div>
      <div class="absolute inset-0 grid place-items-center"><span class="material-symbols-rounded ms-xl ms-fill" style="color:var(--c-petrol)">pending</span></div>
    </div>
    <h2 class="text-xl font-extrabold">En revisión</h2>
    <p class="text-sm max-w-sm mx-auto" style="color:var(--c-on-surface-var)">
      Nuestro equipo revisa tu expediente en un máximo de <b>24 horas</b>. Te avisaremos aquí mismo.
      Mientras tanto, puedes cerrar sesión sin problema: tu progreso quedó guardado.
    </p>
    <div class="rounded-xl p-4 text-left text-xs leading-5" style="background:var(--c-surface-low);color:var(--c-on-surface-var)">
      <p class="font-extrabold mb-1.5 flex items-center gap-1.5">${icon('science', 'ms-sm')} Modo demo — aprobar manualmente:</p>
      <p class="mb-2">Ejecuta este SQL en Supabase → SQL Editor (o inicia sesión con la cuenta admin):</p>
      <code class="block p-2.5 rounded-lg overflow-x-auto text-[11px]" style="background:var(--c-surface);font-family:monospace;">
        update technician_profiles<br>&nbsp;&nbsp;set verification_status = 'approved', verified_at = now()<br>&nbsp;where user_id = (select id from auth.users where email = '${state.s.user.email}');
      </code>
      <button class="btn btn-tertiary btn-sm mt-2.5" id="copy-sql">${icon('content_copy')} Copiar SQL</button>
    </div>
    <a href="inicio.html" class="btn btn-ghost btn-sm">Volver después</a>`;
  document.getElementById('copy-sql')?.addEventListener('click', (e) => {
    const sql = `update technician_profiles set verification_status = 'approved', verified_at = now() where user_id = (select id from auth.users where email = '${state.s.user.email}');`;
    navigator.clipboard.writeText(sql).then(() => toast('SQL copiado', 'Pégalo en el SQL Editor de Supabase.', 'success', 2600));
    void e;
  });
}

initTheme();
bindThemeToggles();
if (guardConfig()) boot();
