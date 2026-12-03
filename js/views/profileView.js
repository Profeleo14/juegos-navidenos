import { getSupabase } from '../supabaseClient.js';
import { appState, getTeamById } from '../state.js';
import {
  escapeHtml,
  extractErrorMessage,
  formatPlayerName,
  setButtonLoading,
  showToast
} from '../utils.js';

/**
 * SCR-04: Consulta y edición del perfil del jugador (nombres, apellidos, apodo opcional).
 */
export function renderProfileView(container, { onProfileUpdated }) {
  const profile = appState.profile;
  if (!profile) {
    container.innerHTML = `<div class="alert alert-warning">No se encontró tu perfil de usuario.</div>`;
    return;
  }

  const membership = appState.equipoJugadores.find((ej) => ej.usuario_id === profile.id);
  const myTeam = membership ? getTeamById(membership.equipo_id) : null;
  const visibleName = formatPlayerName(profile);

  container.innerHTML = `
    <div class="row justify-content-center">
      <div class="col-lg-7 col-xl-6">
        <div class="festive-card p-4">
          <div class="d-flex justify-content-between align-items-start flex-wrap gap-2 mb-4 pb-3 border-bottom">
            <div>
              <h2 class="festive-heading fs-1 text-danger mb-0">
                <i class="bi bi-person-badge-fill me-2"></i>Mi Perfil de Jugador
              </h2>
              <p class="text-muted mb-0">Personaliza cómo aparecerás en los turnos, duelos y premios.</p>
            </div>
            <span class="badge ${profile.rol === 'ADMIN' ? 'bg-warning text-dark' : 'bg-success'} px-3 py-2">
              Rol: ${escapeHtml(profile.rol)}
            </span>
          </div>

          <div class="p-3 rounded-3 bg-light border mb-4 d-flex flex-wrap justify-content-between align-items-center gap-3">
            <div>
              <div class="small text-muted">Nombre visible en el tablero</div>
              <div class="fs-5 fw-bold text-dark" id="preview-visible-name">${escapeHtml(visibleName)}</div>
              <div class="small text-muted">${escapeHtml(profile.email)}</div>
            </div>
            <div>
              ${
                myTeam
                  ? `<span class="team-token team-token-lg" style="background:${escapeHtml(myTeam.color)}">
                      <span>${escapeHtml(myTeam.icono)}</span>
                      <span>${escapeHtml(myTeam.nombre)}</span>
                    </span>`
                  : `<span class="badge bg-secondary">Sin equipo asignado aún</span>`
              }
            </div>
          </div>

          <form id="form-profile" novalidate>
            <div class="row g-3 mb-3">
              <div class="col-md-6">
                <label for="prof-nombres" class="form-label fw-semibold">Nombres *</label>
                <input type="text" class="form-control" id="prof-nombres" required maxlength="80" value="${escapeHtml(profile.nombres)}" />
              </div>
              <div class="col-md-6">
                <label for="prof-apellidos" class="form-label fw-semibold">Apellidos *</label>
                <input type="text" class="form-control" id="prof-apellidos" required maxlength="80" value="${escapeHtml(profile.apellidos)}" />
              </div>
            </div>

            <div class="mb-3">
              <label for="prof-apodo" class="form-label fw-semibold">
                Apodo <span class="text-muted fw-normal">(opcional)</span>
              </label>
              <input type="text" class="form-control" id="prof-apodo" maxlength="40" value="${escapeHtml(profile.apodo || '')}" placeholder="Déjalo vacío para mostrar tu nombre y apellido" />
              <div class="form-text">Si el apodo está vacío, la interfaz mostrará automáticamente tus nombres y apellidos.</div>
            </div>

            <div id="profile-feedback" class="mb-3"></div>

            <div class="d-flex justify-content-between align-items-center flex-wrap gap-2">
              <a href="#/tablero" class="btn btn-outline-secondary">
                <i class="bi bi-arrow-left me-1"></i>Volver al tablero
              </a>
              <button type="submit" id="btn-save-profile" class="btn btn-success fw-bold px-4">
                <i class="bi bi-check2-circle me-1"></i>Guardar cambios
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  `;

  const inputNombres = document.getElementById('prof-nombres');
  const inputApellidos = document.getElementById('prof-apellidos');
  const inputApodo = document.getElementById('prof-apodo');
  const previewEl = document.getElementById('preview-visible-name');

  const updatePreview = () => {
    previewEl.textContent = formatPlayerName({
      nombres: inputNombres.value.trim(),
      apellidos: inputApellidos.value.trim(),
      apodo: inputApodo.value.trim(),
      email: profile.email
    });
  };

  inputNombres.addEventListener('input', updatePreview);
  inputApellidos.addEventListener('input', updatePreview);
  inputApodo.addEventListener('input', updatePreview);

  document.getElementById('form-profile').addEventListener('submit', async (e) => {
    e.preventDefault();
    const feedback = document.getElementById('profile-feedback');
    const btn = document.getElementById('btn-save-profile');
    feedback.innerHTML = '';

    const nombres = inputNombres.value.trim();
    const apellidos = inputApellidos.value.trim();
    const apodo = inputApodo.value.trim();

    if (!nombres || !apellidos) {
      feedback.innerHTML = `<div class="alert alert-warning py-2 mb-0">Nombres y apellidos son obligatorios.</div>`;
      return;
    }

    setButtonLoading(btn, true, 'Guardando...');
    try {
      const supabase = getSupabase();
      const { data, error } = await supabase
        .from('usuarios')
        .update({
          nombres,
          apellidos,
          apodo: apodo || null
        })
        .eq('id', profile.id)
        .select('*')
        .single();

      if (error) throw error;

      appState.profile = data;
      showToast('Perfil actualizado correctamente.', 'success');
      if (onProfileUpdated) await onProfileUpdated();
    } catch (err) {
      feedback.innerHTML = `<div class="alert alert-danger py-2 mb-0">${escapeHtml(extractErrorMessage(err))}</div>`;
    } finally {
      setButtonLoading(btn, false);
    }
  });
}
