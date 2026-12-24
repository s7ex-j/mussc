-- Se aplica una sola vez en un proyecto nuevo de Supabase.
-- Las tablas no tienen políticas a propósito: nadie las toca directo, solo por las funciones, que piden el código o la clave del grupo.
create table public.grupos (id uuid primary key default gen_random_uuid(), codigo text not null unique, clave text not null unique, datos jsonb not null, creado timestamptz not null default now(), act timestamptz not null default now());
create table public.items (grupo uuid not null references public.grupos(id) on delete cascade, tipo text not null check (tipo in ('cancion','fecha')), id text not null check (length(id) between 1 and 40), datos jsonb not null, act timestamptz not null default now(), primary key (grupo, tipo, id));
alter table public.grupos enable row level security;
alter table public.items enable row level security;
revoke all on public.grupos, public.items from anon, authenticated;

create or replace function public.crear_grupo(p_datos jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_cod text; v_cla text; v_id uuid;
begin
  if coalesce(length(trim(p_datos->>'nombre')),0) = 0 then raise exception 'sin nombre'; end if;
  if pg_column_size(p_datos) > 400000 then raise exception 'muy grande'; end if;
  if (select count(*) from public.grupos where creado > now() - interval '1 hour') >= 40 then raise exception 'espera un momento'; end if;
  v_cod := translate(encode(extensions.gen_random_bytes(9),'base64'),'+/=','xyz');
  v_cla := translate(encode(extensions.gen_random_bytes(21),'base64'),'+/=','xyz');
  insert into public.grupos(codigo, clave, datos) values (v_cod, v_cla, p_datos) returning id into v_id;
  return jsonb_build_object('id', v_id, 'codigo', v_cod, 'clave', v_cla);
end $$;

create or replace function public.abrir_grupo(p_codigo text) returns jsonb language plpgsql security definer stable set search_path = '' as $$
declare g public.grupos;
begin
  select * into g from public.grupos where codigo = p_codigo or clave = p_codigo;
  if not found then return null; end if;
  return jsonb_build_object('id', g.id, 'codigo', g.codigo, 'edita', g.clave = p_codigo, 'datos', g.datos,
    'items', coalesce((select jsonb_agg(jsonb_build_object('tipo', i.tipo, 'id', i.id, 'datos', i.datos)) from public.items i where i.grupo = g.id), '[]'::jsonb));
end $$;

create or replace function public.guardar_grupo(p_clave text, p_datos jsonb) returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if coalesce(length(trim(p_datos->>'nombre')),0) = 0 then raise exception 'sin nombre'; end if;
  if pg_column_size(p_datos) > 400000 then raise exception 'muy grande'; end if;
  update public.grupos set datos = p_datos, act = now() where clave = p_clave;
  return found;
end $$;

create or replace function public.guardar_item(p_clave text, p_tipo text, p_id text, p_datos jsonb) returns boolean language plpgsql security definer set search_path = '' as $$
declare v uuid;
begin
  select id into v from public.grupos where clave = p_clave;
  if v is null then return false; end if;
  if p_datos is null then delete from public.items where grupo = v and tipo = p_tipo and id = p_id; return true; end if;
  if pg_column_size(p_datos) > 1500000 then raise exception 'muy grande'; end if;
  if (select count(*) from public.items where grupo = v) >= 1500 then raise exception 'grupo lleno'; end if;
  insert into public.items(grupo, tipo, id, datos) values (v, p_tipo, p_id, p_datos) on conflict (grupo, tipo, id) do update set datos = excluded.datos, act = now();
  return true;
end $$;

create or replace function public.borrar_grupo(p_clave text) returns boolean language plpgsql security definer set search_path = '' as $$
begin delete from public.grupos where clave = p_clave; return found; end $$;

revoke execute on function public.crear_grupo(jsonb), public.abrir_grupo(text), public.guardar_grupo(text,jsonb), public.guardar_item(text,text,text,jsonb), public.borrar_grupo(text) from public;
grant execute on function public.crear_grupo(jsonb), public.abrir_grupo(text), public.guardar_grupo(text,jsonb), public.guardar_item(text,text,text,jsonb), public.borrar_grupo(text) to anon, authenticated;
