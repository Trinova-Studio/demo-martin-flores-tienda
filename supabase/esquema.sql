-- =====================================================================
-- Martín Flores · Cuentas de cliente (Supabase)
-- Pegar entero en Supabase → SQL Editor → New query → Run.
-- Se puede ejecutar más de una vez: borra y vuelve a crear las funciones
-- y las reglas, pero NO borra datos de las tablas que ya existan.
--
-- Seguridad (RLS = Row Level Security):
--   · Cada cliente solo ve y cambia SUS datos: perfil, direcciones,
--     carrito, favoritos y pedidos.
--   · Cualquiera (también sin cuenta) puede CREAR un pedido, pero no
--     leer pedidos ajenos.
--   · La tienda (perfiles.es_tienda = true) ve todos los pedidos y
--     clientes y solo puede cambiar el ESTADO de un pedido.
--   · Nadie puede darse permisos de tienda a sí mismo desde la web.
-- Importes en céntimos (1295 = 12,95 €), como en la web.
-- =====================================================================

-- ---------- Tablas ----------------------------------------------------

create table if not exists public.perfiles (
  id         uuid primary key references auth.users (id) on delete cascade,
  email      text,
  nombre     text check (char_length(nombre) <= 120),
  telefono   text check (char_length(telefono) <= 30),
  es_tienda  boolean not null default false,
  acepta_privacidad timestamptz,
  creado     timestamptz not null default now()
);

create table if not exists public.direcciones (
  id         uuid primary key default gen_random_uuid(),
  usuario    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  etiqueta   text check (char_length(etiqueta) <= 40),
  nombre     text not null check (char_length(nombre) between 2 and 120),
  telefono   text check (char_length(telefono) <= 30),
  direccion  text not null check (char_length(direccion) between 5 and 200),
  cp         text not null check (cp ~ '^[0-9]{5}$'),
  ciudad     text not null check (char_length(ciudad) between 2 and 80),
  principal  boolean not null default false,
  creado     timestamptz not null default now()
);
create index if not exists direcciones_usuario on public.direcciones (usuario);

create table if not exists public.carritos (
  usuario     uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  lineas      jsonb not null default '[]'::jsonb
              check (jsonb_typeof(lineas) = 'array' and jsonb_array_length(lineas) <= 200),
  actualizado timestamptz not null default now()
);

create table if not exists public.favoritos (
  usuario   uuid not null default auth.uid() references auth.users (id) on delete cascade,
  producto  integer not null,
  creado    timestamptz not null default now(),
  primary key (usuario, producto)
);

create table if not exists public.pedidos (
  id          uuid primary key default gen_random_uuid(),
  numero      text not null unique check (numero ~ '^MF-[0-9A-Z]{6,12}$'),
  usuario     uuid references auth.users (id) on delete set null,
  nombre      text not null check (char_length(nombre) between 2 and 120),
  email       text not null check (char_length(email) between 5 and 200),
  telefono    text not null check (char_length(telefono) between 9 and 30),
  entrega     text not null check (entrega in ('recogida', 'envio')),
  direccion   jsonb,
  notas       text check (char_length(notas) <= 1000),
  lineas      jsonb not null
              check (jsonb_typeof(lineas) = 'array' and jsonb_array_length(lineas) between 1 and 200),
  subtotal    integer not null check (subtotal >= 0),
  envio       integer not null default 0 check (envio >= 0),
  total       integer not null check (total >= 0),
  estado      text not null default 'recibido'
              check (estado in ('recibido', 'preparando', 'listo', 'enviado', 'entregado', 'cancelado')),
  creado      timestamptz not null default now(),
  actualizado timestamptz not null default now()
);
create index if not exists pedidos_usuario on public.pedidos (usuario);
create index if not exists pedidos_creado on public.pedidos (creado desc);

-- ---------- Funciones -------------------------------------------------

-- ¿El usuario conectado es la tienda? (se usa dentro de las reglas)
create or replace function public.es_tienda()
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select es_tienda from public.perfiles where id = auth.uid()), false);
$$;

-- Al crearse una cuenta, se crea su perfil (nombre y consentimiento del registro)
create or replace function public.crear_perfil()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.perfiles (id, email, nombre, acepta_privacidad)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data ->> 'nombre', new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name'),
    nullif(new.raw_user_meta_data ->> 'acepta_privacidad', '')::timestamptz
  )
  on conflict (id) do nothing;
  return new;
end $$;

drop trigger if exists al_crear_usuario on auth.users;
create trigger al_crear_usuario
  after insert on auth.users
  for each row execute function public.crear_perfil();

-- Fecha de la última actualización de un pedido
create or replace function public.tocar_pedido()
returns trigger language plpgsql as $$
begin
  new.actualizado := now();
  return new;
end $$;

drop trigger if exists al_cambiar_pedido on public.pedidos;
create trigger al_cambiar_pedido
  before update on public.pedidos
  for each row execute function public.tocar_pedido();

-- Une a la cuenta los pedidos hechos como invitado con el mismo correo.
-- Es seguro porque para entrar hay que haber confirmado el correo.
create or replace function public.reclamar_pedidos()
returns integer language plpgsql security definer set search_path = public as $$
declare n integer;
begin
  if auth.uid() is null or coalesce(auth.jwt() ->> 'email', '') = '' then
    return 0;
  end if;
  update public.pedidos
     set usuario = auth.uid()
   where usuario is null
     and lower(email) = lower(auth.jwt() ->> 'email');
  get diagnostics n = row_count;
  return n;
end $$;

-- Borra la cuenta del usuario conectado (derecho de supresión, RGPD).
-- Se borran perfil, direcciones, carrito y favoritos; los pedidos se
-- conservan sin vincular a la cuenta (obligación contable y fiscal).
create or replace function public.borrar_mi_cuenta()
returns void language plpgsql security definer set search_path = public, auth as $$
begin
  if auth.uid() is null then
    raise exception 'No hay sesión';
  end if;
  delete from auth.users where id = auth.uid();
end $$;

revoke all on function public.reclamar_pedidos() from public, anon;
revoke all on function public.borrar_mi_cuenta() from public, anon;
grant execute on function public.reclamar_pedidos() to authenticated;
grant execute on function public.borrar_mi_cuenta() to authenticated;
grant execute on function public.es_tienda() to authenticated;

-- ---------- Permisos de tabla (lo mínimo) -----------------------------

revoke all on public.perfiles, public.direcciones, public.carritos, public.favoritos, public.pedidos from anon, authenticated;

grant select on public.perfiles to authenticated;
grant update (nombre, telefono) on public.perfiles to authenticated;      -- nunca es_tienda
grant select, insert, update, delete on public.direcciones to authenticated;
grant select, insert, update, delete on public.carritos to authenticated;
grant select, insert, delete on public.favoritos to authenticated;
grant insert on public.pedidos to anon, authenticated;                    -- comprar sin cuenta
grant select on public.pedidos to authenticated;
grant update (estado) on public.pedidos to authenticated;                 -- solo la tienda (ver regla)

-- ---------- Reglas RLS ------------------------------------------------

alter table public.perfiles    enable row level security;
alter table public.direcciones enable row level security;
alter table public.carritos    enable row level security;
alter table public.favoritos   enable row level security;
alter table public.pedidos     enable row level security;

drop policy if exists "perfil: el propio o la tienda" on public.perfiles;
create policy "perfil: el propio o la tienda" on public.perfiles
  for select to authenticated using (id = auth.uid() or public.es_tienda());

drop policy if exists "perfil: editar el propio" on public.perfiles;
create policy "perfil: editar el propio" on public.perfiles
  for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

drop policy if exists "direcciones: las propias" on public.direcciones;
create policy "direcciones: las propias" on public.direcciones
  for all to authenticated using (usuario = auth.uid()) with check (usuario = auth.uid());

drop policy if exists "carrito: el propio" on public.carritos;
create policy "carrito: el propio" on public.carritos
  for all to authenticated using (usuario = auth.uid()) with check (usuario = auth.uid());

drop policy if exists "favoritos: los propios" on public.favoritos;
create policy "favoritos: los propios" on public.favoritos
  for all to authenticated using (usuario = auth.uid()) with check (usuario = auth.uid());

drop policy if exists "pedidos: crear" on public.pedidos;
create policy "pedidos: crear" on public.pedidos
  for insert to anon, authenticated
  with check (estado = 'recibido' and (usuario is null or usuario = auth.uid()));

drop policy if exists "pedidos: ver los propios o la tienda" on public.pedidos;
create policy "pedidos: ver los propios o la tienda" on public.pedidos
  for select to authenticated using (usuario = auth.uid() or public.es_tienda());

drop policy if exists "pedidos: la tienda cambia el estado" on public.pedidos;
create policy "pedidos: la tienda cambia el estado" on public.pedidos
  for update to authenticated using (public.es_tienda()) with check (public.es_tienda());

-- ---------- Dar acceso al panel a la cuenta de la tienda --------------
-- 1) Crea la cuenta desde la web (icono de la persona → Crear cuenta).
-- 2) Cambia el correo de abajo por el de esa cuenta y ejecuta SOLO esta línea:
-- update public.perfiles set es_tienda = true where email = 'correo-de-la-tienda@ejemplo.com';
