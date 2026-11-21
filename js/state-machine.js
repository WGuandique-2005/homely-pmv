/* ============================================================
   HOMELY · state-machine.js
   Máquina de estados de service_requests — fuente única de
   verdad compartida por UI y lógica de navegación.
   Refleja exactamente el trigger validate_request_transition
   de la BD (BD_HOMELY_SUPABASE.md, Bloque 2).
   ============================================================ */

/** Transiciones permitidas según el esquema de BD. */
export const TRANSITIONS = {
  draft:       ['open', 'cancelled'],
  open:        ['assigned', 'accepted', 'cancelled'],
  assigned:    ['accepted', 'cancelled'],
  accepted:    ['on_the_way', 'cancelled'],
  on_the_way:  ['in_progress'],
  in_progress: ['completed'],
  completed:   [],
  cancelled:   [],
};

/** ¿Quién puede ejecutar la transición? (validado de nuevo por la BD) */
export const ACTORS = {
  'draft→open':            'client',
  'draft→cancelled':       'client',
  'open→cancelled':        'client',
  'assigned→cancelled':    'client',
  'accepted→cancelled':    'client',
  'open→assigned':         'admin',
  'open→accepted':         'technician',
  'assigned→accepted':     'technician',
  'accepted→on_the_way':   'technician',
  'on_the_way→in_progress':'technician',
  'in_progress→completed': 'technician',
};

/** Estados en los que el cliente aún puede cancelar. */
export const CLIENT_CANCELLABLE = ['draft', 'open', 'assigned', 'accepted'];

/** Estados "activos" (en flujo). */
export const ACTIVE = ['open', 'assigned', 'accepted', 'on_the_way', 'in_progress'];

/** Pasos del timeline de progreso del cliente (dashboard/seguimiento). */
export const TIMELINE = [
  { key: 'created',    label: 'Solicitud creada',    icon: 'edit_note' },
  { key: 'open',       label: 'Buscando técnico',    icon: 'person_search' },
  { key: 'on_the_way', label: 'Técnico en camino',   icon: 'directions_car' },
  { key: 'completed',  label: 'Problema resuelto',   icon: 'task_alt' },
];

/**
 * Índice de progreso (0..3) del timeline según el estado de la solicitud.
 * created→0, open/assigned/accepted→1, on_the_way/in_progress→2, completed→3
 */
export function timelineIndex(status) {
  switch (status) {
    case 'draft': return 0;
    case 'open': case 'assigned': case 'accepted': return 1;
    case 'on_the_way': case 'in_progress': return 2;
    case 'completed': return 3;
    default: return 0; // cancelled
  }
}

/** Siguiente acción del técnico según el estado (servicio en curso). */
export function nextTechAction(status) {
  switch (status) {
    case 'accepted':    return { to: 'on_the_way',  label: 'Estoy en camino', icon: 'directions_car', confirm: null };
    case 'on_the_way':  return { to: 'in_progress', label: 'Iniciar trabajo', icon: 'construction', confirm: null };
    case 'in_progress': return {
      to: 'completed', label: 'Finalizar trabajo', icon: 'task_alt',
      confirm: '¿Confirmas que el trabajo quedó completado? Se registrará el pago y tu ingreso de demostración.',
    };
    default: return null;
  }
}

export function can(from, to) {
  return (TRANSITIONS[from] || []).includes(to);
}

/** Orden lineal para tabs/ordenamiento. */
export const STATUS_ORDER = ['in_progress', 'on_the_way', 'accepted', 'assigned', 'open', 'draft', 'completed', 'cancelled'];
