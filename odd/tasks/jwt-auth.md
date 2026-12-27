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
- [x] T4 · S1,S2,S3 · inline · README, verificación completa (`bun run check`, build, navegador headless login/dashboard/API) y cierre — commits `89e6030` (README+doc), `a51d0a9` (tests de regresión) + este commit de cierre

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
- L6: Verificación independiente (`gentle-ai-verify`) sobre `4832a22..89e6030` en clon aislado: S1 Met, S2 Met, S3 Met, sin blockers. Confirmó en vivo JWT HS256 con exp +8 h, 401 de todas las rutas sin token, rechazo de token manipulado/vencido/con otro secreto/`alg:none`, credenciales por entorno, ausencia de secretos/password en `.next/static` y fail-closed en producción sin `JWT_SECRET` (500 `Autenticación no configurada`). Advisory menor: la comparación timing-safe corta por longitud de cada campo (solo filtra longitud; entrada vacía bloqueada por zod). Sugirió tests de regresión que se agregaron en `a51d0a9` (fail-closed en producción, JWT manipulado a nivel de ruta `/api/auth/me` y round-trip de `sessionStorage`). `bun run check` tras agregarlos: 37 tests pass / 0 fail, 140 expects, lint 0 problemas, fmt OK, tsc OK. Quedó sin verificar por el verificador el click-through del redirect 401→`/login` en navegador (la herramienta de navegador no pudo aislar su lanzamiento); el writer sí lo verificó en headless en L4.
- L7: Review nativa (RDD on). `gentle_review assess` sobre `4832a229ca4ce9fdac69ba263119dd4622e47b3f` (committed-only) → risk high, reviewDue true (agente escaló item 2 seguridad; 18 paths, 1063 líneas). `inspect` → target `sha256:bb255c9d…`; START creó lineage `review-662e844769a016a1` (lenses `review-risk`, `review-resilience`, `review-reliability`, correction budget 200). STATUS pidió el grupo de 3 reviewers; primer `capture_group` devolvió forecast `pi_host_relay`, 3 ejecuciones, y tras reconocerlo la captura terminó `blocked` con `pi-host-relay-timeout`: el reviewer `review-reliability` (`opencode-go/subq-savant-1.5`) excedió el bound de primer output de 120000 ms sin emitir y ningún resultado fue admitido (`prepared_reviewers: 0`, sin mutación). STATUS fresco reofrece el mismo grupo, pero la acción nativa pide no relanzar el slot sin cambios y primero corregir el proveedor o ajustar `GENTLE_PI_REVIEW_RELAY_FIRST_OUTPUT_TIMEOUT_MS`. Bloqueo `provider-unavailable` (actor unknown); la lineage queda `reviewing` sin aprobación y el candidato revisado fue `4832a22..89e6030` (el commit de tests `a51d0a9` y este doc son posteriores). Próximo paso: corregir el proveedor o ajustar el timeout y consultar STATUS fresco con la misma lineage; no se reintentó a ciegas.
