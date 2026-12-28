# Feria 70 — Limpieza del guardado tras las reviews nativas

Feature: aplicar los hallazgos y advisories de las últimas reviews nativas del guardado manual (`feat/guardado-manual`) para dejar más limpio y consistente el flujo de guardado de información.

## Specs

- **S1**: «mira las últimas reviews hechas por los cambios del comportamiento del proyecto, relacionados a la forma del guardado de información y realizar los cambios necesarios para dejar más limpio el proyectos»

## Tasks

- [x] T1 · S1 · inline · Corregir los hallazgos de comportamiento del guardado: descarte al cerrar durante un guardado en vuelo, guardados ajenos que no pisan el snapshot, estado de error obsoleto tras descartar y contextos alineados con la cola de `StateSaver` — commit `c9acecd`
- [x] T2 · S1 · inline · Limpiar legibilidad del guardado: controles reutilizables de estado/botón, eliminar flag muerto y `suppressSaveRef`, snapshot explícito y comentario en `fetchImpl` — commit `b845900` (README en el commit de cierre)
- [x] T3 · S1 · inline · Tests unitarios del flujo de guardado y de `StateSaver` con contexto, más verificación (`bun test`, `tsc`, `lint`, `fmt`, `build`) — commits `c9acecd`, `b845900` y este commit de cierre

## Log

- L1: «mira las últimas reviews hechas por los cambios del comportamiento del proyecto, relacionados a la forma del guardado de información y realizar los cambios necesarios para dejar más limpio el proyectos»
- L2: Exploración delegada a `gentle-ai-explore` (`my7jixg9-1-7h77`): reviews más recientes del guardado (`review-4610df7a280ba09c`, resultado rechazado `review-reliability-1-ba94f9fd181b.json`, `review-4a03bdd146dc28ef`, cierre de `review-4c5318ad769584d7`). Advisories abiertas: cerrar drawer/decreto durante un PUT no descarta ediciones posteriores al submit; guardar con `isDirty` falso deja estado de error obsoleto al descartar; cola de contextos de guardado desalineada al coalescer pedidos; legibilidad (flag `discard` muerto, `sameSavePayload` por referencia, lógica de snapshot/dirty duplicada, botones y ternarios de estado repetidos, `suppressSaveRef`, comentario faltante en `fetchImpl`, README). Sin Engram disponible en el runtime.
- L3: Implementación (`c9acecd`, `b845900`): `StateSaver` propaga `context` (`drawer | decreto | other`) y el payload enviado en los eventos `saving`/`saved`/`error`; los pedidos coalescidos conservan solo el contexto más reciente, alineado con el payload realmente enviado. Nuevo `SaveFlow` (`src/lib/state/save-flow.ts`, testeable sin React) concentra borrador/guardado, `isDirty`, snapshots de drawer/decreto, descarte al cerrar, fallback al snapshot si falla un guardado propio iniciado antes del cierre y limpieza del estado de error al descartar; un guardado iniciado antes de abrir un formulario no pisa su snapshot y un guardado del formulario abierto lo avanza. `FeriaApp` usa `SaveFlow` + `SaveControls` (`SaveStatusBadge`, `SaveChangesButton`, `SAVING_LABEL`) y se eliminaron `payloadRef`, `savedPayloadRef`, `savingRef`, `saveContextQueueRef`, `suppressSaveRef`, `sameSavePayload` local y el flag `discard`. README documenta el comportamiento de descarte y los módulos nuevos.
- L4: Verificación observada: `bun test` 92 pass / 0 fail (334 expects, 14 archivos); `bunx tsc --noEmit` sin errores; `bun lint` 0 problemas en 51 archivos; `bun fmt --check` OK en los 8 archivos tocados (el repo completo mantiene 2 archivos preexistentes sin formatear: `odd/tasks/guardado-manual.md` y `src/app/login/page.tsx`); `bun run build` OK.
- L5: Riesgo: `Risk: item 6 (los flujos de UI de guardado siguen sin test de componente; se extrajo la lógica a SaveFlow con tests unitarios y se verificó build/tsc/lint)`. Límite de slice: los dos commits de código suman ~989 líneas cambiadas sobre `feat/guardado-manual`; el rango total desde `origin/main` es de 1075 líneas en 7 commits, por encima del slice sugerido de ~400: revisar por commit (`c9acecd` estado/lógica, `b845900` UI/controles) o publicar en slices encadenados.
- L6: Al inicio de la sesión el árbol tenía un diff sin commitear en `src/lib/state/repository.ts` (reintento P2025 para filas legacy con `updatedAt` epoch) y un test sin trackear `repository-legacy.test.ts`; ambos desaparecieron por un cambio externo del workspace antes de escribir, así que no forman parte de estos commits.
