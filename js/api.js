/* ============================================================
   HOMELY · api.js — Capa de acceso a datos (Supabase)
   Toda consulta/mutación del PMV vive aquí (SRP + DIP).
   Las páginas nunca llaman al SDK directamente.
   ============================================================ */
import { sb } from './supabase-client.js';

const T = {
  profiles: 'profiles',
  tp: 'technician_profiles',
  categories: 'service_categories',
  specialties: 'technician_specialties',
  requests: 'service_requests',
  attachments: 'request_attachments',
  documents: 'technician_documents',
  cv: 'cv_demo_analysis',
  conversations: 'conversations',
  participants: 'conversation_participants',
  messages: 'messages',
  payMethods: 'payment_methods_demo',
  payments: 'payments',
  payoutAccounts: 'payout_accounts',
  wallet: 'wallet_transactions',
  location: 'technician_location_demo',
  reviews: 'reviews',
};

/** Select base de solicitud con relaciones seguras (RLS filtra lo demás). */
const REQUEST_SELECT = `
  *,
  category:service_categories(id, name, slug, icon),
  client:profiles!service_requests_client_id_fkey(id, full_name, phone, avatar_url),
  technician:profiles!service_requests_technician_id_fkey(id, full_name, phone, avatar_url)
`;

/* ============================================================
   AUTH
   ============================================================ */
export async function signIn(email, password) {
  const { data, error } = await sb().auth.signInWithPassword({ email: email.trim(), password });
  if (error) throw error;
  return data;
}

export async function signUp({ email, password, fullName, phone, role, termsVersion }) {
  const { data, error } = await sb().auth.signUp({
    email: email.trim(),
    password,
    options: {
      data: {
        full_name: fullName.trim(),
        phone: phone || null,
        role, // el trigger solo acepta 'cliente' | 'tecnico'
        terms_accepted: 'true',
        terms_version: termsVersion,
      },
    },
  });
  if (error) throw error;
  return data;
}

/* ============================================================
   CATÁLOGOS
   ============================================================ */
export async function listCategories() {
  const { data, error } = await sb()
    .from(T.categories)
    .select('*')
    .eq('is_active', true)
    .order('sort_order');
  if (error) throw error;
  return data;
}

/* ============================================================
   CLIENTE · Solicitudes
   ============================================================ */
export async function listClientRequests(clientId) {
  const { data, error } = await sb()
    .from(T.requests)
    .select(`${REQUEST_SELECT}, payment:payments(status, method), review:reviews(id, rating), conversation:conversations(id)`)
    .eq('client_id', clientId)
    .neq('status', 'draft')
    .order('created_at', { ascending: false })
    .limit(60);
  if (error) throw error;
  return data;
}

export async function getLatestDraft(clientId) {
  const { data } = await sb()
    .from(T.requests)
    .select('*')
    .eq('client_id', clientId)
    .eq('status', 'draft')
    .order('created_at', { ascending: false })
    .limit(1);
  return data?.[0] || null;
}

export async function createDraft(clientId, payload) {
  const { data, error } = await sb()
    .from(T.requests)
    .insert({ client_id: clientId, status: 'draft', ...payload })
    .select()
    .single();
  if (error) throw error;
  return data;
}

export async function updateDraft(id, payload) {
  const { data, error } = await sb().from(T.requests).update(payload).eq('id', id).select().single();
  if (error) throw error;
  return data;
}

export async function publishRequest(id) {
  const { data, error } = await sb()
    .from(T.requests)
    .update({ status: 'open' })
    .eq('id', id)
    .select()
    .single();
  if (error) throw error;
  return data;
}

export async function cancelRequest(id, reason) {
  const { error } = await sb()
    .from(T.requests)
    .update({ status: 'cancelled', cancel_reason: reason || null })
    .eq('id', id);
  if (error) throw error;
}

export async function getRequestDetail(id) {
  const { data, error } = await sb()
    .from(T.requests)
    .select(`${REQUEST_SELECT}, payment:payments(*), review:reviews(*), conversation:conversations(id)`)
    .eq('id', id)
    .single();
  if (error) throw error;
  return data;
}

/** Adjunta fotos de la solicitud al Storage y registra metadatos. */
export async function attachRequestPhotos(requestId, files) {
  const rows = [];
  for (let i = 0; i < files.length; i++) {
    const f = files[i];
    const ext = (f.name.split('.').pop() || 'jpg').toLowerCase();
    const path = `req/${requestId}/${crypto.randomUUID()}.${ext}`;
    const { error: upErr } = await sb()
      .storage
      .from('service-request-attachments')
      .upload(path, f, { contentType: f.type, upsert: false });
    if (upErr) throw upErr;
    rows.push({ request_id: requestId, storage_path: path, mime_type: f.type, file_size: f.size, sort_order: i });
  }
  if (rows.length) {
    const { error } = await sb().from(T.attachments).insert(rows);
    if (error) throw error;
  }
  return rows;
}

export async function listRequestPhotos(requestId) {
  const { data } = await sb().from(T.attachments).select('*').eq('request_id', requestId).order('sort_order');
  return data || [];
}

export async function signedUrl(bucket, path, seconds = 300) {
  const { data, error } = await sb().storage.from(bucket).createSignedUrl(path, seconds);
  if (error) throw error;
  return data.signedUrl;
}

/* ============================================================
   CLIENTE · Pagos demo
   ============================================================ */
export async function createPaymentDemo(request, method) {
  const payload = {
    request_id: request.id,
    method,
    subtotal_cents: request.subtotal_cents,
    service_fee_cents: request.service_fee_cents,
    total_cents: request.total_cents,
    status: method === 'card_demo' ? 'authorized_demo' : 'pending',
  };
  if (method === 'card_demo') { payload.card_brand = 'Visa'; payload.card_last4 = '4242'; }
  const { data, error } = await sb().from(T.payments).insert(payload).select().single();
  if (error) throw error;
  return data;
}

export async function getDefaultCard(ownerId) {
  const { data } = await sb()
    .from(T.payMethods)
    .select('*')
    .eq('owner_id', ownerId)
    .eq('method_type', 'card_demo')
    .order('is_default', { ascending: false })
    .limit(1);
  return data?.[0] || null;
}

export async function saveDemoCard(ownerId) {
  const { error } = await sb().from(T.payMethods).upsert(
    { owner_id: ownerId, method_type: 'card_demo', brand: 'Visa', last4: '4242', is_default: true },
    { onConflict: 'owner_id,method_type' }
  );
  if (error) throw error;
}

/* ============================================================
   CLIENTE · Reseñas
   ============================================================ */
export async function submitReview({ requestId, clientId, technicianId, rating, comment }) {
  const { data, error } = await sb()
    .from(T.reviews)
    .insert({ request_id: requestId, client_id: clientId, technician_id: technicianId, rating, comment: comment || null })
    .select()
    .single();
  if (error) throw error;
  return data;
}

/* ============================================================
   TÉCNICO · Perfil y dashboard
   ============================================================ */
export async function getTechnicianProfile(userId) {
  const { data, error } = await sb().from(T.tp).select('*').eq('user_id', userId).single();
  if (error && error.code !== 'PGRST116') throw error;
  return data || null;
}

export async function updateTechnicianProfile(userId, patch) {
  const { data, error } = await sb().from(T.tp).update(patch).eq('user_id', userId).select().single();
  if (error) throw error;
  return data;
}

export async function setAvailability(userId, available) {
  return updateTechnicianProfile(userId, { is_available: available });
}

export async function getMySpecialties(userId) {
  const { data, error } = await sb()
    .from(T.specialties)
    .select('category_id, category:service_categories(*)')
    .eq('technician_id', userId);
  if (error) throw error;
  return data;
}

export async function setSpecialties(userId, categoryIds) {
  const { data: current, error: cErr } = await sb().from(T.specialties).select('category_id').eq('technician_id', userId);
  if (cErr) throw cErr;
  const currentIds = (current || []).map((r) => r.category_id);
  const toAdd = categoryIds.filter((id) => !currentIds.includes(id));
  const toRemove = currentIds.filter((id) => !categoryIds.includes(id));
  if (toAdd.length) {
    const { error } = await sb().from(T.specialties).insert(toAdd.map((cid) => ({ technician_id: userId, category_id: cid })));
    if (error) throw error;
  }
  if (toRemove.length) {
    const { error } = await sb().from(T.specialties).delete().eq('technician_id', userId).in('category_id', toRemove);
    if (error) throw error;
  }
}

/** Solicitudes open compatibles con las especialidades del técnico. */
export async function listOpenRequests(userId) {
  const spec = await getMySpecialties(userId);
  const catIds = spec.map((s) => s.category_id);
  if (!catIds.length) return [];
  const { data, error } = await sb()
    .from(T.requests)
    .select(REQUEST_SELECT)
    .eq('status', 'open')
    .in('category_id', catIds)
    .order('created_at', { ascending: false })
    .limit(20);
  if (error) throw error;
  return data;
}

/** Acepta de forma atómica (RPC; devuelve la solicitud actualizada). */
export async function acceptRequest(requestId) {
  const { data, error } = await sb().rpc('accept_service_request', { p_request_id: requestId });
  if (error) throw error;
  return data;
}

export async function listTechnicianJobs(userId) {
  const { data, error } = await sb()
    .from(T.requests)
    .select(`${REQUEST_SELECT}, payment:payments(status, method)`)
    .eq('technician_id', userId)
    .order('created_at', { ascending: false })
    .limit(60);
  if (error) throw error;
  return data;
}

/** Avanza el estado del trabajo (accepted→on_the_way→in_progress→completed). */
export async function advanceRequest(requestId, toStatus) {
  const { data, error } = await sb()
    .from(T.requests)
    .update({ status: toStatus })
    .eq('id', requestId)
    .select()
    .single();
  if (error) throw error;
  return data;
}

export async function markCashReceived(requestId) {
  const { error } = await sb().rpc('mark_cash_received', { p_request_id: requestId });
  if (error) throw error;
}

/* ---------- Ubicación demo ---------- */
export async function getLocationDemo(technicianId, requestId) {
  const { data } = await sb()
    .from(T.location)
    .select('*')
    .eq('technician_id', technicianId)
    .eq('request_id', requestId)
    .maybeSingle();
  return data || null;
}

export async function saveLocationDemo(technicianId, requestId, lat, lng, etaMinutes) {
  const { data, error } = await sb()
    .from(T.location)
    .upsert(
      { technician_id: technicianId, request_id: requestId, lat, lng, eta_minutes: etaMinutes, is_simulated: true, updated_at: new Date().toISOString() },
      { onConflict: 'technician_id,request_id' }
    );
  if (error) throw error;
  return data;
}

/* ============================================================
   TÉCNICO · Verificación
   ============================================================ */
export async function getMyDocuments(userId) {
  const { data, error } = await sb().from(T.documents).select('*').eq('technician_id', userId);
  if (error) throw error;
  return data || [];
}

export async function uploadDocument(userId, docType, file) {
  const ext = (file.name.split('.').pop() || 'bin').toLowerCase();
  const path = `${userId}/${docType}/${crypto.randomUUID()}.${ext}`;
  const { error: upErr } = await sb()
    .storage
    .from('technician-documents')
    .upload(path, file, { contentType: file.type, upsert: false });
  if (upErr) throw upErr;

  const { data, error } = await sb()
    .from(T.documents)
    .upsert(
      { technician_id: userId, doc_type: docType, storage_path: path, mime_type: file.type, file_size: file.size, status: 'uploaded' },
      { onConflict: 'technician_id,doc_type' }
    )
    .select()
    .single();
  if (error) throw error;
  return data;
}

/**
 * Análisis de CV SIMULADO (reglas deterministas sobre datos reales).
 * Marca is_simulated = true; nunca afirma leer el archivo.
 */
export async function generateCvDemoAnalysis(userId, documentId) {
  const [specs, tp] = await Promise.all([getMySpecialties(userId), getTechnicianProfile(userId)]);
  const names = (specs || []).map((s) => s.category?.name).filter(Boolean);
  const years = tp?.years_experience || 5;
  const specialties = names.length ? names : ['Mantenimiento general'];
  const summary =
    `Perfil compatible con ${specialties.join(' y ').toLowerCase()}. Experiencia estimada de ${years} año${years === 1 ? '' : 's'}. ` +
    'Resultado generado con reglas de demostración (PMV), no constituye una validación oficial.';
  const { data, error } = await sb()
    .from(T.cv)
    .upsert(
      { technician_id: userId, document_id: documentId, detected_specialties: specialties, years_experience_estimated: years, summary, confidence_demo: 0.82, is_simulated: true },
      { onConflict: 'technician_id,document_id' }
    )
    .select()
    .single();
  if (error) throw error;
  return data;
}

export async function getCvAnalysis(userId) {
  const { data, error } = await sb()
    .from(T.cv)
    .select('*')
    .eq('technician_id', userId)
    .order('created_at', { ascending: false })
    .limit(1);
  if (error) throw error;
  return data?.[0] || null;
}

/** Enviar expediente a revisión (pending_documents → under_review). */
export async function submitForReview(userId) {
  return updateTechnicianProfile(userId, { verification_status: 'under_review' });
}

export async function savePayoutAccount(userId, bankName, last4) {
  const { data, error } = await sb()
    .from(T.payoutAccounts)
    .insert({ technician_id: userId, bank_name: bankName, account_last4: last4, is_default: true })
    .select()
    .single();
  if (error) throw error;
  return data;
}

export async function listPayoutAccounts(userId) {
  const { data, error } = await sb()
    .from(T.payoutAccounts)
    .select('*')
    .eq('technician_id', userId)
    .order('is_default', { ascending: false });
  if (error) throw error;
  return data || [];
}

/* ============================================================
   BILLETERA
   ============================================================ */
export async function listWalletTransactions(userId) {
  const { data, error } = await sb()
    .from(T.wallet)
    .select('*')
    .eq('technician_id', userId)
    .order('created_at', { ascending: false });
  if (error) throw error;
  return data;
}

/** Saldos derivados del ledger (misma fórmula que la BD). */
export function computeBalances(txs) {
  let available = 0, pending = 0;
  for (const t of txs) {
    if (t.transaction_type === 'earning' || t.transaction_type === 'adjustment') {
      if (t.status === 'completed') available += t.amount_cents;
      if (t.status === 'pending') pending += t.amount_cents;
    }
    if (t.transaction_type === 'withdrawal' && (t.status === 'pending' || t.status === 'completed')) {
      available -= t.amount_cents;
    }
  }
  return { available: Math.max(0, available), pending };
}

export async function getMonthEarnings(userId) {
  const first = new Date();
  first.setDate(1); first.setHours(0, 0, 0, 0);
  const { data, error } = await sb()
    .from(T.wallet)
    .select('amount_cents')
    .eq('technician_id', userId)
    .eq('transaction_type', 'earning')
    .eq('status', 'completed')
    .gte('created_at', first.toISOString());
  if (error) throw error;
  return (data || []).reduce((a, r) => a + r.amount_cents, 0);
}

export async function requestWithdrawal(amountCents, payoutAccountId = null) {
  const { data, error } = await sb().rpc('request_withdrawal', {
    p_amount_cents: amountCents,
    p_payout_account_id: payoutAccountId,
  });
  if (error) throw error;
  return data;
}

/* ============================================================
   MENSAJERÍA
   ============================================================ */
export async function listConversations(userId) {
  const { data: parts, error } = await sb()
    .from(T.participants)
    .select('conversation_id, last_read_at, conversation:conversations(id, request_id, last_message_at, request:service_requests(id, title, status, category:service_categories(name, icon)))')
    .eq('user_id', userId)
    .limit(30);
  if (error) throw error;

  const result = [];
  for (const p of parts || []) {
    const conv = Array.isArray(p.conversation) ? p.conversation[0] : p.conversation;
    if (!conv) continue;
    // Otro participante
    const { data: others } = await sb()
      .from(T.participants)
      .select('user:profiles(id, full_name, avatar_url, role)')
      .eq('conversation_id', conv.id)
      .neq('user_id', userId);
    const other = others?.[0]?.user || null;
    // Último mensaje
    const { data: lastMsg } = await sb()
      .from(T.messages)
      .select('body, created_at, sender_id, message_type')
      .eq('conversation_id', conv.id)
      .order('created_at', { ascending: false })
      .limit(1);
    result.push({
      id: conv.id,
      request: Array.isArray(conv.request) ? conv.request[0] : conv.request,
      other,
      last_read_at: p.last_read_at,
      last_message: lastMsg?.[0] || null,
    });
  }
  result.sort((a, b) => (b.last_message?.created_at || b.request?.created_at || '') > (a.last_message?.created_at || a.request?.created_at || '') ? 1 : -1);
  return result;
}

export async function listMessages(conversationId, limit = 200) {
  const { data, error } = await sb()
    .from(T.messages)
    .select('*, sender:profiles!messages_sender_id_fkey(id, full_name, avatar_url)')
    .eq('conversation_id', conversationId)
    .order('created_at', { ascending: true })
    .limit(limit);
  if (error) throw error;
  return data;
}

export async function sendMessage(conversationId, senderId, body, messageType = 'text', attachmentPath = null) {
  const { data, error } = await sb()
    .from(T.messages)
    .insert({ conversation_id: conversationId, sender_id: senderId, body: body || '', message_type: messageType, attachment_path: attachmentPath })
    .select()
    .single();
  if (error) throw error;
  return data;
}

export async function uploadChatImage(conversationId, file) {
  const ext = (file.name.split('.').pop() || 'jpg').toLowerCase();
  const path = `conv/${conversationId}/${crypto.randomUUID()}.${ext}`;
  const { error } = await sb().storage.from('chat-attachments').upload(path, file, { contentType: file.type });
  if (error) throw error;
  return path;
}

export async function markConversationRead(conversationId, userId) {
  const { error } = await sb()
    .from(T.participants)
    .update({ last_read_at: new Date().toISOString() })
    .eq('conversation_id', conversationId)
    .eq('user_id', userId);
  if (error) throw error;
}

export async function getConversationByRequest(requestId) {
  const { data } = await sb().from(T.conversations).select('id').eq('request_id', requestId).maybeSingle();
  return data || null;
}

export async function getConversationDetail(conversationId, userId) {
  const { data, error } = await sb()
    .from(T.conversations)
    .select('id, request_id, request:service_requests(id, title, status, category:service_categories(name, icon))')
    .eq('id', conversationId)
    .single();
  if (error) throw error;
  const { data: others } = await sb()
    .from(T.participants)
    .select('user:profiles(id, full_name, avatar_url, role)')
    .eq('conversation_id', conversationId)
    .neq('user_id', userId);
  const other = others?.find((o) => o.user?.id !== userId)?.user || others?.[0]?.user || null;
  return { ...data, request: Array.isArray(data.request) ? data.request[0] : data.request, other };
}

/* ============================================================
   AVATARES
   ============================================================ */
export async function uploadAvatar(userId, file) {
  const ext = (file.name.split('.').pop() || 'jpg').toLowerCase();
  const path = `${userId}/${crypto.randomUUID()}.${ext}`;
  const { error } = await sb().storage.from('avatars').upload(path, file, { contentType: file.type });
  if (error) throw error;
  const { data } = sb().storage.from('avatars').getPublicUrl(path);
  const { error: uErr } = await sb().from(T.profiles).update({ avatar_url: data.publicUrl }).eq('id', userId);
  if (uErr) throw uErr;
  return data.publicUrl;
}

export async function updateProfile(userId, patch) {
  const { data, error } = await sb().from(T.profiles).update(patch).eq('id', userId).select().single();
  if (error) throw error;
  return data;
}

/* ============================================================
   REALTIME
   ============================================================ */
export function onMessageInsert(conversationId, cb) {
  const channel = sb()
    .channel(`homely-msgs-${conversationId}`)
    .on(
      'postgres_changes',
      { event: 'INSERT', schema: 'public', table: 'messages', filter: `conversation_id=eq.${conversationId}` },
      (payload) => cb(payload.new)
    )
    .subscribe();
  return () => sb().removeChannel(channel);
}

export function onRequestUpdate(requestId, cb) {
  const channel = sb()
    .channel(`homely-req-${requestId}`)
    .on(
      'postgres_changes',
      { event: 'UPDATE', schema: 'public', table: 'service_requests', filter: `id=eq.${requestId}` },
      (payload) => cb(payload.new)
    )
    .subscribe();
  return () => sb().removeChannel(channel);
}
