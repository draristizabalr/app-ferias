# Feria 70° 2027 — Control Jerárquico de Expedientes

Aplicación de la Alcaldía de Manizales · Secretaría del Interior para el control de
expedientes (padre–hijo) de la Feria 70°: catálogo de requisitos, expedientes maestros,
sub-funciones hijas, matriz heatmap, agenda diaria, generador de oficios y
administración global.

Proyecto **Next.js 16 (App Router)** con **TypeScript estricto**, **Tailwind CSS 4**,
backend incorporado con **Route Handlers** y persistencia **SQLite + Prisma**. Todo el
toolchain corre con **Bun**.

## Requisitos

- Bun 1.5+ (`bun test`, `bun lint` y `bun fmt` son comandos nativos de Bun)

## Puesta en marcha

```bash
bun install
bun run db:setup   # crea prisma/dev.db, la cuenta ADMIN inicial y siembra la base V13 (21 requisitos, 84 maestros, 78 hijos)
bun run dev        # http://localhost:3000
```

`DATABASE_URL` es opcional en desarrollo: si no se define, se usa `file:./dev.db`
(resuelto a `prisma/dev.db`). Los scripts `db:*` y `src/lib/db.ts` aplican el mismo
default; para apuntar a otra base exportá `DATABASE_URL`, por ejemplo:

```bash
DATABASE_URL="file:/ruta/absoluta/feria.db" bun run db:setup
```

### Autenticación (JWT)

Todas las rutas del backend (`GET/PUT /api/state`, `POST /api/state/reset`,
`GET /api/state/history`, `GET /api/auth/me`) exigen `Authorization: Bearer <JWT>`.
El JWT se obtiene en `POST /api/auth/login` validando usuario y contraseña contra la
tabla `User` de la base; las contraseñas se guardan como hash scrypt con sal
aleatoria (`node:crypto`), nunca en texto plano.

La cuenta ADMIN inicial (`admin` / `E&M!cVV%`) la crea `bun run db:seed` (o
`db:setup`) si el usuario no existe; si ya existe no se pisa su contraseña. Para
sumar usuarios alcanza con insertar otra fila en `User` con su hash scrypt y rol
`ADMIN`.

La página `/login` guarda el token en `sessionStorage` al autenticarse; el tablero
(`/`) no pide datos ni renderiza la aplicación sin un JWT válido. El token expira a
las 8 horas y ante un `401` el cliente limpia la sesión y vuelve a `/login`.

Configuración por entorno:

```bash
JWT_SECRET="secreto-largo-y-aleatorio" ADMIN_USERNAME="admin" ADMIN_PASSWORD="E&M!cVV%" bun run db:seed
```

- `JWT_SECRET`: obligatorio en producción; sin él el login falla cerrado con
  `500 {"error":"Autenticación no configurada"}`. En Vercel es la causa típica de
  ese error: falta la variable en Project → Settings → Environment Variables (y
  redeploy).
- `ADMIN_USERNAME` y `ADMIN_PASSWORD`: solo los lee `db:seed` para crear la cuenta
  inicial; el login en runtime lee la base y no estas variables.

El token vive en `sessionStorage` (`feria_auth_token`), nunca en cookies ni en el
bundle.

### Auditoría de cambios

Cada escritura de `FeriaState` (`INIT` al auto-inicializar, `UPDATE` en cada `PUT`,
`RESET` desde `/api/state/reset`, `SEED` desde `db:seed`) registra una fila en
`StateChange` dentro de la misma transacción que el guardado, con:

- `userId` (FK a `User`, `null` si el token no trae `uid` o el usuario ya no existe)
  y `username` como snapshot del actor.
- `action` (`INIT` / `UPDATE` / `RESET` / `SEED`).
- `summary`: resumen JSON del diff contra el estado anterior (altas/cambios/bajas de
  catálogo, maestros e hijos, y si cambió el decreto).
- `createdAt`.

`GET /api/state` y `PUT /api/state` devuelven además `updatedBy` (el último usuario
que escribió). `GET /api/state/history` (Bearer obligatorio) expone los últimos 50
cambios, del más reciente al más viejo, con `{ action, username, userId, summary,
createdAt }`.

## Scripts

| Script                  | Qué hace                                              |
| ----------------------- | ----------------------------------------------------- |
| `bun run dev`           | Servidor de desarrollo (Next + Bun)                   |
| `bun run build`         | Build de producción                                   |
| `bun run start`         | Sirve el build de producción                          |
| `bun test`              | Tests con el runner nativo de Bun                     |
| `bun lint`              | Linter nativo de Bun                                  |
| `bun fmt`               | Formateador nativo de Bun (`fmt:check` solo verifica) |
| `bun run typecheck`     | `tsc --noEmit`                                        |
| `bun run check`         | test + lint + fmt:check + typecheck                   |
| `bun run db:setup`      | `db:push` (local) + seed                              |
| `bun run db:push:turso` | Aplica el schema a la base de `DATABASE_URL` (Turso)  |
| `bun run db:generate`   | Regenera el cliente Prisma                            |

## Arquitectura

```
prisma/
  schema.prisma          # modelos User, FeriaState (JSON catalog/masters/decreto), StateChange
  seed.ts                # crea el usuario ADMIN inicial (idempotente) y siembra la base V13
src/
  app/
    layout.tsx           # layout raíz
    page.tsx             # renderiza AuthGate: valida la sesión y carga el estado con JWT
    login/page.tsx       # formulario de login (guarda el JWT en sessionStorage)
    error.tsx            # boundary de errores (convención App Router)
    globals.css          # Tailwind 4 (tema CSS-first con @theme inline) + estilos base
    api/auth/login/route.ts   # POST -> valida credenciales ADMIN y emite JWT
    api/auth/me/route.ts      # GET  -> Bearer, devuelve usuario y expiración
    api/state/route.ts        # GET  -> Bearer; estado actual + updatedBy (se auto-inicializa si está vacío)
                              # PUT  -> Bearer + If-Match, valida (zod), persiste y audita
    api/state/reset/route.ts  # POST -> Bearer + {"confirm":"RESET"}, restaura la semilla V13 y audita
    api/state/history/route.ts # GET -> Bearer; últimos 50 cambios con usuario, acción y resumen
  components/auth/
    AuthGate.tsx         # gate cliente: verifica el JWT, carga /api/state y monta FeriaApp
  components/feria/
    FeriaApp.tsx         # componente cliente con toda la UI y la lógica de interacción
    SaveControls.tsx     # badge de estado y botón «Guardar cambios» reutilizables
  lib/
    datasource.ts        # resolve url + authToken (DATABASE_URL/TURSO_*, fallback prisma/dev.db,
                         # file: relativas resueltas al directorio del schema)
    db.ts                # singleton PrismaClient sobre el driver adapter libSQL (@prisma/adapter-libsql)
    feria/               # dominio puro extraído del HTML legado
      types.ts           # modelo tipado (CatalogReq, MasterExp, ChildExp, Decreto...)
      constants.ts       # fechas, tipos de expediente, perfiles, estados, decreto
      logic.ts           # resolveReqState, computeMetrics, makeReqs, cobertura de fechas...
      seed.ts            # catálogo y dataset semilla V13
      defaults.ts        # decreto por defecto + createInitialState()
    auth/
      password.ts        # hash/verificación scrypt con sal aleatoria (node:crypto)
      credentials.ts     # cuenta semilla ADMIN (db:seed) y verificación contra la tabla User
      jwt.ts             # firma/verificación HS256 (node:crypto), claims (uid) y expiración (8 h)
      http.ts            # requireAuth(request) -> 401 { error: "No autorizado" }
      session.ts         # lectura/escritura/limpieza del JWT en sessionStorage
    state/
      validation.ts      # esquemas zod del estado (ids únicos, parentId, estados válidos)
      changes.ts         # summarizeStateChange: resumen del diff entre estados
      repository.ts      # getState / saveState / resetState / listStateChanges (transacción + StateChange)
      state-saver.ts     # PUT serializado con revisión If-Match, timeout y recuperación de 409
      save-flow.ts       # borrador vs. guardado, snapshots de descarte y contexto de cada guardado
```

### Flujo de datos

1. `GET /` (server component) renderiza `AuthGate` (sin datos embebidos). El gate lee el
   JWT de `sessionStorage`, lo valida contra `GET /api/auth/me` y recién entonces carga
   `GET /api/state` con `Authorization: Bearer <JWT>` y monta `FeriaApp`. Sin token
   válido redirige a `/login`.
2. `POST /api/auth/login` busca el usuario en la tabla `User`, verifica la contraseña
   contra su hash scrypt y devuelve un JWT HS256 de 8 horas (con `uid` del usuario) que
   la página de login guarda en `sessionStorage`.
3. Cada interacción del usuario actualiza el estado en memoria del cliente como
   borrador local; no hay guardado automático. El guardado es explícito: el botón
   «Guardar cambios» del header o los botones de guardado después de cada formulario
   (drawer del expediente, modal del decreto, alta/eliminación de expedientes, panel
   de catálogo de Admin) envían `PUT /api/state` con `{ catalog, masters, decreto }`,
   `Authorization: Bearer <JWT>` e `If-Match: <updatedAt>` (revisión devuelta por el
   último `GET` o `PUT`). El badge del header muestra «Sin cambios», «Cambios sin
   guardar», «Guardando…», «Guardado» o «Error al guardar». Cerrar el drawer o el
   modal del decreto sin guardar descarta los cambios de ese formulario, incluso si
   hay un guardado en vuelo (en ese caso solo descarta las ediciones posteriores al
   envío y, si el `PUT` falla, vuelve al snapshot de apertura). Un guardado iniciado
   antes de abrir el formulario no pisa su snapshot de descarte. Un `401` limpia la
   sesión y redirige a `/login`.
4. `PUT /api/state` exige JWT (401 si falta, está vencido o no coincide), exige
   `If-Match` (428) y valida el payload completo con zod (estados dentro del ciclo
   permitido, ids de catálogo y maestros únicos, `parentId` de hijos coherente). La
   escritura es compare-and-swap sobre `updatedAt`: si otro cliente guardó antes,
   responde `409` sin sobrescribir; los errores reales de base responden `500`. Un
   payload inválido devuelve `400` con `{ error, issues }` y no toca la base. En la
   misma transacción se inserta el `StateChange` con el usuario del JWT y el resumen
   del diff.
5. Los respaldos JSON exportados desde la UI se re-importan y persisten con el mismo
   `PUT`, y "Restaurar V13" guarda el estado restaurado con `PUT`.
   `POST /api/state/reset` hace la restauración autoritativa en servidor, exige JWT +
   cuerpo `{"confirm":"RESET"}` (`400` si falta la confirmación) y queda auditada;
   `GET /api/state/history` muestra el historial de cambios.
6. En la UI, la cabecera agrupa exportar/importar/restaurar en el menú «Datos»; las
   tarjetas KPI muestran el contexto activo (pestaña y filtros), las vistas sin datos
   tienen estado vacío explícito, el gate inicial muestra un skeleton y las animaciones
   respetan `prefers-reduced-motion`.

## Tests y verificación

- `src/lib/feria/__tests__/domain.test.ts`: equivalencia del dominio con la SPA legada.
  Los valores esperados se obtuvieron ejecutando el bundle legado sobre `index.html`
  (oráculo): 21 requisitos (sha256 del catálogo), 84 maestros / 78 hijos
  (31 continuo, 7 marco+funciones, 5 itinerante, 41 único), KPIs agregados
  `{ aptos: 0, conBloqueantes: 145, alertasVigencia: 0, externos: 5 }` y hash sha256 del
  dataset con métricas calculadas; más pruebas de reglas (cobertura de fechas,
  herencia padre–hijo, override, jurisdicción externa, `makeReqs`, `emptyMeta`).
- `src/lib/auth/__tests__/auth.test.ts`: credenciales semilla ADMIN (defaults y
  overrides por entorno), firma/verificación del JWT con claim `uid`, y rechazo de
  token manipulado, vencido, con otro secreto, malformado o con `alg` distinto de
  HS256 (5 tests).
- `src/lib/auth/__tests__/password.test.ts`: hash scrypt con sal aleatoria (no expone
  la contraseña, dos hashes difieren), verificación correcta/incorrecta y rechazo de
  hashes malformados o con parámetros inválidos (3 tests).
- `src/lib/auth/__tests__/seed.test.ts`: `prisma/seed.ts` crea el usuario ADMIN con
  contraseña hasheada, el estado V13 y un `StateChange` `SEED`; es idempotente (no
  duplica ni pisa la contraseña) y respeta `ADMIN_USERNAME`/`ADMIN_PASSWORD` (3 tests).
- `src/lib/auth/__tests__/auth-api.test.ts`: `POST /api/auth/login` contra la tabla
  `User` en SQLite temporal (200 con JWT y `uid`, 401 con credenciales inválidas,
  contraseña no guardada en texto plano, 400 con JSON/campos inválidos, 500
  fail-closed en producción sin `JWT_SECRET`) y `GET /api/auth/me` (200 con Bearer,
  401 sin token, con token inválido y con payload/firma manipulados) (7 tests).
- `src/lib/auth/__tests__/session.test.ts`: guardar, leer y limpiar el JWT en
  `sessionStorage` bajo `feria_auth_token`, más comportamiento sin `window` (2 tests).
- `src/lib/state/__tests__/state-api.test.ts`: API sobre una SQLite temporal aislada
  (`prisma db push` a un archivo en `tmpdir`): `GET`/`PUT`/reset exigen JWT (401),
  auto-inicialización en `GET`, persistencia en `PUT`, y rechazo sin mutación de JSON
  malformado, payload inválido, ids duplicados, `parentId` inconsistente, estados
  fuera del ciclo, falta de `If-Match` (428), `If-Match` vencido (409) y reset sin
  confirmación; `reset` restaura la semilla; auditoría: `INIT`/`UPDATE`/`RESET` con
  usuario, `updatedBy`, `summary` del diff, `userId` vinculado desde el JWT e
  historial protegido con 401 (16 tests).
- `src/lib/state/__tests__/state-saver.test.ts`: `StateSaver` no envía ningún `PUT`
  hasta que se pide un guardado explícito, serializa cambios rápidos encadenando la
  revisión `If-Match`, recupera la revisión con `GET` ante 409 sin sobrescribir, corta
  ante 401 y reporta errores/500/timeout o respuestas sin JSON válido sin bloquear los
  guardados siguientes; el evento `saved` incluye el payload efectivamente guardado e
  invoca `fetch` con el receiver global para no romper `window.fetch` (9 tests).
- `src/lib/state/__tests__/changes.test.ts`: `summarizeStateChange` cuenta
  altas/cambios/bajas de catálogo, maestros e hijos y si cambió el decreto; estado
  idéntico da todo en cero y sin estado previo todo es alta (3 tests).
- `src/lib/feria/__tests__/search.test.ts`: predicado único de búsqueda admin
  (nombre, escenario, radicado GED, recorte de espacios, metadatos ausentes) que
  comparten la tabla de Administración y sus KPIs contextuales (5 tests).
- `src/lib/ui/__tests__/design-tokens.test.ts`: regresión de tokens de diseño
  (escala tipográfica 12-30 px, radios/sombras unificados, sin tamaños arbitrarios
  ni utilidades heredadas, sin `.dark`, con `prefers-reduced-motion`) (5 tests).
- `src/lib/__tests__/push.test.ts`: `prisma/push.ts` aplica el schema en una base
  vacía (incluidas `User`, `FeriaState` y `StateChange`), reconoce la base al día y
  falla ante una tabla divergente o faltante (3 tests).
- `src/lib/__tests__/db.test.ts`: resolución del datasource (default local
  `prisma/dev.db`, URL de Turso con auth token por `DATABASE_URL`/`TURSO_*`, valores
  vacíos tratados como no configurados; URL `file:` relativas resueltas contra
  `prisma/` como hacía el conector SQLite de Prisma) (6 tests).
- Total: 79 tests
- Verificación manual en navegador headless: SSR con KPIs 84/78/0/145/0/5, cambio del
  estado del decreto desde la UI que no se persiste hasta pulsar el botón de guardado
  y queda visible en SQLite/SSR tras recargar, y restauración con `POST /api/state/reset`.

## Despliegue en Vercel (Turso / libSQL)

Vercel corre en funciones serverless con filesystem **de solo lectura**: un archivo
`prisma/dev.db` local no persiste ni se despliega (`.gitignore` excluye `*.db`). La app
usa el driver adapter **libSQL** de Prisma, así que en producción apunta a una base
[Turso](https://turso.tech) (SQLite gestionado, mismo dialecto y mismo schema).

1. Crear la base y obtener credenciales:

   ```bash
   turso db create app-ferias
   turso db show app-ferias --url        # libsql://app-ferias-<org>.turso.io
   turso db tokens create app-ferias     # auth token
   ```

2. Crear el schema en Turso desde tu máquina (una vez, o cuando cambie el schema):

   ```bash
   export DATABASE_URL="libsql://app-ferias-<org>.turso.io"
   export DATABASE_AUTH_TOKEN="<token>"
   bun run db:push   # crea/verifica el schema en la base de DATABASE_URL
   bun run db:seed   # crea el usuario ADMIN inicial y siembra la base V13
   ```

   Sobre una base Turso creada con el schema anterior (solo `FeriaState`), `db:push`
   agrega las tablas faltantes `User` y `StateChange` en una transacción y no toca
   `FeriaState`; después `db:seed` crea la cuenta ADMIN inicial con hash scrypt.

   `db:push` apunta a la misma base que la app (`DATABASE_URL`/`TURSO_DATABASE_URL` o
   `prisma/dev.db`), aplica el DDL por el cliente libSQL (`prisma db push` rechaza
   `libsql://` con `P1012`) y **verifica** que una tabla existente coincida con el
   schema, fallando si difiere.

   Ese es el único paso que necesita credenciales productivas en tu máquina. Usá
   variables de shell (mueren al cerrar la terminal) o un archivo aparte e ignorado
   `.env.turso` con `DATABASE_URL=...` y `DATABASE_AUTH_TOKEN=...`, que se carga
   exportando sus variables antes del comando:

   ```bash
   set -a && . ./.env.turso && set +a
   bun run db:push && bun run db:seed
   ```

   **No** las guardes en el `.env` que carga `bun run dev`: un `PUT /api/state` de
   prueba escribiría en la base real.

3. Variables de entorno en Vercel (Project → Settings → Environment Variables):

   | Variable              | Valor                                                   |
   | --------------------- | ------------------------------------------------------- |
   | `DATABASE_URL`        | `libsql://app-ferias-<org>.turso.io`                    |
   | `DATABASE_AUTH_TOKEN` | token de Turso                                          |
   | `JWT_SECRET`          | secreto largo y aleatorio (obligatorio)                 |
   | `ADMIN_USERNAME`      | solo `db:seed`: usuario inicial (default `admin`)       |
   | `ADMIN_PASSWORD`      | solo `db:seed`: contraseña inicial (default `E&M!cVV%`) |

   Se aceptan también los nombres `TURSO_DATABASE_URL` / `TURSO_AUTH_TOKEN` (los que
   inyecta la integración de Turso en Vercel) como fallback. `ADMIN_USERNAME` y
   `ADMIN_PASSWORD` no los lee la app en runtime: únicamente `db:seed` al crear la
   cuenta; el login verifica contra la tabla `User`.

4. Deploy: Vercel detecta Next.js y Bun (`bun.lock`); el `postinstall` corre
   `prisma generate`. `@prisma/adapter-libsql`, `@libsql/client` y `libsql` están en
   `serverExternalPackages` (`next.config.ts`) para que el módulo nativo se trace en vez
   de intentar empaquetarse.

El estado local de desarrollo no cambia: sin `DATABASE_URL` se sigue usando
`prisma/dev.db`.

### Errores típicos de login en Vercel

- `500 {"error":"Autenticación no configurada"}` (líneas 41-44 de
  `src/app/api/auth/login/route.ts`): falta `JWT_SECRET` en las Environment Variables
  del proyecto (Production) o no se redeployó después de agregarla. La base valida la
  contraseña y luego la firma falla cerrada porque en producción no hay secreto de
  desarrollo.
- `500 {"error":"Error interno"}` o `401` con la contraseña correcta: la base de
  Turso no tiene la tabla `User` o la cuenta semilla; correr `bun run db:push &&
bun run db:seed` apuntando a Turso.
- `401 {"error":"Credenciales inválidas"}`: usuario/contraseña no coinciden con una
  fila de `User`. `db:seed` no pisa la contraseña de un usuario existente; para
  cambiarla hay que actualizar la fila o crear otro usuario con su hash scrypt.

### Variables de entorno: dónde vive cada una

| Consumidor                                  | De dónde lee                                                              |
| ------------------------------------------- | ------------------------------------------------------------------------- |
| App (`next dev` / `next start`)             | `.env`, `.env.local`, `.env.$NODE_ENV` (Next) y `.env` (Bun en `bun run`) |
| `db:push:turso` y `db:seed` (`bun run ...`) | `.env` (Bun) o las variables exportadas en la shell                       |
| `prisma db push` (no usado por los scripts) | Apunta siempre a `prisma/dev.db` (url fija del schema)                    |
| Vercel                                      | Environment Variables del proyecto en el panel; nunca el repo             |

- **`.env`** (ignorado por git): el lugar para lo local. Hoy es opcional porque sin
  `DATABASE_URL` la app usa `prisma/dev.db`.
- **`.env.turso`** o variables de shell: solo para el `db:push` / `db:seed` puntual
  contra Turso, cargado con `set -a && . ./.env.turso && set +a`. También está ignorado.
- **Panel de Vercel**: `DATABASE_URL`, `DATABASE_AUTH_TOKEN`, `JWT_SECRET` (runtime)
  y los opcionales `ADMIN_USERNAME` / `ADMIN_PASSWORD` (solo `db:seed`). Nada de esto
  va al repo.

`.env`, `.env.local` y `.env.*.local` están en `.gitignore` para que ninguna credencial
termine commiteada por accidente. Ojo con `bun run`: Bun carga `.env` en los scripts, así
que si ahí guardás la URL de Turso, `bun run dev` también la va a usar.

## App legada

La SPA original single-file (`index.html` + `vendor/` con React dev, Tailwind CDN y
Three.js sin uso) quedó retirada de esta rama y se conserva íntegra en el commit inicial
`f407e41` de la rama `main` (y en el historial de `feat/nextjs-migracion`) como
referencia y oráculo de la migración. Three.js no se usa (0 referencias) y no se migró.

## Decisiones de migración

- El estado completo se guarda como **un documento por fila** (`FeriaState`: columnas
  `catalog`, `masters`, `decreto` con JSON serializado). Es la migración mínima fiel del
  `localStorage` a SQLite; el siguiente paso natural es normalizar a tablas por entidad
  cuando aparezcan usuarios o escrituras parciales.
- La UI se portó de forma mecánica desde el bundle legado (`React.createElement` →
  mismo árbol con `React.*`), reemplazando iconos vendorizados por `lucide-react` y
  `localStorage` por la API. Se conserva el comportamiento y la estética originales; la
  descomposición en componentes por pestaña queda como refactor posterior.
- `localhost` y datos son de ejemplo. La autenticación usa un JWT HS256 stateless
  (token en `sessionStorage`) cuyos usuarios viven en la tabla `User` con hash scrypt;
  cada escritura del estado queda auditada en `StateChange` con el usuario actor y el
  resumen del diff. Todas las rutas del backend, incluida `GET /api/state`, exigen un
  JWT válido.
