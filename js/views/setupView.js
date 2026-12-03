import { getSupabase } from '../supabaseClient.js';
import {
  appState,
  getPrizeById,
  getTeamMembers,
  isAdmin
} from '../state.js';
import {
  closeModal,
  escapeHtml,
  extractErrorMessage,
  formatPlayerFullDetail,
  formatPlayerName,
  getPartidaBadgeHtml,
  openModal,
  setButtonLoading,
  showToast
} from '../utils.js';

const TEAM_ICONS = ['🎄', '🎅', '🦌', '⛄', '⭐', '🔔', '🎁', '🛷', '❄️', '🕯️'];
const TEAM_COLORS = [
  '#b91c1c',
  '#15803d',
  '#1d4ed8',
  '#b45309',
  '#7e22ce',
  '#0f766e',
  '#be185d',
  '#334155'
];

const SAMPLE_CHRISTMAS_GAMES = [
  {
    titulo: 'Adivina el Villancico',
    instrucciones: 'Tararea o silba un villancico durante 20 segundos sin decir la letra. El representante o su equipo debe adivinarlo primero.',
    premio: 'Caja de Galletas Navideñas',
    apariciones: 2
  },
  {
    titulo: 'Carrera de Cuchara y Esfera',
    instrucciones: 'Lleva una esfera o limón en una cuchara sostenida con la boca desde la salida hasta el árbol y regresa sin dejarla caer.',
    premio: 'Chocolates Artesanales',
    apariciones: 2
  },
  {
    titulo: 'Mímica Navideña Express',
    instrucciones: 'Representa 3 palabras navideñas (ej. pesebre, trineo, buñuelo) en 45 segundos usando solo gestos.',
    premio: 'Taza Navideña Sorpresa',
    apariciones: 2
  },
  {
    titulo: 'Torre de Vasos en 30 Segundos',
    instrucciones: 'Arma una pirámide con 10 vasos desechables y desármala por completo en menos de 30 segundos. Gana el más rápido.',
    premio: 'Bono Dulce Familiar',
    apariciones: 2
  },
  {
    titulo: 'Trivia de Tradiciones Familiares',
    instrucciones: 'Responde correctamente 3 preguntas sobre anécdotas de la familia o tradiciones de Navidad.',
    premio: 'Velas Aromáticas de Canela',
    apariciones: 2
  },
  {
    titulo: 'Envuelve el Regalo con una Mano',
    instrucciones: 'Envuelve una caja usando únicamente una mano y cinta adhesiva en 60 segundos. Gana el empaque mejor logrado.',
    premio: 'Kit de Snacks Festivos',
    apariciones: 2
  },
  {
    titulo: 'Reto de Trabalenguas Navideños',
    instrucciones: 'Lee en voz alta y sin equivocarte un trabalenguas navideño tres veces seguidas lo más rápido posible.',
    premio: 'Bastones de Caramelo Deluxe',
    apariciones: 2
  },
  {
    titulo: 'Dibuja a Ciegas a Santa Claus',
    instrucciones: 'Con los ojos vendados dibuja un Santa Claus en 30 segundos. La familia vota por el dibujo ganador.',
    premio: 'Calcetines Navideños',
    apariciones: 2
  },
  {
    titulo: 'Lanzamiento de Bolas de Nieve',
    instrucciones: 'Lanza 5 bolas de algodón o papel hacia un cubo a 2 metros de distancia. Gana quien enceste más.',
    premio: 'Mini Panettone',
    apariciones: 2
  },
  {
    titulo: 'Sopla el Vaso hasta la Meta',
    instrucciones: 'Impulsa un vaso de plástico a lo largo de la mesa solo soplando con un pitillo sin tocarlo con las manos.',
    premio: 'Turrón de Almendras',
    apariciones: 2
  },
  {
    titulo: 'Memoria de 10 Objetos Navideños',
    instrucciones: 'Observa 10 objetos en una bandeja durante 15 segundos y escribe todos los que recuerdes. Gana quien acierte más.',
    premio: 'Café Especial de Navidad',
    apariciones: 1
  },
  {
    titulo: 'Congelados al Ritmo Decembrino',
    instrucciones: 'Baila mientras suena la música y quédate completamente inmóvil al pausarse. El último en moverse gana el duelo.',
    premio: 'Regalo Sorpresa Misterioso',
    apariciones: 1
  }
];

/**
 * SCR-02: Preparación del evento (exclusivo ADMIN).
 */
export function renderSetupView(container, { onDataChanged, onNavigate }) {
  if (!isAdmin()) {
    container.innerHTML = `
      <div class="row justify-content-center">
        <div class="col-lg-6">
          <div class="festive-card p-5 text-center">
            <div class="display-4 text-danger mb-3"><i class="bi bi-shield-lock-fill"></i></div>
            <h2 class="fw-bold mb-2">Acceso exclusivo para Administradores</h2>
            <p class="text-muted mb-4">
              Solo los usuarios con rol <strong>ADMIN</strong> pueden gestionar equipos, juegos, premios e iniciar partidas.
            </p>
            <a href="#/tablero" class="btn btn-success fw-bold px-4">
              <i class="bi bi-grid-3x3-gap-fill me-1"></i>Ir al Tablero de Juego
            </a>
          </div>
        </div>
      </div>
    `;
    return;
  }

  const activeTeams = appState.equipos.filter((e) => e.activo);
  const activeGames = appState.juegos.filter((j) => j.activo);
  const totalSlots = activeGames.reduce((sum, g) => sum + Number(g.apariciones_tablero || 1), 0);
  const teamsReady = activeTeams.length >= 2;
  const allTeamsHaveMinPlayers =
    teamsReady && activeTeams.every((t) => getTeamMembers(t.id).length >= 2);
  const gamesReady = totalSlots >= 1 && totalSlots <= 59;
  const canStartNew = teamsReady && allTeamsHaveMinPlayers && gamesReady;

  const partida = appState.partidaActual;
  const metaPrize =
    appState.premios.find((p) => p.es_premio_meta) ||
    (partida?.premio_meta_id ? getPrizeById(partida.premio_meta_id) : null);

  const playerTeamMap = new Map(
    appState.equipoJugadores.map((ej) => [ej.usuario_id, ej.equipo_id])
  );

  container.innerHTML = `
    <div class="d-flex justify-content-between align-items-center flex-wrap gap-2 mb-4">
      <div>
        <h1 class="festive-heading display-5 text-danger mb-0">🎅 Preparación del Evento</h1>
        <p class="text-muted mb-0">Configura equipos, juegos (1 o 2 apariciones), premios y asigna jugadores.</p>
      </div>
      <div class="d-flex align-items-center gap-2">
        ${partida ? getPartidaBadgeHtml(partida.estado) : getPartidaBadgeHtml('PREPARACION')}
        <a href="#/tablero" class="btn btn-outline-success fw-bold">
          <i class="bi bi-grid-3x3-gap-fill me-1"></i>Ver Tablero
        </a>
      </div>
    </div>

    <!-- BLOQUE 1: CONTROL DE PARTIDA Y CHECKLIST -->
    <div class="festive-card p-4 mb-4">
      <div class="row g-4 align-items-center">
        <div class="col-lg-5">
          <h5 class="fw-bold text-success mb-3"><i class="bi bi-clipboard2-check-fill me-2"></i>Requisitos para iniciar</h5>
          <ul class="list-unstyled mb-0 d-flex flex-column gap-2">
            <li class="d-flex align-items-center gap-2">
              <i class="bi ${teamsReady ? 'bi-check-circle-fill text-success' : 'bi-x-circle-fill text-danger'} fs-5"></i>
              <span>Mínimo 2 equipos activos <strong>(${activeTeams.length} activos)</strong></span>
            </li>
            <li class="d-flex align-items-center gap-2">
              <i class="bi ${allTeamsHaveMinPlayers ? 'bi-check-circle-fill text-success' : 'bi-x-circle-fill text-danger'} fs-5"></i>
              <span>Mínimo 2 jugadores por cada equipo activo</span>
            </li>
            <li class="d-flex align-items-center gap-2">
              <i class="bi ${gamesReady ? 'bi-check-circle-fill text-success' : 'bi-x-circle-fill text-danger'} fs-5"></i>
              <span>Juegos activos entre 1 y 59 apariciones <strong>(${totalSlots}/59 casillas)</strong></span>
            </li>
          </ul>
        </div>

        <div class="col-lg-7">
          <div class="p-3 rounded-3 bg-light border">
            <div class="row g-2 mb-3">
              <div class="col-md-6">
                <label for="input-partida-nombre" class="form-label small fw-bold mb-1">Nombre de nueva partida</label>
                <input type="text" id="input-partida-nombre" class="form-control form-control-sm" value="${escapeHtml(partida?.nombre || 'Nochebuena en Familia')}" maxlength="80" />
              </div>
              <div class="col-md-6">
                <label for="input-meta-premio" class="form-label small fw-bold mb-1">🏆 Premio Especial de Meta (Casilla 60)</label>
                <div class="input-group input-group-sm">
                  <input type="text" id="input-meta-premio" class="form-control" value="${escapeHtml(metaPrize?.nombre || 'Gran Premio Navideño de Meta')}" maxlength="100" />
                  <button type="button" id="btn-save-meta-prize" class="btn btn-outline-warning text-dark fw-semibold" title="Guardar premio de meta">Guardar</button>
                </div>
              </div>
            </div>

            <div class="d-flex flex-wrap gap-2">
              ${
                partida?.estado === 'PAUSADA'
                  ? `<button type="button" id="btn-resume-partida" class="btn btn-warning fw-bold">
                      <i class="bi bi-play-circle-fill me-1"></i>Reanudar Partida Pausada
                    </button>`
                  : ''
              }
              ${
                partida?.estado === 'EN_CURSO'
                  ? `<button type="button" id="btn-goto-board" class="btn btn-success fw-bold">
                      <i class="bi bi-controller me-1"></i>Continuar Partida en Curso
                    </button>`
                  : ''
              }
              <button type="button" id="btn-new-partida" class="btn btn-danger fw-bold" ${canStartNew ? '' : 'disabled'}>
                <i class="bi bi-stars me-1"></i>${partida ? 'Iniciar Nueva Partida (Reiniciar Tablero)' : 'Iniciar Partida'}
              </button>
            </div>
            <div class="form-text mt-2">
              Iniciar una nueva partida reinicia posiciones de equipos, rotación, casillas (1-60) y estado de entrega de premios, conservando todos tus equipos, jugadores, juegos y premios.
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- PESTAÑAS DE CONFIGURACIÓN -->
    <ul class="nav nav-tabs mb-3 fw-bold" id="setupTabs" role="tablist">
      <li class="nav-item" role="presentation">
        <button class="nav-link active" id="tab-equipos" data-bs-toggle="tab" data-bs-target="#pane-equipos" type="button" role="tab">
          <i class="bi bi-people-fill me-1"></i>1. Equipos (${activeTeams.length})
        </button>
      </li>
      <li class="nav-item" role="presentation">
        <button class="nav-link" id="tab-asignacion" data-bs-toggle="tab" data-bs-target="#pane-asignacion" type="button" role="tab">
          <i class="bi bi-shuffle me-1"></i>2. Asignar Jugadores (${appState.usuarios.length})
        </button>
      </li>
      <li class="nav-item" role="presentation">
        <button class="nav-link" id="tab-juegos" data-bs-toggle="tab" data-bs-target="#pane-juegos" type="button" role="tab">
          <i class="bi bi-gift-fill me-1"></i>3. Juegos y Premios (${totalSlots}/59)
        </button>
      </li>
    </ul>

    <div class="tab-content">
      <!-- TAB 1: EQUIPOS -->
      <div class="tab-pane fade show active" id="pane-equipos" role="tabpanel">
        <div class="row g-4">
          <div class="col-lg-4">
            <div class="festive-card p-4">
              <h5 class="fw-bold mb-3"><i class="bi bi-plus-circle-fill text-danger me-1"></i>Crear Equipo</h5>
              <form id="form-create-team">
                <div class="mb-3">
                  <label for="team-nombre" class="form-label fw-semibold">Nombre del equipo *</label>
                  <input type="text" id="team-nombre" class="form-control" required maxlength="50" placeholder="Ej. Los Renos Veloz" />
                </div>
                <div class="row g-2 mb-3">
                  <div class="col-6">
                    <label for="team-color" class="form-label fw-semibold">Color ficha</label>
                    <select id="team-color" class="form-select">
                      ${TEAM_COLORS.map((c, i) => `<option value="${c}" ${i === activeTeams.length % TEAM_COLORS.length ? 'selected' : ''}>Color ${i + 1} (${c})</option>`).join('')}
                    </select>
                  </div>
                  <div class="col-6">
                    <label for="team-icono" class="form-label fw-semibold">Ícono</label>
                    <select id="team-icono" class="form-select">
                      ${TEAM_ICONS.map((ic, i) => `<option value="${ic}" ${i === activeTeams.length % TEAM_ICONS.length ? 'selected' : ''}>${ic}</option>`).join('')}
                    </select>
                  </div>
                </div>
                <button type="submit" id="btn-create-team" class="btn btn-danger w-100 fw-bold">
                  <i class="bi bi-plus-lg me-1"></i>Agregar Equipo
                </button>
              </form>
            </div>
          </div>

          <div class="col-lg-8">
            <div class="festive-card p-4">
              <h5 class="fw-bold mb-3">Equipos Registrados</h5>
              ${
                appState.equipos.length === 0
                  ? `<div class="alert alert-light border text-center py-4 mb-0">Aún no hay equipos creados. Crea al menos 2 equipos para comenzar.</div>`
                  : `<div class="table-responsive">
                      <table class="table align-middle mb-0">
                        <thead class="table-light">
                          <tr>
                            <th>Equipo</th>
                            <th>Jugadores</th>
                            <th>Posición</th>
                            <th>Estado</th>
                            <th class="text-end">Acciones</th>
                          </tr>
                        </thead>
                        <tbody>
                          ${appState.equipos
                            .map((eq) => {
                              const members = getTeamMembers(eq.id);
                              const okMin = members.length >= 2;
                              return `
                                <tr>
                                  <td>
                                    <span class="team-token team-token-lg" style="background:${escapeHtml(eq.color)}">
                                      <span>${escapeHtml(eq.icono)}</span>
                                      <span>${escapeHtml(eq.nombre)}</span>
                                    </span>
                                  </td>
                                  <td>
                                    <span class="badge ${okMin ? 'bg-success' : 'bg-warning text-dark'}">
                                      ${members.length} ${members.length === 1 ? 'jugador' : 'jugadores'}
                                    </span>
                                  </td>
                                  <td>Casilla ${eq.posicion_actual}</td>
                                  <td>
                                    <span class="badge ${eq.activo ? 'bg-success-subtle text-success border border-success-subtle' : 'bg-secondary-subtle text-secondary'}">
                                      ${eq.activo ? 'Activo' : 'Inactivo'}
                                    </span>
                                  </td>
                                  <td class="text-end">
                                    <button type="button" class="btn btn-sm btn-outline-secondary btn-toggle-team" data-id="${eq.id}" data-activo="${eq.activo}">
                                      ${eq.activo ? 'Desactivar' : 'Activar'}
                                    </button>
                                    <button type="button" class="btn btn-sm btn-outline-danger btn-delete-team ms-1" data-id="${eq.id}" data-nombre="${escapeHtml(eq.nombre)}">
                                      <i class="bi bi-trash"></i>
                                    </button>
                                  </td>
                                </tr>
                              `;
                            })
                            .join('')}
                        </tbody>
                      </table>
                    </div>`
              }
            </div>
          </div>
        </div>
      </div>

      <!-- TAB 2: ASIGNACIÓN DE JUGADORES -->
      <div class="tab-pane fade" id="pane-asignacion" role="tabpanel">
        <div class="row g-4">
          <div class="col-lg-7">
            <div class="festive-card p-4">
              <div class="d-flex justify-content-between align-items-center flex-wrap gap-2 mb-3">
                <div>
                  <h5 class="fw-bold mb-0"><i class="bi bi-person-lines-fill text-success me-1"></i>Asignación Manual o Aleatoria</h5>
                  <small class="text-muted">Cada jugador pertenece a un solo equipo. Mínimo 2 jugadores por equipo activo.</small>
                </div>
                <button type="button" id="btn-assign-random" class="btn btn-warning fw-bold" ${activeTeams.length < 2 ? 'disabled' : ''}>
                  <i class="bi bi-shuffle me-1"></i>Asignar Aleatoriamente
                </button>
              </div>

              ${
                appState.usuarios.length === 0
                  ? `<div class="alert alert-info mb-0">No hay usuarios registrados todavía.</div>`
                  : `<form id="form-manual-assign">
                      <div class="table-responsive">
                        <table class="table table-sm align-middle">
                          <thead class="table-light">
                            <tr>
                              <th>Jugador</th>
                              <th>Rol</th>
                              <th style="min-width: 200px;">Equipo asignado</th>
                            </tr>
                          </thead>
                          <tbody>
                            ${appState.usuarios
                              .map((u) => {
                                const currentTeamId = playerTeamMap.get(u.id) || '';
                                return `
                                  <tr>
                                    <td>
                                      <div class="fw-bold">${escapeHtml(formatPlayerName(u))}</div>
                                      <div class="small text-muted">${escapeHtml(formatPlayerFullDetail(u))}</div>
                                    </td>
                                    <td>
                                      <span class="badge ${u.rol === 'ADMIN' ? 'bg-warning text-dark' : 'bg-light text-dark border'}">${escapeHtml(u.rol)}</span>
                                    </td>
                                    <td>
                                      <select class="form-select form-select-sm manual-team-select" data-user-id="${u.id}">
                                        <option value="">— Sin equipo —</option>
                                        ${activeTeams
                                          .map(
                                            (eq) =>
                                              `<option value="${eq.id}" ${currentTeamId === eq.id ? 'selected' : ''}>${escapeHtml(eq.icono)} ${escapeHtml(eq.nombre)}</option>`
                                          )
                                          .join('')}
                                      </select>
                                    </td>
                                  </tr>
                                `;
                              })
                              .join('')}
                          </tbody>
                        </table>
                      </div>
                      <div id="assign-feedback" class="mb-3"></div>
                      <div class="d-flex justify-content-end">
                        <button type="submit" id="btn-save-manual-assign" class="btn btn-success fw-bold" ${activeTeams.length < 2 ? 'disabled' : ''}>
                          <i class="bi bi-check2-all me-1"></i>Guardar Asignación Manual
                        </button>
                      </div>
                    </form>`
              }
            </div>
          </div>

          <div class="col-lg-5">
            <div class="festive-card p-4">
              <h5 class="fw-bold mb-3">Resumen de Integrantes por Equipo</h5>
              ${
                activeTeams.length === 0
                  ? `<p class="text-muted mb-0">Crea equipos activos en la pestaña anterior.</p>`
                  : `<div class="d-flex flex-column gap-3">
                      ${activeTeams
                        .map((eq) => {
                          const members = getTeamMembers(eq.id);
                          const valid = members.length >= 2;
                          return `
                            <div class="p-3 rounded-3 border ${valid ? 'border-success-subtle bg-success-subtle bg-opacity-10' : 'border-warning bg-warning-subtle bg-opacity-25'}">
                              <div class="d-flex justify-content-between align-items-center mb-2">
                                <span class="team-token team-token-lg" style="background:${escapeHtml(eq.color)}">
                                  <span>${escapeHtml(eq.icono)}</span>
                                  <span>${escapeHtml(eq.nombre)}</span>
                                </span>
                                <span class="badge ${valid ? 'bg-success' : 'bg-danger'}">
                                  ${members.length} / mín. 2
                                </span>
                              </div>
                              ${
                                members.length === 0
                                  ? `<div class="small text-muted">Sin integrantes asignados</div>`
                                  : `<div class="d-flex flex-wrap gap-1">
                                      ${members
                                        .map(
                                          (m) =>
                                            `<span class="badge text-bg-light border">${escapeHtml(formatPlayerName(m.usuario))}</span>`
                                        )
                                        .join('')}
                                    </div>`
                              }
                            </div>
                          `;
                        })
                        .join('')}
                    </div>`
              }
            </div>
          </div>
        </div>
      </div>

      <!-- TAB 3: JUEGOS Y PREMIOS -->
      <div class="tab-pane fade" id="pane-juegos" role="tabpanel">
        <div class="row g-4">
          <div class="col-lg-4">
            <div class="festive-card p-4">
              <div class="d-flex justify-content-between align-items-center mb-3">
                <h5 class="fw-bold mb-0"><i class="bi bi-dice-5-fill text-danger me-1"></i>Registrar Juego</h5>
              </div>
              <form id="form-create-game">
                <div class="mb-3">
                  <label for="game-titulo" class="form-label fw-semibold">Título del juego *</label>
                  <input type="text" id="game-titulo" class="form-control" required maxlength="100" placeholder="Ej. Adivina el Villancico" />
                </div>
                <div class="mb-3">
                  <label for="game-instrucciones" class="form-label fw-semibold">Instrucciones *</label>
                  <textarea id="game-instrucciones" class="form-control" rows="3" required maxlength="600" placeholder="Explica brevemente cómo se juega y cómo se gana el duelo..."></textarea>
                </div>
                <div class="mb-3">
                  <label for="game-premio-nombre" class="form-label fw-semibold">Premio asociado *</label>
                  <input type="text" id="game-premio-nombre" class="form-control" required maxlength="100" placeholder="Ej. Caja de Chocolates Navideños" />
                </div>
                <div class="mb-3">
                  <label class="form-label fw-semibold">Apariciones en el tablero (1 a 59) *</label>
                  <div class="d-flex gap-3">
                    <div class="form-check">
                      <input class="form-check-input" type="radio" name="game-apariciones" id="apar-1" value="1" checked />
                      <label class="form-check-label fw-semibold" for="apar-1">1 aparición</label>
                    </div>
                    <div class="form-check">
                      <input class="form-check-input" type="radio" name="game-apariciones" id="apar-2" value="2" />
                      <label class="form-check-label fw-semibold" for="apar-2">2 apariciones</label>
                    </div>
                  </div>
                </div>
                <button type="submit" id="btn-create-game" class="btn btn-danger w-100 fw-bold">
                  <i class="bi bi-plus-circle me-1"></i>Guardar Juego y Premio
                </button>
              </form>

              <hr class="my-4" />
              <div class="d-grid">
                <button type="button" id="btn-seed-games" class="btn btn-outline-success btn-sm fw-bold">
                  <i class="bi bi-magic me-1"></i>Cargar 12 juegos navideños de ejemplo
                </button>
                <small class="text-muted text-center mt-1">Ideal para probar o armar la fiesta en segundos.</small>
              </div>
            </div>
          </div>

          <div class="col-lg-8">
            <div class="festive-card p-4">
              <div class="d-flex justify-content-between align-items-center flex-wrap gap-2 mb-3">
                <h5 class="fw-bold mb-0">Catálogo de Juegos Activos</h5>
                <span class="badge ${totalSlots <= 59 && totalSlots > 0 ? 'bg-success' : 'bg-danger'} px-3 py-2">
                  Casillas ocupadas: ${totalSlots} / 59
                </span>
              </div>

              <div class="progress mb-3" style="height: 10px;">
                <div class="progress-bar ${totalSlots > 59 ? 'bg-danger' : 'bg-success'}" style="width: ${Math.min(100, Math.round((totalSlots / 59) * 100))}%"></div>
              </div>

              ${
                appState.juegos.length === 0
                  ? `<div class="alert alert-light border text-center py-4 mb-0">No hay juegos registrados aún. Crea uno o usa el pack navideño de ejemplo.</div>`
                  : `<div class="table-responsive">
                      <table class="table align-middle mb-0">
                        <thead class="table-light">
                          <tr>
                            <th>Juego e Instrucciones</th>
                            <th>Premio</th>
                            <th class="text-center">Apariciones</th>
                            <th class="text-end">Acciones</th>
                          </tr>
                        </thead>
                        <tbody>
                          ${appState.juegos
                            .map((g) => {
                              const prize = getPrizeById(g.premio_id);
                              return `
                                <tr class="${g.activo ? '' : 'opacity-50'}">
                                  <td>
                                    <div class="fw-bold">${escapeHtml(g.titulo)}</div>
                                    <div class="small text-muted">${escapeHtml(g.instrucciones)}</div>
                                  </td>
                                  <td>
                                    <span class="badge bg-warning-subtle text-dark border border-warning">
                                      🎁 ${escapeHtml(prize?.nombre || 'Sin premio')}
                                    </span>
                                  </td>
                                  <td class="text-center">
                                    <select class="form-select form-select-sm d-inline-block w-auto select-apariciones" data-id="${g.id}">
                                      <option value="1" ${g.apariciones_tablero === 1 ? 'selected' : ''}>1x</option>
                                      <option value="2" ${g.apariciones_tablero === 2 ? 'selected' : ''}>2x</option>
                                    </select>
                                  </td>
                                  <td class="text-end text-nowrap">
                                    <button type="button" class="btn btn-sm btn-outline-secondary btn-toggle-game" data-id="${g.id}" data-activo="${g.activo}">
                                      ${g.activo ? 'Ocultar' : 'Activar'}
                                    </button>
                                    <button type="button" class="btn btn-sm btn-outline-danger btn-delete-game ms-1" data-id="${g.id}">
                                      <i class="bi bi-trash"></i>
                                    </button>
                                  </td>
                                </tr>
                              `;
                            })
                            .join('')}
                        </tbody>
                      </table>
                    </div>`
              }
            </div>
          </div>
        </div>
      </div>
    </div>
  `;

  bindSetupEvents(container, { onDataChanged, onNavigate, metaPrize, partida });
}

function bindSetupEvents(container, { onDataChanged, onNavigate, metaPrize, partida }) {
  const supabase = getSupabase();

  // Ir al tablero
  const btnGotoBoard = document.getElementById('btn-goto-board');
  if (btnGotoBoard) {
    btnGotoBoard.addEventListener('click', () => onNavigate('/tablero'));
  }

  // Guardar premio especial de Meta (casilla 60)
  const btnSaveMeta = document.getElementById('btn-save-meta-prize');
  if (btnSaveMeta) {
    btnSaveMeta.addEventListener('click', async () => {
      const nombre = document.getElementById('input-meta-premio').value.trim();
      if (!nombre) {
        showToast('Escribe el nombre del premio de meta.', 'warning');
        return;
      }
      setButtonLoading(btnSaveMeta, true, '...');
      try {
        if (metaPrize) {
          const { error } = await supabase
            .from('premios')
            .update({ nombre, es_premio_meta: true })
            .eq('id', metaPrize.id);
          if (error) throw error;
        } else {
          const { error } = await supabase.from('premios').insert({
            nombre,
            descripcion: 'Premio especial por conquistar la casilla 60 (META)',
            es_premio_meta: true
          });
          if (error) throw error;
        }
        showToast('Premio especial de Meta guardado.', 'success');
        await onDataChanged();
      } catch (err) {
        showToast(extractErrorMessage(err), 'danger');
      } finally {
        setButtonLoading(btnSaveMeta, false);
      }
    });
  }

  // Reanudar partida pausada
  const btnResume = document.getElementById('btn-resume-partida');
  if (btnResume) {
    btnResume.addEventListener('click', async () => {
      setButtonLoading(btnResume, true, 'Reanudando...');
      try {
        const { error } = await supabase.rpc('iniciar_o_reanudar_partida', {
          p_modo: 'REANUDAR'
        });
        if (error) throw error;
        showToast('¡Partida reanudada! Vamos al tablero.', 'success');
        await onDataChanged();
        onNavigate('/tablero');
      } catch (err) {
        showToast(extractErrorMessage(err), 'danger');
      } finally {
        setButtonLoading(btnResume, false);
      }
    });
  }

  // Iniciar nueva partida (con confirmación si ya hay partida)
  const btnNewPartida = document.getElementById('btn-new-partida');
  if (btnNewPartida) {
    btnNewPartida.addEventListener('click', () => {
      const executeStart = async (confirmBtn) => {
        const nombrePartida = document.getElementById('input-partida-nombre').value.trim();
        const metaNombre = document.getElementById('input-meta-premio').value.trim();
        const targetBtn = confirmBtn || btnNewPartida;
        setButtonLoading(targetBtn, true, 'Generando tablero...');
        try {
          let metaId = metaPrize?.id || null;
          if (metaNombre) {
            if (metaId) {
              await supabase.from('premios').update({ nombre: metaNombre, es_premio_meta: true }).eq('id', metaId);
            } else {
              const { data: createdMeta, error: metaErr } = await supabase
                .from('premios')
                .insert({ nombre: metaNombre, descripcion: 'Premio especial de Meta', es_premio_meta: true })
                .select('id')
                .single();
              if (metaErr) throw metaErr;
              metaId = createdMeta.id;
            }
          }

          const { data, error } = await supabase.rpc('iniciar_o_reanudar_partida', {
            p_modo: 'NUEVA',
            p_nombre: nombrePartida || null,
            p_premio_meta_id: metaId
          });
          if (error) throw error;

          closeModal();
          showToast(
            `¡Partida iniciada! Se distribuyeron ${data.casillas_con_juego} juegos ocultos en el tablero.`,
            'success'
          );
          await onDataChanged();
          onNavigate('/tablero');
        } catch (err) {
          showToast(extractErrorMessage(err), 'danger');
        } finally {
          setButtonLoading(targetBtn, false);
        }
      };

      if (partida) {
        openModal({
          title: 'Confirmar Nueva Partida',
          bodyHtml: `
            <p class="mb-2">Se iniciará una <strong>nueva partida</strong> con un tablero de 60 casillas barajado aleatoriamente.</p>
            <ul class="small text-muted mb-0">
              <li>Las posiciones de los equipos volverán a 0.</li>
              <li>Los premios volverán a estado pendiente de entrega.</li>
              <li>Tus equipos, jugadores, juegos y premios se conservarán intactos.</li>
            </ul>
          `,
          footerHtml: `
            <button type="button" class="btn btn-secondary" data-bs-dismiss="modal">Cancelar</button>
            <button type="button" id="btn-confirm-new-partida" class="btn btn-danger fw-bold">Sí, iniciar nueva partida</button>
          `
        });
        document.getElementById('btn-confirm-new-partida').addEventListener('click', (ev) => {
          executeStart(ev.currentTarget);
        });
      } else {
        executeStart(btnNewPartida);
      }
    });
  }

  // Crear equipo
  const formCreateTeam = document.getElementById('form-create-team');
  formCreateTeam.addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = document.getElementById('btn-create-team');
    const nombre = document.getElementById('team-nombre').value.trim();
    const color = document.getElementById('team-color').value;
    const icono = document.getElementById('team-icono').value;

    if (!nombre) {
      showToast('Ingresa un nombre para el equipo.', 'warning');
      return;
    }

    setButtonLoading(btn, true, 'Guardando...');
    try {
      const { error } = await supabase.from('equipos').insert({
        nombre,
        color,
        icono,
        orden_turno: appState.equipos.length + 1
      });
      if (error) throw error;
      showToast(`Equipo "${nombre}" creado.`, 'success');
      await onDataChanged();
    } catch (err) {
      showToast(extractErrorMessage(err), 'danger');
    } finally {
      setButtonLoading(btn, false);
    }
  });

  // Activar/desactivar equipo
  container.querySelectorAll('.btn-toggle-team').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const id = btn.dataset.id;
      const activo = btn.dataset.activo === 'true';
      setButtonLoading(btn, true, '...');
      try {
        const { error } = await supabase.from('equipos').update({ activo: !activo }).eq('id', id);
        if (error) throw error;
        showToast(`Equipo ${!activo ? 'activado' : 'desactivado'}.`, 'success');
        await onDataChanged();
      } catch (err) {
        showToast(extractErrorMessage(err), 'danger');
      } finally {
        setButtonLoading(btn, false);
      }
    });
  });

  // Eliminar equipo
  container.querySelectorAll('.btn-delete-team').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const id = btn.dataset.id;
      const nombre = btn.dataset.nombre;
      setButtonLoading(btn, true, '...');
      try {
        const { error } = await supabase.from('equipos').delete().eq('id', id);
        if (error) throw error;
        showToast(`Equipo "${nombre}" eliminado.`, 'success');
        await onDataChanged();
      } catch (err) {
        showToast(
          `No se pudo eliminar (puede tener turnos registrados). Puedes desactivarlo en su lugar. (${extractErrorMessage(err)})`,
          'warning'
        );
      } finally {
        setButtonLoading(btn, false);
      }
    });
  });

  // Asignación aleatoria (RPC asignar_equipos)
  const btnRandom = document.getElementById('btn-assign-random');
  if (btnRandom) {
    btnRandom.addEventListener('click', async () => {
      setButtonLoading(btnRandom, true, 'Sorteando...');
      try {
        const { error } = await supabase.rpc('asignar_equipos', {
          p_modo: 'ALEATORIO',
          p_asignaciones: null
        });
        if (error) throw error;
        showToast('¡Jugadores asignados aleatoriamente a los equipos!', 'success');
        await onDataChanged();
      } catch (err) {
        showToast(extractErrorMessage(err), 'danger');
      } finally {
        setButtonLoading(btnRandom, false);
      }
    });
  }

  // Asignación manual (RPC asignar_equipos)
  const formManual = document.getElementById('form-manual-assign');
  if (formManual) {
    formManual.addEventListener('submit', async (e) => {
      e.preventDefault();
      const btn = document.getElementById('btn-save-manual-assign');
      const feedback = document.getElementById('assign-feedback');
      feedback.innerHTML = '';

      const asignaciones = [];
      container.querySelectorAll('.manual-team-select').forEach((sel) => {
        if (sel.value) {
          asignaciones.push({
            usuario_id: sel.dataset.userId,
            equipo_id: sel.value
          });
        }
      });

      setButtonLoading(btn, true, 'Guardando...');
      try {
        const { error } = await supabase.rpc('asignar_equipos', {
          p_modo: 'MANUAL',
          p_asignaciones: asignaciones
        });
        if (error) throw error;
        showToast('Asignación manual guardada correctamente.', 'success');
        await onDataChanged();
      } catch (err) {
        const msg = extractErrorMessage(err);
        feedback.innerHTML = `<div class="alert alert-danger py-2 mb-0">${escapeHtml(msg)}</div>`;
        showToast(msg, 'danger');
      } finally {
        setButtonLoading(btn, false);
      }
    });
  }

  // Crear juego + premio
  const formGame = document.getElementById('form-create-game');
  formGame.addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = document.getElementById('btn-create-game');
    const titulo = document.getElementById('game-titulo').value.trim();
    const instrucciones = document.getElementById('game-instrucciones').value.trim();
    const premioNombre = document.getElementById('game-premio-nombre').value.trim();
    const apariciones = Number(
      container.querySelector('input[name="game-apariciones"]:checked')?.value || 1
    );

    if (!titulo || !instrucciones || !premioNombre) {
      showToast('Completa título, instrucciones y premio asociado.', 'warning');
      return;
    }

    setButtonLoading(btn, true, 'Guardando...');
    try {
      const { data: premio, error: prizeErr } = await supabase
        .from('premios')
        .insert({
          nombre: premioNombre,
          descripcion: `Premio del juego: ${titulo}`,
          es_premio_meta: false
        })
        .select('id')
        .single();

      if (prizeErr) throw prizeErr;

      const { error: gameErr } = await supabase.from('juegos').insert({
        titulo,
        instrucciones,
        premio_id: premio.id,
        apariciones_tablero: apariciones,
        activo: true
      });
      if (gameErr) throw gameErr;

      showToast(`Juego "${titulo}" (${apariciones}x) registrado.`, 'success');
      await onDataChanged();
    } catch (err) {
      showToast(extractErrorMessage(err), 'danger');
    } finally {
      setButtonLoading(btn, false);
    }
  });

  // Cargar pack de juegos navideños de ejemplo
  const btnSeed = document.getElementById('btn-seed-games');
  if (btnSeed) {
    btnSeed.addEventListener('click', async () => {
      setButtonLoading(btnSeed, true, 'Cargando pack...');
      try {
        for (const item of SAMPLE_CHRISTMAS_GAMES) {
          const { data: p, error: pe } = await supabase
            .from('premios')
            .insert({
              nombre: item.premio,
              descripcion: `Premio para ${item.titulo}`,
              es_premio_meta: false
            })
            .select('id')
            .single();
          if (pe) throw pe;

          const { error: ge } = await supabase.from('juegos').insert({
            titulo: item.titulo,
            instrucciones: item.instrucciones,
            premio_id: p.id,
            apariciones_tablero: item.apariciones,
            activo: true
          });
          if (ge) throw ge;
        }
        showToast('Se cargaron 12 juegos navideños (22 casillas) con sus premios.', 'success');
        await onDataChanged();
      } catch (err) {
        showToast(extractErrorMessage(err), 'danger');
      } finally {
        setButtonLoading(btnSeed, false);
      }
    });
  }

  // Cambiar apariciones (1 o 2)
  container.querySelectorAll('.select-apariciones').forEach((sel) => {
    sel.addEventListener('change', async () => {
      const id = sel.dataset.id;
      const val = Number(sel.value);
      sel.disabled = true;
      try {
        const { error } = await supabase
          .from('juegos')
          .update({ apariciones_tablero: val })
          .eq('id', id);
        if (error) throw error;
        showToast(`Apariciones actualizadas a ${val}x.`, 'success');
        await onDataChanged();
      } catch (err) {
        showToast(extractErrorMessage(err), 'danger');
      } finally {
        sel.disabled = false;
      }
    });
  });

  // Activar/ocultar juego
  container.querySelectorAll('.btn-toggle-game').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const id = btn.dataset.id;
      const activo = btn.dataset.activo === 'true';
      setButtonLoading(btn, true, '...');
      try {
        const { error } = await supabase.from('juegos').update({ activo: !activo }).eq('id', id);
        if (error) throw error;
        await onDataChanged();
      } catch (err) {
        showToast(extractErrorMessage(err), 'danger');
      } finally {
        setButtonLoading(btn, false);
      }
    });
  });

  // Eliminar juego
  container.querySelectorAll('.btn-delete-game').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const id = btn.dataset.id;
      setButtonLoading(btn, true, '...');
      try {
        const { error } = await supabase.from('juegos').delete().eq('id', id);
        if (error) throw error;
        showToast('Juego eliminado del catálogo.', 'success');
        await onDataChanged();
      } catch (err) {
        showToast(extractErrorMessage(err), 'danger');
      } finally {
        setButtonLoading(btn, false);
      }
    });
  });
}
