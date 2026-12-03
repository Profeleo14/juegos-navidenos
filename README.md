# 🎄 Juegos Navideños — Tablero Digital de 60 Casillas

Aplicación web estática multijugador para reuniones familiares diseñada para desplegarse en **GitHub Pages** y conectarse directamente a **Supabase** (PostgreSQL + Auth + RLS + RPCs en PL/pgSQL + Realtime).

---

## Arquitectura y Estructura del Proyecto

```text
.
├── .nojekyll                 # Evita procesamiento Jekyll en GitHub Pages
├── index.html                # Entrada SPA (Bootstrap 5 + rutas por hash #/)
├── css/
│   └── styles.css            # Diseño navideño responsive y grilla de 60 casillas
├── js/
│   ├── config.js             # Configuración de SUPABASE_URL y SUPABASE_ANON_KEY
│   ├── supabaseClient.js     # Cliente oficial @supabase/supabase-js v2
│   ├── utils.js              # Escape anti-XSS, botones con loading, toasts y modales
│   ├── state.js              # Estado global y consultas consolidadas
│   ├── app.js                # Enrutador SPA (#/), sesión persistente y Supabase Realtime
│   └── views/
│       ├── authView.js       # SCR-01: Inicio de sesión y registro
│       ├── setupView.js      # SCR-02: Preparación del evento (ADMIN)
│       ├── boardView.js      # SCR-03: Tablero 60 casillas, dado, duelos y premios
│       └── profileView.js    # SCR-04: Consulta y edición de perfil de jugador
└── supabase/
    └── schema.sql            # Tablas, triggers, políticas RLS, RPCs y Realtime
```

---

## Paso 1: Configurar Supabase

1. Crea un proyecto gratuito en [Supabase](https://supabase.com/).
2. Abre el **SQL Editor** en tu proyecto de Supabase, pega el contenido completo de [`supabase/schema.sql`](supabase/schema.sql) y ejecútalo (**Run**).
   - Esto crea las 8 tablas (`usuarios`, `equipos`, `equipo_jugadores`, `premios`, `juegos`, `partidas`, `casillas_tablero`, `turnos_duelos`).
   - Configura **Row Level Security (RLS)** en todas las tablas (`ADMIN` vs `JUGADOR`).
   - Crea las funciones **RPC atómicas con `FOR UPDATE`**:
     - `asignar_equipos(p_modo, p_asignaciones)`
     - `iniciar_o_reanudar_partida(p_modo, p_nombre, p_premio_meta_id)`
     - `pausar_partida(p_partida_id)`
     - `ejecutar_turno_duelo(p_partida_id, p_accion, p_turno_id, p_equipo_ganador_id, p_equipo_rival_id, p_notas)`
   - Habilita **Supabase Realtime** en las tablas del tablero.
3. *(Opcional, recomendado para reuniones familiares)* En **Authentication → Providers → Email**, puedes desactivar **Confirm email** para que los familiares entren inmediatamente al registrarse.

---

## Paso 2: Configurar el Frontend para GitHub Pages

1. Ve en Supabase a **Project Settings → API** y copia:
   - **Project URL** (`SUPABASE_URL`)
   - **anon public key** (`SUPABASE_ANON_KEY`) — **nunca uses `service_role`**.
2. Edita [`js/config.js`](js/config.js) y pega tus credenciales:

```js
export const SUPABASE_CONFIG = {
  SUPABASE_URL: 'https://tu-proyecto.supabase.co',
  SUPABASE_ANON_KEY: 'eyJhbGciOi...'
};
```

3. Sube todo el repositorio a GitHub.
4. En tu repositorio de GitHub ve a **Settings → Pages**:
   - **Source**: `Deploy from a branch`
   - **Branch**: `main` y carpeta `/ (root)`
   - Guarda los cambios. En 1-2 minutos tu sitio estará en línea sin errores 404 gracias al enrutamiento por hash (`#/tablero`, `#/preparacion`, `#/perfil`).

---

## Paso 3: Promover al Primer Administrador (`ADMIN`)

1. Abre la aplicación y regístrate desde la pantalla **SCR-01**. Todos los usuarios nuevos se crean por seguridad con rol `'JUGADOR'`.
2. Ejecuta esta consulta en el **SQL Editor** de Supabase con tu correo:

```sql
UPDATE public.usuarios
SET rol = 'ADMIN'
WHERE email = 'tu-correo@ejemplo.com';
```

3. Recarga la página: aparecerá la pestaña **Preparación (ADMIN)** donde podrás crear equipos, cargar o registrar juegos (1 o 2 apariciones), asignar jugadores (manual o aleatorio) e iniciar la partida.

---

## Reglas Implementadas en Base de Datos (RPCs)

- **Tablero de 60 casillas:** Juegos activos barajados aleatoriamente entre casillas `1` y `59` (ocultos como `?` hasta ser jugados); casilla `60` reservada como **META**.
- **Salto automático:** Si al lanzar el dado (`1..6`) un equipo cae en una casilla `< 60` ya `JUGADO`, salta automáticamente a la siguiente casilla `OCULTO_DISPONIBLE` o a la casilla `60`.
- **Rotación justa y rival externo:** Cada equipo rota sus integrantes (mínimo 2) sin repetir hasta completar el ciclo y evitando repetir al inmediato anterior al reiniciar. El rival siempre pertenece a un equipo distinto.
- **Premios y cierre inmediato en Meta:** Al resolver un duelo, la casilla pasa a `JUGADO` y el premio se marca como `entregado = true`. Al alcanzar o superar la casilla `60`, se adjudica el premio especial de meta y la partida pasa inmediatamente a `FINALIZADA`.
- **Persistencia, pausa y reanudación:** Todo turno y duelo queda guardado atómicamente en Supabase; se puede pausar (`PAUSADA`), cerrar el navegador y reanudar (`EN_CURSO`) exactamente donde quedó.
