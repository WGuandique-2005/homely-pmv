# Homely · PMV — Guía rápida

Marketplace de servicios para el hogar (El Salvador). Sitio estático: **HTML + CSS (Tailwind) + JS**, con Supabase como backend. Despliegue: **GitHub Pages**.

---

## 1. Conectar tu base de datos (único paso obligatorio)

Abre **`js/config.js`** (en esta misma carpeta) y reemplaza los dos valores:

```js
export const SUPABASE_URL = 'https://TUPROYECTO.supabase.co';      // Settings → API → Project URL
export const SUPABASE_ANON_KEY = 'PEGA-AQUI-LA-ANON-KEY';          // Settings → API → anon public
```

Eso es todo. La clave `anon` es pública por diseño; la seguridad real la impone el RLS de tu base de datos (ya configurado en los Bloques 1–6 de `BD_HOMELY_SUPABASE.md`).

> ⚠️ NUNCA pongas la `service_role` key en este sitio. Esa clave es secreta y solo vive en servidores.

---

## 2. Desplegar en GitHub Pages

1. Crea un repositorio (por ejemplo `homely`).
2. Copia **todo el contenido de esta carpeta** (`index.html`, `404.html`, `acceso/`, `cliente/`, `tecnico/`, `assets/`, `css/`, `js/`, `.nojekyll`) a la rama principal del repo.
3. En el repo: **Settings → Pages → Source: Deploy from a branch → main → /(root) → Save**.
4. En pocos minutos estará en `https://TU-USUARIO.github.io/homely/`.

Opcional pero recomendado, en Supabase: **Authentication → URL Configuration** →
- **Site URL**: `https://TU-USUARIO.github.io/homely/`
- Añade esa misma URL a **Redirect URLs**.

> Todas las rutas del sitio son relativas, por lo que funciona igual si lo despliegas en un subdirectorio (`/homely/`) o en la raíz de un dominio propio.

### Desplegar localmente (pruebas)

Cualquier servidor estático sirve, por ejemplo:

```bash
npx serve .          # dentro de esta carpeta
# o
python3 -m http.server 8080
```

---

## 3. Cuentas de demostración

Creadas en Supabase → Authentication (sección 7 de la guía de BD). Contraseña: `Demo1234!`.

| Cuenta | Rol | Demuestra |
| --- | --- | --- |
| `cliente.demo@homely.dev` | Cliente | Dashboard, solicitud activa, chat, historial |
| `tecnico.demo@homely.dev` | Técnico verificado | Recibir/aceptar solicitudes, servicio en curso, billetera |
| `tecnico.pendiente@homely.dev` | Técnico en revisión | Onboarding y verificación |

En la pantalla de inicio de sesión hay botones para rellenarlas con un clic.

---

## 4. Estructura del proyecto

```
├── index.html                  Landing pública
├── 404.html                    Página no encontrada
├── acceso/                     Login, registro, ayuda, legal
├── cliente/                    Zona cliente (guardada por rol)
│   ├── inicio.html             Dashboard con solicitud activa
│   ├── solicitar-servicio.html Wizard de 3 pasos (draft persistido)
│   ├── seguimiento.html        Timeline + mapa demo + pago + reseña
│   ├── mis-solicitudes.html    Tabs activas/historial/canceladas
│   ├── mensajes.html           Chat en tiempo real
│   └── perfil.html             Datos personales y avatar
├── tecnico/                    Zona técnico (guardada por rol)
│   ├── inicio.html             Disponibilidad + solicitudes entrantes
│   ├── verificacion.html       Onboarding 4 pasos + análisis CV demo
│   ├── servicio-en-curso.html  Avance accepted → completed
│   ├── mis-trabajos.html       Historial de trabajos
│   ├── mensajes.html           Chat en tiempo real
│   ├── billetera.html          Saldos, movimientos, retiros (RPC)
│   └── configuracion.html      Perfil profesional y documentos
├── js/
│   ├── config.js               ← EDITA AQUÍ tus claves
│   ├── supabase-client.js      Instancia única del SDK
│   ├── auth.js                 Sesión + guardas de rol/verificación
│   ├── api.js                  TODAS las consultas a Supabase
│   ├── state-machine.js        Máquina de estados (espejo de la BD)
│   ├── ui.js                   Componentes: toasts, badges, modales…
│   ├── layout.js               Sidebar/topbar/bottombar por rol
│   ├── theme.js                Modo claro/oscuro
│   ├── demo-map.js             Mapa simulado (SVG, sin APIs)
│   └── pages/                  Lógica de cada página
├── css/app.css                 Design tokens + estilos compartidos
└── assets/                     Logo e ilustraciones
```

### Principios aplicados

- **SRP/DIP (SOLID)**: cada módulo tiene una responsabilidad; las páginas dependen de `api.js` (abstracción de datos), nunca del SDK directamente.
- **Seguridad**: RLS en BD es la fuente de verdad; el frontend solo usa la clave `anon`; documentos privados se ven con URLs firmadas temporales; dinero siempre en centavos.
- **Estados honestos**: todo lo simulado (mapa, pagos, análisis de CV, ETA) lleva etiqueta "Demo".

---

## 5. Qué está simulado (y cómo se sustituirá)

| Simulación (PMV) | Sustitución futura |
| --- | --- |
| Mapa SVG + ruta animada | Google Maps / Mapbox + geolocalización real |
| Pagos `authorized_demo` / `paid_demo` | Pasarela real (Stripe / MangoPay) |
| Análisis de CV determinista | Servicio de IA con parsing de PDF |
| Aprobación manual vía SQL/admin | Panel de administración con cola de revisión |
| Retiros `pending` → SQL | Integración bancaria / transferencias programadas |

## 6. Problemas frecuentes

- **Pantalla "Falta conectar Supabase"**: falta editar `js/config.js`.
- **"No pudimos cargar tu perfil"** tras registrarte: el trigger `on_auth_user_created` (Bloque 2) no está ejecutado.
- **Landing sin categorías**: falta el Bloque 6 (seed).
- **Técnico pendiente no puede aprobarse**: es intencional (solo admin). Usa el SQL copiable del paso 4 de verificación.
