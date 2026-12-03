import { getSupabase, initSupabaseClient, isSupabaseConfigured } from '../supabaseClient.js';
import {
  clearLocalSupabaseConfig,
  getEffectiveSupabaseConfig,
  saveLocalSupabaseConfig
} from '../config.js';
import { extractErrorMessage, escapeHtml, setButtonLoading, showToast } from '../utils.js';

/**
 * SCR-01: Acceso y registro de jugadores con Supabase Auth.
 * También ofrece asistente inicial si aún no se ha configurado SUPABASE_URL/ANON_KEY.
 */
export function renderAuthView(container, { onAuthSuccess }) {
  const configured = isSupabaseConfigured();
  const cfg = getEffectiveSupabaseConfig();

  if (!configured) {
    renderSupabaseSetupAssistant(container, () => {
      initSupabaseClient();
      renderAuthView(container, { onAuthSuccess });
    });
    return;
  }

  container.innerHTML = `
    <div class="auth-wrapper">
      <div class="festive-hero p-4 text-center mb-4">
        <div class="display-5 mb-1">🎄🎲🎁</div>
        <h1 class="festive-heading display-5 mb-1">Juegos Navideños</h1>
        <p class="mb-0 opacity-90">Tablero familiar de 60 casillas · Equipos, duelos y premios en vivo</p>
      </div>

      <div class="festive-card p-4">
        <ul class="nav nav-pills nav-fill mb-4" id="authTabs" role="tablist">
          <li class="nav-item" role="presentation">
            <button class="nav-link active fw-bold" id="tab-login" data-bs-toggle="pill" data-bs-target="#pane-login" type="button" role="tab">
              <i class="bi bi-box-arrow-in-right me-1"></i>Iniciar Sesión
            </button>
          </li>
          <li class="nav-item" role="presentation">
            <button class="nav-link fw-bold" id="tab-register" data-bs-toggle="pill" data-bs-target="#pane-register" type="button" role="tab">
              <i class="bi bi-person-plus-fill me-1"></i>Registrarse
            </button>
          </li>
        </ul>

        <div class="tab-content">
          <!-- Login -->
          <div class="tab-pane fade show active" id="pane-login" role="tabpanel">
            <form id="form-login" novalidate>
              <div class="mb-3">
                <label for="login-email" class="form-label fw-semibold">Correo electrónico</label>
                <input type="email" class="form-control" id="login-email" required autocomplete="email" placeholder="nombre@correo.com" />
              </div>
              <div class="mb-3">
                <label for="login-password" class="form-label fw-semibold">Contraseña</label>
                <input type="password" class="form-control" id="login-password" required autocomplete="current-password" placeholder="Tu contraseña" />
              </div>
              <div id="login-feedback" class="mb-3"></div>
              <button type="submit" id="btn-login-submit" class="btn btn-danger w-100 py-2 fw-bold">
                <i class="bi bi-door-open me-1"></i>Entrar a la reunión
              </button>
            </form>
          </div>

          <!-- Registro -->
          <div class="tab-pane fade" id="pane-register" role="tabpanel">
            <form id="form-register" novalidate>
              <div class="row g-2 mb-3">
                <div class="col-md-6">
                  <label for="reg-nombres" class="form-label fw-semibold">Nombres *</label>
                  <input type="text" class="form-control" id="reg-nombres" required maxlength="80" placeholder="Ej. María Fernanda" />
                </div>
                <div class="col-md-6">
                  <label for="reg-apellidos" class="form-label fw-semibold">Apellidos *</label>
                  <input type="text" class="form-control" id="reg-apellidos" required maxlength="80" placeholder="Ej. Gómez Pérez" />
                </div>
              </div>
              <div class="mb-3">
                <label for="reg-apodo" class="form-label fw-semibold">
                  Apodo <span class="text-muted fw-normal">(opcional)</span>
                </label>
                <input type="text" class="form-control" id="reg-apodo" maxlength="40" placeholder="Ej. Mafer · Si lo dejas vacío se mostrará tu nombre y apellido" />
              </div>
              <div class="mb-3">
                <label for="reg-email" class="form-label fw-semibold">Correo electrónico *</label>
                <input type="email" class="form-control" id="reg-email" required autocomplete="email" placeholder="nombre@correo.com" />
              </div>
              <div class="mb-3">
                <label for="reg-password" class="form-label fw-semibold">Contraseña * <small class="text-muted">(mín. 6 caracteres)</small></label>
                <input type="password" class="form-control" id="reg-password" required minlength="6" autocomplete="new-password" placeholder="Mínimo 6 caracteres" />
              </div>
              <div id="register-feedback" class="mb-3"></div>
              <button type="submit" id="btn-register-submit" class="btn btn-success w-100 py-2 fw-bold">
                <i class="bi bi-stars me-1"></i>Crear cuenta de jugador
              </button>
            </form>
          </div>
        </div>

        ${
          cfg.source === 'localStorage'
            ? `<div class="mt-4 pt-3 border-top d-flex justify-content-between align-items-center small text-muted">
                <span><i class="bi bi-plug-fill text-success me-1"></i>Conectado vía configuración local</span>
                <button type="button" id="btn-reset-local-cfg" class="btn btn-link btn-sm p-0 text-danger">Cambiar conexión</button>
              </div>`
            : ''
        }
      </div>
    </div>
  `;

  const resetBtn = document.getElementById('btn-reset-local-cfg');
  if (resetBtn) {
    resetBtn.addEventListener('click', () => {
      clearLocalSupabaseConfig();
      initSupabaseClient();
      renderAuthView(container, { onAuthSuccess });
    });
  }

  // Handler de Login
  const formLogin = document.getElementById('form-login');
  formLogin.addEventListener('submit', async (e) => {
    e.preventDefault();
    const feedback = document.getElementById('login-feedback');
    const btn = document.getElementById('btn-login-submit');
    feedback.innerHTML = '';

    const email = document.getElementById('login-email').value.trim();
    const password = document.getElementById('login-password').value;

    if (!email || !password) {
      feedback.innerHTML = `<div class="alert alert-warning py-2 mb-0">Completa tu correo y contraseña.</div>`;
      return;
    }

    setButtonLoading(btn, true, 'Iniciando sesión...');
    try {
      const supabase = getSupabase();
      const { data, error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) throw error;
      showToast('¡Bienvenido a Juegos Navideños!', 'success');
      if (onAuthSuccess) await onAuthSuccess(data.session);
    } catch (err) {
      feedback.innerHTML = `<div class="alert alert-danger py-2 mb-0">${escapeHtml(extractErrorMessage(err))}</div>`;
    } finally {
      setButtonLoading(btn, false);
    }
  });

  // Handler de Registro
  const formRegister = document.getElementById('form-register');
  formRegister.addEventListener('submit', async (e) => {
    e.preventDefault();
    const feedback = document.getElementById('register-feedback');
    const btn = document.getElementById('btn-register-submit');
    feedback.innerHTML = '';

    const nombres = document.getElementById('reg-nombres').value.trim();
    const apellidos = document.getElementById('reg-apellidos').value.trim();
    const apodo = document.getElementById('reg-apodo').value.trim();
    const email = document.getElementById('reg-email').value.trim();
    const password = document.getElementById('reg-password').value;

    if (!nombres || !apellidos || !email || password.length < 6) {
      feedback.innerHTML = `<div class="alert alert-warning py-2 mb-0">Completa los campos obligatorios (contraseña mínimo 6 caracteres).</div>`;
      return;
    }

    setButtonLoading(btn, true, 'Creando cuenta...');
    try {
      const supabase = getSupabase();
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: {
          data: {
            nombres,
            apellidos,
            apodo: apodo || null
          }
        }
      });

      if (error) throw error;

      if (data.session) {
        // Garantizar que el perfil tenga los datos exactos (trigger lo crea automáticamente)
        await supabase.from('usuarios').upsert(
          {
            id: data.user.id,
            email,
            nombres,
            apellidos,
            apodo: apodo || null,
            rol: 'JUGADOR'
          },
          { onConflict: 'id', ignoreDuplicates: true }
        );
        showToast('¡Cuenta creada! Ya estás dentro del juego.', 'success');
        if (onAuthSuccess) await onAuthSuccess(data.session);
      } else {
        feedback.innerHTML = `
          <div class="alert alert-success py-2 mb-0">
            <strong>¡Registro exitoso!</strong> Revisa tu correo para confirmar la cuenta e inicia sesión.
            <div class="small mt-1 text-muted">(Consejo para reuniones familiares: en Supabase Auth puedes desactivar "Confirm email" para ingreso inmediato).</div>
          </div>
        `;
        formRegister.reset();
      }
    } catch (err) {
      feedback.innerHTML = `<div class="alert alert-danger py-2 mb-0">${escapeHtml(extractErrorMessage(err))}</div>`;
    } finally {
      setButtonLoading(btn, false);
    }
  });
}

function renderSupabaseSetupAssistant(container, onSaved) {
  container.innerHTML = `
    <div class="auth-wrapper" style="max-width: 640px;">
      <div class="festive-hero p-4 text-center mb-4">
        <div class="display-5 mb-1">🎄⚙️</div>
        <h1 class="festive-heading display-5 mb-1">Conectar con Supabase</h1>
        <p class="mb-0 opacity-90">Configura tu proyecto Supabase antes de iniciar la partida</p>
      </div>

      <div class="festive-card p-4">
        <div class="alert alert-info">
          <strong>Para publicar en GitHub Pages:</strong> edita el archivo <code>js/config.js</code> con tu <code>SUPABASE_URL</code> y tu clave pública <code>SUPABASE_ANON_KEY</code>.
          También puedes probar aquí mismo guardándolas temporalmente en tu navegador:
        </div>

        <form id="form-supabase-setup">
          <div class="mb-3">
            <label for="setup-url" class="form-label fw-semibold">SUPABASE_URL</label>
            <input type="url" class="form-control" id="setup-url" required placeholder="https://xxxxxxxxxxxx.supabase.co" />
          </div>
          <div class="mb-3">
            <label for="setup-key" class="form-label fw-semibold">SUPABASE_ANON_KEY (clave pública anon)</label>
            <textarea class="form-control font-monospace small" id="setup-key" rows="3" required placeholder="eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."></textarea>
            <div class="form-text text-danger fw-semibold">
              <i class="bi bi-shield-lock-fill me-1"></i>Nunca uses la clave <code>service_role</code> en el navegador.
            </div>
          </div>
          <div id="setup-feedback" class="mb-3"></div>
          <button type="submit" class="btn btn-success w-100 fw-bold py-2">
            <i class="bi bi-plug-fill me-1"></i>Guardar y conectar
          </button>
        </form>
      </div>
    </div>
  `;

  document.getElementById('form-supabase-setup').addEventListener('submit', (e) => {
    e.preventDefault();
    const url = document.getElementById('setup-url').value.trim();
    const key = document.getElementById('setup-key').value.trim();
    const feedback = document.getElementById('setup-feedback');

    if (!url.startsWith('https://') || key.length < 20) {
      feedback.innerHTML = `<div class="alert alert-warning py-2 mb-0">Verifica que la URL inicie con <code>https://</code> y que la clave ANON sea válida.</div>`;
      return;
    }

    saveLocalSupabaseConfig(url, key);
    showToast('Credenciales guardadas localmente.', 'success');
    onSaved();
  });
}
