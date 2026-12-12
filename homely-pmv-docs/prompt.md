# Prompt maestro — Rediseño PMV de Homely con Supabase

## Instrucción para la IA que recibirá este documento

Actúa como arquitecto/a y desarrollador/a senior de producto. Debes rediseñar e implementar un **PMV (Producto Mínimo Viable)** de Homely partiendo de este documento y de un segundo documento que contendrá el esquema/contenido real de la base de datos de Supabase. El segundo documento prevalece para nombres de tablas, columnas, relaciones y datos disponibles. Si detectas que falta una entidad indispensable, propón una migración SQL pequeña y explícita antes de implementarla.

No construyas únicamente pantallas estáticas. El resultado debe ser una aplicación funcional con autenticación, roles, datos persistentes donde aporten valor a la demostración y simulaciones claras y honestas para las integraciones que no se implementarán en el PMV (mapa/ubicación en vivo, cobros, análisis de CV y validación documental). Mantén el tono cálido, confiable y orientado a El Salvador descrito más adelante.

Antes de escribir código:

1. Lee íntegramente ambos documentos.
2. Devuelve una propuesta breve de mapeo entre el modelo de datos existente y las entidades requeridas. No inventes columnas si ya hay equivalentes.
3. Indica cualquier migración, bucket de Storage, política RLS, variable de entorno o dependencia adicional necesaria.
4. Implementa por iteraciones priorizando los dos recorridos demostrables: cliente solicita y técnico recibe/acepta/atiende.
5. No expongas `service_role`, secretos de Supabase, números completos de tarjetas, DUI ni documentos privados en el cliente.

---

## 1. Producto que se quiere demostrar

**Homely** es un marketplace salvadoreño de servicios para el hogar. Conecta a personas propietarias/inquilinas que requieren un oficio con técnicos independientes verificados. Las categorías presentes en el prototipo son electricidad, plomería, limpieza, aire acondicionado/climatización, pintura y albañilería/mantenimiento general.

La promesa de producto es: encontrar un profesional cercano, conocer una cotización transparente, tener trazabilidad del servicio y comunicarse con seguridad. Para el técnico, el valor es recibir solicitudes, acreditar su perfil, gestionar trabajo, ganancias y documentación.

### Alcance del PMV

El PMV debe demostrar con datos semilla y cuentas de demostración:

- Registro e inicio de sesión con dos roles: `cliente` y `tecnico`.
- Perfil de cada rol y estado de verificación del técnico.
- Creación de solicitud por cliente: categoría, descripción, fotos opcionales, ubicación, fecha/prioridad y método de pago de demostración.
- Asignación o aceptación de una solicitud por un técnico.
- Seguimiento de estados y una vista de mapa **simulada** con ETA y ruta.
- Historial de solicitudes, detalle y mensajería asociada.
- Carga de documentos del técnico a Supabase Storage y un **resultado de análisis de CV simulado**, reproducible y etiquetado como demostración.
- Billetera y cobros de muestra, sin procesar pagos reales ni retiros bancarios reales.

No es parte del PMV:

- Pasarela de pago, tokenización PCI, cobros reales, transferencias o captura de CVV.
- Verificación oficial de identidad/antecedentes o aprobación humana real.
- Ubicación GPS continua ni rutas de Google/Mapbox en producción.
- Llamadas telefónicas, WhatsApp real ni envío de notificaciones externas.
- Algoritmo de matching complejo. Se permite una asignación determinista de datos demo.

Cuando una función sea simulada, mostrar una etiqueta discreta como `Demo` o `Simulado para PMV`. No presentar resultados simulados como una validación, cobro o ubicación real.

---

## 2. Estado actual auditado

El repositorio actual es un **prototipo navegable estático**, no una aplicación conectada a backend:

- 24 vistas HTML independientes con Tailwind cargado desde CDN y Material Symbols/Google Fonts.
- No hay `package.json`, framework, servidor API, base de datos, Supabase, SDK, `fetch`, persistencia local ni variables de entorno.
- Los textos, tarjetas, perfiles, balances, chats, mapas, estados y precios están escritos de forma fija en HTML.
- Cada carpeta contiene una copia de `prototype.js`. Son idénticas y conectan botones por coincidencia de texto visible, no por identificadores ni estado de aplicación.
- `navigation.js` reemplaza visualmente los `nav` de las vistas autenticadas y construye enlaces absolutos de forma dinámica. También usa nombres/avatares ficticios fijos (`Hola, Usuario`).
- Los mapas actuales son imágenes remotas con pines/rutas dibujadas en HTML/CSS/SVG; no son mapas interactivos ni usan coordenadas reales.
- La carga de archivos abre el selector del navegador, pero no almacena archivos ni analiza su contenido.
- La pantalla de pago solo cambia el radio seleccionado; no cobra nada.
- La mensajería muestra conversaciones fijas; el campo de texto no guarda ni envía mensajes.

Por tanto, el rediseño debe reemplazar la navegación heurística y los datos fijos por rutas explícitas, estado derivado de Supabase y componentes reutilizables.

---

## 3. Usuarios, permisos y datos de demostración

### Roles

| Rol | Capacidades PMV |
| --- | --- |
| Visitante | Explorar la landing, categorías, precios, preguntas frecuentes, términos y privacidad; registrarse/iniciar sesión. |
| Cliente | Gestionar su perfil, crear/cancelar solicitudes propias, ver estado y técnico asignado, chatear solo en solicitudes propias, ver su historial. |
| Técnico | Completar/consultar verificación, editar perfil profesional, fijar disponibilidad, ver/aceptar solicitudes elegibles, actualizar estado de trabajos propios, chatear solo en solicitudes asignadas y ver su billetera. |
| Administrador (opcional para PMV) | Revisar documentos y cambiar la verificación. Si no existe interfaz administrativa, exponer una acción SQL o una cuenta semilla controlada. |

### Cuentas demo recomendadas

Crear mediante Supabase Auth o documentar las credenciales de desarrollo en un archivo no versionado:

- `cliente.demo@...`: cliente con historial y, opcionalmente, una solicitud activa de plomería.
- `tecnico.demo@...`: técnico verificado de plomería/electricidad, con perfil, una cuenta bancaria enmascarada, saldo de muestra y una solicitud elegible/asignada.
- `tecnico.pendiente@...`: técnico con verificación pendiente o rechazada para demostrar el onboarding.

No incluir contraseñas reales dentro del repositorio ni del frontend.

### Estados recomendados

Usar enum/check o constantes compartidas, según permita la BD:

- Solicitud: `draft`, `open`, `assigned`, `accepted`, `on_the_way`, `in_progress`, `completed`, `cancelled`, `disputed` (opcional).
- Verificación del técnico: `not_started`, `pending_documents`, `under_review`, `approved`, `rejected`.
- Documento: `pending`, `uploaded`, `reviewing`, `approved`, `rejected`, `expired`.
- Pago de demostración: `pending`, `authorized_demo`, `cash_pending`, `paid_demo`, `refunded_demo`, `cancelled`.
- Transacción/billetera: `earning`, `withdrawal`, `adjustment`; estados `pending`, `completed`, `failed`.

Toda transición debe validar que el usuario sea dueño/participante del recurso y que tenga sentido desde el estado anterior. Ejemplo mínimo: solo el técnico asignado puede pasar una solicitud de `accepted` a `on_the_way`; solo el cliente creador puede cancelar mientras siga en `open` o `assigned`.

---

## 4. Rutas actuales y contrato de navegación deseado

Conservar la intención de las rutas para facilitar la comparación del prototipo. Se puede usar React/Next/Vite/otro stack moderno; si se migra a SPA, estas rutas deben seguir resolviendo mediante router. No usar navegación condicionada por el texto de un botón.

### Públicas y acceso

| Ruta actual | Vista / propósito | Navegación o comportamiento actual | Implementación PMV requerida |
| --- | --- | --- | --- |
| `/index.html` | Landing pública | Hero con selector de oficio y botón de búsqueda; categorías, explicación de 4 pasos, precios y enlaces legales. | Landing responsive; búsqueda redirige al flujo de solicitud o a login según sesión. Categorías deben venir de tabla/constante compartida. |
| `/acceso/registro.html` | Registro | Campos nombre, correo, contraseña, aceptación de términos y radio Cliente/Técnico. Cliente va a inicio; técnico va a verificación. | `signUp` de Supabase Auth; crear/actualizar perfil con rol; exigir aceptación de términos con fecha/versión. |
| `/acceso/iniciar-sesion.html` | Inicio de sesión | Toggle visual Cliente/Técnico cambia el destino de submit; no valida credenciales. | `signInWithPassword`; determinar destino desde el rol guardado, nunca desde el toggle. Mostrar errores y recuperación de contraseña como pendiente o flujo real. |
| `/acceso/preguntas-frecuentes.html` | Centro de ayuda | Búsqueda visual, filtros Cliente/Técnico/Pagos/Seguridad y acordeones locales. | Puede ser contenido estático; filtros y acordeones en cliente. `Contactar soporte` debe abrir chat de soporte demo o indicar que está fuera de alcance. |
| `/acceso/chatbot.html` | Soporte / conversación demo | Hilo fijo acerca de “Reparación de Tubería”, input sin envío. | Opcional. Convertir en conversación de soporte claramente demo o reutilizar mensajería si se implementa. |
| `/acceso/terminos-privacidad.html` | Legal | Tabs locales de Términos y Privacidad. | Contenido estático versionado; enlazar desde registro y footer. |

### Cliente

| Ruta actual | Vista / contenido observado | Datos y acciones que debe conectar |
| --- | --- | --- |
| `/cliente/inicio.html` | Dashboard: saludo, solicitud activa “Reparación de Tubería”, progreso Creación→Búsqueda→En camino→Solución, 4 categorías y dos servicios históricos. | Perfil actual, última solicitud activa, categorías y lista corta de solicitudes completadas. CTA `Solicitar nuevo servicio`. |
| `/cliente/solicitar-servicio/paso-1-descripcion.html` | Paso 1 de 3: formulario de oficio/problema y adjuntos. | Crear o actualizar `draft`; categoría, título, descripción, urgencia, horario preferido y fotos en Storage. Validar antes de avanzar. |
| `/cliente/solicitar-servicio/paso-2-ubicacion.html` | Paso 2 de 3: mapa de San Salvador de fondo, dirección y confirmación/búsqueda de técnico. | Guardar dirección, referencia, latitud/longitud de demo. Mapa simulado. Al confirmar, crear/publicar solicitud `open` y pasar a pago/cotización. |
| `/cliente/solicitar-servicio/paso-3-pago.html` | Paso 3: resumen “Reparación de Fuga de Agua”, técnico Carlos Mendoza, tarjeta terminada 4242 o efectivo; costo $35 + cargo $2.50 = $37.50. | Leer solicitud real/demostrativa. Elegir `card_demo` o `cash`; para tarjeta guardar únicamente marca/últimos 4 de token ficticio, jamás PAN/CVV. Crear registro de pago demo y continuar. |
| `/cliente/solicitar-servicio/seguimiento.html` | Seguimiento: mapa simulado, ruta, técnico en camino, ETA 12 min, Carlos M., rating 4.9, botones llamar/WhatsApp/cancelar. | Solicitud asignada + técnico + últimos datos de ubicación demo. Chat interno sustituye WhatsApp; cancelar con reglas de estado. |
| `/cliente/mis-solicitudes.html` | Tabs Activas/Historial/Canceladas; tarjetas con técnico, estado, fecha y acciones. | Consultar únicamente solicitudes del cliente autenticado; tabs por estado. Detalle lleva a seguimiento o detalle reutilizable. |
| `/cliente/mensajes.html` | Lista de conversaciones y conversación con técnico. | Consulta de conversaciones donde el cliente participa; Realtime para mensajes; crear mensaje, adjunto opcional en Storage. |
| `/cliente/perfil.html` | Perfil y datos de cuenta (la vista visual existe aunque no hay persistencia). | Ver/editar nombre, teléfono, avatar/dirección opcional y cerrar sesión. No permitir cambiar rol desde esta pantalla. |

### Técnico

| Ruta actual | Vista / contenido observado | Datos y acciones que debe conectar |
| --- | --- | --- |
| `/tecnico/verificacion/paso-1-identidad.html` | Paso 1/4, titulado “Verifica tu identidad”: carga CV, antecedentes penales y solvencia PNC. El CV acepta PDF/DOC/DOCX; PNC acepta PDF/JPG/PNG. | Crear expediente de verificación y subir metadatos/documentos a Storage privado. Lanzar/guardar el análisis simulado de CV. |
| `/tecnico/verificacion/paso-2-experiencia.html` | Paso 2/4 pero realmente solicita DUI frente y reverso como imágenes. | Guardar ambos documentos privados; validar tipo/tamaño. El nombre de la ruta es heredado: conservarlo o renombrarlo semánticamente y redirigir. |
| `/tecnico/verificacion/paso-3-disponibilidad.html` | Paso 3/4: titular, banco, cuenta/IBAN y “activación” de $15 con tarjeta, vencimiento y CVV. | Guardar solo datos bancarios mínimos seguros/enmascarados si se decide incluirlos. La activación es `payment_demo`; no capturar ni persistir tarjeta/CVV. |
| `/tecnico/verificacion/estado-aprobacion.html` | Paso 4/4: alternador visual En revisión/Rechazado. Revisión indica máximo 24h; rechazo lista DUI borroso/selfie no coincide. | Leer estado real de verificación. Para demo, permitir cambiar estado con seed/admin o botón de desarrollo aislado. `Volver al inicio` solo permite dashboard si está aprobado; reintentar vuelve a documentos. |
| `/tecnico/inicio.html` | Panel de control: toggle disponible/desconectado, nueva solicitud de reparación eléctrica, mini mapa, aceptar/rechazar, ingresos del mes, rating y CTA Pro. | Perfil profesional, `is_available`, solicitud elegible/activa, métricas agregadas y navegación. Toggle persiste disponibilidad. Aceptar debe reclamar solicitud transaccionalmente. |
| `/tecnico/solicitudes/nueva-solicitud.html` | Modal/pantalla de notificación entrante sobre mapa, cronómetro y aceptar/rechazar. | Solicitud elegible real o semilla; el contador puede ser puramente visual. Aceptar asigna; rechazar solo la oculta/rechaza para ese técnico, sin cancelar globalmente salvo diseño explícito. |
| `/tecnico/solicitudes/servicio-en-curso.html` | Trabajo activo: “En camino al cliente”, mapa/ruta, ETA, cliente Ana M., detalles “Fuga en el fregadero de la cocina”, destino y control deslizante. | Mostrar solicitud asignada, cliente y ubicación demo; botones/carrusel cambian `accepted`→`on_the_way`→`in_progress`→`completed` con confirmación. La posición se simula. |
| `/tecnico/mensajes.html` | Bandeja y conversación con Elena Martínez; búsqueda, adjuntar imagen, ubicación rápida y textarea. | Misma entidad de conversaciones/mensajes del cliente. Realtime y carga de adjunto opcional. `Ubicación rápida` inserta una localización demo. |
| `/tecnico/billetera.html` | Balance disponible $850, cuenta Banco Nacional terminada 4242, botón Retirar y tabla: ingreso $45, retiro -$100, ingreso pendiente $60. | Ledger/transacciones del técnico y cuentas de retiro enmascaradas. Retiro crea una transacción `withdrawal/pending` demo, no una transferencia real. |
| `/tecnico/configuracion.html` | Perfil Mario R.; especialidad, biografía, foto, DUI, CV, antecedentes y PNC; botones actualizar/ver. | Perfil profesional editable y consulta de metadatos de documentos propios. Documentos con URL firmada temporal, no URL pública. |

### Enlaces globales y redirecciones de rol

- La navegación autenticada debe contener: Cliente = Inicio, Mis solicitudes, Mensajes, Configuración y CTA Solicitar servicio. Técnico = Inicio, Mis solicitudes/trabajos, Mensajes, Billetera, Configuración. Ayuda y cerrar sesión para ambos.
- Después de login: cliente → `/cliente/inicio`; técnico aprobado → `/tecnico/inicio`; técnico no aprobado → `/tecnico/verificacion/estado-aprobacion` o el paso pendiente.
- Después de registro: cliente → inicio o primer paso de solicitud; técnico → primer paso de verificación.
- Guardas de rutas: una sesión no puede abrir la zona del otro rol; un técnico no aprobado no debe aceptar trabajos; una solicitud debe pertenecer al usuario o tener al técnico asignado/elegible.
- Rutas desconocidas → 404 amable con regreso al inicio apropiado.

---

## 5. Flujos que deben funcionar de extremo a extremo

### Flujo A — Cliente solicita un servicio

1. Cliente inicia sesión.
2. Desde landing o dashboard selecciona una categoría y entra a `paso-1-descripcion`.
3. Completa categoría, título/descripción, urgencia y, si desea, imágenes; se crea/actualiza un borrador asociado a su `user_id`.
4. En ubicación introduce dirección y referencia. Para el PMV se asignan coordenadas de una lista fija de puntos de San Salvador o se usa un punto central, visible como `Ubicación de demostración`.
5. Confirma y publica. Se almacena la solicitud como `open` (o se le asigna el técnico demo de la categoría).
6. Elige efectivo o tarjeta demo. Se registra el método/estado de demo y no se cobra dinero.
7. Se muestra seguimiento. Al aceptar el técnico, el estado y la información del profesional cambian por datos reales de la BD.
8. Cliente puede abrir chat y cancelar si aún aplica.

### Flujo B — Técnico recibe y atiende

1. Técnico aprobado inicia sesión y marca disponibilidad.
2. Ve una solicitud de categoría compatible, o llega desde el dato semilla de la demo.
3. Al aceptar, una operación atómica evita que dos técnicos reclamen la misma solicitud. La solicitud pasa a `assigned/accepted`, guarda `technician_id` y crea/obtiene conversación.
4. Abre servicio en curso; marca En camino, Iniciar trabajo y Finalizar. No inventar estados en el navegador: persistir cada transición.
5. Al completar, actualizar pago demo, crear ingreso de billetera demo idempotente y habilitar calificación opcional del cliente.

### Flujo C — Onboarding y CV del técnico

1. Técnico nuevo carga CV, antecedentes y solvencia; luego DUI frente/reverso.
2. Cada archivo queda en Storage privado y se guarda un registro con tipo, path, MIME, tamaño, fecha, estado y notas de revisión.
3. Tras la carga del CV se genera un resultado simulado consistente: por ejemplo, especialidades detectadas, años de experiencia aproximados, documentos legibles y un `confidence_demo`. No leer ni afirmar análisis real de contenido si no hay servicio de IA implementado.
4. La verificación queda `under_review`; una semilla/admin/acción de demo puede aprobar o rechazar. Rechazo debe guardar razón estructurada y llevar a reintento.

---

## 6. Integración Supabase: requisitos técnicos

### Autenticación

- Usar Supabase Auth con email/password para el PMV.
- Crear un perfil de aplicación al registrarse, idealmente mediante trigger sobre `auth.users` o una función RPC controlada. La tabla de perfiles usa la misma UUID que `auth.users.id`.
- Restaurar sesión al recargar, ofrecer cerrar sesión y bloquear pantallas protegidas mientras se resuelve la sesión.
- Nunca confiar únicamente en el rol del frontend. Consultar el perfil/claims y aplicar RLS.

### Entidades esperadas y equivalencias

Mapear estos conceptos al esquema entregado. Si no están, proponerlos sin duplicar lo existente:

| Concepto | Campos funcionales mínimos |
| --- | --- |
| `profiles` | `id` (Auth UUID), `role`, nombre, teléfono, avatar, términos aceptados, timestamps. |
| `technician_profiles` | `user_id`, bio, especialidades/categorías, zona, `is_available`, calificación agregada, estado de verificación. |
| `service_categories` | nombre, slug, icono, activo y orden. |
| `service_requests` | cliente, técnico nullable, categoría, título, descripción, urgencia, estado, dirección/referencia, coordenadas demo, horario, subtotal/tarifa/total demo, timestamps. |
| `request_attachments` | solicitud, Storage path, tipo/MIME, orden. |
| `technician_documents` | técnico, tipo de documento, path privado, estado, razón de rechazo, fecha de expiración, metadata. |
| `cv_demo_analysis` | documento CV, especialidades/skills de demo, resumen, experiencia estimada, estado, etiqueta `simulated`, timestamp. |
| `conversations` y `conversation_participants` | solicitud opcional/obligatoria, participantes y último mensaje. |
| `messages` | conversación, remitente, cuerpo, tipo, Storage path opcional, timestamp, leído. |
| `payment_methods_demo` / `payments` | propietario, tipo (tarjeta demo/efectivo), últimos 4 no sensibles, estado demo, total y solicitud. |
| `wallet_transactions` / `payout_accounts` | técnico, tipo, monto, estado, referencia a solicitud/retiro y cuenta enmascarada. |
| `technician_location_demo` | técnico, solicitud opcional, lat/lng, ETA, estado/fecha. Puede ser una sola fila actualizada o puntos de ruta. |
| `reviews` (opcional) | solicitud, cliente, técnico, puntuación y comentario. |

Para importes, usar enteros en centavos o `numeric(12,2)` de forma consistente, moneda `USD`. En UI se formatea `$35.00`; no hacer cálculos de dinero con `float` de JavaScript.

### Storage

Crear buckets separados y privados, o equivalentes ya existentes:

- `service-request-attachments`: imágenes de una solicitud; acceso solo a su cliente y técnico asignado.
- `technician-documents`: CV, DUI, antecedentes y solvencia; acceso solo al técnico propietario y personal administrador autorizado.
- `avatars` (puede ser público si no hay información sensible) y `chat-attachments` (privado para participantes).

Usar paths predecibles sin PII, por ejemplo `user/{auth.uid()}/request/{request_id}/{uuid}.jpg`. Validar tamaño y MIME antes de subir. Generar URLs firmadas temporales únicamente cuando se va a visualizar un documento privado.

### RLS mínimo

Aplicar RLS a toda tabla expuesta por el cliente. Las políticas exactas deben adaptarse al SQL recibido, pero cumplir estas reglas:

- Un usuario lee/actualiza solo su perfil; campos privilegiados como rol/verificación no se editan directamente desde UI.
- Cliente: CRUD de sus borradores/solicitudes permitidas; no puede reasignar técnicos ni modificar solicitudes que ya estén en progreso.
- Técnico: puede ver solicitudes `open` compatibles según el alcance definido; solo actualiza trabajos donde es `technician_id`.
- Documentos: propietario puede insertar/leer sus propios metadatos; no autoaprobarse.
- Conversaciones/mensajes: únicamente participantes; no se permite cambiar el remitente ni acceder por id adivinable.
- Billetera/cuentas de pago: solo dueño; creación de ingresos y aprobación de retiros desde RPC/trigger/rol confiable, no desde una actualización libre del navegador.
- Administrador, si existe, se implementa con claim/tabla de roles y políticas explícitas; nunca con `service_role` en el navegador.

### Realtime y consistencia

- Suscribirse por solicitud/conversación, con filtros por id, para mensajes y actualizaciones de estado si el plan de Supabase lo permite.
- Si Realtime no se configura, hacer refetch tras mutaciones y dejar el flujo funcional.
- Para aceptar solicitud usar RPC, transacción o `update ... where technician_id is null and status = 'open'` con comprobación de filas afectadas. Comunicar “ya fue tomada” si falla.
- Las mutaciones importantes deben tener estados de carga, éxito/error, reintento y no duplicar pagos/ingresos por doble clic.

### Variables de entorno

Usar únicamente claves públicas en el frontend:

```env
VITE_SUPABASE_URL=...
VITE_SUPABASE_ANON_KEY=...
```

Si se usa Next.js, emplear `NEXT_PUBLIC_...`. Mantener `.env.example`, ignorar `.env.local` y documentar cómo crear datos semilla. Los procesos administrativos que requieran `SUPABASE_SERVICE_ROLE_KEY` se ejecutan solo del lado servidor o mediante SQL seguro, jamás en código cliente.

---

## 7. Simulaciones del PMV que deben ser explícitas

### Mapa y geolocalización

El prototipo actual muestra fondos de mapa estáticos de San Salvador y ruta visual. Para el PMV:

- No es obligatorio integrar Google Maps, Mapbox ni APIs de geocoding.
- Crear un componente `DemoMap` con una cuadrícula/imagen/vector local, origen, destino y una polilínea. Recibe `{origin, destination, technicianPosition, etaMinutes, status}`.
- Guardar coordenadas de demostración en BD (o datos semilla), de modo que el mapa se derive de una solicitud y no de constantes repartidas por vistas.
- Al cambiar a `on_the_way`, simular el avance del técnico entre puntos cada pocos segundos solo mientras la pantalla está abierta. Puede persistirse el último punto demo, pero no solicitar GPS real.
- Mostrar texto como `Ruta y hora estimada de demostración`.

### Análisis de CV y verificación

- No usar IA externa obligatoria ni pretender que se leyó el PDF.
- Tras subir el CV, crear un resultado estable a partir de categoría elegida, datos semilla o reglas simples (por ejemplo, seleccionar especialidades de una lista). Etiquetar `Análisis de perfil — demo`.
- Presentar campos útiles: especialidades sugeridas, años de experiencia estimados, fortalezas/documentos recibidos y recomendación `requiere revisión`.
- La aprobación oficial siempre es manual/simulada. Los documentos no se deben hacer públicos ni se deben almacenar datos biométricos.

### Pagos, activación y retiros

- No incorporar Stripe ni procesador real salvo instrucción posterior explícita.
- Para tarjeta, mostrar una tarjeta de prueba enmascarada (p. ej. `•••• 4242`) y registrar `authorized_demo`/`paid_demo`. Nunca solicitar ni guardar CVV o número completo.
- Para efectivo, usar `cash_pending` y permitir marcar pago demo al completar el servicio.
- El pago único de activación del técnico por $15 es un evento de demostración, no un cargo real.
- Retirar fondos crea una solicitud/ledger `pending` y puede marcarse `completed` mediante seed/admin demo.

---

## 8. Reglas de interfaz y diseño

Conservar la identidad de Homely, pero se permite un rediseño más coherente y reusable.

- Estética: **modern-organic**, cálida y humana; evita aspecto corporativo frío.
- Público: clientes y trabajadores independientes de El Salvador; español salvadoreño claro, inclusivo y directo.
- Tipografía: Plus Jakarta Sans. Títulos pesados, buena legibilidad y acentos correctos.
- Paleta base: terracota `#9B4509` / `#E07A3E` para acciones; fondo crema `#FFF8F4`; texto `#231A11`; superficies arena. Éxito/verificado en verde salvia; información profesional en azul petróleo; error `#BA1A1A`.
- Espaciado de 8 px, márgenes móviles de 20 px, contenedor desktop máximo 1200 px, tarjetas con esquinas redondeadas y sombras suaves (`0 4px 20px rgba(74,63,53,.08)`).
- Botones principales mínimo 48 px de alto; campos con mensajes de error accesibles; foco visible; contraste suficiente.
- En desktop, sidebar autenticada; en móvil, barra inferior breve y CTA contextual. Evitar duplicar distintos sistemas de navegación como hace el prototipo actual.
- Iconos de trazo redondeado y badges de verificación siempre acompañados de texto, no solo icono.
- Estados vacíos, carga, error, sin conexión y permisos insuficientes deben diseñarse, no dejar una pantalla vacía.

No depender de las imágenes remotas `lh3.googleusercontent.com` del prototipo para el producto final. Usar assets locales, placeholders propios o imágenes con licencia clara. No exponer URL de documentos privados.

---

## 9. Arquitectura frontend sugerida

La tecnología puede ajustarse al repositorio objetivo, pero preferir una aplicación con componentes y rutas reales. Una opción razonable es React + TypeScript + Vite, React Router, `@supabase/supabase-js`, Tailwind y una librería de formularios/validación. Si ya existe un stack instalado, integrarse a él y no reescribirlo sin necesidad.

Estructura conceptual:

```text
src/
  app/                    # router, providers, guardas de sesión/rol
  components/
    layout/                # sidebar, mobile nav, top bar
    requests/              # tarjetas, timeline, estado, wizard
    maps/                  # DemoMap y leyendas de simulación
    verification/          # uploader, estado, CvDemoAnalysis
    chat/                  # inbox, hilo, composer
    ui/                    # botones, inputs, badges, dialogs
  features/
    auth/
    client/
    technician/
    wallet/
  lib/
    supabase.ts
    money.ts
    permissions.ts
    request-state-machine.ts
  types/                   # tipos derivados/generados de la BD
```

- Centralizar consultas y mutaciones por feature; no llamar Supabase directamente desde cada elemento visual.
- Generar tipos de TypeScript desde el esquema de Supabase si es posible.
- Mantener una máquina/tabla de transiciones de estado de solicitudes en un único módulo y reflejarla en UI y políticas/RPC.
- Usar formularios controlados y validación. Persistir el borrador entre pasos en Supabase; si se desea, cache local temporal como mejora, nunca como fuente principal.
- Resolver enlaces por rutas constantes/`Link`, no inspeccionando el texto de botones.

---

## 10. Criterios de aceptación del PMV

La implementación se considera lista para demo cuando se pueda verificar lo siguiente:

1. Una persona puede registrarse e iniciar sesión; se crea/consulta su perfil y se la redirige según rol/estado.
2. Cliente demo crea una solicitud con descripción, ubicación demo, adjunto opcional y método de pago demo; al recargar, los datos persisten.
3. Técnico demo disponible visualiza y acepta una solicitud de su categoría. Un segundo intento no puede tomar la misma solicitud.
4. Ambos ven el mismo cambio de estado, y pueden intercambiar al menos un mensaje persistente. Si se activa Realtime, el mensaje aparece sin recarga.
5. El servicio activo muestra mapa/ruta/ETA de demostración enlazado a esa solicitud, con aviso de simulación.
6. Técnico puede cargar documentos; un usuario distinto no puede acceder a sus archivos ni metadatos privados. CV produce resultado claramente simulado.
7. Billetera lista transacciones demo; completar un trabajo no crea ingresos duplicados.
8. Todos los accesos de rol, propiedad de recursos y Storage están protegidos por RLS y se prueban al menos con dos usuarios distintos.
9. No existe una clave secreta, PAN, CVV, DUI o URL pública de documento privado en repositorio, HTML ni logs.
10. La app funciona en móvil y escritorio; carga/error/vacío son comprensibles y no hay enlaces muertos en los recorridos de demo.

---

## 11. Datos estáticos del prototipo que sirven solo como referencia visual

Estos valores no deben tomarse como datos de producción. Úsalos solamente para semillas consistentes de la demo, si encajan con el esquema entregado:

- Servicio cliente: “Reparación de Fuga de Agua” / “Reparación de Tubería”, Colonia Escalón, San Salvador; duración 1.5 h; subtotal $35, tarifa $2.50, total $37.50.
- Técnico de seguimiento: Carlos M./Carlos Mendoza, especialista en plomería, puntuación 4.9 (120), verificado, ETA de 12 min.
- Solicitud técnico entrante: “Reparación Eléctrica General”.
- Cliente de trabajo técnico: Ana M.; problema “Fuga en el fregadero de la cocina”.
- Billetera visual: saldo $850, ingreso $45 completado, retiro $100 completado, ingreso $60 pendiente. Son cifras ficticias.
- Perfil técnico de configuración: Mario Rodríguez, electricista/plomero, bio con más de 10 años. En el prototipo hay nombres inconsistentes; la nueva implementación debe elegir una identidad semilla única y mantenerla en todas las vistas.

---

## 12. Entregables esperados de la IA

1. Aplicación rediseñada y ejecutable, con instrucciones de instalación y variables de entorno.
2. Migraciones/SQL complementario, seeds y políticas RLS, o un informe preciso de cómo usa el esquema recibido sin cambios.
3. Buckets, reglas de Storage y una guía para crear datos demo.
4. Rutas protegidas y mapa de navegación implementado.
5. Documento corto de decisiones: qué está conectado a Supabase, qué es simulación PMV y cómo sustituir cada simulación en una fase posterior.
6. Pruebas/manual QA de los dos recorridos principales y de accesos no autorizados.

Prioriza que la demostración sea coherente, segura y completa sobre agregar funcionalidades avanzadas. Cuando haya ambigüedad entre el prototipo visual y el esquema de Supabase, conserva el objetivo de negocio, respeta el esquema real y explica la decisión.
