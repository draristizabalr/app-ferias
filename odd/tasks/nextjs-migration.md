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

- T1 · S1,S2,S3,S4 · inline · scaffold Next.js 16 + TS estricto + Tailwind 3 + Prisma SQLite + repo git
- T2 · S5,S3 · inline · extraer dominio puro (`constants`, `logic`, `seed`) a `src/lib/feria` con tipos y tests de equivalencia contra el HTML legado
- T3 · S2,S5 · inline · schema Prisma + API `/api/state` (GET/PUT) y `/api/state/reset` (POST) con validación y tests
- T4 · S4,S5 · inline · portar componente `App` a TSX, conectar persistencia a la API, retirar vendor/localStorage
- T5 · S5,S6 · inline · verificación en navegador real, README y commits por unidad de trabajo
- T6 · S7,S8 · inline · migrar toolchain a Bun (bun install/lock, `bun test`, `bun lint`, `bun fmt`)

## Log

- L1: «teniendo el este proyecto, quiero refactorizarlo para moverlo a un proyecto de Next.js. Todo con el fin de comenzar un nuevo proyecto con backend incorporado»
- L2: Decisiones del usuario: backend SQLite + Prisma; TypeScript estricto; alcance "Base Next.js + app migrada".
- L3: Exploración: `index.html` 4316 líneas; App IIFE en 285–2686 (iconos 360–773 lucide-react inlined, dominio 774–1520, componente 1522–2686); React dev bundle tail inlined 3016–4307; DOM pre-renderizado en línea 283; `vendor/` (react, react-dom, tailwind CDN, three.min.js sin uso). Estado persistido: `{catalog, masters, decreto}` bajo `STORAGE_KEY = feria70_mzl_jerarquico_v3`.
- L4: Sin herramientas de memoria (Engram) en este runtime → no se crea mirror `odd/<feature>/tasks`; se registra solo el documento local.
- L5: «también quiero tener algo importante que agregar. Quisiera que el proyecto esté montado en BunJS con bun test, lint y check fmt (los cuales son el testing, linter y formater nativos de BunJS)»
- L6: Oráculo de equivalencia ejecutado sobre el bundle legado (líneas 774–1521 de `index.html`): catálogo 21 ítems (sha256 80095b5e…), 84 maestros / 78 hijos (31 continuo, 7 marco, 5 itinerante, 41 único), KPIs {aptos:0, conBloqueantes:145, alertasVigencia:0, externos:5}, hash de métricas b1370836… — encapsulado en `src/lib/feria/__tests__/domain.test.ts`.
- L7: Bun instalado en `/home/zulacop/.bun/bin/bun` (v1.5.0), fuera del PATH del shell; se invoca con PATH explícito. `bun lint` y `bun fmt` existen nativos. `bun --bun next build` y `bun test` verificados.
- L9: «también estoy viendo que estás usando tailwind 3 y realmente la última versión de Tailwind es la 4.3» → migrado a tailwindcss 4.3.5 + @tailwindcss/postcss, `tailwind.config.ts` eliminado, tema en `globals.css`.
- L8: `.env` y `.env.example` bloqueados por la política de rutas sensibles del harness → `DATABASE_URL` se maneja por variable de entorno con fallback en scripts (`file:./dev.db`) y default en `src/lib/db.ts`.
