import { getSupabase } from '../supabaseClient.js';
import {
  appState,
  getGameById,
  getPendingDuel,
  getPrizeById,
  getTeamById,
  getTeamMembers,
  getUserById,
  isAdmin
} from '../state.js';
import {
  escapeHtml,
  extractErrorMessage,
  formatDateTime,
  formatPlayerName,
  getPartidaBadgeHtml,
  openModal,
  setButtonLoading,
  showToast
} from '../utils.js';

const DICE_FACES = ['🎲', '⚀', '⚁', '⚂', '⚃', '⚄', '⚅'];

/**
 * SCR-03: Tablero de 60 casillas, control de turnos/duelos, posiciones, historial y premios.
 */
export function renderBoardView(container, { onDataChanged }) {
  const partida = appState.partidaActual;
  const admin = isAdmin();

  if (!partida) {
    container.innerHTML = `
      <div class="row justify-content-center">
        <div class="col-lg-7">
          <div class="festive-card p-5 text-center">
            <div class="display-3 mb-2">🎄🎲🎁</div>
            <h2 class="festive-heading display-5 text-danger mb-2">Aún no hay una partida activa</h2>
            <p class="text-muted mb-4">
              ${
                admin
                  ? 'Configura tus equipos, asigna los jugadores y registra tus juegos navideños para generar el tablero de 60 casillas.'
                  : 'Espera a que el anfitrión (ADMIN) inicie la partida. Esta pantalla se actualizará automáticamente en tiempo real.'
              }
            </p>
            ${
              admin
                ? `<a href="#/preparacion" class="btn btn-danger btn-lg fw-bold px-4">
                    <i class="bi bi-sliders me-2"></i>Ir a Preparación del Evento
                  </a>`
                : `<div class="badge bg-success-subtle text-success border border-success px-3 py-2">
                    <i class="bi bi-broadcast me-1"></i>Esperando inicio en vivo...
                  </div>`
            }
          </div>
        </div>
      </div>
    `;
    return;
  }

  const activeTeams = appState.equipos.filter((e) => e.activo);
  const currentTeam = getTeamById(partida.equipo_turno_actual_id);
  const pendingDuel = getPendingDuel();
  const metaPrize = getPrizeById(partida.premio_meta_id);

  // Estadísticas del tablero
  const ocultosCount = appState.casillas.filter((c) => c.estado === 'OCULTO_DISPONIBLE').length;
  const jugadosCount = appState.casillas.filter((c) => c.estado === 'JUGADO' && !c.es_meta).length;

  // Equipos agrupados por posición (0..60)
  const teamsByPos = new Map();
  for (const eq of activeTeams) {
    const pos = Number(eq.posicion_actual || 0);
    if (!teamsByPos.has(pos)) teamsByPos.set(pos, []);
    teamsByPos.get(pos).push(eq);
  }

  // Contar duelos ganados por equipo en esta partida
  const winsByTeam = new Map();
  for (const t of appState.turnos) {
    if (t.estado === 'RESUELTO' && t.equipo_ganador_id) {
      winsByTeam.set(t.equipo_ganador_id, (winsByTeam.get(t.equipo_ganador_id) || 0) + 1);
    }
  }

  // Posiciones ordenadas
  const standings = [...activeTeams].sort((a, b) => {
    if (b.posicion_actual !== a.posicion_actual) return b.posicion_actual - a.posicion_actual;
    return (winsByTeam.get(b.id) || 0) - (winsByTeam.get(a.id) || 0);
  });

  // Premios entregados en esta partida
  const deliveredPrizes = appState.turnos.filter(
    (t) => t.estado === 'RESUELTO' && t.premio_entregado && t.premio_id
  );

  // Último turno para mostrar info de dado/salto
  const latestTurn = appState.turnos[0] || null;
  const rivalOptions = activeTeams.filter((e) => e.id !== currentTeam?.id);

  container.innerHTML = `
    <!-- CABECERA DE PARTIDA -->
    <div class="festive-card p-3 p-md-4 mb-4">
      <div class="d-flex justify-content-between align-items-center flex-wrap gap-3">
        <div>
          <div class="d-flex align-items-center flex-wrap gap-2 mb-1">
            <h1 class="festive-heading fs-1 text-danger mb-0">${escapeHtml(partida.nombre)}</h1>
            ${getPartidaBadgeHtml(partida.estado)}
          </div>
          <div class="small text-muted d-flex flex-wrap gap-3">
            <span><i class="bi bi-hash"></i> Turno: <strong>${partida.numero_turno_actual}</strong></span>
            <span><i class="bi bi-question-circle text-danger"></i> Juegos ocultos: <strong>${ocultosCount}</strong></span>
            <span><i class="bi bi-check-circle text-success"></i> Jugados: <strong>${jugadosCount}</strong></span>
            <span><i class="bi bi-trophy text-warning"></i> Premio Meta: <strong>${escapeHtml(metaPrize?.nombre || 'Premio Especial')}</strong></span>
          </div>
        </div>

        <div class="d-flex align-items-center flex-wrap gap-2">
          ${
            admin && partida.estado === 'EN_CURSO'
              ? `<button type="button" id="btn-pause-match" class="btn btn-warning btn-sm fw-bold">
                  <i class="bi bi-pause-circle-fill me-1"></i>Pausar Partida
                </button>`
              : ''
          }
          ${
            admin && partida.estado === 'PAUSADA'
              ? `<button type="button" id="btn-resume-match" class="btn btn-success btn-sm fw-bold">
                  <i class="bi bi-play-circle-fill me-1"></i>Reanudar Partida
                </button>`
              : ''
          }
          ${
            admin
              ? `<a href="#/preparacion" class="btn btn-outline-danger btn-sm fw-bold">
                  <i class="bi bi-sliders me-1"></i>Preparación
                </a>`
              : ''
          }
        </div>
      </div>
    </div>

    <!-- BANNER DE VICTORIA EN META (CASILLA 60) -->
    ${partida.estado === 'FINALIZADA' ? renderVictoryBanner(partida, metaPrize) : ''}

    <!-- BANNER DE PARTIDA PAUSADA -->
    ${
      partida.estado === 'PAUSADA'
        ? `<div class="alert alert-warning border-warning d-flex justify-content-between align-items-center flex-wrap gap-2 mb-4 shadow-sm">
            <div>
              <i class="bi bi-pause-btn-fill me-2 fs-5"></i>
              <strong>Partida en pausa.</strong> Todo el progreso del tablero y los turnos está guardado en Supabase. Puedes cerrar el navegador y reanudar exactamente aquí.
            </div>
            ${
              admin
                ? `<button type="button" id="btn-resume-banner" class="btn btn-success btn-sm fw-bold">Reanudar ahora</button>`
                : ''
            }
          </div>`
        : ''
    }

    <!-- PANEL DE DUELO ACTIVO (SI HAY DUELO PENDIENTE) -->
    ${pendingDuel ? renderPendingDuelPanel(pendingDuel, admin, partida.estado) : ''}

    <!-- PANEL DE LANZAMIENTO DE DADO (SI ESTÁ EN CURSO Y SIN DUELO PENDIENTE) -->
    ${
      partida.estado === 'EN_CURSO' && !pendingDuel
        ? renderTurnControlPanel({ currentTeam, latestTurn, rivalOptions, admin })
        : ''
    }

    <!-- CUERPO PRINCIPAL: TABLERO 60 CASILLAS + PANELES LATERALES -->
    <div class="row g-4">
      <div class="col-xl-8">
        <div class="festive-card p-3 p-md-4">
          <div class="d-flex justify-content-between align-items-center flex-wrap gap-2 mb-3">
            <h4 class="fw-bold mb-0 text-success">
              <i class="bi bi-grid-3x3-gap-fill me-2"></i>Tablero Navideño (Casillas 1 a 60)
            </h4>
            <div class="d-flex flex-wrap gap-2 small">
              <span class="badge bg-danger-subtle text-danger border border-danger-subtle">? Oculto</span>
              <span class="badge bg-success-subtle text-success border border-success-subtle">OK Jugado</span>
              <span class="badge bg-light text-secondary border">❄️ Libre</span>
              <span class="badge bg-warning text-dark">🏆 60 Meta</span>
            </div>
          </div>

          <!-- ZONA DE SALIDA (CASILLA 0) -->
          <div class="start-zone mb-3 d-flex align-items-center justify-content-between flex-wrap gap-2">
            <span class="fw-bold text-success small">
              <i class="bi bi-flag-fill me-1"></i>SALIDA (Casilla 0)
            </span>
            <div class="d-flex flex-wrap gap-2">
              ${
                (teamsByPos.get(0) || []).length > 0
                  ? teamsByPos
                      .get(0)
                      .map((eq) => renderTeamToken(eq, true))
                      .join('')
                  : `<span class="small text-muted fst-italic">Todos los equipos ya están en el recorrido</span>`
              }
            </div>
          </div>

          <!-- GRILLA 1..60 -->
          <div class="board-grid" id="board-grid">
            ${appState.casillas.map((casilla) => renderBoardTile(casilla, teamsByPos.get(casilla.numero_casilla) || [])).join('')}
          </div>
        </div>
      </div>

      <!-- COLUMNA LATERAL: POSICIONES, PREMIOS E HISTORIAL -->
      <div class="col-xl-4 d-flex flex-column gap-4">
        <!-- TABLA DE POSICIONES -->
        <div class="festive-card p-3 p-md-4">
          <h5 class="fw-bold text-danger mb-3"><i class="bi bi-trophy-fill me-2"></i>Tabla de Posiciones</h5>
          <div class="d-flex flex-column gap-2">
            ${standings
              .map((eq, idx) => {
                const members = getTeamMembers(eq.id);
                const isTurn = partida.estado === 'EN_CURSO' && partida.equipo_turno_actual_id === eq.id;
                const wins = winsByTeam.get(eq.id) || 0;
                return `
                  <div class="p-2 px-3 rounded-3 border ${isTurn ? 'border-warning bg-warning-subtle bg-opacity-25' : 'bg-light'}">
                    <div class="d-flex justify-content-between align-items-center mb-1">
                      <div class="d-flex align-items-center gap-2">
                        <span class="fw-black text-muted">#${idx + 1}</span>
                        ${renderTeamToken(eq, true)}
                        ${isTurn ? `<span class="badge bg-warning text-dark">En turno</span>` : ''}
                      </div>
                      <div class="text-end">
                        <span class="badge bg-dark">Casilla ${eq.posicion_actual}/60</span>
                        <span class="badge bg-success ms-1" title="Duelos / Meta ganados">🏆 ${wins}</span>
                      </div>
                    </div>
                    <div class="d-flex flex-wrap gap-1 mt-1">
                      ${members
                        .map(
                          (m) => `
                            <span class="badge text-bg-light border small ${m.participo_en_ciclo ? 'border-success text-success' : ''}" title="${m.participo_en_ciclo ? 'Ya participó en el ciclo actual' : 'Pendiente en el ciclo actual'}">
                              ${m.participo_en_ciclo ? '✓ ' : ''}${escapeHtml(formatPlayerName(m.usuario))}
                            </span>
                          `
                        )
                        .join('')}
                    </div>
                  </div>
                `;
              })
              .join('')}
          </div>
        </div>

        <!-- PREMIOS ENTREGADOS -->
        <div class="festive-card p-3 p-md-4">
          <div class="d-flex justify-content-between align-items-center mb-3">
            <h5 class="fw-bold text-success mb-0"><i class="bi bi-gift-fill me-2"></i>Premios Entregados</h5>
            <span class="badge bg-success">${deliveredPrizes.length}</span>
          </div>
          ${
            deliveredPrizes.length === 0
              ? `<p class="text-muted small mb-0">Todavía no se ha entregado ningún premio en esta partida.</p>`
              : `<div class="history-scroll d-flex flex-column gap-2">
                  ${deliveredPrizes
                    .map((t) => {
                      const prize = getPrizeById(t.premio_id);
                      const winTeam = getTeamById(t.equipo_ganador_id);
                      const winUser = getUserById(t.usuario_ganador_id);
                      return `
                        <div class="p-2 px-3 rounded-3 border ${t.es_meta ? 'border-warning bg-warning-subtle bg-opacity-25' : 'bg-light'}">
                          <div class="d-flex justify-content-between align-items-start gap-2">
                            <div class="fw-bold small">
                              ${t.es_meta ? '🏆 [META] ' : '🎁 '}${escapeHtml(prize?.nombre || 'Premio')}
                            </div>
                            <span class="small text-muted text-nowrap">Casilla ${t.casilla_destino}</span>
                          </div>
                          <div class="small mt-1 d-flex align-items-center flex-wrap gap-1">
                            <span>Ganó: <strong>${escapeHtml(formatPlayerName(winUser))}</strong></span>
                            ${winTeam ? renderTeamToken(winTeam, false) : ''}
                          </div>
                        </div>
                      `;
                    })
                    .join('')}
                </div>`
          }
        </div>

        <!-- HISTORIAL RECIENTE DE TURNOS Y DUELOS -->
        <div class="festive-card p-3 p-md-4">
          <div class="d-flex justify-content-between align-items-center mb-3">
            <h5 class="fw-bold text-primary mb-0"><i class="bi bi-clock-history me-2"></i>Historial Reciente</h5>
            <span class="badge bg-primary">${appState.turnos.length}</span>
          </div>
          ${
            appState.turnos.length === 0
              ? `<p class="text-muted small mb-0">Lanza el dado para comenzar el primer turno.</p>`
              : `<div class="history-scroll d-flex flex-column gap-2">
                  ${appState.turnos
                    .slice(0, 20)
                    .map((t) => renderTurnHistoryItem(t))
                    .join('')}
                </div>`
          }
        </div>
      </div>
    </div>
  `;

  bindBoardEvents(container, { partida, pendingDuel, onDataChanged });
}

function renderVictoryBanner(partida, metaPrize) {
  const winnerTeam = getTeamById(partida.ganador_meta_equipo_id);
  const winnerUser = getUserById(partida.ganador_meta_usuario_id);

  return `
    <div class="victory-banner p-4 mb-4 text-center">
      <div class="display-4 mb-1">🏆🎄🎉</div>
      <h2 class="festive-heading display-4 mb-2">¡META ALCANZADA - PARTIDA FINALIZADA!</h2>
      <p class="fs-5 mb-2">
        El equipo ganador de la Casilla 60 es:
        ${winnerTeam ? renderTeamToken(winnerTeam, true) : '<strong>Equipo Ganador</strong>'}
      </p>
      <p class="mb-2 opacity-90">
        Representante en meta: <strong>${escapeHtml(formatPlayerName(winnerUser))}</strong>
      </p>
      <div class="d-inline-block bg-warning text-dark fw-bold px-4 py-2 rounded-pill shadow-sm">
        🎁 Premio Especial de Meta: ${escapeHtml(metaPrize?.nombre || 'Gran Premio Navideño')}
      </div>
    </div>
  `;
}

function renderTurnControlPanel({ currentTeam, latestTurn, rivalOptions, admin }) {
  const lastDice = latestTurn ? latestTurn.valor_dado : null;

  return `
    <div class="festive-card p-3 p-md-4 mb-4 border-2 border-success-subtle">
      <div class="row g-3 align-items-center">
        <div class="col-lg-5">
          <div class="small text-uppercase text-muted fw-bold mb-1">Turno Actual</div>
          <div class="d-flex align-items-center gap-3 flex-wrap">
            <div id="dice-box" class="dice-display">${lastDice ? DICE_FACES[lastDice] : '🎲'}</div>
            <div>
              ${
                currentTeam
                  ? `<div class="mb-1">${renderTeamToken(currentTeam, true)}</div>
                     <div class="small text-muted">Posición actual: <strong>Casilla ${currentTeam.posicion_actual}</strong> de 60</div>`
                  : `<div class="fw-bold">Esperando equipo...</div>`
              }
              ${
                latestTurn?.salto_automatico
                  ? `<div class="badge bg-info text-dark mt-1">
                      ⚡ Último turno con salto automático: #${latestTurn.casilla_calculada} → #${latestTurn.casilla_destino}
                    </div>`
                  : ''
              }
            </div>
          </div>
        </div>

        <div class="col-lg-7">
          ${
            admin
              ? `<div class="d-flex flex-wrap align-items-end justify-content-lg-end gap-2">
                  <div>
                    <label for="select-rival-team" class="form-label small fw-bold mb-1">Equipo rival (si cae en duelo)</label>
                    <select id="select-rival-team" class="form-select form-select-sm">
                      <option value="">Automático (rotación justa)</option>
                      ${rivalOptions
                        .map(
                          (eq) =>
                            `<option value="${eq.id}">${escapeHtml(eq.icono)} ${escapeHtml(eq.nombre)}</option>`
                        )
                        .join('')}
                    </select>
                  </div>
                  <button type="button" id="btn-roll-dice" class="btn btn-danger btn-lg fw-bold px-4 shadow-sm">
                    <i class="bi bi-dice-5-fill me-2"></i>Lanzar Dado (1-6)
                  </button>
                </div>`
              : `<div class="alert alert-light border mb-0 text-lg-end">
                  <i class="bi bi-hourglass-split text-success me-1"></i>
                  Esperando a que el <strong>ADMIN</strong> lance el dado para <strong>${escapeHtml(currentTeam?.nombre || 'el equipo en turno')}</strong>.
                </div>`
          }
        </div>
      </div>
    </div>
  `;
}

function renderPendingDuelPanel(duel, admin, partidaEstado) {
  const teamA = getTeamById(duel.equipo_turno_id);
  const repA = getUserById(duel.representante_turno_id);
  const teamB = getTeamById(duel.equipo_rival_id);
  const repB = getUserById(duel.representante_rival_id);
  const game = getGameById(duel.juego_id);
  const prize = getPrizeById(duel.premio_id);

  return `
    <div class="duel-panel p-4 mb-4">
      <div class="d-flex justify-content-between align-items-center flex-wrap gap-2 mb-3">
        <div class="d-flex align-items-center gap-2 flex-wrap">
          <span class="badge bg-danger fs-6 px-3 py-2">⚔️ DUELO ACTIVO · CASILLA ${duel.casilla_destino}</span>
          <span class="badge bg-dark px-3 py-2">🎲 Dado: ${duel.valor_dado} (${duel.casilla_origen} → ${duel.casilla_destino})</span>
          ${
            duel.salto_automatico
              ? `<span class="badge bg-info text-dark px-3 py-2">⚡ Salto automático desde casilla ${duel.casilla_calculada}</span>`
              : ''
          }
        </div>
        <span class="badge bg-warning text-dark border border-dark-subtle px-3 py-2">
          🎁 Premio en juego: ${escapeHtml(prize?.nombre || 'Premio sorpresa')}
        </span>
      </div>

      <div class="bg-white rounded-3 p-3 border mb-3 shadow-sm">
        <h3 class="fw-bold text-danger mb-1">${escapeHtml(game?.titulo || 'Juego Navideño')}</h3>
        <p class="mb-0 fs-6">${escapeHtml(game?.instrucciones || 'Completa el reto navideño.')}</p>
      </div>

      <div class="row g-3 align-items-center text-center mb-3">
        <div class="col-md-5">
          <div class="p-3 bg-white rounded-3 border border-2" style="border-color:${escapeHtml(teamA?.color || '#b91c1c')} !important;">
            <div class="small text-muted fw-bold mb-1">EQUIPO EN TURNO</div>
            <div class="mb-2">${teamA ? renderTeamToken(teamA, true) : ''}</div>
            <div class="fs-5 fw-bold text-dark">👤 ${escapeHtml(formatPlayerName(repA))}</div>
          </div>
        </div>
        <div class="col-md-2">
          <span class="duel-vs-badge fs-5">VS</span>
        </div>
        <div class="col-md-5">
          <div class="p-3 bg-white rounded-3 border border-2" style="border-color:${escapeHtml(teamB?.color || '#15803d')} !important;">
            <div class="small text-muted fw-bold mb-1">EQUIPO RIVAL</div>
            <div class="mb-2">${teamB ? renderTeamToken(teamB, true) : ''}</div>
            <div class="fs-5 fw-bold text-dark">👤 ${escapeHtml(formatPlayerName(repB))}</div>
          </div>
        </div>
      </div>

      ${
        admin && partidaEstado === 'EN_CURSO'
          ? `<div class="bg-white rounded-3 p-3 border">
              <div class="row g-2 align-items-center">
                <div class="col-lg-4">
                  <input type="text" id="input-duel-notes" class="form-control form-control-sm" maxlength="160" placeholder="Nota opcional del duelo (ej. tiempo o puntaje)..." />
                </div>
                <div class="col-lg-8 d-flex flex-wrap justify-content-lg-end gap-2">
                  <button type="button" class="btn btn-success fw-bold btn-resolve-duel" data-winner-team-id="${duel.equipo_turno_id}">
                    <i class="bi bi-trophy-fill me-1"></i>Ganó ${escapeHtml(teamA?.nombre || 'Equipo Turno')} (${escapeHtml(formatPlayerName(repA))})
                  </button>
                  <button type="button" class="btn btn-primary fw-bold btn-resolve-duel" data-winner-team-id="${duel.equipo_rival_id}">
                    <i class="bi bi-trophy-fill me-1"></i>Ganó ${escapeHtml(teamB?.nombre || 'Equipo Rival')} (${escapeHtml(formatPlayerName(repB))})
                  </button>
                </div>
              </div>
            </div>`
          : `<div class="text-center small fw-semibold text-dark">
              <i class="bi bi-megaphone-fill text-danger me-1"></i>
              ${partidaEstado === 'PAUSADA' ? 'Partida pausada. Reanuda para registrar al ganador del duelo.' : '¡A jugar! El anfitrión (ADMIN) registrará al ganador al terminar el reto.'}
            </div>`
      }
    </div>
  `;
}

function renderBoardTile(casilla, teamsHere) {
  let tileClass = 'tile-vacia';
  let statusBadge = `<span class="tile-status-badge bg-light text-secondary">❄️</span>`;
  let centerHtml = `<span class="text-muted small">Libre</span>`;

  if (casilla.es_meta || casilla.numero_casilla === 60) {
    tileClass = 'tile-meta';
    statusBadge = `<span class="tile-status-badge bg-dark text-warning">META</span>`;
    centerHtml = `<div class="fw-bold">🏆<div style="font-size:0.68rem;">PREMIO META</div></div>`;
  } else if (casilla.estado === 'OCULTO_DISPONIBLE') {
    tileClass = 'tile-oculto';
    statusBadge = `<span class="tile-status-badge bg-danger text-white">?</span>`;
    centerHtml = `<span class="fw-bold text-danger fs-5">🎁</span>`;
  } else if (casilla.estado === 'EN_DUELO') {
    tileClass = 'tile-duelo';
    statusBadge = `<span class="tile-status-badge bg-danger text-white">⚔️</span>`;
    centerHtml = `<span class="fw-bold text-dark" style="font-size:0.75rem;">EN DUELO</span>`;
  } else if (casilla.estado === 'JUGADO') {
    tileClass = 'tile-jugado';
    statusBadge = `<span class="tile-status-badge bg-success text-white">OK</span>`;
    centerHtml = `<span class="fw-bold text-success">✓</span>`;
  }

  return `
    <div class="board-tile ${tileClass}" data-casilla-num="${casilla.numero_casilla}" title="Casilla ${casilla.numero_casilla}">
      <div class="tile-header">
        <span class="tile-num">${casilla.numero_casilla}</span>
        ${statusBadge}
      </div>
      <div class="tile-center">${centerHtml}</div>
      <div class="tile-tokens">
        ${teamsHere.map((eq) => renderTeamToken(eq, false)).join('')}
      </div>
    </div>
  `;
}

function renderTeamToken(team, showName = true) {
  if (!team) return '';
  return `
    <span class="team-token ${showName ? 'team-token-lg' : ''}" style="background:${escapeHtml(team.color)}" title="${escapeHtml(team.nombre)}">
      <span>${escapeHtml(team.icono)}</span>
      ${showName ? `<span>${escapeHtml(team.nombre)}</span>` : ''}
    </span>
  `;
}

function renderTurnHistoryItem(t) {
  const team = getTeamById(t.equipo_turno_id);
  const rivalTeam = getTeamById(t.equipo_rival_id);
  const repA = getUserById(t.representante_turno_id);
  const repB = getUserById(t.representante_rival_id);
  const winTeam = getTeamById(t.equipo_ganador_id);
  const winUser = getUserById(t.usuario_ganador_id);
  const game = getGameById(t.juego_id);

  return `
    <div class="p-2 px-3 rounded-3 border bg-light small">
      <div class="d-flex justify-content-between align-items-center gap-2 mb-1">
        <div>
          <strong>#${t.numero_turno}</strong>
          ${team ? renderTeamToken(team, true) : ''}
        </div>
        <span class="text-muted">${formatDateTime(t.created_at)}</span>
      </div>
      <div>
        🎲 Dado <strong>${t.valor_dado}</strong>:
        Casilla ${t.casilla_origen} → <strong>${t.casilla_destino}</strong>
        ${
          t.salto_automatico
            ? `<span class="badge bg-info text-dark ms-1">Salto desde ${t.casilla_calculada}</span>`
            : ''
        }
      </div>
      ${
        t.es_meta
          ? `<div class="text-success fw-bold mt-1">🏆 ¡Conquistó la META (60)! Ganador: ${escapeHtml(formatPlayerName(winUser))}</div>`
          : game
            ? `<div class="mt-1">
                <div><strong>${escapeHtml(game.titulo)}</strong>: ${escapeHtml(formatPlayerName(repA))} vs ${escapeHtml(formatPlayerName(repB))} (${escapeHtml(rivalTeam?.nombre || '')})</div>
                ${
                  t.estado === 'PENDIENTE_RESOLUCION'
                    ? `<span class="badge bg-warning text-dark mt-1">Pendiente de resolución</span>`
                    : `<div class="text-success fw-semibold">✓ Ganó ${escapeHtml(formatPlayerName(winUser))} (${escapeHtml(winTeam?.nombre || '')})</div>`
                }
              </div>`
            : `<div class="text-muted fst-italic mt-1">${escapeHtml(t.notas || 'Casilla libre')}</div>`
      }
    </div>
  `;
}

function bindBoardEvents(container, { partida, pendingDuel, onDataChanged }) {
  const supabase = getSupabase();

  // Pausar partida
  const btnPause = document.getElementById('btn-pause-match');
  if (btnPause) {
    btnPause.addEventListener('click', async () => {
      setButtonLoading(btnPause, true, 'Pausando...');
      try {
        const { error } = await supabase.rpc('pausar_partida', {
          p_partida_id: partida.id
        });
        if (error) throw error;
        showToast('Partida pausada. Puedes reanudarla cuando quieras.', 'warning');
        await onDataChanged();
      } catch (err) {
        showToast(extractErrorMessage(err), 'danger');
      } finally {
        setButtonLoading(btnPause, false);
      }
    });
  }

  // Reanudar partida (ambos botones si existen)
  ['btn-resume-match', 'btn-resume-banner'].forEach((id) => {
    const btn = document.getElementById(id);
    if (!btn) return;
    btn.addEventListener('click', async () => {
      setButtonLoading(btn, true, 'Reanudando...');
      try {
        const { error } = await supabase.rpc('iniciar_o_reanudar_partida', {
          p_modo: 'REANUDAR'
        });
        if (error) throw error;
        showToast('¡Partida reanudada!', 'success');
        await onDataChanged();
      } catch (err) {
        showToast(extractErrorMessage(err), 'danger');
      } finally {
        setButtonLoading(btn, false);
      }
    });
  });

  // Lanzar dado (RPC ejecutar_turno_duelo -> LANZAR_DADO)
  const btnRoll = document.getElementById('btn-roll-dice');
  if (btnRoll) {
    btnRoll.addEventListener('click', async () => {
      const diceBox = document.getElementById('dice-box');
      const rivalSelect = document.getElementById('select-rival-team');
      const rivalTeamId = rivalSelect?.value || null;

      setButtonLoading(btnRoll, true, 'Lanzando dado...');
      if (diceBox) diceBox.classList.add('dice-rolling');

      try {
        const { data, error } = await supabase.rpc('ejecutar_turno_duelo', {
          p_partida_id: partida.id,
          p_accion: 'LANZAR_DADO',
          p_turno_id: null,
          p_equipo_ganador_id: null,
          p_equipo_rival_id: rivalTeamId,
          p_notas: null
        });
        if (error) throw error;

        if (data.tipo === 'META') {
          showToast(
            `🎲 Salió ${data.valor_dado}! ¡META alcanzada en la casilla 60! Partida finalizada.`,
            'success',
            '¡Victoria!'
          );
        } else if (data.tipo === 'DUELO_INICIADO') {
          const jumpMsg = data.salto_automatico
            ? ` (salto automático desde ${data.casilla_calculada})`
            : '';
          showToast(
            `🎲 Salió ${data.valor_dado} → Casilla ${data.casilla_destino}${jumpMsg}. ¡Duelo: ${data.juego_titulo}!`,
            'info',
            '¡Nuevo Duelo!'
          );
        } else {
          showToast(
            `🎲 Salió ${data.valor_dado} → Casilla ${data.casilla_destino} (Casilla libre). Turno del siguiente equipo.`,
            'info'
          );
        }

        await onDataChanged();
      } catch (err) {
        showToast(extractErrorMessage(err), 'danger');
      } finally {
        if (diceBox) diceBox.classList.remove('dice-rolling');
        setButtonLoading(btnRoll, false);
      }
    });
  }

  // Resolver duelo pendiente (RPC ejecutar_turno_duelo -> RESOLVER_DUELO)
  const resolveButtons = container.querySelectorAll('.btn-resolve-duel');
  resolveButtons.forEach((btn) => {
    btn.addEventListener('click', async () => {
      if (!pendingDuel) return;
      const winnerTeamId = btn.dataset.winnerTeamId;
      const notas = document.getElementById('input-duel-notes')?.value.trim() || null;

      // Deshabilitar ambos botones para evitar doble clic
      resolveButtons.forEach((b) => {
        b.disabled = true;
      });
      setButtonLoading(btn, true, 'Registrando ganador...');

      try {
        const { error } = await supabase.rpc('ejecutar_turno_duelo', {
          p_partida_id: partida.id,
          p_accion: 'RESOLVER_DUELO',
          p_turno_id: pendingDuel.id,
          p_equipo_ganador_id: winnerTeamId,
          p_equipo_rival_id: null,
          p_notas: notas
        });
        if (error) throw error;

        showToast('¡Duelo resuelto y premio entregado! Turno del siguiente equipo.', 'success');
        await onDataChanged();
      } catch (err) {
        showToast(extractErrorMessage(err), 'danger');
        resolveButtons.forEach((b) => {
          b.disabled = false;
        });
        setButtonLoading(btn, false);
      }
    });
  });

  // Clic en una casilla del tablero para ver detalles (ocultando juegos no revelados)
  container.querySelectorAll('.board-tile').forEach((tile) => {
    tile.addEventListener('click', () => {
      const num = Number(tile.dataset.casillaNum);
      const casilla = appState.casillas.find((c) => c.numero_casilla === num);
      if (!casilla) return;

      if (casilla.es_meta || casilla.numero_casilla === 60) {
        const prize = getPrizeById(casilla.premio_id || partida.premio_meta_id);
        const winTeam = getTeamById(casilla.ganador_equipo_id);
        const winUser = getUserById(casilla.ganador_usuario_id);
        openModal({
          title: '🏆 Casilla 60 - META',
          bodyHtml: `
            <p class="mb-2">Al alcanzar o superar la <strong>Casilla 60</strong>, la partida finaliza inmediatamente y se adjudica el premio especial.</p>
            <div class="p-3 bg-warning-subtle rounded-3 border border-warning mb-2">
              <strong>🎁 Premio Especial de Meta:</strong> ${escapeHtml(prize?.nombre || 'Gran Premio Navideño')}
            </div>
            ${
              winTeam
                ? `<div class="alert alert-success mb-0">
                    Conquistada por <strong>${escapeHtml(formatPlayerName(winUser))}</strong> (${escapeHtml(winTeam.nombre)})
                  </div>`
                : `<div class="text-muted small">Aún nadie ha llegado a la meta.</div>`
            }
          `
        });
        return;
      }

      if (casilla.estado === 'OCULTO_DISPONIBLE') {
        openModal({
          title: `🎁 Casilla ${num} — Juego Oculto`,
          bodyHtml: `
            <div class="text-center py-3">
              <div class="display-4 mb-2">❓🎁</div>
              <p class="mb-0">Esta casilla contiene un <strong>juego navideño sorpresa</strong> y un premio oculto.</p>
              <p class="small text-muted mt-1 mb-0">Se revelará automáticamente cuando un equipo caiga aquí.</p>
            </div>
          `
        });
        return;
      }

      if (casilla.estado === 'VACIA') {
        openModal({
          title: `❄️ Casilla ${num} — Descanso Navideño`,
          bodyHtml: `<p class="mb-0">Esta casilla no tiene juego asignado. Si un equipo cae aquí, conserva su avance y pasa el turno al siguiente equipo.</p>`
        });
        return;
      }

      // EN_DUELO o JUGADO -> sí mostrar detalles del juego y ganador
      const game = getGameById(casilla.juego_id);
      const prize = getPrizeById(casilla.premio_id);
      const winTeam = getTeamById(casilla.ganador_equipo_id);
      const winUser = getUserById(casilla.ganador_usuario_id);

      openModal({
        title: `Casilla ${num} — ${casilla.estado === 'JUGADO' ? 'Jugada (OK)' : 'En Duelo'}`,
        bodyHtml: `
          <h5 class="fw-bold text-danger mb-1">${escapeHtml(game?.titulo || 'Juego')}</h5>
          <p class="mb-3">${escapeHtml(game?.instrucciones || '')}</p>
          <div class="p-2 px-3 rounded-3 bg-light border mb-2">
            <strong>🎁 Premio:</strong> ${escapeHtml(prize?.nombre || 'Sin premio')}
          </div>
          ${
            casilla.estado === 'JUGADO'
              ? `<div class="alert alert-success mb-0">
                  <strong>Ganador:</strong> ${escapeHtml(formatPlayerName(winUser))}
                  ${winTeam ? `(${escapeHtml(winTeam.icono)} ${escapeHtml(winTeam.nombre)})` : ''}
                  <div class="small text-muted mt-1">Si otro equipo cae aquí, el sistema hará <strong>salto automático</strong> a la siguiente casilla disponible.</div>
                </div>`
              : `<div class="alert alert-warning mb-0">Este duelo está actualmente en curso.</div>`
          }
        `
      });
    });
  });
}
