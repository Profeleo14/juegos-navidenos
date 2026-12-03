-- ============================================================================
-- JUEGOS NAVIDEÑOS - Script Completo de Base de Datos para Supabase
-- Incluye: Tablas, Índices, Triggers, Políticas RLS, RPCs Atómicas y Realtime
-- Ejecutar completo en el SQL Editor de Supabase
-- ============================================================================

-- Extensión para UUIDs
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ============================================================================
-- 1. TABLAS PRINCIPALES
-- ============================================================================

-- 1.1 Usuarios (vinculada a auth.users de Supabase)
CREATE TABLE IF NOT EXISTS public.usuarios (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email text NOT NULL UNIQUE,
  nombres text NOT NULL,
  apellidos text NOT NULL,
  apodo text,
  rol text NOT NULL DEFAULT 'JUGADOR' CHECK (rol IN ('ADMIN', 'JUGADOR')),
  activo boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 1.2 Equipos
CREATE TABLE IF NOT EXISTS public.equipos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  nombre text NOT NULL UNIQUE,
  color text NOT NULL DEFAULT '#c1121f',
  icono text NOT NULL DEFAULT '🎄',
  orden_turno integer NOT NULL DEFAULT 0,
  posicion_actual integer NOT NULL DEFAULT 0 CHECK (posicion_actual >= 0 AND posicion_actual <= 60),
  activo boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 1.3 Relación Equipos - Jugadores (garantiza 1 solo equipo por jugador)
CREATE TABLE IF NOT EXISTS public.equipo_jugadores (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  equipo_id uuid NOT NULL REFERENCES public.equipos(id) ON DELETE CASCADE,
  usuario_id uuid NOT NULL UNIQUE REFERENCES public.usuarios(id) ON DELETE CASCADE,
  participo_en_ciclo boolean NOT NULL DEFAULT false,
  es_ultimo_representante boolean NOT NULL DEFAULT false,
  total_participaciones integer NOT NULL DEFAULT 0,
  asignado_en timestamptz NOT NULL DEFAULT now()
);

-- 1.4 Premios
CREATE TABLE IF NOT EXISTS public.premios (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  nombre text NOT NULL,
  descripcion text,
  es_premio_meta boolean NOT NULL DEFAULT false,
  entregado boolean NOT NULL DEFAULT false,
  veces_entregado integer NOT NULL DEFAULT 0,
  ganador_usuario_id uuid REFERENCES public.usuarios(id) ON DELETE SET NULL,
  ganador_equipo_id uuid REFERENCES public.equipos(id) ON DELETE SET NULL,
  entregado_en timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 1.5 Juegos
CREATE TABLE IF NOT EXISTS public.juegos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  titulo text NOT NULL,
  instrucciones text NOT NULL,
  premio_id uuid REFERENCES public.premios(id) ON DELETE SET NULL,
  apariciones_tablero integer NOT NULL DEFAULT 1 CHECK (apariciones_tablero IN (1, 2)),
  activo boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 1.6 Partidas
CREATE TABLE IF NOT EXISTS public.partidas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  nombre text NOT NULL DEFAULT 'Partida Navideña',
  estado text NOT NULL DEFAULT 'PREPARACION' CHECK (estado IN ('PREPARACION', 'EN_CURSO', 'PAUSADA', 'FINALIZADA')),
  equipo_turno_actual_id uuid REFERENCES public.equipos(id) ON DELETE SET NULL,
  ganador_meta_equipo_id uuid REFERENCES public.equipos(id) ON DELETE SET NULL,
  ganador_meta_usuario_id uuid REFERENCES public.usuarios(id) ON DELETE SET NULL,
  premio_meta_id uuid REFERENCES public.premios(id) ON DELETE SET NULL,
  numero_turno_actual integer NOT NULL DEFAULT 0,
  iniciada_en timestamptz,
  pausada_en timestamptz,
  finalizada_en timestamptz,
  created_by uuid REFERENCES public.usuarios(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 1.7 Casillas del tablero (1 a 60 por partida)
CREATE TABLE IF NOT EXISTS public.casillas_tablero (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  partida_id uuid NOT NULL REFERENCES public.partidas(id) ON DELETE CASCADE,
  numero_casilla integer NOT NULL CHECK (numero_casilla >= 1 AND numero_casilla <= 60),
  juego_id uuid REFERENCES public.juegos(id) ON DELETE SET NULL,
  premio_id uuid REFERENCES public.premios(id) ON DELETE SET NULL,
  es_meta boolean NOT NULL DEFAULT false,
  estado text NOT NULL DEFAULT 'VACIA' CHECK (estado IN ('OCULTO_DISPONIBLE', 'EN_DUELO', 'JUGADO', 'VACIA', 'META')),
  ganador_equipo_id uuid REFERENCES public.equipos(id) ON DELETE SET NULL,
  ganador_usuario_id uuid REFERENCES public.usuarios(id) ON DELETE SET NULL,
  jugado_en timestamptz,
  UNIQUE (partida_id, numero_casilla)
);

-- 1.8 Historial de Turnos y Duelos
CREATE TABLE IF NOT EXISTS public.turnos_duelos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  partida_id uuid NOT NULL REFERENCES public.partidas(id) ON DELETE CASCADE,
  numero_turno integer NOT NULL,
  equipo_turno_id uuid NOT NULL REFERENCES public.equipos(id) ON DELETE RESTRICT,
  representante_turno_id uuid REFERENCES public.usuarios(id) ON DELETE SET NULL,
  equipo_rival_id uuid REFERENCES public.equipos(id) ON DELETE RESTRICT,
  representante_rival_id uuid REFERENCES public.usuarios(id) ON DELETE SET NULL,
  valor_dado integer NOT NULL CHECK (valor_dado >= 1 AND valor_dado <= 6),
  casilla_origen integer NOT NULL,
  casilla_calculada integer NOT NULL,
  casilla_destino integer NOT NULL,
  salto_automatico boolean NOT NULL DEFAULT false,
  casilla_id uuid REFERENCES public.casillas_tablero(id) ON DELETE SET NULL,
  juego_id uuid REFERENCES public.juegos(id) ON DELETE SET NULL,
  premio_id uuid REFERENCES public.premios(id) ON DELETE SET NULL,
  es_meta boolean NOT NULL DEFAULT false,
  estado text NOT NULL DEFAULT 'PENDIENTE_RESOLUCION' CHECK (estado IN ('PENDIENTE_RESOLUCION', 'RESUELTO')),
  equipo_ganador_id uuid REFERENCES public.equipos(id) ON DELETE SET NULL,
  usuario_ganador_id uuid REFERENCES public.usuarios(id) ON DELETE SET NULL,
  premio_entregado boolean NOT NULL DEFAULT false,
  notas text,
  created_at timestamptz NOT NULL DEFAULT now(),
  resuelto_en timestamptz,
  CHECK (equipo_rival_id IS NULL OR equipo_rival_id <> equipo_turno_id)
);

-- Índices para consultas frecuentes
CREATE INDEX IF NOT EXISTS idx_equipo_jugadores_equipo ON public.equipo_jugadores(equipo_id);
CREATE INDEX IF NOT EXISTS idx_casillas_partida_num ON public.casillas_tablero(partida_id, numero_casilla);
CREATE INDEX IF NOT EXISTS idx_casillas_partida_estado ON public.casillas_tablero(partida_id, estado);
CREATE INDEX IF NOT EXISTS idx_turnos_partida_num ON public.turnos_duelos(partida_id, numero_turno DESC);
CREATE INDEX IF NOT EXISTS idx_turnos_partida_estado ON public.turnos_duelos(partida_id, estado);
CREATE INDEX IF NOT EXISTS idx_partidas_estado ON public.partidas(estado, created_at DESC);

-- ============================================================================
-- 2. FUNCIONES AUXILIARES Y TRIGGERS
-- ============================================================================

-- Actualizar updated_at automáticamente
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_usuarios_updated_at ON public.usuarios;
CREATE TRIGGER trg_usuarios_updated_at
  BEFORE UPDATE ON public.usuarios
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_equipos_updated_at ON public.equipos;
CREATE TRIGGER trg_equipos_updated_at
  BEFORE UPDATE ON public.equipos
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_premios_updated_at ON public.premios;
CREATE TRIGGER trg_premios_updated_at
  BEFORE UPDATE ON public.premios
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_juegos_updated_at ON public.juegos;
CREATE TRIGGER trg_juegos_updated_at
  BEFORE UPDATE ON public.juegos
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_partidas_updated_at ON public.partidas;
CREATE TRIGGER trg_partidas_updated_at
  BEFORE UPDATE ON public.partidas
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Verificar si el usuario autenticado es ADMIN
CREATE OR REPLACE FUNCTION public.es_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.usuarios
    WHERE id = auth.uid()
      AND rol = 'ADMIN'
      AND activo = true
  );
$$;

-- Evitar que un usuario no-ADMIN escale su propio rol o estado activo
CREATE OR REPLACE FUNCTION public.proteger_rol_usuario()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF (NEW.rol IS DISTINCT FROM OLD.rol OR NEW.activo IS DISTINCT FROM OLD.activo) THEN
    IF auth.uid() IS NOT NULL AND NOT public.es_admin() THEN
      RAISE EXCEPTION 'Solo un administrador puede modificar el rol o estado del usuario.';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_proteger_rol_usuario ON public.usuarios;
CREATE TRIGGER trg_proteger_rol_usuario
  BEFORE UPDATE ON public.usuarios
  FOR EACH ROW EXECUTE FUNCTION public.proteger_rol_usuario();

-- Crear perfil en public.usuarios automáticamente al registrarse en auth.users
CREATE OR REPLACE FUNCTION public.handle_new_auth_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_nombres text;
  v_apellidos text;
  v_apodo text;
BEGIN
  v_nombres := COALESCE(NULLIF(TRIM(NEW.raw_user_meta_data ->> 'nombres'), ''), 'Jugador');
  v_apellidos := COALESCE(NULLIF(TRIM(NEW.raw_user_meta_data ->> 'apellidos'), ''), 'Navideño');
  v_apodo := NULLIF(TRIM(NEW.raw_user_meta_data ->> 'apodo'), '');

  INSERT INTO public.usuarios (id, email, nombres, apellidos, apodo, rol)
  VALUES (NEW.id, NEW.email, v_nombres, v_apellidos, v_apodo, 'JUGADOR')
  ON CONFLICT (id) DO NOTHING;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_auth_user();

-- Helper interno: seleccionar representante rotativo de un equipo
-- Regla: No repite jugador hasta que todos hayan participado; al reiniciar ciclo evita el inmediato anterior.
CREATE OR REPLACE FUNCTION public.seleccionar_representante_equipo(p_equipo_id uuid)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_usuario_id uuid;
  v_total_miembros integer;
BEGIN
  SELECT COUNT(*) INTO v_total_miembros
  FROM public.equipo_jugadores
  WHERE equipo_id = p_equipo_id;

  IF v_total_miembros < 1 THEN
    RAISE EXCEPTION 'El equipo % no tiene jugadores asignados.', p_equipo_id;
  END IF;

  -- 1. Intentar elegir entre quienes aún no participan en el ciclo actual
  SELECT ej.usuario_id
  INTO v_usuario_id
  FROM public.equipo_jugadores ej
  WHERE ej.equipo_id = p_equipo_id
    AND ej.participo_en_ciclo = false
  ORDER BY ej.es_ultimo_representante ASC, ej.total_participaciones ASC, random()
  LIMIT 1;

  -- 2. Si todos ya participaron, reiniciar ciclo evitando al inmediato anterior cuando sea posible
  IF v_usuario_id IS NULL THEN
    UPDATE public.equipo_jugadores
    SET participo_en_ciclo = false
    WHERE equipo_id = p_equipo_id;

    SELECT ej.usuario_id
    INTO v_usuario_id
    FROM public.equipo_jugadores ej
    WHERE ej.equipo_id = p_equipo_id
      AND (v_total_miembros = 1 OR ej.es_ultimo_representante = false)
    ORDER BY ej.total_participaciones ASC, random()
    LIMIT 1;
  END IF;

  -- 3. Marcar participación y actualizar inmediato anterior
  UPDATE public.equipo_jugadores
  SET es_ultimo_representante = false
  WHERE equipo_id = p_equipo_id;

  UPDATE public.equipo_jugadores
  SET participo_en_ciclo = true,
      es_ultimo_representante = true,
      total_participaciones = total_participaciones + 1
  WHERE equipo_id = p_equipo_id
    AND usuario_id = v_usuario_id;

  RETURN v_usuario_id;
END;
$$;

-- Helper interno: siguiente equipo en orden circular de turno
CREATE OR REPLACE FUNCTION public.obtener_siguiente_equipo_turno(p_equipo_actual_id uuid)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_orden_actual integer;
  v_siguiente_id uuid;
BEGIN
  SELECT orden_turno INTO v_orden_actual
  FROM public.equipos
  WHERE id = p_equipo_actual_id;

  -- Buscar el siguiente equipo activo con orden_turno mayor
  SELECT id INTO v_siguiente_id
  FROM public.equipos
  WHERE activo = true
    AND orden_turno > COALESCE(v_orden_actual, 0)
  ORDER BY orden_turno ASC, created_at ASC
  LIMIT 1;

  -- Si no hay mayor, volver al primero
  IF v_siguiente_id IS NULL THEN
    SELECT id INTO v_siguiente_id
    FROM public.equipos
    WHERE activo = true
    ORDER BY orden_turno ASC, created_at ASC
    LIMIT 1;
  END IF;

  RETURN v_siguiente_id;
END;
$$;

-- ============================================================================
-- 3. ROW LEVEL SECURITY (RLS) POR ROL (ADMIN vs JUGADOR)
-- ============================================================================

ALTER TABLE public.usuarios ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.equipos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.equipo_jugadores ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.premios ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.juegos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.partidas ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.casillas_tablero ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.turnos_duelos ENABLE ROW LEVEL SECURITY;

-- Políticas para usuarios
DROP POLICY IF EXISTS usuarios_select_auth ON public.usuarios;
CREATE POLICY usuarios_select_auth ON public.usuarios
  FOR SELECT TO authenticated
  USING (true);

DROP POLICY IF EXISTS usuarios_insert_self ON public.usuarios;
CREATE POLICY usuarios_insert_self ON public.usuarios
  FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = id AND rol = 'JUGADOR');

DROP POLICY IF EXISTS usuarios_update_self_or_admin ON public.usuarios;
CREATE POLICY usuarios_update_self_or_admin ON public.usuarios
  FOR UPDATE TO authenticated
  USING (auth.uid() = id OR public.es_admin())
  WITH CHECK (auth.uid() = id OR public.es_admin());

DROP POLICY IF EXISTS usuarios_delete_admin ON public.usuarios;
CREATE POLICY usuarios_delete_admin ON public.usuarios
  FOR DELETE TO authenticated
  USING (public.es_admin());

-- Políticas para equipos
DROP POLICY IF EXISTS equipos_select_auth ON public.equipos;
CREATE POLICY equipos_select_auth ON public.equipos
  FOR SELECT TO authenticated
  USING (true);

DROP POLICY IF EXISTS equipos_write_admin ON public.equipos;
CREATE POLICY equipos_write_admin ON public.equipos
  FOR ALL TO authenticated
  USING (public.es_admin())
  WITH CHECK (public.es_admin());

-- Políticas para equipo_jugadores
DROP POLICY IF EXISTS equipo_jugadores_select_auth ON public.equipo_jugadores;
CREATE POLICY equipo_jugadores_select_auth ON public.equipo_jugadores
  FOR SELECT TO authenticated
  USING (true);

DROP POLICY IF EXISTS equipo_jugadores_write_admin ON public.equipo_jugadores;
CREATE POLICY equipo_jugadores_write_admin ON public.equipo_jugadores
  FOR ALL TO authenticated
  USING (public.es_admin())
  WITH CHECK (public.es_admin());

-- Políticas para premios
DROP POLICY IF EXISTS premios_select_auth ON public.premios;
CREATE POLICY premios_select_auth ON public.premios
  FOR SELECT TO authenticated
  USING (true);

DROP POLICY IF EXISTS premios_write_admin ON public.premios;
CREATE POLICY premios_write_admin ON public.premios
  FOR ALL TO authenticated
  USING (public.es_admin())
  WITH CHECK (public.es_admin());

-- Políticas para juegos
DROP POLICY IF EXISTS juegos_select_auth ON public.juegos;
CREATE POLICY juegos_select_auth ON public.juegos
  FOR SELECT TO authenticated
  USING (true);

DROP POLICY IF EXISTS juegos_write_admin ON public.juegos;
CREATE POLICY juegos_write_admin ON public.juegos
  FOR ALL TO authenticated
  USING (public.es_admin())
  WITH CHECK (public.es_admin());

-- Políticas para partidas
DROP POLICY IF EXISTS partidas_select_auth ON public.partidas;
CREATE POLICY partidas_select_auth ON public.partidas
  FOR SELECT TO authenticated
  USING (true);

DROP POLICY IF EXISTS partidas_write_admin ON public.partidas;
CREATE POLICY partidas_write_admin ON public.partidas
  FOR ALL TO authenticated
  USING (public.es_admin())
  WITH CHECK (public.es_admin());

-- Políticas para casillas_tablero
DROP POLICY IF EXISTS casillas_select_auth ON public.casillas_tablero;
CREATE POLICY casillas_select_auth ON public.casillas_tablero
  FOR SELECT TO authenticated
  USING (true);

DROP POLICY IF EXISTS casillas_write_admin ON public.casillas_tablero;
CREATE POLICY casillas_write_admin ON public.casillas_tablero
  FOR ALL TO authenticated
  USING (public.es_admin())
  WITH CHECK (public.es_admin());

-- Políticas para turnos_duelos
DROP POLICY IF EXISTS turnos_select_auth ON public.turnos_duelos;
CREATE POLICY turnos_select_auth ON public.turnos_duelos
  FOR SELECT TO authenticated
  USING (true);

DROP POLICY IF EXISTS turnos_write_admin ON public.turnos_duelos;
CREATE POLICY turnos_write_admin ON public.turnos_duelos
  FOR ALL TO authenticated
  USING (public.es_admin())
  WITH CHECK (public.es_admin());

-- ============================================================================
-- 4. FUNCIONES RPC ATÓMICAS (CON BLOQUEO PESIMISTA FOR UPDATE)
-- ============================================================================

-- 4.1 RPC: asignar_equipos
-- Modos: 'ALEATORIO' (distribuye jugadores activos) o 'MANUAL' (recibe p_asignaciones JSONB)
-- p_asignaciones en MANUAL: [{"equipo_id": "uuid", "usuario_id": "uuid"}, ...]
-- p_asignaciones en ALEATORIO (opcional): ["usuario_uuid_1", "usuario_uuid_2", ...]
CREATE OR REPLACE FUNCTION public.asignar_equipos(
  p_modo text,
  p_asignaciones jsonb DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_modo text := UPPER(TRIM(COALESCE(p_modo, '')));
  v_partida_en_curso integer;
  v_equipos_ids uuid[];
  v_num_equipos integer;
  v_usuarios_ids uuid[];
  v_num_usuarios integer;
  v_idx integer;
  v_equipo_invalido text;
  v_dup_usuario integer;
  v_resumen jsonb;
BEGIN
  IF NOT public.es_admin() THEN
    RAISE EXCEPTION 'Acceso denegado: solo un ADMIN puede asignar equipos.';
  END IF;

  -- Bloqueo transaccional para evitar condiciones de carrera
  PERFORM pg_advisory_xact_lock(90211);

  -- No reasignar si hay una partida actualmente EN_CURSO
  SELECT COUNT(*) INTO v_partida_en_curso
  FROM public.partidas
  WHERE estado = 'EN_CURSO';

  IF v_partida_en_curso > 0 THEN
    RAISE EXCEPTION 'Pausa o finaliza la partida en curso antes de modificar los integrantes de los equipos.';
  END IF;

  -- Bloquear equipos activos
  SELECT array_agg(id ORDER BY orden_turno ASC, created_at ASC)
  INTO v_equipos_ids
  FROM (
    SELECT id, orden_turno, created_at
    FROM public.equipos
    WHERE activo = true
    FOR UPDATE
  ) eq;

  v_num_equipos := COALESCE(array_length(v_equipos_ids, 1), 0);
  IF v_num_equipos < 2 THEN
    RAISE EXCEPTION 'Debes tener al menos 2 equipos activos antes de asignar jugadores.';
  END IF;

  IF v_modo = 'ALEATORIO' THEN
    -- Si se pasa una lista explícita de usuarios en p_asignaciones, usarla; si no, todos los usuarios activos
    IF p_asignaciones IS NOT NULL AND jsonb_typeof(p_asignaciones) = 'array' AND jsonb_array_length(p_asignaciones) > 0 THEN
      SELECT array_agg(u.id ORDER BY random())
      INTO v_usuarios_ids
      FROM public.usuarios u
      WHERE u.activo = true
        AND u.id IN (SELECT (jsonb_array_elements_text(p_asignaciones))::uuid);
    ELSE
      SELECT array_agg(u.id ORDER BY random())
      INTO v_usuarios_ids
      FROM public.usuarios u
      WHERE u.activo = true;
    END IF;

    v_num_usuarios := COALESCE(array_length(v_usuarios_ids, 1), 0);
    IF v_num_usuarios < v_num_equipos * 2 THEN
      RAISE EXCEPTION 'Se necesitan al menos % jugadores activos (% por equipo) para % equipos. Actualmente hay %.',
        v_num_equipos * 2, 2, v_num_equipos, v_num_usuarios;
    END IF;

    DELETE FROM public.equipo_jugadores;

    FOR v_idx IN 1..v_num_usuarios LOOP
      INSERT INTO public.equipo_jugadores (equipo_id, usuario_id)
      VALUES (
        v_equipos_ids[((v_idx - 1) % v_num_equipos) + 1],
        v_usuarios_ids[v_idx]
      );
    END LOOP;

  ELSIF v_modo = 'MANUAL' THEN
    IF p_asignaciones IS NULL OR jsonb_typeof(p_asignaciones) <> 'array' OR jsonb_array_length(p_asignaciones) = 0 THEN
      RAISE EXCEPTION 'Debes proporcionar un arreglo JSON de asignaciones manuales.';
    END IF;

    -- Validar que no haya jugadores repetidos
    SELECT COUNT(*) INTO v_dup_usuario
    FROM (
      SELECT (elem ->> 'usuario_id')::uuid AS uid
      FROM jsonb_array_elements(p_asignaciones) AS elem
      GROUP BY 1
      HAVING COUNT(*) > 1
    ) dups;

    IF v_dup_usuario > 0 THEN
      RAISE EXCEPTION 'Un jugador no puede pertenecer a más de un equipo a la vez.';
    END IF;

    -- Validar que todos los equipos activos reciban al menos 2 jugadores
    SELECT e.nombre INTO v_equipo_invalido
    FROM public.equipos e
    LEFT JOIN (
      SELECT (elem ->> 'equipo_id')::uuid AS eid, COUNT(*) AS cnt
      FROM jsonb_array_elements(p_asignaciones) AS elem
      GROUP BY 1
    ) c ON c.eid = e.id
    WHERE e.activo = true
      AND COALESCE(c.cnt, 0) < 2
    LIMIT 1;

    IF v_equipo_invalido IS NOT NULL THEN
      RAISE EXCEPTION 'El equipo "%" debe tener al menos 2 jugadores asignados.', v_equipo_invalido;
    END IF;

    DELETE FROM public.equipo_jugadores;

    INSERT INTO public.equipo_jugadores (equipo_id, usuario_id)
    SELECT
      (elem ->> 'equipo_id')::uuid,
      (elem ->> 'usuario_id')::uuid
    FROM jsonb_array_elements(p_asignaciones) AS elem
    INNER JOIN public.equipos e ON e.id = (elem ->> 'equipo_id')::uuid AND e.activo = true
    INNER JOIN public.usuarios u ON u.id = (elem ->> 'usuario_id')::uuid AND u.activo = true;

  ELSE
    RAISE EXCEPTION 'Modo inválido: "%". Usa ALEATORIO o MANUAL.', p_modo;
  END IF;

  SELECT jsonb_agg(
    jsonb_build_object(
      'equipo_id', e.id,
      'nombre', e.nombre,
      'integrantes', COALESCE(cnt.total, 0)
    ) ORDER BY e.orden_turno ASC, e.created_at ASC
  )
  INTO v_resumen
  FROM public.equipos e
  LEFT JOIN (
    SELECT equipo_id, COUNT(*) AS total
    FROM public.equipo_jugadores
    GROUP BY equipo_id
  ) cnt ON cnt.equipo_id = e.id
  WHERE e.activo = true;

  RETURN jsonb_build_object(
    'ok', true,
    'modo', v_modo,
    'equipos', COALESCE(v_resumen, '[]'::jsonb)
  );
END;
$$;

-- 4.2 RPC: iniciar_o_reanudar_partida
-- Modos:
--   'INICIAR_O_REANUDAR' (por defecto): reanuda si existe PAUSADA, devuelve si EN_CURSO, o crea nueva
--   'REANUDAR': reanuda la partida PAUSADA más reciente
--   'NUEVA': reinicia posiciones, rotación, casillas y estado de premios; conserva catálogos base
CREATE OR REPLACE FUNCTION public.iniciar_o_reanudar_partida(
  p_modo text DEFAULT 'INICIAR_O_REANUDAR',
  p_nombre text DEFAULT NULL,
  p_premio_meta_id uuid DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_modo text := UPPER(TRIM(COALESCE(p_modo, 'INICIAR_O_REANUDAR')));
  v_partida public.partidas%ROWTYPE;
  v_num_equipos integer;
  v_equipo_invalido text;
  v_total_apariciones integer;
  v_primer_equipo_id uuid;
  v_premio_meta_id uuid;
  v_nueva_partida_id uuid;
  v_casillas_libres integer[];
  v_idx integer := 1;
  v_juego RECORD;
  v_rep integer;
  v_num_casilla integer;
BEGIN
  IF NOT public.es_admin() THEN
    RAISE EXCEPTION 'Acceso denegado: solo un ADMIN puede iniciar o reanudar partidas.';
  END IF;

  -- Bloqueo transaccional exclusivo para evitar doble creación simultánea
  PERFORM pg_advisory_xact_lock(90210);

  -- Caso 1: Reanudar partida pausada
  IF v_modo IN ('REANUDAR', 'INICIAR_O_REANUDAR') THEN
    SELECT * INTO v_partida
    FROM public.partidas
    WHERE estado = 'PAUSADA'
    ORDER BY created_at DESC
    LIMIT 1
    FOR UPDATE;

    IF FOUND THEN
      UPDATE public.partidas
      SET estado = 'EN_CURSO',
          pausada_en = NULL
      WHERE id = v_partida.id
      RETURNING * INTO v_partida;

      RETURN jsonb_build_object(
        'ok', true,
        'accion', 'REANUDADA',
        'partida_id', v_partida.id,
        'estado', v_partida.estado,
        'nombre', v_partida.nombre
      );
    ELSIF v_modo = 'REANUDAR' THEN
      RAISE EXCEPTION 'No existe ninguna partida pausada para reanudar.';
    END IF;
  END IF;

  -- Caso 2: Si ya existe una partida EN_CURSO y el modo no es NUEVA
  IF v_modo = 'INICIAR_O_REANUDAR' THEN
    SELECT * INTO v_partida
    FROM public.partidas
    WHERE estado = 'EN_CURSO'
    ORDER BY created_at DESC
    LIMIT 1
    FOR UPDATE;

    IF FOUND THEN
      RETURN jsonb_build_object(
        'ok', true,
        'accion', 'YA_EN_CURSO',
        'partida_id', v_partida.id,
        'estado', v_partida.estado,
        'nombre', v_partida.nombre
      );
    END IF;
  END IF;

  -- Caso 3: Iniciar una NUEVA partida (validando catálogos y reglas)
  SELECT COUNT(*) INTO v_num_equipos
  FROM public.equipos
  WHERE activo = true;

  IF v_num_equipos < 2 THEN
    RAISE EXCEPTION 'Se requieren al menos 2 equipos activos para iniciar la partida.';
  END IF;

  -- Validar mínimo 2 jugadores por cada equipo activo
  SELECT e.nombre INTO v_equipo_invalido
  FROM public.equipos e
  LEFT JOIN (
    SELECT equipo_id, COUNT(*) AS total
    FROM public.equipo_jugadores
    GROUP BY equipo_id
  ) ej ON ej.equipo_id = e.id
  WHERE e.activo = true
    AND COALESCE(ej.total, 0) < 2
  LIMIT 1;

  IF v_equipo_invalido IS NOT NULL THEN
    RAISE EXCEPTION 'El equipo "%" tiene menos de 2 jugadores. Asigna al menos 2 jugadores por equipo antes de iniciar.', v_equipo_invalido;
  END IF;

  -- Validar juegos activos y total de apariciones <= 59
  SELECT COALESCE(SUM(apariciones_tablero), 0) INTO v_total_apariciones
  FROM public.juegos
  WHERE activo = true;

  IF v_total_apariciones < 1 THEN
    RAISE EXCEPTION 'Debes registrar al menos 1 juego activo antes de iniciar la partida.';
  END IF;

  IF v_total_apariciones > 59 THEN
    RAISE EXCEPTION 'El total de apariciones de juegos activos (%) supera las 59 casillas disponibles (la casilla 60 es la Meta).', v_total_apariciones;
  END IF;

  -- Cerrar cualquier partida previa abierta (EN_CURSO, PAUSADA o PREPARACION)
  UPDATE public.partidas
  SET estado = 'FINALIZADA',
      finalizada_en = COALESCE(finalizada_en, now())
  WHERE estado IN ('EN_CURSO', 'PAUSADA', 'PREPARACION');

  -- Reiniciar posiciones y asignar orden de turno consecutivo a equipos activos
  WITH ordenados AS (
    SELECT id, ROW_NUMBER() OVER (ORDER BY created_at ASC, nombre ASC) AS rn
    FROM public.equipos
    WHERE activo = true
  )
  UPDATE public.equipos e
  SET posicion_actual = 0,
      orden_turno = o.rn
  FROM ordenados o
  WHERE e.id = o.id;

  SELECT id INTO v_primer_equipo_id
  FROM public.equipos
  WHERE activo = true
  ORDER BY orden_turno ASC
  LIMIT 1;

  -- Reiniciar ciclos de rotación de jugadores (conservando sus equipos)
  UPDATE public.equipo_jugadores
  SET participo_en_ciclo = false,
      es_ultimo_representante = false,
      total_participaciones = 0;

  -- Reiniciar estado de entrega de premios (conservando el catálogo)
  UPDATE public.premios
  SET entregado = false,
      veces_entregado = 0,
      ganador_usuario_id = NULL,
      ganador_equipo_id = NULL,
      entregado_en = NULL;

  -- Resolver premio especial de meta (casilla 60)
  v_premio_meta_id := p_premio_meta_id;
  IF v_premio_meta_id IS NULL THEN
    SELECT id INTO v_premio_meta_id
    FROM public.premios
    WHERE es_premio_meta = true
    ORDER BY created_at DESC
    LIMIT 1;
  END IF;

  IF v_premio_meta_id IS NULL THEN
    INSERT INTO public.premios (nombre, descripcion, es_premio_meta)
    VALUES ('Gran Premio Navideño de Meta', 'Premio especial por conquistar la casilla 60', true)
    RETURNING id INTO v_premio_meta_id;
  END IF;

  -- Crear nueva partida EN_CURSO
  INSERT INTO public.partidas (
    nombre,
    estado,
    equipo_turno_actual_id,
    premio_meta_id,
    numero_turno_actual,
    iniciada_en,
    created_by
  )
  VALUES (
    COALESCE(NULLIF(TRIM(p_nombre), ''), 'Partida Navideña ' || to_char(now(), 'DD/MM HH24:MI')),
    'EN_CURSO',
    v_primer_equipo_id,
    v_premio_meta_id,
    0,
    now(),
    auth.uid()
  )
  RETURNING id INTO v_nueva_partida_id;

  -- Crear las 59 casillas base en estado VACIA
  INSERT INTO public.casillas_tablero (partida_id, numero_casilla, es_meta, estado)
  SELECT v_nueva_partida_id, gs, false, 'VACIA'
  FROM generate_series(1, 59) AS gs;

  -- Crear la casilla 60 reservada como META
  INSERT INTO public.casillas_tablero (partida_id, numero_casilla, es_meta, estado, premio_id)
  VALUES (v_nueva_partida_id, 60, true, 'META', v_premio_meta_id);

  -- Barajar las casillas 1..59 aleatoriamente para ubicar los juegos activos
  SELECT array_agg(num ORDER BY random())
  INTO v_casillas_libres
  FROM generate_series(1, 59) AS num;

  v_idx := 1;
  FOR v_juego IN
    SELECT id, premio_id, apariciones_tablero
    FROM public.juegos
    WHERE activo = true
    ORDER BY random()
  LOOP
    FOR v_rep IN 1..v_juego.apariciones_tablero LOOP
      v_num_casilla := v_casillas_libres[v_idx];
      v_idx := v_idx + 1;

      UPDATE public.casillas_tablero
      SET juego_id = v_juego.id,
          premio_id = v_juego.premio_id,
          estado = 'OCULTO_DISPONIBLE'
      WHERE partida_id = v_nueva_partida_id
        AND numero_casilla = v_num_casilla;
    END LOOP;
  END LOOP;

  RETURN jsonb_build_object(
    'ok', true,
    'accion', 'NUEVA_INICIADA',
    'partida_id', v_nueva_partida_id,
    'estado', 'EN_CURSO',
    'equipos_activos', v_num_equipos,
    'casillas_con_juego', v_total_apariciones,
    'premio_meta_id', v_premio_meta_id
  );
END;
$$;

-- 4.3 RPC: pausar_partida
CREATE OR REPLACE FUNCTION public.pausar_partida(p_partida_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_partida public.partidas%ROWTYPE;
BEGIN
  IF NOT public.es_admin() THEN
    RAISE EXCEPTION 'Acceso denegado: solo un ADMIN puede pausar la partida.';
  END IF;

  SELECT * INTO v_partida
  FROM public.partidas
  WHERE id = p_partida_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'La partida indicada no existe.';
  END IF;

  IF v_partida.estado <> 'EN_CURSO' THEN
    RAISE EXCEPTION 'Solo se puede pausar una partida en estado EN_CURSO (estado actual: %).', v_partida.estado;
  END IF;

  UPDATE public.partidas
  SET estado = 'PAUSADA',
      pausada_en = now()
  WHERE id = p_partida_id
  RETURNING * INTO v_partida;

  RETURN jsonb_build_object(
    'ok', true,
    'partida_id', v_partida.id,
    'estado', v_partida.estado,
    'pausada_en', v_partida.pausada_en
  );
END;
$$;

-- 4.4 RPC: ejecutar_turno_duelo
-- Ejecuta de forma atómica con FOR UPDATE:
--   p_accion = 'LANZAR_DADO': lanza dado 1-6, aplica salto automático si la casilla ya fue jugada,
--                             cierra en meta si llega a 60, abre duelo si hay juego disponible,
--                             o avanza turno si cae en casilla libre.
--   p_accion = 'RESOLVER_DUELO': registra ganador del duelo pendiente, marca casilla JUGADO,
--                                marca premio entregado = true y avanza al siguiente equipo.
CREATE OR REPLACE FUNCTION public.ejecutar_turno_duelo(
  p_partida_id uuid,
  p_accion text DEFAULT 'LANZAR_DADO',
  p_turno_id uuid DEFAULT NULL,
  p_equipo_ganador_id uuid DEFAULT NULL,
  p_equipo_rival_id uuid DEFAULT NULL,
  p_notas text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_accion text := UPPER(TRIM(COALESCE(p_accion, 'LANZAR_DADO')));
  v_partida public.partidas%ROWTYPE;
  v_equipo_turno public.equipos%ROWTYPE;
  v_turno_pendiente public.turnos_duelos%ROWTYPE;
  v_dado integer;
  v_casilla_origen integer;
  v_casilla_calculada integer;
  v_casilla_destino integer;
  v_salto_automatico boolean := false;
  v_casilla public.casillas_tablero%ROWTYPE;
  v_siguiente_disponible integer;
  v_num_turno integer;
  v_rep_turno_id uuid;
  v_equipo_rival_id uuid;
  v_rep_rival_id uuid;
  v_siguiente_equipo_id uuid;
  v_nuevo_turno_id uuid;
  v_usuario_ganador_id uuid;
  v_juego_titulo text;
  v_juego_instrucciones text;
  v_premio_nombre text;
  v_premio_meta_id uuid;
BEGIN
  IF NOT public.es_admin() THEN
    RAISE EXCEPTION 'Acceso denegado: solo un ADMIN puede ejecutar turnos y duelos.';
  END IF;

  -- Bloqueo pesimista sobre la partida para evitar doble clic / condiciones de carrera
  SELECT * INTO v_partida
  FROM public.partidas
  WHERE id = p_partida_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'La partida indicada no existe.';
  END IF;

  IF v_partida.estado <> 'EN_CURSO' THEN
    RAISE EXCEPTION 'La partida no está EN_CURSO (estado actual: %).', v_partida.estado;
  END IF;

  -- ==========================================================================
  -- ACCIÓN 1: LANZAR_DADO
  -- ==========================================================================
  IF v_accion = 'LANZAR_DADO' THEN
    -- Impedir lanzar dado si hay un duelo pendiente de resolución
    SELECT * INTO v_turno_pendiente
    FROM public.turnos_duelos
    WHERE partida_id = p_partida_id
      AND estado = 'PENDIENTE_RESOLUCION'
    LIMIT 1
    FOR UPDATE;

    IF FOUND THEN
      RAISE EXCEPTION 'Existe un duelo pendiente de resolución en la casilla %. Resuélvelo antes de lanzar el dado nuevamente.', v_turno_pendiente.casilla_destino;
    END IF;

    -- Bloquear el equipo en turno
    SELECT * INTO v_equipo_turno
    FROM public.equipos
    WHERE id = v_partida.equipo_turno_actual_id
      AND activo = true
    FOR UPDATE;

    IF NOT FOUND THEN
      SELECT * INTO v_equipo_turno
      FROM public.equipos
      WHERE activo = true
      ORDER BY orden_turno ASC
      LIMIT 1
      FOR UPDATE;
    END IF;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'No hay equipos activos en la partida.';
    END IF;

    -- Generar dado 1..6
    v_dado := floor(random() * 6)::integer + 1;
    v_casilla_origen := v_equipo_turno.posicion_actual;
    v_casilla_calculada := LEAST(60, v_casilla_origen + v_dado);

    -- Evaluar salto automático si la casilla calculada (< 60) ya está JUGADO
    IF v_casilla_calculada < 60 THEN
      SELECT * INTO v_casilla
      FROM public.casillas_tablero
      WHERE partida_id = p_partida_id
        AND numero_casilla = v_casilla_calculada
      FOR UPDATE;

      IF v_casilla.estado = 'JUGADO' THEN
        SELECT MIN(numero_casilla) INTO v_siguiente_disponible
        FROM public.casillas_tablero
        WHERE partida_id = p_partida_id
          AND numero_casilla > v_casilla_calculada
          AND numero_casilla < 60
          AND estado = 'OCULTO_DISPONIBLE';

        v_salto_automatico := true;
        IF v_siguiente_disponible IS NOT NULL THEN
          v_casilla_destino := v_siguiente_disponible;
        ELSE
          v_casilla_destino := 60;
        END IF;
      ELSE
        v_casilla_destino := v_casilla_calculada;
      END IF;
    ELSE
      v_casilla_destino := 60;
    END IF;

    -- Bloquear casilla destino final
    SELECT * INTO v_casilla
    FROM public.casillas_tablero
    WHERE partida_id = p_partida_id
      AND numero_casilla = v_casilla_destino
    FOR UPDATE;

    -- Actualizar posición del equipo
    UPDATE public.equipos
    SET posicion_actual = v_casilla_destino
    WHERE id = v_equipo_turno.id;

    -- Incrementar número de turno
    v_num_turno := v_partida.numero_turno_actual + 1;
    UPDATE public.partidas
    SET numero_turno_actual = v_num_turno
    WHERE id = p_partida_id;

    -- ------------------------------------------------------------------------
    -- SUBCASO 1A: LLEGADA A META (CASILLA 60) -> CIERRE INMEDIATO
    -- ------------------------------------------------------------------------
    IF v_casilla_destino = 60 THEN
      v_rep_turno_id := public.seleccionar_representante_equipo(v_equipo_turno.id);
      v_premio_meta_id := COALESCE(v_casilla.premio_id, v_partida.premio_meta_id);

      UPDATE public.casillas_tablero
      SET estado = 'JUGADO',
          ganador_equipo_id = v_equipo_turno.id,
          ganador_usuario_id = v_rep_turno_id,
          jugado_en = now()
      WHERE id = v_casilla.id;

      IF v_premio_meta_id IS NOT NULL THEN
        UPDATE public.premios
        SET entregado = true,
            veces_entregado = veces_entregado + 1,
            ganador_equipo_id = v_equipo_turno.id,
            ganador_usuario_id = v_rep_turno_id,
            entregado_en = now()
        WHERE id = v_premio_meta_id
        RETURNING nombre INTO v_premio_nombre;
      END IF;

      UPDATE public.partidas
      SET estado = 'FINALIZADA',
          ganador_meta_equipo_id = v_equipo_turno.id,
          ganador_meta_usuario_id = v_rep_turno_id,
          finalizada_en = now()
      WHERE id = p_partida_id;

      INSERT INTO public.turnos_duelos (
        partida_id, numero_turno, equipo_turno_id, representante_turno_id,
        valor_dado, casilla_origen, casilla_calculada, casilla_destino,
        salto_automatico, casilla_id, premio_id, es_meta,
        estado, equipo_ganador_id, usuario_ganador_id, premio_entregado,
        notas, resuelto_en
      )
      VALUES (
        p_partida_id, v_num_turno, v_equipo_turno.id, v_rep_turno_id,
        v_dado, v_casilla_origen, v_casilla_calculada, 60,
        v_salto_automatico, v_casilla.id, v_premio_meta_id, true,
        'RESUELTO', v_equipo_turno.id, v_rep_turno_id, (v_premio_meta_id IS NOT NULL),
        '¡Llegada a la META (Casilla 60)! Partida finalizada.', now()
      )
      RETURNING id INTO v_nuevo_turno_id;

      RETURN jsonb_build_object(
        'ok', true,
        'tipo', 'META',
        'turno_id', v_nuevo_turno_id,
        'numero_turno', v_num_turno,
        'valor_dado', v_dado,
        'casilla_origen', v_casilla_origen,
        'casilla_calculada', v_casilla_calculada,
        'casilla_destino', 60,
        'salto_automatico', v_salto_automatico,
        'equipo_ganador_id', v_equipo_turno.id,
        'representante_ganador_id', v_rep_turno_id,
        'premio_meta_nombre', v_premio_nombre,
        'partida_estado', 'FINALIZADA'
      );
    END IF;

    -- ------------------------------------------------------------------------
    -- SUBCASO 1B: CASILLA CON JUEGO DISPONIBLE (OCULTO_DISPONIBLE) -> INICIA DUELO
    -- ------------------------------------------------------------------------
    IF v_casilla.estado = 'OCULTO_DISPONIBLE' THEN
      -- Seleccionar representante rotativo del equipo en turno
      v_rep_turno_id := public.seleccionar_representante_equipo(v_equipo_turno.id);

      -- Seleccionar equipo rival (estrictamente distinto al equipo en turno)
      IF p_equipo_rival_id IS NOT NULL THEN
        IF p_equipo_rival_id = v_equipo_turno.id THEN
          RAISE EXCEPTION 'El equipo rival debe ser distinto al equipo en turno.';
        END IF;

        SELECT id INTO v_equipo_rival_id
        FROM public.equipos
        WHERE id = p_equipo_rival_id AND activo = true;

        IF v_equipo_rival_id IS NULL THEN
          RAISE EXCEPTION 'El equipo rival seleccionado no está activo.';
        END IF;
      ELSE
        -- Elegir equipo rival menos enfrentado recientemente (o aleatorio)
        SELECT e.id INTO v_equipo_rival_id
        FROM public.equipos e
        LEFT JOIN (
          SELECT equipo_rival_id, COUNT(*) AS veces_rival
          FROM public.turnos_duelos
          WHERE partida_id = p_partida_id AND equipo_rival_id IS NOT NULL
          GROUP BY equipo_rival_id
        ) r ON r.equipo_rival_id = e.id
        WHERE e.activo = true
          AND e.id <> v_equipo_turno.id
        ORDER BY COALESCE(r.veces_rival, 0) ASC, random()
        LIMIT 1;
      END IF;

      IF v_equipo_rival_id IS NULL THEN
        RAISE EXCEPTION 'No se encontró un equipo rival disponible distinto al equipo en turno.';
      END IF;

      -- Seleccionar representante rotativo del equipo rival
      v_rep_rival_id := public.seleccionar_representante_equipo(v_equipo_rival_id);

      -- Marcar casilla como EN_DUELO (revela el juego en el tablero)
      UPDATE public.casillas_tablero
      SET estado = 'EN_DUELO'
      WHERE id = v_casilla.id;

      SELECT titulo, instrucciones INTO v_juego_titulo, v_juego_instrucciones
      FROM public.juegos
      WHERE id = v_casilla.juego_id;

      SELECT nombre INTO v_premio_nombre
      FROM public.premios
      WHERE id = v_casilla.premio_id;

      INSERT INTO public.turnos_duelos (
        partida_id, numero_turno, equipo_turno_id, representante_turno_id,
        equipo_rival_id, representante_rival_id,
        valor_dado, casilla_origen, casilla_calculada, casilla_destino,
        salto_automatico, casilla_id, juego_id, premio_id,
        es_meta, estado
      )
      VALUES (
        p_partida_id, v_num_turno, v_equipo_turno.id, v_rep_turno_id,
        v_equipo_rival_id, v_rep_rival_id,
        v_dado, v_casilla_origen, v_casilla_calculada, v_casilla_destino,
        v_salto_automatico, v_casilla.id, v_casilla.juego_id, v_casilla.premio_id,
        false, 'PENDIENTE_RESOLUCION'
      )
      RETURNING id INTO v_nuevo_turno_id;

      RETURN jsonb_build_object(
        'ok', true,
        'tipo', 'DUELO_INICIADO',
        'turno_id', v_nuevo_turno_id,
        'numero_turno', v_num_turno,
        'valor_dado', v_dado,
        'casilla_origen', v_casilla_origen,
        'casilla_calculada', v_casilla_calculada,
        'casilla_destino', v_casilla_destino,
        'salto_automatico', v_salto_automatico,
        'equipo_turno_id', v_equipo_turno.id,
        'representante_turno_id', v_rep_turno_id,
        'equipo_rival_id', v_equipo_rival_id,
        'representante_rival_id', v_rep_rival_id,
        'juego_titulo', v_juego_titulo,
        'juego_instrucciones', v_juego_instrucciones,
        'premio_nombre', v_premio_nombre
      );
    END IF;

    -- ------------------------------------------------------------------------
    -- SUBCASO 1C: CASILLA VACÍA (SIN JUEGO) -> AVANZA TURNO
    -- ------------------------------------------------------------------------
    v_siguiente_equipo_id := public.obtener_siguiente_equipo_turno(v_equipo_turno.id);

    UPDATE public.partidas
    SET equipo_turno_actual_id = v_siguiente_equipo_id
    WHERE id = p_partida_id;

    INSERT INTO public.turnos_duelos (
      partida_id, numero_turno, equipo_turno_id,
      valor_dado, casilla_origen, casilla_calculada, casilla_destino,
      salto_automatico, casilla_id, es_meta, estado,
      notas, resuelto_en
    )
    VALUES (
      p_partida_id, v_num_turno, v_equipo_turno.id,
      v_dado, v_casilla_origen, v_casilla_calculada, v_casilla_destino,
      v_salto_automatico, v_casilla.id, false, 'RESUELTO',
      'Casilla de descanso navideño (sin duelo).', now()
    )
    RETURNING id INTO v_nuevo_turno_id;

    RETURN jsonb_build_object(
      'ok', true,
      'tipo', 'CASILLA_VACIA',
      'turno_id', v_nuevo_turno_id,
      'numero_turno', v_num_turno,
      'valor_dado', v_dado,
      'casilla_origen', v_casilla_origen,
      'casilla_calculada', v_casilla_calculada,
      'casilla_destino', v_casilla_destino,
      'salto_automatico', v_salto_automatico,
      'siguiente_equipo_id', v_siguiente_equipo_id
    );

  -- ==========================================================================
  -- ACCIÓN 2: RESOLVER_DUELO
  -- ==========================================================================
  ELSIF v_accion = 'RESOLVER_DUELO' THEN
    IF p_turno_id IS NOT NULL THEN
      SELECT * INTO v_turno_pendiente
      FROM public.turnos_duelos
      WHERE id = p_turno_id
        AND partida_id = p_partida_id
        AND estado = 'PENDIENTE_RESOLUCION'
      FOR UPDATE;
    ELSE
      SELECT * INTO v_turno_pendiente
      FROM public.turnos_duelos
      WHERE partida_id = p_partida_id
        AND estado = 'PENDIENTE_RESOLUCION'
      ORDER BY created_at DESC
      LIMIT 1
      FOR UPDATE;
    END IF;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'No se encontró un duelo pendiente de resolución para esta partida.';
    END IF;

    IF p_equipo_ganador_id IS NULL OR
       (p_equipo_ganador_id <> v_turno_pendiente.equipo_turno_id AND p_equipo_ganador_id <> v_turno_pendiente.equipo_rival_id) THEN
      RAISE EXCEPTION 'El equipo ganador debe ser uno de los dos equipos participantes en el duelo.';
    END IF;

    IF p_equipo_ganador_id = v_turno_pendiente.equipo_turno_id THEN
      v_usuario_ganador_id := v_turno_pendiente.representante_turno_id;
    ELSE
      v_usuario_ganador_id := v_turno_pendiente.representante_rival_id;
    END IF;

    -- Marcar casilla como JUGADO
    UPDATE public.casillas_tablero
    SET estado = 'JUGADO',
        ganador_equipo_id = p_equipo_ganador_id,
        ganador_usuario_id = v_usuario_ganador_id,
        jugado_en = now()
    WHERE id = v_turno_pendiente.casilla_id;

    -- Marcar premio asociado como entregado = true
    IF v_turno_pendiente.premio_id IS NOT NULL THEN
      UPDATE public.premios
      SET entregado = true,
          veces_entregado = veces_entregado + 1,
          ganador_equipo_id = p_equipo_ganador_id,
          ganador_usuario_id = v_usuario_ganador_id,
          entregado_en = now()
      WHERE id = v_turno_pendiente.premio_id;
    END IF;

    -- Resolver el registro del turno/duelo
    UPDATE public.turnos_duelos
    SET estado = 'RESUELTO',
        equipo_ganador_id = p_equipo_ganador_id,
        usuario_ganador_id = v_usuario_ganador_id,
        premio_entregado = (v_turno_pendiente.premio_id IS NOT NULL),
        notas = NULLIF(TRIM(COALESCE(p_notas, '')), ''),
        resuelto_en = now()
    WHERE id = v_turno_pendiente.id;

    -- Avanzar turno al siguiente equipo activo
    v_siguiente_equipo_id := public.obtener_siguiente_equipo_turno(v_turno_pendiente.equipo_turno_id);

    UPDATE public.partidas
    SET equipo_turno_actual_id = v_siguiente_equipo_id
    WHERE id = p_partida_id;

    RETURN jsonb_build_object(
      'ok', true,
      'tipo', 'DUELO_RESUELTO',
      'turno_id', v_turno_pendiente.id,
      'casilla_destino', v_turno_pendiente.casilla_destino,
      'equipo_ganador_id', p_equipo_ganador_id,
      'usuario_ganador_id', v_usuario_ganador_id,
      'premio_entregado', (v_turno_pendiente.premio_id IS NOT NULL),
      'siguiente_equipo_id', v_siguiente_equipo_id
    );

  ELSE
    RAISE EXCEPTION 'Acción inválida: "%". Usa LANZAR_DADO o RESOLVER_DUELO.', p_accion;
  END IF;
END;
$$;

-- Permisos de ejecución para usuarios autenticados (la validación ADMIN se ejecuta dentro de cada RPC)
GRANT EXECUTE ON FUNCTION public.es_admin() TO authenticated;
GRANT EXECUTE ON FUNCTION public.asignar_equipos(text, jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION public.iniciar_o_reanudar_partida(text, text, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.pausar_partida(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.ejecutar_turno_duelo(uuid, text, uuid, uuid, uuid, text) TO authenticated;

-- ============================================================================
-- 5. HABILITAR SUPABASE REALTIME EN TABLAS DEL TABLERO
-- ============================================================================

DO $$
DECLARE
  v_tabla text;
  v_tablas text[] := ARRAY[
    'partidas',
    'equipos',
    'equipo_jugadores',
    'casillas_tablero',
    'turnos_duelos',
    'premios'
  ];
BEGIN
  FOREACH v_tabla IN ARRAY v_tablas LOOP
    IF NOT EXISTS (
      SELECT 1
      FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime'
        AND schemaname = 'public'
        AND tablename = v_tabla
    ) THEN
      EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I', v_tabla);
    END IF;
  END LOOP;
END;
$$;

-- ============================================================================
-- 6. NOTA PARA PROMOVER AL PRIMER ADMINISTRADOR
-- Después de registrar tu usuario desde la aplicación (SCR-01), ejecuta:
--
--   UPDATE public.usuarios
--   SET rol = 'ADMIN'
--   WHERE email = 'tu-correo@ejemplo.com';
--
-- ============================================================================
