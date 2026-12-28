# Feria 70 — Usuarios en base de datos y auditoría de cambios

Feature: mover las credenciales de login a la tabla `User` (hash scrypt), diagnosticar y documentar el 500 de login en Vercel por `JWT_SECRET` ausente, y registrar cada modificación de `FeriaState` con el usuario que la hizo (`StateChange`).

## Specs

- **S1**: «al desplegar el proyecto en Vercel y visitar la página me encuentro con la página de login (que está bien). Pero, al agregar las credenciales que están en el programa, me encuentro con que me da un error el cual es el que está en las líneas 41-44 de @src/app/api/auth/login/route.ts ¿Qué está ocurriendo?»
- **S2**: «en la base de datos, no creaste la tabla de usuarios. En este caso solo es uno pero, podrán ser más en un futuro. Entonces me parece sensato que esté en la base de datos, la información de los usuarios.»
- **S3**: «También quiero relacionar los cambios y modificaciones de la base de datos con que usuario los hizo (con tal de tener un control de todo lo que pasa con los registros).»

## Tasks

- [x] T1 · S2,S1 · inline · Tabla `User` en Prisma, hash scrypt (`node:crypto`), login contra la base, semilla del usuario inicial y documentación del error de Vercel (`JWT_SECRET`) — commit `e3312bf`
- [x] T2 · S3 · inline · Auditoría `StateChange` (usuario, acción, resumen del diff) en cada escritura de estado, `updatedBy` en `StoredState`, endpoint `GET /api/state/history` — commit `0a58278`
- [x] T3 · S1,S2,S3 · inline · README (auth, auditoría, despliegue), verificación completa, verificador independiente y review nativa — commits `de01413`, `645e4f1` + commit de cierre

## Log

- L1: «al desplegar el proyecto en Vercel y visitar la página me encuentro con la página de login (que está bien). Pero, al agregar las credenciales que están en el programa, me encuentro con que me da un error el cual es el que está en las líneas 41-44 de @src/app/api/auth/login/route.ts ¿Qué está ocurriendo?

  Segunda cuestión que no me había dado cuenta y es que en la base de datos, no creaste la tabla de usuarios. En este caso solo es uno pero, podrán ser más en un futuro. Entonces me parece sensato que esté en la base de datos, la información de los usuarios.

  También quiero relacionar los cambios y modificaciones de la base de datos con que usuario los hizo (con tal de tener un control de todo lo que pasa con los registros).»

- L2: Diagnóstico del error en líneas 41-44 de `login/route.ts`: `createAuthToken` llama a `signingSecret()`, que lanza cuando `NODE_ENV=production` y falta `JWT_SECRET`; el catch devuelve `500 {"error":"Autenticación no configurada"}`. En Vercel faltaba la variable `JWT_SECRET` (los defaults de credenciales sí existen en código).
- L3: Decisiones técnicas — usuarios en tabla `User` (username único, `passwordHash` scrypt con sal aleatoria de `node:crypto`, `role` ADMIN) verificados en `POST /api/auth/login`. `ADMIN_USERNAME`/`ADMIN_PASSWORD` pasan a ser solo semilla de `db:seed` (idempotente: no pisa contraseña existente). El JWT agrega claim `uid` para vincular la auditoría con `User.id`, manteniendo tokens previos sin `uid` válidos. La auditoría usa tabla nueva `StateChange` (id autoincremental, `userId` FK opcional con snapshot `username`, `action` INIT/UPDATE/RESET/SEED, `summary` JSON del diff y `createdAt`), escrita en la misma transacción que `FeriaState`; no se altera la tabla `FeriaState` para que `db:push` agregue solo objetos faltantes sobre la base Turso existente. `GET /api/state` y `PUT /api/state` agregan `updatedBy`; `GET /api/state/history` expone los últimos 50 cambios con Bearer.
- L4: Rebanadas de unidad en `feat/db-users-audit`: `e3312bf` (T1, 14 archivos, 587 líneas cambiadas, riesgo alto por seguridad/auth → commit propio) y `0a58278` (T2, 12 archivos).
- L5: Verificación observada — `bun run check`: 70 tests pass / 0 fail (258 expects), lint 0 problemas en 46 archivos, fmt OK en 58 archivos, `tsc --noEmit` 0 errores; `bun run build` OK (rutas `/`, `/login`, `/api/auth/login`, `/api/auth/me`, `/api/state`, `/api/state/history`, `/api/state/reset`).
- L6: Launched independent verifier `gentle-ai-verify` was rejected at admission because the launch task lacked a `Risk: item N` declaration; per the tool's no-retry rule it was not relaunched. Focused tests, the full suite and build ran inline (L5).
- L7: Native review (RDD on). `assess` on committed range `main..feat/db-users-audit` (`baseRef fd45013`) with `escalate item 2` (security) → risk high, `reviewDue true`. `inspect` → target `sha256:c7441c83…`; START lineage `review-c47a1e2c51836705` with lenses `review-risk`, `review-resilience`, `review-readability`, `review-reliability` (budget 200, 1277 changed lines). Group forecast `pi_host_relay` / 4 model runs acknowledged; refuter forecast 1 run acknowledged.
- L8: Refuter devolvió `correction_required` por R3-001 (CRITICAL, deterministic, reliability): el mensaje de éxito de `prisma/seed.ts` agregaba `usuario <name>` y rompía el contrato de salida `Base sembrada: <counts> ...`. Corrección en `645e4f1`: se restauró la línea original y se fijó con test de regresión en `src/lib/auth/__tests__/seed.test.ts`. Plan de corrección declarado con 12 líneas de diff.
- L9: Validador dirigido aprobó la corrección (`state: approved`, store revision `sha256:f5dc06b6…`); acknowledgement consumió la autoridad (`authority: burned`). Hallazgos no bloqueantes (advisory): R2-001..R2-007, R3-002, R4-002, R4-003; R4-001 (resiliencia, upgrade destructivo de semilla sobre base poblada) fue refutado. Quedan como seguimiento separado, no reabren la review.
- L10: Al terminar, `bun run check` tras el cambio de documentación: 70 tests pass / 0 fail; los cambios sin commitear del usuario (`src/app/globals.css`, `AuthGate.tsx`, `FeriaApp.tsx`, solo formato) quedaron intactos. La rama `feat/db-users-audit` queda con 4 commits; push, PR y merge son decisión del usuario.
