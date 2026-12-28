# Feria 70 — Usuarios en base de datos y auditoría de cambios

Feature: mover las credenciales de login a la tabla `User` (hash scrypt), diagnosticar y documentar el 500 de login en Vercel por `JWT_SECRET` ausente, y registrar cada modificación de `FeriaState` con el usuario que la hizo (`StateChange`).

## Specs

- **S1**: «al desplegar el proyecto en Vercel y visitar la página me encuentro con la página de login (que está bien). Pero, al agregar las credenciales que están en el programa, me encuentro con que me da un error el cual es el que está en las líneas 41-44 de @src/app/api/auth/login/route.ts ¿Qué está ocurriendo?»
- **S2**: «en la base de datos, no creaste la tabla de usuarios. En este caso solo es uno pero, podrán ser más en un futuro. Entonces me parece sensato que esté en la base de datos, la información de los usuarios.»
- **S3**: «También quiero relacionar los cambios y modificaciones de la base de datos con que usuario los hizo (con tal de tener un control de todo lo que pasa con los registros).»

## Tasks

- [x] T1 · S2,S1 · inline · Tabla `User` en Prisma, hash scrypt (`node:crypto`), login contra la base, semilla del usuario inicial y documentación del error de Vercel (`JWT_SECRET`) — commit `e3312bf`
- [x] T2 · S3 · inline · Auditoría `StateChange` (usuario, acción, resumen del diff) en cada escritura de estado, `updatedBy` en `StoredState`, endpoint `GET /api/state/history` — commit `0a58278`
- [ ] T3 · S1,S2,S3 · inline · README (auth, auditoría, despliegue), verificación completa, verificador independiente y review nativa — commit pendiente

## Log

- L1: «al desplegar el proyecto en Vercel y visitar la página me encuentro con la página de login (que está bien). Pero, al agregar las credenciales que están en el programa, me encuentro con que me da un error el cual es el que está en las líneas 41-44 de @src/app/api/auth/login/route.ts ¿Qué está ocurriendo?

  Segunda cuestión que no me había dado cuenta y es que en la base de datos, no creaste la tabla de usuarios. En este caso solo es uno pero, podrán ser más en un futuro. Entonces me parece sensato que esté en la base de datos, la información de los usuarios.

  También quiero relacionar los cambios y modificaciones de la base de datos con que usuario los hizo (con tal de tener un control de todo lo que pasa con los registros).»

- L2: Diagnóstico del error en líneas 41-44 de `login/route.ts`: `createAuthToken` llama a `signingSecret()`, que lanza cuando `NODE_ENV=production` y falta `JWT_SECRET`; el catch devuelve `500 {"error":"Autenticación no configurada"}`. En Vercel faltaba la variable `JWT_SECRET` (los defaults de credenciales sí existen en código).
- L3: Decisiones técnicas — usuarios en tabla `User` (username único, `passwordHash` scrypt con sal aleatoria de `node:crypto`, `role` ADMIN) verificados en `POST /api/auth/login`. `ADMIN_USERNAME`/`ADMIN_PASSWORD` pasan a ser solo semilla de `db:seed` (idempotente: no pisa contraseña existente). El JWT agrega claim `uid` para vincular la auditoría con `User.id`, manteniendo tokens previos sin `uid` válidos. La auditoría usa tabla nueva `StateChange` (id autoincremental, `userId` FK opcional con snapshot `username`, `action` INIT/UPDATE/RESET/SEED, `summary` JSON del diff y `createdAt`), escrita en la misma transacción que `FeriaState`; no se altera la tabla `FeriaState` para que `db:push` agregue solo objetos faltantes sobre la base Turso existente. `GET /api/state` y `PUT /api/state` agregan `updatedBy`; `GET /api/state/history` expone los últimos 50 cambios con Bearer.
- L4: Rebanadas de unidad en `feat/db-users-audit`: `e3312bf` (T1, 14 archivos, 587 líneas cambiadas, riesgo alto por seguridad/auth → commit propio) y `0a58278` (T2, 12 archivos).
- L5: Verificación observada — `bun run check`: 70 tests pass / 0 fail (258 expects), lint 0 problemas en 46 archivos, fmt OK en 58 archivos, `tsc --noEmit` 0 errores; `bun run build` OK.
