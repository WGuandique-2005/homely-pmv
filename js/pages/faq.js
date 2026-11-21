/* FAQ — contenido estático, búsqueda y filtros en cliente */
import { initTheme, bindThemeToggles } from '../theme.js';
import { renderPublicHeader, renderPublicFooter, personalizePublicHeader } from '../layout.js';
import { optionalSession } from '../auth.js';
import { esc } from '../ui.js';

initTheme();
bindThemeToggles();
renderPublicHeader();
renderPublicFooter();
optionalSession().then(personalizePublicHeader);

const FAQS = [
  { t: 'Cliente', q: '¿Cómo solicito un servicio?', a: 'Crea tu cuenta, elige la categoría que necesitas, describe el problema con fotos opcionales, confirma tu ubicación y publica. Los técnicos verificados de esa categoría reciben tu solicitud al instante.' },
  { t: 'Cliente', q: '¿Cuánto cuesta un servicio?', a: 'Cada categoría muestra un precio base de referencia. El total (servicio + tarifa de plataforma) se confirma antes de publicar tu solicitud. No hay cargos ocultos: siempre ves el desglose.' },
  { t: 'Cliente', q: '¿Puedo cancelar una solicitud?', a: 'Sí. Puedes cancelar mientras la solicitud no haya iniciado (buscando técnico, asignada o aceptada). Una vez que el técnico está en camino o trabajando, la cancelación requiere contactarlo por el chat.' },
  { t: 'Cliente', q: '¿Cómo hablo con el técnico?', a: 'Cada solicitud aceptada crea una conversación dentro de Homely. Puedes chatear, compartir imágenes y acordar detalles sin compartir tu número personal.' },
  { t: 'Técnico', q: '¿Cómo me verifico como técnico?', a: 'Al registrarte como técnico completarás 4 pasos: cargar tu CV y antecedentes, tu DUI por ambos lados, tus datos de retiro y la activación. El equipo de Homely revisa tu expediente en un máximo de 24 horas.' },
  { t: 'Técnico', q: '¿Cuánto gana un técnico?', a: 'Tú defines tu trabajo; el subtotal del servicio es tu ingreso y se acredita a tu billetera al completar el trabajo. Homely retiene únicamente la tarifa de plataforma mostrada en cada solicitud.' },
  { t: 'Técnico', q: '¿Cómo recibo mi dinero?', a: 'Los ingresos se acumulan en tu billetera dentro de Homely. Puedes solicitar retiros a tu cuenta bancaria registrada; el dinero llega en un plazo de 1-2 días hábiles.' },
  { t: 'Pagos', q: '¿Qué métodos de pago aceptan?', a: 'Puedes pagar con tarjeta o en efectivo contra entrega. En esta versión de demostración los pagos con tarjeta se simulan de forma segura: nunca guardamos el número completo ni el CVV.' },
  { t: 'Pagos', q: '¿La activación de técnico tiene costo?', a: 'La activación de $15 es un pago único que prioriza tu perfil. En este PMV el cargo es simulado y no se procesa dinero real.' },
  { t: 'Seguridad', q: '¿Los técnicos son confiables?', a: 'Cada técnico pasa por una verificación de identidad (DUI), antecedentes penales y experiencia. Los perfiles aprobados muestran la insignia "Verificado" junto a sus reseñas reales.' },
  { t: 'Seguridad', q: '¿Qué hago si tengo un problema con un servicio?', a: 'Escríbenos desde el chat de la solicitud. Todos los mensajes quedan registrados y el equipo de Homely puede mediar con el historial completo a la vista.' },
];

const list = document.getElementById('faq-list');
render();

document.getElementById('faq-search').addEventListener('input', render);
document.querySelectorAll('[data-filter]').forEach((b) => {
  b.addEventListener('click', () => {
    document.querySelectorAll('[data-filter]').forEach((x) => x.classList.remove('active'));
    b.classList.add('active');
    render();
  });
});

function render() {
  const term = document.getElementById('faq-search').value.trim().toLowerCase();
  const filter = document.querySelector('[data-filter].active')?.dataset.filter || 'all';
  const norm = (s) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const items = FAQS.filter((f) => {
    const matchFilter = filter === 'all' || norm(f.t) === filter;
    const matchTerm = !term || norm(f.q + ' ' + f.a).includes(norm(term));
    return matchFilter && matchTerm;
  });

  if (!items.length) {
    list.innerHTML = `<div class="card p-8 text-center text-sm" style="color:var(--c-on-surface-var)">No encontramos preguntas que coincidan con "<b>${esc(term)}</b>". Prueba con otras palabras.</div>`;
    return;
  }
  list.innerHTML = items.map((f, i) => `
    <details class="card overflow-hidden group" ${i === 0 ? 'open' : ''}>
      <summary class="flex items-center gap-3 p-4 sm:p-5 cursor-pointer list-none font-bold text-sm sm:text-[15px]">
        <span class="badge badge-brand">${esc(f.t)}</span>
        <span class="flex-1">${esc(f.q)}</span>
        <span class="material-symbols-rounded transition-transform group-open:rotate-180" style="color:var(--c-outline)" aria-hidden="true">expand_more</span>
      </summary>
      <div class="px-4 sm:px-5 pb-5 text-sm leading-6" style="color:var(--c-on-surface-var)">${esc(f.a)}</div>
    </details>`).join('');
}
