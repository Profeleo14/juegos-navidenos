/**
 * Utilidades de seguridad (anti-XSS), formato y UX
 */

const HTML_ESCAPE_MAP = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
  '`': '&#96;'
};

/**
 * Escapa cualquier texto dinámico antes de insertarlo en HTML para prevenir XSS.
 */
export function escapeHtml(value) {
  if (value === null || value === undefined) return '';
  return String(value).replace(/[&<>"'`]/g, (char) => HTML_ESCAPE_MAP[char]);
}

/**
 * Muestra apodo si existe; de lo contrario, nombres y apellidos.
 */
export function formatPlayerName(user) {
  if (!user) return 'Jugador desconocido';
  const apodo = (user.apodo || '').trim();
  if (apodo) return apodo;
  const full = `${user.nombres || ''} ${user.apellidos || ''}`.trim();
  return full || user.email || 'Jugador';
}

export function formatPlayerFullDetail(user) {
  if (!user) return 'Jugador desconocido';
  const full = `${user.nombres || ''} ${user.apellidos || ''}`.trim();
  const apodo = (user.apodo || '').trim();
  return apodo ? `${apodo} (${full})` : full || user.email || 'Jugador';
}

/**
 * Deshabilita un botón preventivamente con spinner durante peticiones asíncronas.
 */
export function setButtonLoading(button, isLoading, loadingText = 'Procesando...') {
  if (!button) return;
  if (isLoading) {
    if (!button.dataset.originalHtml) {
      button.dataset.originalHtml = button.innerHTML;
    }
    button.disabled = true;
    button.innerHTML = `<span class="spinner-border spinner-border-sm me-2" role="status" aria-hidden="true"></span>${escapeHtml(loadingText)}`;
  } else {
    button.disabled = false;
    if (button.dataset.originalHtml) {
      button.innerHTML = button.dataset.originalHtml;
      delete button.dataset.originalHtml;
    }
  }
}

/**
 * Muestra una notificación Toast de Bootstrap 5.
 */
export function showToast(message, type = 'info', title = '') {
  const container = document.getElementById('toast-container');
  if (!container) return;

  const variants = {
    success: { bg: 'text-bg-success', icon: 'bi-check-circle-fill', defaultTitle: '¡Listo!' },
    danger: { bg: 'text-bg-danger', icon: 'bi-exclamation-triangle-fill', defaultTitle: 'Error' },
    warning: { bg: 'text-bg-warning', icon: 'bi-exclamation-circle-fill', defaultTitle: 'Aviso' },
    info: { bg: 'text-bg-primary', icon: 'bi-info-circle-fill', defaultTitle: 'Información' }
  };

  const v = variants[type] || variants.info;
  const toastEl = document.createElement('div');
  toastEl.className = `toast align-items-center ${v.bg} border-0 shadow`;
  toastEl.setAttribute('role', 'alert');
  toastEl.setAttribute('aria-live', 'assertive');
  toastEl.setAttribute('aria-atomic', 'true');

  toastEl.innerHTML = `
    <div class="d-flex">
      <div class="toast-body">
        <strong class="me-1"><i class="bi ${v.icon} me-1"></i>${escapeHtml(title || v.defaultTitle)}:</strong>
        ${escapeHtml(message)}
      </div>
      <button type="button" class="btn-close ${type === 'warning' ? '' : 'btn-close-white'} me-2 m-auto" data-bs-dismiss="toast" aria-label="Cerrar"></button>
    </div>
  `;

  container.appendChild(toastEl);
  const toast = new bootstrap.Toast(toastEl, { delay: 4500 });
  toast.show();
  toastEl.addEventListener('hidden.bs.toast', () => toastEl.remove());
}

/**
 * Abre el modal global con contenido seguro.
 */
export function openModal({ title, bodyHtml, footerHtml = null }) {
  const modalEl = document.getElementById('appModal');
  if (!modalEl) return null;

  document.getElementById('appModalLabel').textContent = title || 'Detalle';
  document.getElementById('appModalBody').innerHTML = bodyHtml || '';
  document.getElementById('appModalFooter').innerHTML =
    footerHtml || `<button type="button" class="btn btn-secondary" data-bs-dismiss="modal">Cerrar</button>`;

  const modal = bootstrap.Modal.getOrCreateInstance(modalEl);
  modal.show();
  return modal;
}

export function closeModal() {
  const modalEl = document.getElementById('appModal');
  if (!modalEl) return;
  const modal = bootstrap.Modal.getInstance(modalEl);
  if (modal) modal.hide();
}

export function formatDateTime(iso) {
  if (!iso) return '—';
  try {
    return new Intl.DateTimeFormat('es-CO', {
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit'
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export function getPartidaBadgeHtml(estado) {
  const map = {
    PREPARACION: { cls: 'bg-secondary', label: 'PREPARACIÓN' },
    EN_CURSO: { cls: 'bg-success', label: 'EN CURSO' },
    PAUSADA: { cls: 'bg-warning text-dark', label: 'PAUSADA' },
    FINALIZADA: { cls: 'bg-danger', label: 'FINALIZADA' }
  };
  const info = map[estado] || { cls: 'bg-secondary', label: estado || 'SIN PARTIDA' };
  return `<span class="badge ${info.cls} px-3 py-2">${escapeHtml(info.label)}</span>`;
}

export function extractErrorMessage(err) {
  if (!err) return 'Ocurrió un error inesperado.';
  if (typeof err === 'string') return err;
  return err.message || err.error_description || err.details || 'Error al comunicarse con Supabase.';
}
