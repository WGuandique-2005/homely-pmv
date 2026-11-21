/* Técnico · Billetera */
import { guardConfig } from '../supabase-client.js';
import { initTheme, bindThemeToggles } from '../theme.js';
import { requireRole } from '../auth.js';
import { renderChrome } from '../layout.js';
import {
  listWalletTransactions, computeBalances, listPayoutAccounts, requestWithdrawal,
} from '../api.js';
import {
  money, icon, esc, toast, friendlyError, btnBusy, txTypeMeta, txStatusBadge,
  timeAgo, openModal, emptyState, errorState,
} from '../ui.js';

let session = null;
let txs = [];
let accounts = [];
let balances = { available: 0, pending: 0 };

async function boot() {
  session = await requireRole('tecnico');
  if (!session) return;
  renderChrome({ role: 'tecnico', profile: session.profile });

  try {
    [txs, accounts] = await Promise.all([
      listWalletTransactions(session.user.id),
      listPayoutAccounts(session.user.id),
    ]);
  } catch {
    document.getElementById('tx-list').innerHTML = errorState();
    return;
  }
  balances = computeBalances(txs);
  renderBalances();
  renderTxs();

  document.getElementById('withdraw-btn').addEventListener('click', openWithdraw);
}

function renderBalances() {
  document.getElementById('w-available').textContent = money(balances.available);
  document.getElementById('w-pending').textContent = money(balances.pending);
  const acc = accounts[0];
  document.getElementById('w-account').textContent = acc
    ? `${acc.bank_name} •••• ${acc.account_last4}`
    : 'Sin cuenta de retiro — agrégala en verificación';
}

function renderTxs() {
  const box = document.getElementById('tx-list');
  if (!txs.length) {
    box.innerHTML = emptyState({
      icon: 'account_balance_wallet',
      title: 'Sin movimientos aún',
      desc: 'Al completar tus primeros trabajos verás los ingresos aquí.',
    });
    return;
  }
  box.innerHTML = txs.map((t) => {
    const meta = txTypeMeta(t.transaction_type);
    const negative = t.transaction_type === 'withdrawal';
    return `
    <div class="flex items-center gap-4 p-4">
      <span class="w-10 h-10 rounded-xl grid place-items-center flex-none" style="background:var(--c-surface-cont);color:${negative ? 'var(--c-error)' : 'var(--c-sage)'}">
        <span class="material-symbols-rounded ms-fill">${meta.ic}</span>
      </span>
      <div class="min-w-0 flex-1">
        <p class="font-bold text-sm">${esc(t.note || meta.label)}</p>
        <p class="text-xs" style="color:var(--c-on-surface-var)">${timeAgo(t.created_at)} · ${meta.label}</p>
      </div>
      <div class="text-right">
        <p class="font-extrabold text-sm" style="color:${negative ? 'var(--c-error)' : 'var(--c-sage)'}">
          ${negative ? '−' : '+'}${money(t.amount_cents)}
        </p>
        ${txStatusBadge(t.status)}
      </div>
    </div>`;
  }).join('');
}

function openWithdraw() {
  if (balances.available <= 0) {
    toast('Sin saldo disponible', 'Completa trabajos para acumular ingresos.', 'info');
    return;
  }
  if (!accounts.length) {
    toast('Falta tu cuenta de retiro', 'Agrégalas en el paso 3 de tu verificación.', 'warning');
    return;
  }
  const acc = accounts[0];
  const m = openModal({
    title: 'Retirar fondos',
    body: `
      <p class="text-sm mb-4" style="color:var(--c-on-surface-var)">
        Disponible: <b style="color:var(--c-on-surface)">${money(balances.available)}</b> ·
        Destino: <b style="color:var(--c-on-surface)">${esc(acc.bank_name)} •••• ${esc(acc.account_last4)}</b>
      </p>
      <div class="field">
        <label for="wd-amount">Monto a retirar (USD)</label>
        <input id="wd-amount" class="input" inputmode="decimal" placeholder="0.00" value="${(balances.available / 100).toFixed(2)}">
        <p class="hint">Retiro simulado del PMV: no se transfiere dinero real.</p>
        <p class="error-text">Monto inválido.</p>
      </div>`,
    footer: `
      <button class="btn btn-tertiary" data-close>Cancelar</button>
      <button class="btn btn-primary" id="do-wd">Solicitar retiro</button>`,
  });
  m.el.querySelector('#do-wd').addEventListener('click', async () => {
    const raw = m.el.querySelector('#wd-amount').value.replace(',', '.');
    const cents = Math.round(parseFloat(raw) * 100);
    const field = m.el.querySelector('#wd-amount').closest('.field');
    if (!Number.isFinite(cents) || cents <= 0 || cents > balances.available) {
      field.classList.add('invalid');
      return;
    }
    field.classList.remove('invalid');
    const btn = m.el.querySelector('#do-wd');
    btnBusy(btn, true, 'Enviando…');
    try {
      await requestWithdrawal(cents, acc.id);
      m.close();
      toast('Retiro solicitado', 'Quedó como pendiente. Un administrador demo puede marcarlo completado.', 'success', 4500);
      txs = await listWalletTransactions(session.user.id);
      balances = computeBalances(txs);
      renderBalances();
      renderTxs();
    } catch (err) {
      btnBusy(btn, false);
      toast('No se pudo retirar', friendlyError(err), 'error');
    }
  });
}

initTheme();
bindThemeToggles();
if (guardConfig()) boot();
