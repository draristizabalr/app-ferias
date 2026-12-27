# Feria 70 — Login con JWT y protección total de dashboard y backend

Feature: agregar página de login, autenticación JWT con token en `sessionStorage`, cuenta ADMIN inicial y cierre de todos los accesos al dashboard y a los servicios del backend sin sesión válida.

## Specs

- **S1**: «crear una página de login con un proceso de autenticación por JWT, el cual se agregará en el sesion storage al momento de autenticarse.»
- **S2**: «Puede usarse la librería better auth para el manejo de esta autenticación y además se tendrá, por el momento, una cuenta ADMIN la con las credenciales:
  username: admin
  password: E&M!cVV%»
- **S3**: «Se debe realizar la autenticación para poder usar el proyecto, si no se está autenticado no puede pasar al dashboard ni ejecutar ninguno de los servicios del backend.»

## Tasks

- [x] T1 · S1,S2 · inline · Núcleo de autenticación: firma/verificación JWT (HS256 con `node:crypto`), credenciales ADMIN con comparación timing-safe y overrides por entorno, endpoints `POST /api/auth/login` y `GET /api/auth/me`, tests unitarios y de rutas — commit `c921d50`
- [x] T2 · S1,S3 · inline · Proteger todos los servicios del backend (`GET/PUT /api/state`, `POST /api/state/reset`) con Bearer JWT; retirar `FERIA_API_TOKEN`; actualizar tests de API — commit `3b02c37`
- [x] T3 · S1,S3 · inline · Página `/login` (formulario, errores, sesión en `sessionStorage`), gate de autenticación del dashboard y uso del JWT en `FeriaApp` (autosave/reset, 401 → limpiar sesión y volver a `/login`) — commit `90fec43`
- [x] T4 · S1,S2,S3 · inline · README, verificación completa (`bun run check`, build, navegador headless login/dashboard/API) y cierre — este commit (docs/cierre)

## Log

- L1: «crear una página de login con un proceso de autenticación por JWT, el cual se agregará en el sesion storage al momento de autenticarse.

  Puede usarse la librería better auth para el manejo de esta autenticación y además se tendrá, por el momento, una cuenta ADMIN la con las credenciales:
  username: admin
  password: E&M!cVV%

  Se debe realizar la autenticación para poder usar el proyecto, si no se está autenticado no puede pasar al dashboard ni ejecutar ninguno de los servicios del backend.»

- L2: Decisión inline (sin Engram disponible en el runtime): JWT HS256 propio con `node:crypto` (sin dependencia nueva) en lugar de better-auth, porque el requisito exige JWT en `sessionStorage` y verificación Bearer stateless, y better-auth agrega esquema/sesión en base que no se necesita; credenciales ADMIN con fallback a los valores pedidos y override por `ADMIN_USERNAME`, `ADMIN_PASSWORD`, `JWT_SECRET`.
- L3: Verificación observada — `bun run check`: 33 tests pass / 0 fail (125 expects), `bun lint` sin problemas en 30 archivos, `bun fmt --check` 37 archivos formateados, `bunx tsc --noEmit` 0 errores; `bun run build` OK (rutas `/`, `/login`, `/api/auth/login`, `/api/auth/me`, `/api/state`, `/api/state/reset`). API con `next start -p 3107` y `JWT_SECRET`: `GET/PUT /api/state`, `POST /api/state/reset` y `GET /api/auth/me` sin token → 401; login `admin`/`E&M!cVV%` → 200 con JWT HS256 (`sub=admin`, `role=ADMIN`, exp +8 h); login incorrecto → 401 `{"error":"Credenciales inválidas"}`; GET `/api/state` con JWT → 200 (84 maestros); token compartido viejo → 401.
- L4: Navegador headless (blood-browser-local) sobre `next start -p 3107`: `/` sin token redirige a `/login` (SSR de `/` no contiene datos de la base: 0 apariciones de «Bulevares», solo el gate); formulario de login renderiza usuario/contraseña/submit; con JWT inyectado en `sessionStorage` (obtenido por `POST /api/auth/login`) `/` muestra el dashboard con datos (84, agenda) y sobrevive recarga; cambio de estado del decreto desde la UI se autoguardó con Bearer JWT (`decreto.estado=firmado` leído por `GET /api/state`); «Salir» limpió `sessionStorage` y volvió a `/login`; navegar a `/` sin token redirige a `/login`; `POST /api/state/reset` con JWT restauró la semilla (`espera`, 84 maestros). Nota: la herramienta de navegador bloquea escribir una contraseña literal en un campo (no había secreto configurado), así que el envío exitoso del formulario se cubrió por tests de ruta y curl; el resto del flujo de UI se verificó en navegador.
- L5: Rebanadas de unidad en `feat/nextjs-migracion`: `c921d50` (T1 auth core), `3b02c37` (T2 API protegida), `90fec43` (T3 login/gate/UI), commit de cierre T4 (README + este documento). El rango total de la rama frente a `master` sigue siendo grande por la migración previa; estos commits agregan ~600 líneas de auth.
