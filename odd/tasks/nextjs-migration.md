# Feria 70 — migración a Next.js con backend incorporado

Feature: portar la SPA single-file (React 18 vendorizado + Tailwind CDN + `localStorage`) a Next.js App Router con TypeScript estricto, Prisma + SQLite y API Routes.

## Specs

- **S1**: «teniendo el este proyecto, quiero refactorizarlo para moverlo a un proyecto de Next.js. Todo con el fin de comenzar un nuevo proyecto con backend incorporado»
- **S2**: Persistencia y backend: **SQLite + Prisma**. (Respuesta del usuario en `ask_user_question`: "Base local en archivo, cero infraestructura, migrable después a Postgres. Ideal para arrancar ya con API routes reales.")
- **S3**: Lenguaje: **TypeScript estricto** (`strict: true`).
- **S4**: Alcance: **Base Next.js + app migrada** — "Proyecto Next.js (App Router) con el código actual extraído a componentes y el estado funcionando igual, ya conectado a la API."
- **S5**: El comportamiento funcional de la app (cálculo de métricas, semáforo, agenda, matriz, exportación CSV/JSON, importación, restauración de base, gestión de catálogo/expedientes) se preserva sin cambios de UX.
- **S6**: Three.js no se usa (0 referencias) y no se migra. Los assets vendorizados de React/Tailwind CDN se reemplazan por dependencias npm.
- **S7**: «también quiero tener algo importante que agregar. Quisiera que el proyecto esté montado en BunJS con bun test, lint y check fmt (los cuales son el testing, linter y formater nativos de BunJS)»
- **S9**: «también estoy viendo que estás usando tailwind 3 y realmente la última versión de Tailwind es la 4.3» → Tailwind 4.3.5 con `@tailwindcss/postcss`, tema CSS-first (`@theme inline`) y `@custom-variant dark`.
- **S8**: Derivado de S7: gestor de paquetes y runtime Bun (`bun install`, `bun.lock`), tests con `bun:test`, scripts `test` (`bun test`), `lint` (`bun lint`), `fmt` (`bun fmt`), `fmt:check` (`bun fmt --check`) y `check` (test + lint + fmt:check + typecheck). Verificado que Bun 1.5.0 expone `bun lint` y `bun fmt` nativos.

## Tasks

- [x] T1 · S1,S2,S3,S4 · inline · scaffold Next.js 16 + TS estricto + Tailwind + Prisma SQLite + repo git — commit `5b589f1`
- [x] T2 · S5,S3 · inline · dominio puro (`constants`, `logic`, `seed`) en `src/lib/feria` con tipos y tests de equivalencia — commit `b34e045`
- [x] T3 · S2,S5 · inline · schema Prisma + API `/api/state` (GET/PUT) y `/api/state/reset` (POST) con validación zod y tests — commit `7a1a4c6`
- [x] T4 · S4,S5 · inline · `FeriaApp.tsx` portado a TSX, página server component, persistencia por API, retiro de `index.html`/`vendor/` — commit `ecd3a57`
- [x] T5 · S5,S6 · inline · verificación en navegador real, README y commits por unidad — este documento
- [x] T6 · S7,S8 · inline · toolchain Bun (`bun.lock`, `bun test`, `bun lint`, `bun fmt`) — commit `b34e045`
- [x] T7 · S9 · inline · Tailwind 4.3.5 CSS-first — commit `ed6b321`

## Log

- L1: «teniendo el este proyecto, quiero refactorizarlo para moverlo a un proyecto de Next.js. Todo con el fin de comenzar un nuevo proyecto con backend incorporado»
- L2: Decisiones del usuario: backend SQLite + Prisma; TypeScript estricto; alcance "Base Next.js + app migrada".
- L3: Exploración: `index.html` 4316 líneas; App IIFE en 285–2686 (iconos 360–773 lucide-react inlined, dominio 774–1520, componente 1522–2686); React dev bundle tail inlined 3016–4307; DOM pre-renderizado en línea 283; `vendor/` (react, react-dom, tailwind CDN, three.min.js sin uso). Estado persistido: `{catalog, masters, decreto}` bajo `STORAGE_KEY = feria70_mzl_jerarquico_v3`.
- L4: Sin herramientas de memoria (Engram) en este runtime → no se crea mirror `odd/<feature>/tasks`; se registra solo el documento local.
- L5: «también quiero tener algo importante que agregar. Quisiera que el proyecto esté montado en BunJS con bun test, lint y check fmt (los cuales son el testing, linter y formater nativos de BunJS)»
- L6: Oráculo de equivalencia ejecutado sobre el bundle legado (líneas 774–1521 de `index.html`): catálogo 21 ítems (sha256 80095b5e…), 84 maestros / 78 hijos (31 continuo, 7 marco, 5 itinerante, 41 único), KPIs {aptos:0, conBloqueantes:145, alertasVigencia:0, externos:5}, hash de métricas b1370836… — encapsulado en `src/lib/feria/__tests__/domain.test.ts`.
- L7: Bun instalado en `/home/zulacop/.bun/bin/bun` (v1.5.0), fuera del PATH del shell; se invoca con PATH explícito. `bun lint` y `bun fmt` existen nativos. `bun --bun next build` y `bun test` verificados.
- L9: «también estoy viendo que estás usando tailwind 3 y realmente la última versión de Tailwind es la 4.3» → migrado a tailwindcss 4.3.5 + @tailwindcss/postcss, `tailwind.config.ts` eliminado, tema en `globals.css`.
- L10: Límite de rebanada: la implementación ocupa 5 commits de unidad (`5b589f1`, `b34e045`, `ed6b321`, `7a1a4c6`, `ecd3a57`); el total supera las ~400 líneas por incluir la extracción mecánica del bundle legado (se conserva la SPA original en `main` como oráculo). Entrega: rama `feat/nextjs-migracion`, sin push ni PR (decisión del usuario).
- L11: Verificación observada — `bun test`: 18 pass / 0 fail (66 expects); `bun lint`: 0 problemas en 20 archivos; `bun fmt --check`: 25 archivos formateados; `bunx tsc --noEmit`: 0 errores; `bun --bun next build`: OK (rutas `/` ƒ, `/api/state` ƒ, `/api/state/reset` ƒ); `bun --bun next dev -p 3101`: HTTP 200. Navegador headless (blood-browser-local) sobre `next start -p 3100`: render con KPIs 84/78/0/145/0/5 iguales al oráculo, captura de pantalla con estilos Tailwind 4 aplicados; cambio de estado del decreto en la UI → `GET /api/state` devolvió `decreto.estado="firmado"` en SQLite → recarga SSR mostró «Decreto Horarios: Firmado / En trámite de publicación»; `POST /api/state/reset` restauró la semilla (`espera`, 84 maestros).
- L13: Review nativa (RDD on). `gentle-ai` vive en `/home/zulacop/.local/bin`. `assess` sobre `master..HEAD`: risk high, reviewDue true (base f407e41, 34 paths, 45427 líneas). `gentle_review_run` → bloqueado en preflight `lens_context_budget_exceeded`: sin autoridad creada; continuación del proveedor = revisar commits más chicos.
- L14: Review del slice API (`7a1a4c6`, 291 líneas) en worktree `.worktrees/review-api` (base ed6b321). Lineage `review-5e7b93b7870810d0`. Primer intento de captura del grupo: timeout de proveedor (`review-reliability`/opencode-go/subq-savant-1.5, 120s first-output, ningún resultado admitido); STATUS reofreció el grupo; reintento completó: risk 13.6s (muse-ember-1.1), resilience 93s (deepseek-v4.1-flash), reliability 114s (subq-savant-1.5). Refuter (claude-haiku-5-5, 22.5s) → estado `correction_required`, presupuesto 146 líneas de diff.
- L15: Hallazgos confirmados por refuter (todos de causalidad introducida, severidad CRITICAL): `R1-unauthenticated-state-overwrite` (PUT /api/state sin auth), `R1-unauthenticated-state-reset` (POST /api/state/reset sin auth), `R4-concurrent-lost-update` (PUT sin ETag/compare-and-swap → lost updates), `R4-unprotected-destructive-reset` (reset sin confirmación/CSRF). El review NO aprobó el candidato. Falta decidir mecanismo de autenticación antes de capturar el plan de corrección (budget 146 líneas); el worktree de revisión y la lineage quedan abiertos en espera.
- L12: Riesgos residuales y próximos pasos: sin autenticación (la API queda abierta en local); estado persistido como documento JSON único en `FeriaState` (normalizar a tablas por entidad cuando haya escrituras concurrentes o usuarios); `FeriaApp.tsx` sigue siendo un componente monolítico con `React.createElement` (dividir por pestaña en un refactor posterior); sin push/PR (no autorizado).
- L8: `.env` y `.env.example` bloqueados por la política de rutas sensibles del harness → `DATABASE_URL` se maneja por variable de entorno con fallback en scripts (`file:./dev.db`) y default en `src/lib/db.ts`.
