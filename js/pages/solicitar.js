/* Cliente · Wizard de solicitud (3 pasos, draft persistido en Supabase) */
import { guardConfig } from '../supabase-client.js';
import { initTheme, bindThemeToggles } from '../theme.js';
import { requireRole } from '../auth.js';
import { renderChrome } from '../layout.js';
import { DemoMap } from '../demo-map.js';
import {
  listCategories, getLatestDraft, createDraft, updateDraft,
  publishRequest, attachRequestPhotos, createPaymentDemo, getDefaultCard, saveDemoCard,
} from '../api.js';
import { money, icon, esc, toast, friendlyError, btnBusy } from '../ui.js';
import { APP } from '../config.js';

const SERVICE_FEE = 250; // tarifa de plataforma del PMV (consistente con el seed)

const state = {
  step: 1,
  cats: [],
  catId: null,
  draftId: null,
  photos: [],       // File[]
  photoPreviews: [],// dataURL[]
  s: null,
  map: null,
};

async function boot() {
  const s = await requireRole('cliente');
  if (!s) return;
  state.s = s;
  renderChrome({ role: 'cliente', profile: s.profile });

  await loadCategories();

  // continuar borrador o precargar por ?cat=slug
  const params = new URLSearchParams(location.search);
  const draft = await getLatestDraft(s.user.id);
  if (draft && (params.get('continuar') || !params.get('cat'))) {
    state.draftId = draft.id;
    state.catId = draft.category_id;
    document.getElementById('w-title').value = draft.title || '';
    document.getElementById('w-desc').value = draft.description || '';
    document.getElementById('w-urgency').value = draft.urgency || 'normal';
    document.getElementById('w-schedule').value = draft.preferred_schedule || 'Lo antes posible';
    document.getElementById('w-address').value = draft.address_text || '';
    document.getElementById('w-ref').value = draft.address_reference || '';
    if (draft.category_id) renderCatSelection();
    toast('Borrador recuperado', 'Continuamos donde lo dejaste.', 'info', 2600);
  } else if (params.get('cat')) {
    const cat = state.cats.find((c) => c.slug === params.get('cat'));
    if (cat) { state.catId = cat.id; renderCatSelection(); }
  }

  bindUI();
  renderMap();
  updateSummary();
}

async function loadCategories() {
  const grid = document.getElementById('cat-grid');
  state.cats = await listCategories();
  grid.innerHTML = state.cats.map((c) => `
    <button type="button" class="cat-opt card p-3.5 text-center card-hover ${state.catId === c.id ? '!border-[1.5px]' : ''}"
            data-id="${c.id}" role="radio" aria-checked="false" aria-label="${esc(c.name)}, desde ${money(c.base_price_cents)}">
      <span class="w-9 h-9 rounded-lg grid place-items-center mx-auto mb-2" style="background:var(--c-action-soft);color:var(--c-on-action-soft)">
        <span class="material-symbols-rounded ms-fill">${esc(c.icon || 'home_repair_service')}</span>
      </span>
      <p class="text-xs font-bold leading-4">${esc(c.name)}</p>
      <p class="text-[11px] mt-1 font-semibold" style="color:var(--c-brand)">${money(c.base_price_cents)}</p>
    </button>`).join('');
  grid.querySelectorAll('.cat-opt').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.catId = btn.dataset.id;
      renderCatSelection();
      updateSummary();
    });
  });
  if (state.catId) renderCatSelection();
}

function renderCatSelection() {
  document.querySelectorAll('.cat-opt').forEach((b) => {
    const sel = b.dataset.id === state.catId;
    b.setAttribute('aria-checked', sel);
    b.style.borderColor = sel ? 'var(--c-action)' : '';
    b.style.borderWidth = sel ? '2px' : '';
    b.style.background = sel ? 'var(--c-action-soft)' : 'var(--c-surface)';
  });
}

function bindUI() {
  document.getElementById('btn-next').addEventListener('click', next);
  document.getElementById('btn-back').addEventListener('click', back);
  document.getElementById('wizard-form').addEventListener('submit', publish);

  const drop = document.getElementById('photo-drop');
  const input = document.getElementById('w-photos');
  drop.addEventListener('click', () => input.click());
  drop.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); input.click(); } });
  drop.addEventListener('dragover', (e) => { e.preventDefault(); drop.classList.add('dragover'); });
  drop.addEventListener('dragleave', () => drop.classList.remove('dragover'));
  drop.addEventListener('drop', (e) => { e.preventDefault(); drop.classList.remove('dragover'); addPhotos(e.dataTransfer.files); });
  input.addEventListener('change', () => addPhotos(input.files));
}

function addPhotos(fileList) {
  const files = Array.from(fileList).filter((f) => /^image\/(jpeg|png|webp)$/.test(f.type) && f.size <= 5 * 1024 * 1024);
  const room = 3 - state.photos.length;
  if (files.length > room) toast('Límite de fotos', `Solo puedes agregar ${room} más.`, 'warning');
  files.slice(0, room).forEach((f) => {
    state.photos.push(f);
    const reader = new FileReader();
    reader.onload = (e) => { state.photoPreviews.push(e.target.result); renderPreviews(); };
    reader.readAsDataURL(f);
  });
  if (files.length && files[0].size > 5 * 1024 * 1024) toast('Archivo muy grande', 'Las fotos deben pesar menos de 5 MB.', 'warning');
}

function renderPreviews() {
  const box = document.getElementById('photo-previews');
  box.innerHTML = state.photoPreviews.map((src, i) => `
    <div class="relative rounded-xl overflow-hidden border" style="border-color:var(--c-outline-var);aspect-ratio:1;">
      <img src="${src}" alt="Foto adjunta ${i + 1}" class="img-cover">
      <button type="button" data-rm="${i}" class="absolute top-1.5 right-1.5 w-7 h-7 rounded-full grid place-items-center" style="background:rgba(0,0,0,.55);color:#fff;" aria-label="Quitar foto ${i + 1}">
        <span class="material-symbols-rounded ms-sm">close</span>
      </button>
    </div>`).join('');
  box.querySelectorAll('[data-rm]').forEach((b) => {
    b.addEventListener('click', () => {
      const i = Number(b.dataset.rm);
      state.photos.splice(i, 1);
      state.photoPreviews.splice(i, 1);
      renderPreviews();
    });
  });
}

function renderMap() {
  state.map = new DemoMap(document.getElementById('mini-map'), {
    origin: { lat: 13.7108, lng: -89.2331 },
    destination: { lat: APP.defaultLat, lng: APP.defaultLng },
    etaMinutes: 12,
  });
  state.map.setProgress(0.45);
}

function validateStep(step) {
  if (step === 1) {
    const okCat = !!state.catId;
    const title = document.getElementById('w-title');
    const okTitle = title.value.trim().length >= 5;
    title.closest('.field').classList.toggle('invalid', !okTitle);
    if (!okCat) toast('Elige un oficio', 'Selecciona la categoría que necesitas para continuar.', 'warning');
    return okCat && okTitle;
  }
  if (step === 2) {
    const addr = document.getElementById('w-address');
    const ok = addr.value.trim().length >= 8;
    addr.closest('.field').classList.toggle('invalid', !ok);
    return ok;
  }
  return true;
}

async function persistDraft() {
  const payload = {
    category_id: state.catId,
    title: document.getElementById('w-title').value.trim(),
    description: document.getElementById('w-desc').value.trim() || null,
    urgency: document.getElementById('w-urgency').value,
    preferred_schedule: document.getElementById('w-schedule').value,
    subtotal_cents: currentCat()?.base_price_cents || 0,
    service_fee_cents: SERVICE_FEE,
    total_cents: (currentCat()?.base_price_cents || 0) + SERVICE_FEE,
  };
  if (state.draftId) {
    await updateDraft(state.draftId, payload);
  } else {
    const d = await createDraft(state.s.user.id, payload);
    state.draftId = d.id;
  }
}

function currentCat() { return state.cats.find((c) => c.id === state.catId); }

async function next() {
  if (!validateStep(state.step)) return;
  const btn = document.getElementById('btn-next');
  if (state.step === 1) {
    btnBusy(btn, true, 'Guardando…');
    try { await persistDraft(); } catch (err) {
      btnBusy(btn, false);
      toast('No pudimos guardar', friendlyError(err), 'error');
      return;
    }
    btnBusy(btn, false);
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
    if (n < step) w.querySelector('.n').innerHTML = '<span class="material-symbols-rounded ms-sm ms-fill">check</span>';
    else w.querySelector('.n').textContent = n;
  });
  document.querySelectorAll('.tl-line').forEach((l, i) => l.classList.toggle('done', step >= i + 2));
  document.getElementById('btn-back').hidden = step === 1;
  document.getElementById('btn-next').hidden = step === 3;
  document.getElementById('btn-publish').hidden = step !== 3;
  if (step === 3) updateSummary();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function updateSummary() {
  const cat = currentCat();
  const box = document.getElementById('summary');
  if (!cat) { box.innerHTML = '<dd class="text-sm">Selecciona una categoría en el paso 1.</dd>'; return; }
  const urgency = { asap: 'Lo antes posible', high: 'Urgente', normal: 'Normal', flexible: 'Flexible' };
  box.innerHTML = `
    <div class="flex justify-between gap-4"><dt style="color:var(--c-on-surface-var)">Servicio</dt><dd class="font-bold text-right">${esc(cat.name)}</dd></div>
    <div class="flex justify-between gap-4"><dt style="color:var(--c-on-surface-var)">Título</dt><dd class="font-bold text-right">${esc(document.getElementById('w-title').value || '—')}</dd></div>
    <div class="flex justify-between gap-4"><dt style="color:var(--c-on-surface-var)">Urgencia</dt><dd class="font-bold text-right">${urgency[document.getElementById('w-urgency').value] || 'Normal'}</dd></div>
    <div class="flex justify-between gap-4"><dt style="color:var(--c-on-surface-var)">Dirección</dt><dd class="font-bold text-right max-w-56 truncate">${esc(document.getElementById('w-address').value || '—')}</dd></div>
    <div class="flex justify-between gap-4 pt-2.5 border-t" style="border-color:var(--c-outline-var)"><dt style="color:var(--c-on-surface-var)">Subtotal</dt><dd>${money(cat.base_price_cents)}</dd></div>
    <div class="flex justify-between gap-4"><dt style="color:var(--c-on-surface-var)">Tarifa de servicio</dt><dd>${money(SERVICE_FEE)}</dd></div>
    <div class="flex justify-between gap-4 pt-2.5 border-t" style="border-color:var(--c-outline-var)">
      <dt class="font-extrabold">Total</dt><dd class="font-extrabold" style="color:var(--c-brand)">${money(cat.base_price_cents + SERVICE_FEE)}</dd>
    </div>`;
}

async function publish(e) {
  e.preventDefault();
  const btn = document.getElementById('btn-publish');
  btnBusy(btn, true, 'Publicando…');
  try {
    // 1) guardar dirección en el draft
    await persistDraft();
    await updateDraft(state.draftId, {
      address_text: document.getElementById('w-address').value.trim(),
      address_reference: document.getElementById('w-ref').value.trim() || null,
      lat: APP.defaultLat,
      lng: APP.defaultLng,
    });

    // 2) publicar (draft → open, validado por la BD)
    const published = await publishRequest(state.draftId);

    // 3) fotos a Storage privado + metadatos
    if (state.photos.length) {
      try { await attachRequestPhotos(published.id, state.photos); }
      catch { toast('Fotos', 'No pudimos subir las fotos, la solicitud sigue publicada.', 'warning'); }
    }

    // 4) pago demo
    const method = document.querySelector('input[name="pay"]:checked').value;
    await createPaymentDemo(published, method);
    if (method === 'card_demo') await saveDemoCard(state.s.user.id).catch(() => {});

    toast('¡Solicitud publicada!', 'Los técnicos verificados de tu zona ya pueden verla.', 'success');
    setTimeout(() => { location.replace(`seguimiento.html?id=${published.id}`); }, 800);
  } catch (err) {
    btnBusy(btn, false);
    toast('No pudimos publicar', friendlyError(err), 'error', 5000);
  }
}

initTheme();
bindThemeToggles();
if (guardConfig()) boot();
