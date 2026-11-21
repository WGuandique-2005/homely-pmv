/* Mensajería Homely — compartida por cliente y técnico, Realtime */
import { guardConfig } from '../supabase-client.js';
import { initTheme, bindThemeToggles } from '../theme.js';
import { requireRole } from '../auth.js';
import { renderChrome } from '../layout.js';
import {
  listConversations, listMessages, sendMessage, markConversationRead,
  uploadChatImage, signedUrl, onMessageInsert,
} from '../api.js';
import {
  icon, esc, avatar, toast, friendlyError, btnBusy, timeAgo, fmtDateTime, emptyState, errorState,
} from '../ui.js';

let session = null;
let role = 'cliente';
let convs = [];
let current = null; // { id, other, request }
let messages = [];
let unsub = null;

async function boot() {
  // La página vive en /cliente/ o /tecnico/; la guarda sale de la carpeta.
  role = location.pathname.includes('/tecnico/') ? 'tecnico' : 'cliente';
  session = await requireRole(role);
  if (!session) return;
  renderChrome({ role, profile: session.profile });

  const box = document.getElementById('conv-list');
  box.innerHTML = Array(4).fill('<div class="skeleton h-16 mx-1"></div>').join('');
  try {
    convs = await listConversations(session.user.id);
  } catch {
    box.innerHTML = errorState();
    return;
  }
  renderList();

  const cParam = new URLSearchParams(location.search).get('c');
  if (cParam) openConversation(cParam);

  bindComposer();
}

/* ---------- lista ---------- */
function renderList() {
  const box = document.getElementById('conv-list');
  if (!convs.length) {
    box.innerHTML = emptyState({
      icon: 'forum',
      title: 'Sin conversaciones',
      desc: role === 'cliente'
        ? 'Cuando un técnico acepte tu solicitud, el chat aparecerá aquí.'
        : 'Cuando aceptes un trabajo, podrás chatear con el cliente aquí.',
    });
    return;
  }
  box.innerHTML = convs.map((c) => {
    const unread = c.last_message && c.last_read_at && new Date(c.last_message.created_at) > new Date(c.last_read_at)
      && c.last_message.sender_id !== session.user.id;
    const preview = c.last_message
      ? (c.last_message.message_type === 'image' ? '📷 Foto' : c.last_message.message_type === 'location' ? '📍 Ubicación' : c.last_message.body)
      : 'Solicitud aceptada — escribe el primer mensaje';
    return `
    <button class="w-full text-left p-3 rounded-xl flex items-center gap-3 transition-colors conv-row ${current?.id === c.id ? 'active' : ''}"
            data-id="${c.id}" style="${current?.id === c.id ? 'background:var(--c-action-soft)' : ''}">
      ${avatar(c.other?.full_name || 'Usuario', c.other?.avatar_url, 44)}
      <span class="min-w-0 flex-1">
        <span class="flex items-center justify-between gap-2">
          <b class="text-sm truncate">${esc(c.other?.full_name || 'Usuario')}</b>
          <span class="text-[10px] flex-none" style="color:var(--c-on-surface-var)">${c.last_message ? timeAgo(c.last_message.created_at) : ''}</span>
        </span>
        <span class="block text-xs truncate mt-0.5 ${unread ? 'font-extrabold' : ''}" style="color:var(--c-on-surface-var)">${esc(preview)}</span>
        ${c.request ? `<span class="inline-flex items-center gap-1 text-[10px] font-bold mt-1" style="color:var(--c-brand)">
          <span class="material-symbols-rounded" style="font-size:12px">${esc(c.request.category?.icon || 'task')}</span>
          ${esc(c.request.title)}</span>` : ''}
      </span>
      ${unread ? '<span class="w-2.5 h-2.5 rounded-full flex-none" style="background:var(--c-action)"></span>' : ''}
    </button>`;
  }).join('');

  box.querySelectorAll('.conv-row').forEach((b) => {
    b.addEventListener('click', () => openConversation(b.dataset.id));
    b.addEventListener('mouseenter', () => { if (!b.classList.contains('active')) b.style.background = 'var(--c-surface-low)'; });
    b.addEventListener('mouseleave', () => { if (!b.classList.contains('active')) b.style.background = ''; });
  });
}

/* ---------- hilo ---------- */
async function openConversation(id) {
  const conv = convs.find((c) => c.id === id);
  if (!conv) { toast('Conversación no disponible', '', 'warning'); return; }
  current = conv;

  document.getElementById('empty-thread')?.classList.add('hidden');
  const pane = document.getElementById('thread-pane');
  pane.classList.remove('hidden');
  pane.classList.add('flex');

  document.getElementById('thread-head').innerHTML = `
    <button class="btn btn-ghost btn-icon !min-h-9 !min-w-9 !p-2 lg:hidden" id="back-list" aria-label="Volver a la lista">
      <span class="material-symbols-rounded">arrow_back</span>
    </button>
    ${avatar(conv.other?.full_name || 'Usuario', conv.other?.avatar_url, 40)}
    <div class="min-w-0 flex-1">
      <p class="font-bold text-sm truncate">${esc(conv.other?.full_name || 'Usuario')}</p>
      ${conv.request ? `<p class="text-xs truncate" style="color:var(--c-on-surface-var)">${esc(conv.request.category?.name || '')} · ${esc(conv.request.title)}</p>` : ''}
    </div>
    ${role === 'cliente' && conv.request ? `
      <a href="seguimiento.html?id=${conv.request.id}" class="btn btn-tertiary btn-sm hidden sm:inline-flex">${icon('visibility')} Ver solicitud</a>
    ` : role === 'tecnico' && conv.request ? `
      <a href="servicio-en-curso.html?id=${conv.request.id}" class="btn btn-tertiary btn-sm hidden sm:inline-flex">${icon('construction')} Ver trabajo</a>
    ` : ''}
  `;
  document.getElementById('back-list')?.addEventListener('click', closeThreadMobile);

  const body = document.getElementById('thread-body');
  body.innerHTML = '<div class="skeleton h-10 w-2/3"></div><div class="skeleton h-10 w-1/2 ml-auto"></div>';
  try {
    messages = await listMessages(id);
  } catch {
    body.innerHTML = errorState('No pudimos cargar los mensajes.');
    return;
  }
  renderMessages(true);
  markConversationRead(id, session.user.id).catch(() => {});
  renderList();

  unsub?.();
  unsub = onMessageInsert(id, (msg) => {
    if (!messages.some((m) => m.id === msg.id)) {
      messages.push(msg);
      renderMessages();
      if (msg.sender_id !== session.user.id) markConversationRead(id, session.user.id).catch(() => {});
    }
  });
}

function closeThreadMobile() {
  current = null;
  document.getElementById('thread-pane').classList.add('hidden');
  document.getElementById('thread-pane').classList.remove('flex');
  document.getElementById('list-pane').classList.remove('hidden');
  document.getElementById('empty-thread')?.classList.add('hidden');
  renderList();
}

function renderMessages(scroll = false) {
  const body = document.getElementById('thread-body');
  if (!messages.length) {
    body.innerHTML = `<div class="text-center text-xs py-8" style="color:var(--c-on-surface-var)">
      Sin mensajes aún. Rompe el hielo con un saludo 👋</div>`;
    return;
  }
  body.innerHTML = messages.map((m) => {
    const mine = m.sender_id === session.user.id;
    let content = esc(m.body);
    if (m.message_type === 'location') {
      content = `${icon('near_me', 'ms-sm')} <i>Ubicación compartida (demo): San Salvador</i>`;
    }
    return `
    <div class="flex ${mine ? 'justify-end' : 'justify-start'}" data-mid="${m.id}">
      ${m.attachment_path ? `
        <div class="bubble ${mine ? 'bubble-me' : 'bubble-them'} !p-1.5">
          <img data-att="${esc(m.attachment_path)}" alt="Imagen adjunta" class="rounded-lg cursor-pointer" style="max-width:220px;max-height:220px;object-fit:cover;" loading="lazy">
        </div>` : `
        <div class="bubble ${mine ? 'bubble-me' : 'bubble-them'}">${content}</div>`}
    </div>`;
  }).join('');

  // adjuntos: URL firmada temporal
  body.querySelectorAll('[data-att]').forEach(async (img) => {
    try {
      img.src = await signedUrl('chat-attachments', img.dataset.att, 900);
      img.addEventListener('click', () => window.open(img.src, '_blank', 'noopener'));
    } catch { img.replaceWith(Object.assign(document.createElement('p'), { textContent: 'No se pudo cargar la imagen', className: 'text-xs' })); }
  });

  if (scroll || true) body.scrollTop = body.scrollHeight;
}

/* ---------- composer ---------- */
function bindComposer() {
  const input = document.getElementById('msg-input');
  const send = () => submitMessage();
  document.getElementById('send-btn').addEventListener('click', send);
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); }
  });
  input.addEventListener('input', () => {
    input.style.height = 'auto';
    input.style.height = Math.min(120, input.scrollHeight) + 'px';
  });

  document.getElementById('attach-btn').addEventListener('click', () => document.getElementById('attach-input').click());
  document.getElementById('attach-input').addEventListener('change', async (e) => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    if (!/^image\/(jpeg|png|webp)$/.test(file.type) || file.size > 5 * 1024 * 1024) {
      toast('Archivo no válido', 'Imagen JPG/PNG hasta 5 MB.', 'warning');
      return;
    }
    if (!current) return;
    try {
      const path = await uploadChatImage(current.id, file);
      await sendMessage(current.id, session.user.id, '', 'image', path);
    } catch (err) {
      toast('No se envió la imagen', friendlyError(err), 'error');
    }
  });

  document.getElementById('geo-btn').addEventListener('click', async () => {
    if (!current) return;
    try {
      await sendMessage(current.id, session.user.id, 'Ubicación compartida (demo): San Salvador, 13.7083, -89.2351', 'location');
    } catch (err) {
      toast('No se envió la ubicación', friendlyError(err), 'error');
    }
  });
}

async function submitMessage() {
  const input = document.getElementById('msg-input');
  const text = input.value.trim();
  if (!text || !current) return;
  input.value = '';
  input.style.height = 'auto';
  const btn = document.getElementById('send-btn');
  btnBusy(btn, true, '');
  try {
    await sendMessage(current.id, session.user.id, text, 'text');
    // Realtime lo agregará; fallback por si el canal tarda:
    setTimeout(() => {
      if (!messages.some((m) => m.body === text && m.sender_id === session.user.id)) {
        listMessages(current.id).then((ms) => { messages = ms; renderMessages(); }).catch(() => {});
      }
    }, 1200);
  } catch (err) {
    input.value = text;
    toast('No se envió el mensaje', friendlyError(err), 'error');
  } finally {
    btnBusy(btn, false);
  }
}

window.addEventListener('beforeunload', () => unsub?.());

initTheme();
bindThemeToggles();
if (guardConfig()) boot();
