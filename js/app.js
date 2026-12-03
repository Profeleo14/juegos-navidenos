import { getSupabase, initSupabaseClient, isSupabaseConfigured } from './supabaseClient.js';
import { appState, isAdmin, loadCurrentProfile, loadGameData } from './state.js';
import {
  escapeHtml,
  extractErrorMessage,
  formatPlayerName,
  setButtonLoading,
  showToast
} from './utils.js';
import { renderAuthView } from './views/authView.js';
import { renderProfileView } from './views/profileView.js';
import { renderSetupView } from './views/setupView.js';
import { renderBoardView } from './views/boardView.js';

let realtimeChannel = null;
let realtimeDebounceTimer = null;
let authSubscription = null;

function getCurrentRoute() {
  const hash = window.location.hash || '';
  const cleaned = hash.replace(/^#/, '') || '/tablero';
  const validRoutes = ['/auth', '/tablero', '/preparacion', '/perfil'];
  return validRoutes.includes(cleaned) ? cleaned : '/tablero';
}

function navigate(route) {
  const target = `#${route}`;
  if (window.location.hash === target) {
    renderCurrentRoute();
  } else {
    window.location.hash = target;
  }
}

function updateNavbar() {
  const navbar = document.getElementById('app-navbar');
  const navPrep = document.getElementById('nav-item-preparacion');
  const userBadge = document.getElementById('nav-user-badge');
  const realtimePill = document.getElementById('realtime-pill');

  if (!appState.session || !appState.profile) {
    navbar.classList.add('d-none');
    return;
  }

  navbar.classList.remove('d-none');

  if (isAdmin()) {
    navPrep.classList.remove('d-none');
  } else {
    navPrep.classList.add('d-none');
  }

  const displayName = formatPlayerName(appState.profile);
  const roleLabel = isAdmin() ? 'ADMIN' : 'JUGADOR';
  userBadge.innerHTML = `<i class="bi bi-person-circle me-1"></i>${escapeHtml(displayName)} <span class="badge ${isAdmin() ? 'bg-warning text-dark' : 'bg-success'} ms-1">${roleLabel}</span>`;

  // Estado de Realtime
  realtimePill.classList.remove('d-none', 'bg-secondary', 'bg-success', 'bg-danger');
  if (appState.realtimeStatus === 'connected') {
    realtimePill.classList.add('bg-success');
    realtimePill.innerHTML = `<i class="bi bi-broadcast me-1"></i>En vivo`;
  } else if (appState.realtimeStatus === 'error') {
    realtimePill.classList.add('bg-danger');
    realtimePill.innerHTML = `<i class="bi bi-wifi-off me-1"></i>Sin tiempo real`;
  } else {
    realtimePill.classList.add('bg-secondary');
    realtimePill.innerHTML = `<i class="bi bi-broadcast me-1"></i>Conectando...`;
  }

  // Enlace activo
  const current = getCurrentRoute();
  navbar.querySelectorAll('.nav-link[data-route]').forEach((link) => {
    link.classList.toggle('active', link.dataset.route === current);
  });
}

function setupRealtime() {
  const supabase = getSupabase();
  if (!supabase || !appState.session) return;

  teardownRealtime();

  const tables = [
    'partidas',
    'equipos',
    'equipo_jugadores',
    'casillas_tablero',
    'turnos_duelos',
    'premios'
  ];

  const scheduleRefresh = () => {
    if (realtimeDebounceTimer) clearTimeout(realtimeDebounceTimer);
    realtimeDebounceTimer = setTimeout(async () => {
      try {
        await loadGameData();
        // Solo re-renderizar automáticamente en el tablero para no interrumpir formularios en edición
        if (getCurrentRoute() === '/tablero') {
          renderCurrentRoute();
        }
      } catch (err) {
        console.warn('Error al sincronizar Realtime:', err);
      }
    }, 300);
  };

  let channel = supabase.channel('juegos-navidenos-realtime');
  for (const table of tables) {
    channel = channel.on(
      'postgres_changes',
      { event: '*', schema: 'public', table },
      scheduleRefresh
    );
  }

  realtimeChannel = channel.subscribe((status) => {
    if (status === 'SUBSCRIBED') {
      appState.realtimeStatus = 'connected';
    } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
      appState.realtimeStatus = 'error';
    } else {
      appState.realtimeStatus = 'connecting';
    }
    updateNavbar();
  });
}

function teardownRealtime() {
  const supabase = getSupabase();
  if (realtimeDebounceTimer) {
    clearTimeout(realtimeDebounceTimer);
    realtimeDebounceTimer = null;
  }
  if (realtimeChannel && supabase) {
    supabase.removeChannel(realtimeChannel);
    realtimeChannel = null;
  }
  appState.realtimeStatus = 'disconnected';
}

async function refreshAllAndRender() {
  await loadGameData();
  updateNavbar();
  renderCurrentRoute();
}

function renderCurrentRoute() {
  const root = document.getElementById('app-root');

  if (!isSupabaseConfigured() || !appState.session) {
    updateNavbar();
    renderAuthView(root, {
      onAuthSuccess: async (session) => {
        await handleAuthenticatedSession(session);
      }
    });
    return;
  }

  const route = getCurrentRoute();
  if (route === '/auth') {
    navigate('/tablero');
    return;
  }

  updateNavbar();

  if (route === '/perfil') {
    renderProfileView(root, {
      onProfileUpdated: async () => {
        await refreshAllAndRender();
      }
    });
    return;
  }

  if (route === '/preparacion') {
    renderSetupView(root, {
      onDataChanged: async () => {
        await refreshAllAndRender();
      },
      onNavigate: navigate
    });
    return;
  }

  // Ruta por defecto: SCR-03 Tablero de 60 casillas
  renderBoardView(root, {
    onDataChanged: async () => {
      await refreshAllAndRender();
    }
  });
}

async function handleAuthenticatedSession(session) {
  appState.session = session;
  if (!session) {
    appState.profile = null;
    teardownRealtime();
    renderCurrentRoute();
    return;
  }

  try {
    await loadCurrentProfile();
    await loadGameData();
    setupRealtime();
    if (!window.location.hash || window.location.hash === '#/auth') {
      window.location.hash = '#/tablero';
    } else {
      renderCurrentRoute();
    }
  } catch (err) {
    showToast(extractErrorMessage(err), 'danger', 'Error cargando datos');
    renderCurrentRoute();
  }
}

function bindGlobalEvents() {
  window.addEventListener('hashchange', () => {
    // Cerrar menú móvil de Bootstrap si estaba abierto
    const collapseEl = document.getElementById('mainNavCollapse');
    if (collapseEl && collapseEl.classList.contains('show')) {
      bootstrap.Collapse.getOrCreateInstance(collapseEl).hide();
    }
    renderCurrentRoute();
  });

  const btnLogout = document.getElementById('btn-logout');
  if (btnLogout) {
    btnLogout.addEventListener('click', async () => {
      setButtonLoading(btnLogout, true, 'Saliendo...');
      try {
        const supabase = getSupabase();
        teardownRealtime();
        if (supabase) {
          await supabase.auth.signOut();
        }
        appState.session = null;
        appState.profile = null;
        window.location.hash = '#/auth';
        renderCurrentRoute();
        showToast('Sesión cerrada correctamente.', 'info');
      } catch (err) {
        showToast(extractErrorMessage(err), 'danger');
      } finally {
        setButtonLoading(btnLogout, false);
      }
    });
  }
}

async function bootstrapApp() {
  bindGlobalEvents();
  const supabase = initSupabaseClient();

  if (!supabase) {
    renderCurrentRoute();
    return;
  }

  // Escuchar cambios de sesión de Supabase Auth
  if (authSubscription) {
    authSubscription.unsubscribe();
  }
  const { data: subData } = supabase.auth.onAuthStateChange((event, session) => {
    if (event === 'SIGNED_OUT') {
      appState.session = null;
      appState.profile = null;
      teardownRealtime();
      renderCurrentRoute();
    } else if (event === 'TOKEN_REFRESHED' && session) {
      appState.session = session;
    }
  });
  authSubscription = subData?.subscription || null;

  try {
    const { data, error } = await supabase.auth.getSession();
    if (error) throw error;
    await handleAuthenticatedSession(data.session || null);
  } catch (err) {
    showToast(extractErrorMessage(err), 'danger', 'Error de conexión');
    renderCurrentRoute();
  }
}

bootstrapApp();
