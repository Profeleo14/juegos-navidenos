import { getSupabase } from './supabaseClient.js';

/**
 * Estado global de la aplicación y consultas consolidadas a Supabase.
 */
export const appState = {
  session: null,
  profile: null,
  usuarios: [],
  equipos: [],
  equipoJugadores: [],
  premios: [],
  juegos: [],
  partidaActual: null,
  casillas: [],
  turnos: [],
  lastDiceResult: null,
  realtimeStatus: 'disconnected'
};

export function isAdmin() {
  return appState.profile?.rol === 'ADMIN';
}

export function getUserById(id) {
  return appState.usuarios.find((u) => u.id === id) || null;
}

export function getTeamById(id) {
  return appState.equipos.find((e) => e.id === id) || null;
}

export function getGameById(id) {
  return appState.juegos.find((j) => j.id === id) || null;
}

export function getPrizeById(id) {
  return appState.premios.find((p) => p.id === id) || null;
}

export function getTeamMembers(equipoId) {
  return appState.equipoJugadores
    .filter((ej) => ej.equipo_id === equipoId)
    .map((ej) => ({
      ...ej,
      usuario: getUserById(ej.usuario_id)
    }))
    .filter((item) => Boolean(item.usuario));
}

export function getPendingDuel() {
  return appState.turnos.find((t) => t.estado === 'PENDIENTE_RESOLUCION') || null;
}

/**
 * Carga (o crea si faltase) el perfil del usuario autenticado en public.usuarios.
 */
export async function loadCurrentProfile() {
  const supabase = getSupabase();
  if (!supabase || !appState.session?.user) {
    appState.profile = null;
    return null;
  }

  const user = appState.session.user;
  const { data, error } = await supabase
    .from('usuarios')
    .select('*')
    .eq('id', user.id)
    .maybeSingle();

  if (error) throw error;

  if (data) {
    appState.profile = data;
    return data;
  }

  // Respaldo: crear fila si aún no existiera (rol siempre JUGADOR)
  const meta = user.user_metadata || {};
  const fallbackProfile = {
    id: user.id,
    email: user.email,
    nombres: (meta.nombres || 'Jugador').trim(),
    apellidos: (meta.apellidos || 'Navideño').trim(),
    apodo: meta.apodo ? meta.apodo.trim() : null,
    rol: 'JUGADOR'
  };

  const { data: inserted, error: insertError } = await supabase
    .from('usuarios')
    .insert(fallbackProfile)
    .select('*')
    .single();

  if (insertError) throw insertError;
  appState.profile = inserted;
  return inserted;
}

/**
 * Carga todos los datos necesarios para SCR-02 y SCR-03 en paralelo.
 */
export async function loadGameData() {
  const supabase = getSupabase();
  if (!supabase || !appState.session) return;

  const [
    usuariosRes,
    equiposRes,
    ejRes,
    premiosRes,
    juegosRes,
    partidasRes
  ] = await Promise.all([
    supabase.from('usuarios').select('*').order('nombres', { ascending: true }),
    supabase.from('equipos').select('*').order('orden_turno', { ascending: true }).order('created_at', { ascending: true }),
    supabase.from('equipo_jugadores').select('*'),
    supabase.from('premios').select('*').order('es_premio_meta', { ascending: false }).order('created_at', { ascending: false }),
    supabase.from('juegos').select('*').order('created_at', { ascending: false }),
    supabase.from('partidas').select('*').order('created_at', { ascending: false }).limit(5)
  ]);

  for (const res of [usuariosRes, equiposRes, ejRes, premiosRes, juegosRes, partidasRes]) {
    if (res.error) throw res.error;
  }

  appState.usuarios = usuariosRes.data || [];
  appState.equipos = equiposRes.data || [];
  appState.equipoJugadores = ejRes.data || [];
  appState.premios = premiosRes.data || [];
  appState.juegos = juegosRes.data || [];

  const partidas = partidasRes.data || [];
  // Priorizar partida EN_CURSO, luego PAUSADA, luego la más reciente
  const activa =
    partidas.find((p) => p.estado === 'EN_CURSO') ||
    partidas.find((p) => p.estado === 'PAUSADA') ||
    partidas[0] ||
    null;

  appState.partidaActual = activa;

  // Actualizar perfil local desde la lista actualizada
  if (appState.session?.user?.id) {
    const freshProfile = appState.usuarios.find((u) => u.id === appState.session.user.id);
    if (freshProfile) appState.profile = freshProfile;
  }

  if (activa) {
    const [casillasRes, turnosRes] = await Promise.all([
      supabase
        .from('casillas_tablero')
        .select('*')
        .eq('partida_id', activa.id)
        .order('numero_casilla', { ascending: true }),
      supabase
        .from('turnos_duelos')
        .select('*')
        .eq('partida_id', activa.id)
        .order('numero_turno', { ascending: false })
        .limit(60)
    ]);

    if (casillasRes.error) throw casillasRes.error;
    if (turnosRes.error) throw turnosRes.error;

    appState.casillas = casillasRes.data || [];
    appState.turnos = turnosRes.data || [];
  } else {
    appState.casillas = [];
    appState.turnos = [];
  }
}
