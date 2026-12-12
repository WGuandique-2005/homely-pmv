# Homely — Base de datos Supabase (PMV)

> **Este documento es el "Documento 2" del prompt maestro.** Es la fuente de verdad para nombres de tablas, columnas, relaciones, estados y datos semilla. La app (JS + HTML + Tailwind, desplegada en GitHub Pages) se construirá leyendo exclusivamente este esquema.
>
> Todo se ejecuta desde el **SQL Editor** de Supabase, en orden. No requiere CLI ni backend propio: el frontend estático hablará con Supabase directamente (Auth + REST + Realtime + Storage) protegido por RLS.

---

## 0. Decisiones clave (por coherencia con el PMV)

| Decisión | Valor |
| --- | --- |
| Plataforma | Supabase (Postgres + Auth + Storage + Realtime) |
| Acceso del frontend | Solo clave `anon` desde JS estático; la seguridad real es RLS |
| Dinero | Enteros en centavos (`*_cents`), moneda fija USD. Nunca `float` |
| Estados | Enums nativos de Postgres + máquina de estados validada por trigger |
| Escrituras sensibles | Aceptar solicitud, retiros, ingresos y aprobaciones solo vía funciones `SECURITY DEFINER` (RPC/triggers), nunca con `update` libre desde el navegador |
| Identidades semilla | Una sola por cuenta: **Ana Martínez** (cliente), **Carlos Mendoza** (técnico plomería/electricidad, aprobado), **Luis Herrera** (técnico en revisión) |
| Métricas del técnico | `rating_avg 4.90` / `rating_count 120` como línea base histórica; cada reseña nueva se suma incrementalmente |
| Simulaciones | Siempre marcadas: `*_demo`, `is_simulated`, estados `authorized_demo`/`paid_demo` |
| Saldo del técnico demo | **$850.00 disponible + $60.00 pendiente**, derivado de transacciones reales del seed (no número mágico) |

### Mapa de entidades (17 tablas)

| Tabla | Para qué |
| --- | --- |
| `profiles` | Extensión de `auth.users`: rol, nombre, teléfono, aceptación de términos |
| `technician_profiles` | Perfil profesional, disponibilidad, verificación, métricas |
| `service_categories` | 6 categorías del marketplace (landing y solicitudes) |
| `technician_specialties` | Relación técnico ↔ categoría |
| `service_requests` | Núcleo: solicitudes de servicio con máquina de estados |
| `request_attachments` | Metadatos de fotos de una solicitud (archivos en Storage) |
| `technician_documents` | CV, antecedentes, solvencia, DUI frente/reverso (privados) |
| `cv_demo_analysis` | Resultado de análisis de CV **simulado** |
| `conversations` / `conversation_participants` | Chat por solicitud |
| `messages` | Mensajes del chat (Realtime) |
| `payment_methods_demo` | Tarjeta demo guardada (solo marca + últimos 4) |
| `payments` | Pago demo por solicitud |
| `payout_accounts` | Cuenta de retiro enmascarada |
| `wallet_transactions` | Ledger: ingresos, retiros, ajustes |
| `technician_location_demo` | Ubicación/ETA simulada del técnico |
| `reviews` | Calificación del servicio (1–5) |

---

## 1. Crear el proyecto en Supabase

1. Entra a [supabase.com](https://supabase.com) → **New project**.
2. Nombre: `homely-pmv`. Base de datos password: guárdala. Región: la más cercana (p. ej. `East US`).
3. Espera a que el proyecto quede **Ready** y abre **SQL Editor**.
4. Ejecuta los Bloques 1–6 de abajo **en orden**, uno a la vez, pulsando **Run**.

> Los bloques están pensados para un **proyecto nuevo**, ejecutados una sola vez en orden. Si algo falla a mitad, lo más simple es borrar el proyecto y crear otro (2 minutos).

---

## 2. Bloque 1 — Esquema (enums, tablas, índices)

```sql
-- ============================================================
-- HOMELY PMV · Bloque 1: tipos, tablas e índices
-- ============================================================

-- ---------- Enums ----------
create type public.user_role          as enum ('cliente','tecnico','admin');
create type public.request_status     as enum ('draft','open','assigned','accepted','on_the_way','in_progress','completed','cancelled');
create type public.urgency_level      as enum ('asap','high','normal','flexible');
create type public.verification_status as enum ('not_started','pending_documents','under_review','approved','rejected');
create type public.document_type      as enum ('cv','police_record','police_solvency','dui_front','dui_back');
create type public.document_status    as enum ('pending','uploaded','reviewing','approved','rejected','expired');
create type public.payment_method_type as enum ('card_demo','cash');
create type public.payment_status     as enum ('pending','authorized_demo','cash_pending','paid_demo','refunded_demo','cancelled');
create type public.transaction_type   as enum ('earning','withdrawal','adjustment');
create type public.transaction_status as enum ('pending','completed','failed');
create type public.message_type       as enum ('text','image','location');

-- ---------- Perfiles ----------
create table public.profiles (
  id                 uuid primary key references auth.users(id) on delete cascade,
  role               public.user_role not null default 'cliente',
  full_name          text not null default '',
  phone              text,
  avatar_url         text,
  terms_accepted_at  timestamptz,
  terms_version      text,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);

create table public.technician_profiles (
  user_id             uuid primary key references public.profiles(id) on delete cascade,
  bio                 text,
  years_experience    int,
  zone                text,
  is_available        boolean not null default false,
  rating_avg          numeric(3,2) not null default 0,   -- línea base histórica + reseñas
  rating_count        int not null default 0,
  jobs_completed      int not null default 0,
  verification_status public.verification_status not null default 'not_started',
  rejection_reason    text,
  verified_at         timestamptz,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now()
);

-- ---------- Catálogo ----------
create table public.service_categories (
  id               uuid primary key default gen_random_uuid(),
  name             text not null,
  slug             text not null unique,
  icon             text,                -- nombre de Material Symbols
  description      text,
  base_price_cents int not null default 0,
  is_active        boolean not null default true,
  sort_order       int not null default 0
);

create table public.technician_specialties (
  technician_id uuid not null references public.technician_profiles(user_id) on delete cascade,
  category_id   uuid not null references public.service_categories(id) on delete cascade,
  primary key (technician_id, category_id)
);

-- ---------- Solicitudes ----------
create table public.service_requests (
  id                uuid primary key default gen_random_uuid(),
  client_id         uuid not null references public.profiles(id) on delete cascade,
  technician_id     uuid references public.profiles(id) on delete set null,
  category_id       uuid not null references public.service_categories(id),
  title             text not null,
  description       text,
  urgency           public.urgency_level not null default 'normal',
  status            public.request_status not null default 'draft',
  address_text      text,
  address_reference text,
  lat               numeric(10,7),      -- coordenadas de demostración
  lng               numeric(10,7),
  preferred_schedule text,
  subtotal_cents    int not null default 0 check (subtotal_cents >= 0),
  service_fee_cents int not null default 0 check (service_fee_cents >= 0),
  total_cents       int not null default 0 check (total_cents >= 0),
  cancel_reason     text,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  constraint totals_check check (total_cents = subtotal_cents + service_fee_cents)
);

create table public.request_attachments (
  id           uuid primary key default gen_random_uuid(),
  request_id   uuid not null references public.service_requests(id) on delete cascade,
  storage_path text not null,
  mime_type    text,
  file_size    int,
  sort_order   int not null default 0,
  created_at   timestamptz not null default now()
);

-- ---------- Verificación del técnico ----------
create table public.technician_documents (
  id               uuid primary key default gen_random_uuid(),
  technician_id    uuid not null references public.profiles(id) on delete cascade,
  doc_type         public.document_type not null,
  storage_path     text not null,
  mime_type        text,
  file_size        int,
  status           public.document_status not null default 'uploaded',
  rejection_reason text,
  expires_at       timestamptz,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  unique (technician_id, doc_type)
);

create table public.cv_demo_analysis (          -- resultado SIMULADO, etiquetado
  id                        uuid primary key default gen_random_uuid(),
  technician_id             uuid not null references public.profiles(id) on delete cascade,
  document_id               uuid references public.technician_documents(id) on delete set null,
  detected_specialties      text[] not null default '{}',
  years_experience_estimated int,
  summary                   text,
  confidence_demo           numeric(4,3),
  is_simulated              boolean not null default true,
  created_at                timestamptz not null default now()
);

-- ---------- Mensajería ----------
create table public.conversations (
  id              uuid primary key default gen_random_uuid(),
  request_id      uuid unique references public.service_requests(id) on delete cascade,
  created_by      uuid not null references public.profiles(id),
  last_message_at timestamptz default now(),
  created_at      timestamptz not null default now()
);

create table public.conversation_participants (
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  user_id         uuid not null references public.profiles(id) on delete cascade,
  last_read_at    timestamptz,
  primary key (conversation_id, user_id)
);

create table public.messages (
  id              uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  sender_id       uuid not null references public.profiles(id),
  body            text not null default '',
  message_type    public.message_type not null default 'text',
  attachment_path text,
  created_at      timestamptz not null default now()
);

-- ---------- Pagos demo ----------
create table public.payment_methods_demo (
  id          uuid primary key default gen_random_uuid(),
  owner_id    uuid not null references public.profiles(id) on delete cascade,
  method_type public.payment_method_type not null default 'card_demo',
  brand       text,          -- 'Visa' (solo marca, nunca PAN/CVV)
  last4       text,
  is_default  boolean not null default false,
  created_at  timestamptz not null default now()
);

create table public.payments (
  id               uuid primary key default gen_random_uuid(),
  request_id       uuid not null unique references public.service_requests(id) on delete cascade,
  method           public.payment_method_type not null,
  card_brand       text,
  card_last4       text,
  subtotal_cents   int not null default 0,
  service_fee_cents int not null default 0,
  total_cents      int not null default 0,
  status           public.payment_status not null default 'pending',
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);

-- ---------- Billetera ----------
create table public.payout_accounts (
  id             uuid primary key default gen_random_uuid(),
  technician_id  uuid not null references public.profiles(id) on delete cascade,
  bank_name      text not null,
  account_last4  text not null,    -- enmascarado: solo últimos 4
  is_default     boolean not null default false,
  created_at     timestamptz not null default now()
);

create table public.wallet_transactions (
  id                uuid primary key default gen_random_uuid(),
  technician_id     uuid not null references public.profiles(id) on delete cascade,
  transaction_type  public.transaction_type not null,
  amount_cents      int not null check (amount_cents > 0),
  status            public.transaction_status not null default 'pending',
  request_id        uuid references public.service_requests(id) on delete set null,
  payout_account_id uuid references public.payout_accounts(id) on delete set null,
  note              text,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);
-- un servicio no puede generar dos ingresos (idempotencia)
create unique index wallet_unique_earning_per_request
  on public.wallet_transactions (request_id)
  where transaction_type = 'earning' and request_id is not null;

-- ---------- Ubicación simulada ----------
create table public.technician_location_demo (
  id            uuid primary key default gen_random_uuid(),
  technician_id uuid not null references public.profiles(id) on delete cascade,
  request_id    uuid references public.service_requests(id) on delete cascade,
  lat           numeric(10,7) not null,
  lng           numeric(10,7) not null,
  eta_minutes   int,
  is_simulated  boolean not null default true,
  updated_at    timestamptz not null default now(),
  unique (technician_id, request_id)
);

-- ---------- Reseñas ----------
create table public.reviews (
  id            uuid primary key default gen_random_uuid(),
  request_id    uuid not null unique references public.service_requests(id) on delete cascade,
  client_id     uuid not null references public.profiles(id),
  technician_id uuid not null references public.profiles(id),
  rating        int not null check (rating between 1 and 5),
  comment       text,
  created_at    timestamptz not null default now()
);

-- ---------- Índices ----------
create index idx_requests_client      on public.service_requests (client_id, created_at desc);
create index idx_requests_technician  on public.service_requests (technician_id, created_at desc);
create index idx_requests_status      on public.service_requests (status);
create index idx_messages_conversation on public.messages (conversation_id, created_at);
create index idx_participants_user    on public.conversation_participants (user_id);
create index idx_wallet_technician    on public.wallet_transactions (technician_id, created_at desc);
create index idx_documents_technician on public.technician_documents (technician_id);
```

---

## 3. Bloque 2 — Lógica (funciones, triggers y RPC)

```sql
-- ============================================================
-- HOMELY PMV · Bloque 2: funciones, triggers y RPC
-- ============================================================

-- ¿es admin? Se lee del JWT (app_metadata), sin tocar profiles (evita recursión de RLS)
create or replace function public.is_admin()
returns boolean language sql stable as $$
  select coalesce(auth.jwt() -> 'app_metadata' ->> 'role', '') = 'admin';
$$;

-- updated_at compartido
create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end $$;

create trigger trg_profiles_updated        before update on public.profiles               for each row execute function public.set_updated_at();
create trigger trg_tp_updated              before update on public.technician_profiles    for each row execute function public.set_updated_at();
create trigger trg_requests_updated        before update on public.service_requests      for each row execute function public.set_updated_at();
create trigger trg_documents_updated       before update on public.technician_documents  for each row execute function public.set_updated_at();
create trigger trg_payments_updated        before update on public.payments              for each row execute function public.set_updated_at();
create trigger trg_wallet_updated          before update on public.wallet_transactions   for each row execute function public.set_updated_at();
create trigger trg_location_updated        before update on public.technician_location_demo for each row execute function public.set_updated_at();

-- ---------- Alta de usuario: crea perfil automáticamente ----------
-- En signUp se envía options.data = { full_name, phone, role: 'cliente'|'tecnico', terms_accepted: 'true', terms_version: 'v1' }
create or replace function public.handle_new_user()
returns trigger
language plpgsql security definer set search_path = public
as $$
declare
  v_role public.user_role;
begin
  v_role := case when lower(coalesce(new.raw_user_meta_data->>'role','')) = 'tecnico'
                 then 'tecnico' else 'cliente' end;   -- 'admin' no se autoproclama
  insert into public.profiles (id, role, full_name, phone, terms_accepted_at, terms_version)
  values (
    new.id, v_role,
    coalesce(new.raw_user_meta_data->>'full_name',''),
    new.raw_user_meta_data->>'phone',
    case when coalesce(new.raw_user_meta_data->>'terms_accepted','') = '' then null else now() end,
    new.raw_user_meta_data->>'terms_version'
  );
  if v_role = 'tecnico' then
    insert into public.technician_profiles (user_id) values (new.id);
  end if;
  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------- Guardas de perfiles ----------
-- El rol y las métricas no se editan desde la app
create or replace function public.guard_profiles()
returns trigger language plpgsql as $$
begin
  if current_user <> 'postgres' and not public.is_admin()
     and new.role is distinct from old.role then
    raise exception 'El rol no se puede cambiar desde la aplicación';
  end if;
  return new;
end $$;
create trigger trg_profiles_guard before update on public.profiles
  for each row execute function public.guard_profiles();

-- Verificación y métricas del técnico: solo avances legítimos del dueño o admin/sistema
create or replace function public.guard_technician_profiles()
returns trigger language plpgsql as $$
begin
  if current_user = 'postgres' or public.is_admin() then return new; end if;
  if new.verification_status is distinct from old.verification_status and not (
       (old.verification_status = 'not_started' and new.verification_status = 'pending_documents')
    or (old.verification_status = 'pending_documents' and new.verification_status = 'under_review')
     ) then
    raise exception 'La verificación solo la cambia el equipo de Homely';
  end if;
  if new.rating_avg   is distinct from old.rating_avg
  or new.rating_count is distinct from old.rating_count
  or new.jobs_completed is distinct from old.jobs_completed then
    raise exception 'Las métricas se calculan automáticamente';
  end if;
  return new;
end $$;
create trigger trg_tp_guard before update on public.technician_profiles
  for each row execute function public.guard_technician_profiles();

-- Documentos: el dueño no se autoaprueba; el primer documento arranca la verificación
create or replace function public.guard_technician_documents()
returns trigger language plpgsql as $$
begin
  if tg_op = 'INSERT' then
    update public.technician_profiles
       set verification_status = 'pending_documents'
     where user_id = new.technician_id
       and verification_status = 'not_started';
    return new;
  end if;
  if current_user <> 'postgres' and not public.is_admin()
     and new.status is distinct from old.status
     and not (old.status in ('rejected','expired') and new.status = 'uploaded') then
    raise exception 'Solo un administrador puede cambiar el estado de revisión del documento';
  end if;
  return new;
end $$;
create trigger trg_documents_guard after insert or update on public.technician_documents
  for each row execute function public.guard_technician_documents();

-- ---------- Máquina de estados de solicitudes ----------
-- draft → open → (assigned|accepted) → on_the_way → in_progress → completed
-- cancelable por el cliente solo antes de que el técnico esté en camino
create or replace function public.validate_request_transition()
returns trigger language plpgsql as $$
declare
  v_actor uuid := auth.uid();
begin
  -- el cliente no puede editar una solicitud en curso
  if old.status in ('accepted','on_the_way','in_progress','completed')
     and new.status = old.status
     and v_actor = old.client_id
     and current_user <> 'postgres' then
    raise exception 'La solicitud ya está en curso y no puede modificarse';
  end if;

  if new.status = old.status
     and new.technician_id is not distinct from old.technician_id then
    return new;
  end if;

  -- reasignación de técnico: solo admin o el propio técnico al aceptar
  if new.technician_id is distinct from old.technician_id
     and current_user <> 'postgres'
     and not public.is_admin()
     and v_actor is distinct from new.technician_id then
    raise exception 'No puedes reasignar el técnico de la solicitud';
  end if;

  if new.status is distinct from old.status then
    if not (
         (old.status = 'draft'       and new.status in ('open','cancelled'))
      or (old.status = 'open'        and new.status in ('assigned','accepted','cancelled'))
      or (old.status = 'assigned'    and new.status in ('accepted','cancelled'))
      or (old.status = 'accepted'    and new.status in ('on_the_way','cancelled'))
      or (old.status = 'on_the_way'  and new.status in ('in_progress'))
      or (old.status = 'in_progress' and new.status in ('completed'))
    ) then
      raise exception 'Transición de estado no válida: % -> %', old.status, new.status;
    end if;

    if new.status = 'cancelled' then
      if v_actor is distinct from old.client_id and not public.is_admin() then
        raise exception 'Solo el cliente puede cancelar la solicitud';
      end if;
    elsif new.status = 'assigned' then
      if not public.is_admin() then
        raise exception 'La asignación manual es exclusiva del administrador';
      end if;
    elsif new.status in ('accepted','on_the_way','in_progress','completed') then
      if v_actor is distinct from new.technician_id
         and current_user <> 'postgres'
         and not public.is_admin() then
        raise exception 'Solo el técnico asignado puede realizar esta acción';
      end if;
      if not exists (select 1 from public.technician_profiles tp
                      where tp.user_id = new.technician_id
                        and tp.verification_status = 'approved') then
        raise exception 'El técnico asignado no está verificado';
      end if;
    else -- draft -> open (publicar)
      if v_actor is distinct from old.client_id and not public.is_admin() then
        raise exception 'Solo el cliente puede publicar la solicitud';
      end if;
    end if;
  end if;

  return new;
end $$;
create trigger trg_request_transition before update on public.service_requests
  for each row execute function public.validate_request_transition();

-- Las solicitudes nuevas solo nacen como draft/open y sin técnico
create or replace function public.validate_request_insert()
returns trigger language plpgsql as $$
begin
  if current_user <> 'postgres' then
    if new.status not in ('draft','open') then
      raise exception 'Las solicitudes nuevas solo pueden crearse como borrador o abiertas';
    end if;
    if new.technician_id is not null then
      raise exception 'Las solicitudes nuevas no llevan técnico asignado';
    end if;
  end if;
  return new;
end $$;
create trigger trg_request_insert_guard before insert on public.service_requests
  for each row execute function public.validate_request_insert();

-- ---------- Al completar: pago demo + ingreso idempotente ----------
create or replace function public.handle_request_completed()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  if new.status = 'completed' and old.status is distinct from 'completed'
     and new.technician_id is not null then

    update public.payments
       set status = case when method = 'card_demo'
                         then 'paid_demo'::public.payment_status
                         else 'cash_pending'::public.payment_status end
     where request_id = new.id;

    -- el técnico gana el subtotal; la tarifa de servicio se queda la plataforma
    insert into public.wallet_transactions
      (technician_id, transaction_type, amount_cents, status, request_id, note)
    values
      (new.technician_id, 'earning', new.subtotal_cents,
       case when exists (select 1 from public.payments p
                          where p.request_id = new.id and p.method = 'card_demo')
            then 'completed'::public.transaction_status
            else 'pending'::public.transaction_status end,
       new.id, 'Ingreso por servicio completado')
    on conflict do nothing;   -- idempotente por índice único parcial

    update public.technician_profiles
       set jobs_completed = jobs_completed + 1
     where user_id = new.technician_id;
  end if;
  return new;
end $$;
create trigger trg_request_completed after update on public.service_requests
  for each row execute function public.handle_request_completed();

-- ---------- Mensajería: refresca last_message_at ----------
create or replace function public.handle_message_insert()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  update public.conversations
     set last_message_at = new.created_at
   where id = new.conversation_id;
  return new;
end $$;
create trigger trg_message_insert after insert on public.messages
  for each row execute function public.handle_message_insert();

-- ---------- Reseñas: métricas incrementales ----------
create or replace function public.handle_review_insert()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  update public.technician_profiles
     set rating_count = rating_count + 1,
         rating_avg   = round(((rating_avg * rating_count) + new.rating) / (rating_count + 1), 2)
   where user_id = new.technician_id;
  return new;
end $$;
create trigger trg_review_insert after insert on public.reviews
  for each row execute function public.handle_review_insert();

-- ============================================================
-- RPC (se llaman desde JS con supabase.rpc('nombre', { ... }))
-- ============================================================

-- Aceptar una solicitud de forma ATÓMICA (nadie más puede tomarla) y crear el chat
create or replace function public.accept_service_request(p_request_id uuid)
returns public.service_requests
language plpgsql security definer set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_request public.service_requests;
  v_conversation_id uuid;
begin
  if v_user is null then
    raise exception 'Debes iniciar sesión';
  end if;

  -- técnico aprobado y disponible
  if not exists (select 1 from public.technician_profiles tp
                  where tp.user_id = v_user
                    and tp.verification_status = 'approved'
                    and tp.is_available) then
    raise exception 'Debes ser un técnico verificado y disponible para aceptar solicitudes';
  end if;

  -- solicitud abierta, sin técnico y de su especialidad
  if not exists (select 1 from public.service_requests r
                  join public.technician_specialties ts
                    on ts.category_id = r.category_id and ts.technician_id = v_user
                  where r.id = p_request_id
                    and r.status = 'open'
                    and r.technician_id is null) then
    raise exception 'La solicitud ya no está disponible o no corresponde a tu especialidad';
  end if;

  update public.service_requests
     set technician_id = v_user,
         status        = 'accepted',
         updated_at    = now()
   where id = p_request_id
     and status = 'open'
     and technician_id is null
  returning * into v_request;

  if not found then
    raise exception 'La solicitud acaba de ser tomada por otro técnico';
  end if;

  insert into public.conversations (request_id, created_by)
  values (p_request_id, v_user)
  on conflict (request_id) do nothing;

  select id into v_conversation_id
    from public.conversations where request_id = p_request_id;

  insert into public.conversation_participants (conversation_id, user_id)
  values (v_conversation_id, v_request.client_id),
         (v_conversation_id, v_user)
  on conflict do nothing;

  return v_request;
end $$;

-- Técnico confirma que recibió el efectivo (cierra el pago y el ingreso demo)
create or replace function public.mark_cash_received(p_request_id uuid)
returns boolean
language plpgsql security definer set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_tech uuid;
begin
  select technician_id into v_tech
    from public.service_requests
   where id = p_request_id and status = 'completed';

  if v_tech is null or v_tech is distinct from v_user then
    raise exception 'Solo el técnico asignado puede confirmar el efectivo de este servicio';
  end if;

  update public.payments
     set status = 'paid_demo', updated_at = now()
   where request_id = p_request_id
     and method = 'cash'
     and status = 'cash_pending';

  update public.wallet_transactions
     set status = 'completed', updated_at = now()
   where request_id = p_request_id
     and transaction_type = 'earning'
     and technician_id = v_user;

  return true;
end $$;

-- Retiro demo con validación de saldo disponible
create or replace function public.request_withdrawal(p_amount_cents int, p_payout_account_id uuid default null)
returns public.wallet_transactions
language plpgsql security definer set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_in int;
  v_out int;
  v_tx public.wallet_transactions;
begin
  if v_user is null then
    raise exception 'Debes iniciar sesión';
  end if;
  if p_amount_cents is null or p_amount_cents <= 0 then
    raise exception 'Monto inválido';
  end if;

  select coalesce(sum(case when status = 'completed' then amount_cents else 0 end), 0) into v_in
    from public.wallet_transactions
   where technician_id = v_user
     and transaction_type in ('earning','adjustment');

  select coalesce(sum(amount_cents), 0) into v_out
    from public.wallet_transactions
   where technician_id = v_user
     and transaction_type = 'withdrawal'
     and status in ('pending','completed');

  if p_amount_cents > (v_in - v_out) then
    raise exception 'Saldo disponible insuficiente (demo)';
  end if;

  insert into public.wallet_transactions
    (technician_id, transaction_type, amount_cents, status, payout_account_id, note)
  values
    (v_user, 'withdrawal', p_amount_cents, 'pending', p_payout_account_id, 'Solicitud de retiro (demo)')
  returning * into v_tx;

  return v_tx;
end $$;
```

---

## 4. Bloque 3 — Seguridad RLS

```sql
-- ============================================================
-- HOMELY PMV · Bloque 3: Row Level Security
-- ============================================================

alter table public.profiles                enable row level security;
alter table public.technician_profiles     enable row level security;
alter table public.service_categories      enable row level security;
alter table public.technician_specialties  enable row level security;
alter table public.service_requests        enable row level security;
alter table public.request_attachments     enable row level security;
alter table public.technician_documents    enable row level security;
alter table public.cv_demo_analysis        enable row level security;
alter table public.conversations           enable row level security;
alter table public.conversation_participants enable row level security;
alter table public.messages                enable row level security;
alter table public.payment_methods_demo    enable row level security;
alter table public.payments                enable row level security;
alter table public.payout_accounts         enable row level security;
alter table public.wallet_transactions     enable row level security;
alter table public.technician_location_demo enable row level security;
alter table public.reviews                 enable row level security;

-- ---------- profiles ----------
create policy "profiles_select" on public.profiles for select
using (
  id = auth.uid()
  or public.is_admin()
  or exists (select 1 from public.service_requests r
              where (r.client_id = auth.uid()     and r.technician_id = profiles.id)
                 or (r.technician_id = auth.uid() and r.client_id     = profiles.id))
);
create policy "profiles_insert_self" on public.profiles for insert
with check (id = auth.uid());
create policy "profiles_update_own" on public.profiles for update
using (id = auth.uid() or public.is_admin());

-- ---------- technician_profiles (visible a usuarios autenticados: es un marketplace) ----------
create policy "tp_select" on public.technician_profiles for select
using (auth.uid() is not null);
create policy "tp_insert_own" on public.technician_profiles for insert
with check (user_id = auth.uid());
create policy "tp_update_own" on public.technician_profiles for update
using (user_id = auth.uid() or public.is_admin());

-- ---------- service_categories (públicas: landing) ----------
create policy "categories_select_all" on public.service_categories for select
using (true);

-- ---------- technician_specialties ----------
create policy "ts_select" on public.technician_specialties for select
using (auth.uid() is not null);
create policy "ts_insert_own" on public.technician_specialties for insert
with check (technician_id = auth.uid());
create policy "ts_delete_own" on public.technician_specialties for delete
using (technician_id = auth.uid());

-- ---------- service_requests ----------
-- Cliente ve las suyas; técnico ve las asignadas y las "open" compatibles con su especialidad
create policy "requests_select" on public.service_requests for select
using (
  client_id = auth.uid()
  or technician_id = auth.uid()
  or public.is_admin()
  or (
    status = 'open'
    and exists (select 1 from public.technician_profiles tp
                 where tp.user_id = auth.uid()
                   and tp.verification_status = 'approved'
                   and exists (select 1 from public.technician_specialties ts
                                where ts.technician_id = tp.user_id
                                  and ts.category_id = service_requests.category_id))
  )
);
create policy "requests_insert_own" on public.service_requests for insert
with check (client_id = auth.uid());
create policy "requests_update" on public.service_requests for update
using (
  client_id = auth.uid()
  or technician_id = auth.uid()
  or public.is_admin()
);

-- ---------- request_attachments ----------
create policy "ra_select_participants" on public.request_attachments for select
using (
  public.is_admin()
  or exists (select 1 from public.service_requests r
              where r.id = request_attachments.request_id
                and (r.client_id = auth.uid() or r.technician_id = auth.uid()))
);
create policy "ra_insert_client" on public.request_attachments for insert
with check (
  exists (select 1 from public.service_requests r
           where r.id = request_attachments.request_id
             and r.client_id = auth.uid()
             and r.status in ('draft','open'))
);

-- ---------- technician_documents ----------
create policy "td_select_own" on public.technician_documents for select
using (technician_id = auth.uid() or public.is_admin());
create policy "td_insert_own" on public.technician_documents for insert
with check (technician_id = auth.uid());
create policy "td_update_own" on public.technician_documents for update
using (technician_id = auth.uid() or public.is_admin());
create policy "td_delete_own" on public.technician_documents for delete
using (technician_id = auth.uid() or public.is_admin());

-- ---------- cv_demo_analysis ----------
create policy "cv_select_own" on public.cv_demo_analysis for select
using (technician_id = auth.uid() or public.is_admin());
create policy "cv_insert_own" on public.cv_demo_analysis for insert
with check (technician_id = auth.uid());

-- ---------- conversaciones ----------
create policy "conv_select_participant" on public.conversations for select
using (
  public.is_admin()
  or exists (select 1 from public.conversation_participants cp
              where cp.conversation_id = conversations.id
                and cp.user_id = auth.uid())
);

-- ---------- participantes (solo inserta el RPC accept_service_request) ----------
create policy "cp_select_own" on public.conversation_participants for select
using (user_id = auth.uid() or public.is_admin());
create policy "cp_update_own" on public.conversation_participants for update
using (user_id = auth.uid());

-- ---------- mensajes ----------
create policy "msg_select_participant" on public.messages for select
using (
  public.is_admin()
  or exists (select 1 from public.conversation_participants cp
              where cp.conversation_id = messages.conversation_id
                and cp.user_id = auth.uid())
);
create policy "msg_insert_participant" on public.messages for insert
with check (
  sender_id = auth.uid()
  and exists (select 1 from public.conversation_participants cp
               where cp.conversation_id = messages.conversation_id
                 and cp.user_id = auth.uid())
);

-- ---------- payment_methods_demo ----------
create policy "pm_select_own" on public.payment_methods_demo for select
using (owner_id = auth.uid());
create policy "pm_insert_own" on public.payment_methods_demo for insert
with check (owner_id = auth.uid());
create policy "pm_delete_own" on public.payment_methods_demo for delete
using (owner_id = auth.uid());

-- ---------- payments ----------
create policy "pay_select_participants" on public.payments for select
using (
  public.is_admin()
  or exists (select 1 from public.service_requests r
              where r.id = payments.request_id
                and (r.client_id = auth.uid() or r.technician_id = auth.uid()))
);
create policy "pay_insert_client" on public.payments for insert
with check (
  exists (select 1 from public.service_requests r
           where r.id = payments.request_id
             and r.client_id = auth.uid()
             and r.status in ('open','assigned','accepted'))
  and payments.status in ('pending','authorized_demo','cancelled')
);

-- ---------- payout_accounts ----------
create policy "pa_select_own" on public.payout_accounts for select
using (technician_id = auth.uid() or public.is_admin());
create policy "pa_insert_own" on public.payout_accounts for insert
with check (technician_id = auth.uid());
create policy "pa_update_own" on public.payout_accounts for update
using (technician_id = auth.uid());
create policy "pa_delete_own" on public.payout_accounts for delete
using (technician_id = auth.uid());

-- ---------- wallet_transactions (solo lectura; escriben los RPC/triggers) ----------
create policy "wt_select_own" on public.wallet_transactions for select
using (technician_id = auth.uid() or public.is_admin());

-- ---------- technician_location_demo ----------
create policy "loc_select" on public.technician_location_demo for select
using (
  technician_id = auth.uid()
  or public.is_admin()
  or exists (select 1 from public.service_requests r
              where r.id = technician_location_demo.request_id
                and (r.client_id = auth.uid() or r.technician_id = auth.uid()))
);
create policy "loc_insert_own" on public.technician_location_demo for insert
with check (technician_id = auth.uid());
create policy "loc_update_own" on public.technician_location_demo for update
using (technician_id = auth.uid());

-- ---------- reviews ----------
create policy "reviews_select_all" on public.reviews for select
using (true);
create policy "reviews_insert_client" on public.reviews for insert
with check (
  client_id = auth.uid()
  and exists (select 1 from public.service_requests r
               where r.id = reviews.request_id
                 and r.client_id = auth.uid()
                 and r.technician_id = reviews.technician_id
                 and r.status = 'completed')
);
```

---

## 5. Bloque 4 — Storage (buckets y políticas)

Convención de rutas (sin PII, predecibles):

| Bucket | Público | Ruta | Quién lee |
| --- | --- | --- | --- |
| `avatars` | Sí | `{uid}/{uuid}.jpg` | Todos |
| `service-request-attachments` | No | `req/{request_id}/{uuid}.jpg` | Cliente dueño + técnico asignado |
| `technician-documents` | No | `{uid}/{doc_type}/{uuid}.pdf` | Solo el técnico dueño (y admin) |
| `chat-attachments` | No | `conv/{conversation_id}/{uuid}.jpg` | Solo participantes |

```sql
-- ============================================================
-- HOMELY PMV · Bloque 4: buckets y políticas de Storage
-- ============================================================

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('avatars', 'avatars', true, 2097152,
   array['image/jpeg','image/png','image/webp'])
on conflict (id) do nothing;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('service-request-attachments', 'service-request-attachments', false, 5242880,
   array['image/jpeg','image/png','image/webp'])
on conflict (id) do nothing;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('technician-documents', 'technician-documents', false, 10485760,
   array['application/pdf','image/jpeg','image/png','application/msword',
         'application/vnd.openxmlformats-officedocument.wordprocessingml.document'])
on conflict (id) do nothing;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('chat-attachments', 'chat-attachments', false, 5242880,
   array['image/jpeg','image/png','image/webp'])
on conflict (id) do nothing;

-- ---------- avatars ----------
create policy "avatars_public_read" on storage.objects for select
using (bucket_id = 'avatars');

create policy "avatars_owner_upload" on storage.objects for insert
with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);

-- ---------- service-request-attachments ----------
create policy "req_att_participant_read" on storage.objects for select
using (
  bucket_id = 'service-request-attachments'
  and exists (select 1 from public.service_requests r
               where position('req/' || r.id::text || '/' in name) = 1
                 and (r.client_id = auth.uid() or r.technician_id = auth.uid()))
);

create policy "req_att_client_upload" on storage.objects for insert
with check (
  bucket_id = 'service-request-attachments'
  and exists (select 1 from public.service_requests r
               where position('req/' || r.id::text || '/' in name) = 1
                 and r.client_id = auth.uid())
);

-- ---------- technician-documents ----------
create policy "tech_docs_owner_read" on storage.objects for select
using (bucket_id = 'technician-documents' and (storage.foldername(name))[1] = auth.uid()::text);

create policy "tech_docs_owner_upload" on storage.objects for insert
with check (bucket_id = 'technician-documents' and (storage.foldername(name))[1] = auth.uid()::text);

create policy "tech_docs_owner_update" on storage.objects for update
using (bucket_id = 'technician-documents' and (storage.foldername(name))[1] = auth.uid()::text);

-- ---------- chat-attachments ----------
create policy "chat_att_participant_read" on storage.objects for select
using (
  bucket_id = 'chat-attachments'
  and exists (select 1 from public.conversation_participants cp
               where cp.user_id = auth.uid()
                 and position('conv/' || cp.conversation_id::text || '/' in name) = 1)
);

create policy "chat_att_participant_upload" on storage.objects for insert
with check (
  bucket_id = 'chat-attachments'
  and exists (select 1 from public.conversation_participants cp
               where cp.user_id = auth.uid()
                 and position('conv/' || cp.conversation_id::text || '/' in name) = 1)
);
```

> Los documentos privados **nunca** se muestran con URL pública: se usa `createSignedUrl(path, 60)` desde JS.

---

## 6. Bloque 5 — Realtime y permisos SQL

```sql
-- ============================================================
-- HOMELY PMV · Bloque 5: Realtime + grants
-- ============================================================

-- Tablas en tiempo real (mensajes del chat, estado de la solicitud, ubicación demo).
-- Si tu plan/versión no lo permite, omite estas líneas: la app funcionará con refetch.
alter publication supabase_realtime add table public.messages;
alter publication supabase_realtime add table public.service_requests;
alter publication supabase_realtime add table public.technician_location_demo;

-- Permisos: anon solo lee lo público; authenticated opera todo (filtrado por RLS)
grant usage on schema public to anon, authenticated;
grant select on public.service_categories to anon;
grant select on public.reviews to anon;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant execute on all functions in schema public to authenticated;
```

---

## 7. Usuarios demo (Authentication)

1. Ve a **Authentication → Users → Add user → Create new user** y crea estas tres cuentas. Marca **Auto Confirm User** en todas (contraseña de desarrollo: `Demo1234!`):

| Email | Rol esperado | Uso en la demo |
| --- | --- | --- |
| `cliente.demo@homely.dev` | cliente | Dashboard, solicitudes, chat, historial |
| `tecnico.demo@homely.dev` | técnico aprobado | Recibe/acepta solicitudes, billetera |
| `tecnico.pendiente@homely.dev` | técnico en revisión | Onboarding y verificación |

2. En **Authentication → Providers → Email**, desactiva **Confirm email** (así el registro del PMV entra directo, sin configurar SMTP).

> El trigger `on_auth_user_created` (Bloque 2) crea el `profile` automáticamente al registrar cada usuario. El Bloque 6 corrige roles y datos semilla.

---

## 8. Bloque 6 — Datos semilla

```sql
-- ============================================================
-- HOMELY PMV · Bloque 6: seed (ejecutar DESPUÉS de crear los usuarios demo)
-- ============================================================

do $$
declare
  v_cliente   uuid := (select id from auth.users where email = 'cliente.demo@homely.dev');
  v_tecnico   uuid := (select id from auth.users where email = 'tecnico.demo@homely.dev');
  v_pendiente uuid := (select id from auth.users where email = 'tecnico.pendiente@homely.dev');

  cat_elec uuid := 'a1000000-0000-0000-0000-000000000001';
  cat_plom uuid := 'a1000000-0000-0000-0000-000000000002';
  cat_limp uuid := 'a1000000-0000-0000-0000-000000000003';
  cat_clim uuid := 'a1000000-0000-0000-0000-000000000004';
  cat_pint uuid := 'a1000000-0000-0000-0000-000000000005';
  cat_alba uuid := 'a1000000-0000-0000-0000-000000000006';

  req_activa uuid := 'a2000000-0000-0000-0000-000000000001';  -- fuga de agua, on_the_way
  req_abierta uuid := 'a2000000-0000-0000-0000-000000000002'; -- eléctrica, open
  req_historial uuid := 'a2000000-0000-0000-0000-000000000003'; -- ventilador, completed
  req_efectivo uuid := 'a2000000-0000-0000-0000-000000000004'; -- presión agua, completed + efectivo pendiente

  conv_demo uuid := 'a3000000-0000-0000-0000-000000000001';
  payout_id uuid;
begin
  if v_cliente is null or v_tecnico is null or v_pendiente is null then
    raise notice 'FALTA: crea primero los 3 usuarios demo en Authentication > Users.';
    return;
  end if;

  -- ---------- categorías ----------
  insert into public.service_categories (id, name, slug, icon, description, base_price_cents, sort_order) values
    (cat_elec,'Electricidad','electricidad','bolt','Instalaciones y reparaciones eléctricas',2800,1),
    (cat_plom,'Plomería','plomeria','water_drop','Fugas, tuberías y accesorios',3500,2),
    (cat_limp,'Limpieza','limpieza','cleaning_services','Limpieza general y profunda',3000,3),
    (cat_clim,'Aire acondicionado','climatizacion','ac_unit','Instalación y mantenimiento de climatización',4500,4),
    (cat_pint,'Pintura','pintura','format_paint','Pintura interior y exterior',2500,5),
    (cat_alba,'Albañilería','albanileria','construction','Reparaciones y mantenimiento general',3000,6)
  on conflict (slug) do update
    set name = excluded.name, icon = excluded.icon, description = excluded.description,
        base_price_cents = excluded.base_price_cents, sort_order = excluded.sort_order,
        is_active = true;

  -- ---------- perfiles ----------
  insert into public.profiles (id, role, full_name, phone, terms_accepted_at, terms_version) values
    (v_cliente,  'cliente','Ana Martínez','+503 7000-0001', now(), 'v1'),
    (v_tecnico,  'tecnico','Carlos Mendoza','+503 7000-0002', now(), 'v1'),
    (v_pendiente,'tecnico','Luis Herrera','+503 7000-0003', now(), 'v1')
  on conflict (id) do update
    set role = excluded.role, full_name = excluded.full_name, phone = excluded.phone,
        terms_accepted_at = excluded.terms_accepted_at, terms_version = excluded.terms_version;

  -- ---------- técnico demo: Carlos (aprobado, disponible) ----------
  insert into public.technician_profiles
    (user_id, bio, years_experience, zone, is_available,
     rating_avg, rating_count, jobs_completed, verification_status, verified_at)
  values
    (v_tecnico,
     'Plomero y electricista con más de 10 años de experiencia. Trabajos garantizados y trato amable.',
     10, 'San Salvador y alrededores', true,
     4.90, 120, 45, 'approved', now())
  on conflict (user_id) do update
    set bio = excluded.bio, years_experience = excluded.years_experience, zone = excluded.zone,
        is_available = excluded.is_available, rating_avg = excluded.rating_avg,
        rating_count = excluded.rating_count, jobs_completed = excluded.jobs_completed,
        verification_status = excluded.verification_status, verified_at = excluded.verified_at;

  insert into public.technician_specialties (technician_id, category_id) values
    (v_tecnico, cat_plom), (v_tecnico, cat_elec)
  on conflict do nothing;

  -- ---------- técnico pendiente: Luis (en revisión, para el onboarding) ----------
  insert into public.technician_profiles
    (user_id, bio, years_experience, zone, is_available, verification_status)
  values
    (v_pendiente, 'Electricista en proceso de verificación.', 4, 'La Libertad', false, 'under_review')
  on conflict (user_id) do update
    set bio = excluded.bio, zone = excluded.zone, is_available = false,
        verification_status = excluded.verification_status;

  insert into public.technician_specialties (technician_id, category_id) values
    (v_pendiente, cat_elec)
  on conflict do nothing;

  -- documentos de Luis (metadatos; los archivos reales se suben desde la app)
  insert into public.technician_documents (technician_id, doc_type, storage_path, mime_type, status) values
    (v_pendiente,'cv',        v_pendiente::text || '/cv/demo-cv.pdf','application/pdf','reviewing'),
    (v_pendiente,'dui_front', v_pendiente::text || '/dui_front/demo-dui-frente.jpg','image/jpeg','reviewing'),
    (v_pendiente,'dui_back',  v_pendiente::text || '/dui_back/demo-dui-reverso.jpg','image/jpeg','reviewing')
  on conflict (technician_id, doc_type) do update
    set status = excluded.status, storage_path = excluded.storage_path;

  -- análisis de CV simulado (etiquetado como demo)
  insert into public.cv_demo_analysis
    (technician_id, document_id, detected_specialties, years_experience_estimated, summary, confidence_demo)
  select v_pendiente, id,
         array['Instalaciones eléctricas','Mantenimiento preventivo'], 4,
         'Perfil compatible con electricidad residencial. Resultado generado para demostración.',
         0.82
    from public.technician_documents
   where technician_id = v_pendiente and doc_type = 'cv'
   limit 1;

  -- ---------- solicitudes ----------
  insert into public.service_requests
    (id, client_id, technician_id, category_id, title, description, urgency, status,
     address_text, address_reference, lat, lng, preferred_schedule,
     subtotal_cents, service_fee_cents, total_cents)
  values
    (req_activa, v_cliente, v_tecnico, cat_plom,
     'Reparación de Fuga de Agua',
     'Fuga en el fregadero de la cocina; gotea constante bajo la tarja.',
     'high','on_the_way',
     'Colonia Escalón, San Salvador','Casa azul con portón negro, 2 cuadras al norte del parque.',
     13.7083000, -89.2351000, 'Lo antes posible', 3500, 250, 3750),

    (req_abierta, v_cliente, null, cat_elec,
     'Reparación Eléctrica General',
     'Los breakers se botan al encender la plancha y dos tomacorrientes no funcionan.',
     'normal','open',
     'Colonia Escalón, San Salvador','Mismo domicilio habitual.',
     13.7090000, -89.2345000, 'Hoy por la tarde', 2800, 250, 3050),

    (req_historial, v_cliente, v_tecnico, cat_elec,
     'Instalación de Ventilador de Techo',
     'Instalación de ventilador de techo en sala ya cableada.',
     'normal','completed',
     'Colonia Escalón, San Salvador', null,
     13.7084000, -89.2349000, 'Flexible', 4500, 250, 4750),

    (req_efectivo, v_cliente, v_tecnico, cat_plom,
     'Revisión de Presión de Agua',
     'La presión de agua de toda la casa bajó desde la semana pasada.',
     'normal','completed',
     'Colonia Escalón, San Salvador', null,
     13.7082000, -89.2350000, 'Fin de semana', 6000, 300, 6300)
  on conflict (id) do update
    set status = excluded.status, technician_id = excluded.technician_id,
        subtotal_cents = excluded.subtotal_cents, service_fee_cents = excluded.service_fee_cents,
        total_cents = excluded.total_cents;

  -- ---------- pagos demo ----------
  insert into public.payments
    (request_id, method, card_brand, card_last4, subtotal_cents, service_fee_cents, total_cents, status)
  values
    (req_activa,   'card_demo','Visa','4242', 3500, 250, 3750, 'authorized_demo'),
    (req_abierta,  'cash',      null,  null,   2800, 250, 3050, 'pending'),
    (req_historial,'card_demo','Visa','4242', 4500, 250, 4750, 'paid_demo'),
    (req_efectivo, 'cash',      null,  null,   6000, 300, 6300, 'cash_pending')
  on conflict (request_id) do update
    set status = excluded.status;

  -- tarjeta demo guardada del cliente (solo marca + últimos 4)
  insert into public.payment_methods_demo (owner_id, method_type, brand, last4, is_default)
  values (v_cliente, 'card_demo', 'Visa', '4242', true);

  -- ---------- billetera de Carlos ----------
  insert into public.payout_accounts (technician_id, bank_name, account_last4, is_default)
  values (v_tecnico, 'Banco Nacional', '4242', true)
  on conflict do nothing;

  select id into payout_id from public.payout_accounts
   where technician_id = v_tecnico order by created_at limit 1;

  -- disponible = 90500 (ajuste histórico) + 4500 (ingreso) - 10000 (retiro) = 85000 = $850.00
  -- pendiente = 6000 = $60.00 (efectivo de req_efectivo)
  insert into public.wallet_transactions
    (technician_id, transaction_type, amount_cents, status, request_id, payout_account_id, note)
  values
    (v_tecnico,'adjustment', 90500, 'completed', null, null, 'Saldo histórico de demostración'),
    (v_tecnico,'withdrawal', 10000, 'completed', null, payout_id, 'Retiro demo completado'),
    (v_tecnico,'earning',    4500,  'completed', req_historial, null, 'Ingreso por servicio completado'),
    (v_tecnico,'earning',    6000,  'pending',   req_efectivo,  null, 'Ingreso por servicio (efectivo pendiente)')
  on conflict do nothing;

  -- ---------- chat de la solicitud activa ----------
  insert into public.conversations (id, request_id, created_by)
  values (conv_demo, req_activa, v_cliente)
  on conflict (request_id) do nothing;

  insert into public.conversation_participants (conversation_id, user_id) values
    (conv_demo, v_cliente), (conv_demo, v_tecnico)
  on conflict do nothing;

  insert into public.messages (conversation_id, sender_id, body, message_type) values
    (conv_demo, v_cliente, 'Hola Carlos, ¿podría confirmar la visita de hoy?', 'text'),
    (conv_demo, v_tecnico, '¡Claro! Ya voy en camino, llego en unos 12 minutos.', 'text');

  -- ---------- ubicación demo del técnico en camino ----------
  insert into public.technician_location_demo (technician_id, request_id, lat, lng, eta_minutes)
  values (v_tecnico, req_activa, 13.7120000, -89.2310000, 12)
  on conflict (technician_id, request_id) do update
    set lat = excluded.lat, lng = excluded.lng, eta_minutes = excluded.eta_minutes, updated_at = now();

  -- ---------- reseña del historial ----------
  insert into public.reviews (request_id, client_id, technician_id, rating, comment) values
    (req_historial, v_cliente, v_tecnico, 5,
     'Puntual, ordenado y explicó todo el trabajo. ¡Recomendado!')
  on conflict (request_id) do nothing;

  raise notice 'Seed completado.';
end $$;
```

---

## 9. Administración de demo (opcional)

Para revisar/aprobar verificaciones sin construir interfaz admin, crea `admin.demo@homely.dev` en Authentication y ejecuta:

```sql
-- promover a admin (se lee del JWT, no de profiles)
update auth.users
   set raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb) || '{"role":"admin"}'::jsonb
 where email = 'admin.demo@homely.dev';
```

Acciones de demo frecuentes (desde SQL Editor o con la cuenta admin):

```sql
-- aprobar al técnico pendiente
update public.technician_profiles
   set verification_status = 'approved', verified_at = now(), rejection_reason = null
 where user_id = (select id from auth.users where email = 'tecnico.pendiente@homely.dev');

-- rechazar con razón estructurada
update public.technician_profiles
   set verification_status = 'rejected', rejection_reason = 'El DUI está ilegible.'
 where user_id = (select id from auth.users where email = 'tecnico.pendiente@homely.dev');

-- marcar un retiro como completado (simulación de transferencia)
update public.wallet_transactions
   set status = 'completed'
 where id = 'PON-EL-ID-DE-LA-TRANSACCION';
```

---

## 10. Verificación rápida

Ejecuta en SQL Editor y compara los valores esperados:

```sql
select
  (select count(*) from public.service_categories)     as categorias,     -- 6
  (select count(*) from public.profiles)               as perfiles,       -- 3
  (select count(*) from public.technician_profiles)    as tecnicos,       -- 2
  (select count(*) from public.service_requests)       as solicitudes,    -- 4
  (select count(*) from public.payments)               as pagos,          -- 4
  (select count(*) from public.wallet_transactions)    as transacciones,  -- 4
  (select count(*) from public.conversations)          as conversaciones, -- 1
  (select count(*) from public.messages)               as mensajes,       -- 2
  (select count(*) from public.reviews)                as resenas;        -- 1

-- saldo del técnico demo: disponible = 85000 ($850.00), pendiente = 6000 ($60.00)
select
  sum(case when transaction_type in ('earning','adjustment') and status = 'completed'
           then amount_cents else 0 end)
  - sum(case when transaction_type = 'withdrawal' and status in ('pending','completed')
             then amount_cents else 0 end) as disponible_cents,
  sum(case when transaction_type = 'earning' and status = 'pending'
           then amount_cents else 0 end)   as pendiente_cents
from public.wallet_transactions
where technician_id = (select id from auth.users where email = 'tecnico.demo@homely.dev');
```

Las pruebas de acceso cruzado (cliente no ve zona técnica, técnico no ve solicitudes ajenas, etc.) se hacen con la app y dos sesiones; quedan para la fase de QA del PMV.

---

## 11. Conexión desde el frontend (fase siguiente)

Copia **Settings → API → Project URL** y **anon public** y crea este archivo en el repo de la app:

```js
// js/config.js — claves PÚBLICAS por diseño; la protección real es RLS.
// NUNCA pongas la service_role key aquí (ni en ningún archivo del frontend).
export const SUPABASE_URL = 'https://TUPROYECTO.supabase.co';
export const SUPABASE_ANON_KEY = 'PEGA-AQUI-LA-ANON-KEY';

export const APP = {
  name: 'Homely',
  currency: 'USD',
  termsVersion: 'v1',
};
```

Notas para el despliegue en GitHub Pages:

- Librería: `@supabase/supabase-js` v2 (por CDN o bundler ligero).
- **Authentication → URL Configuration → Site URL**: `https://TU-USUARIO.github.io` (cuando exista el repo).
- Formatear dinero en centavos: `$37.50` = `3750 / 100` (sin `float`).
- RPC clave desde JS: `supabase.rpc('accept_service_request', { p_request_id: id })`.
- Documentos privados siempre con `createSignedUrl(path, 60)`.

---

## Apéndice — Referencia rápida

### Máquina de estados de `service_requests`

```text
draft ──▶ open ──▶ assigned* ──▶ accepted ──▶ on_the_way ──▶ in_progress ──▶ completed
  │         │          │            │
  └──▶ cancelled ◀─────┴────────────┘   (solo el cliente, antes de que el técnico esté en camino)

* assigned = asignación manual por admin. El flujo normal usa accept_service_request: open → accepted (atómico).
```

### Estados de verificación y documentos

```text
technician_profiles.verification_status:
  not_started → pending_documents → under_review → approved | rejected

technician_documents.status:
  uploaded → reviewing → approved | rejected | expired   (cambios de revisión solo por admin/sistema)
```

### Fórmulas del PMV

| Concepto | Fórmula |
| --- | --- |
| Total a pagar | `subtotal_cents + service_fee_cents` (constraint en BD) |
| Ingreso del técnico | `subtotal_cents` del servicio completado |
| Saldo disponible | `Σ completados (earning + adjustment) − Σ (pending + completed) de withdrawal` |
| Rating | incremental: `(rating_avg * rating_count + nueva) / (rating_count + 1)` |
| Pago con tarjeta demo | `authorized_demo` → al completar → `paid_demo` |
| Pago en efectivo | `pending` → al completar → `cash_pending` → `mark_cash_received()` → `paid_demo` |

### Reglas de negocio ya blindadas en BD

1. Nadie crea solicitudes en estado avanzado ni con técnico preasignado (`trg_request_insert_guard`).
2. Solo el técnico asignado y verificado avanza `accepted → on_the_way → in_progress → completed`.
3. Dos técnicos no pueden tomar la misma solicitud (RPC atómico + `status = 'open'` + `technician_id is null`).
4. Un servicio completado no genera ingresos duplicados (índice único parcial + `on conflict do nothing`).
5. El técnico no se autoaprueba documentos ni verificación; el rol no se cambia desde la app.
6. Retiros validados contra saldo disponible; el cliente no puede editar solicitudes en curso.
7. Chat y adjuntos solo entre participantes; documentos privados solo con URL firmada temporal.
