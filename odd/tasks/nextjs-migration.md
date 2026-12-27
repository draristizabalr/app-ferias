# Feria 70 — migración a Next.js con backend incorporado

Feature: portar la SPA single-file (React 18 vendorizado + Tailwind CDN + `localStorage`) a Next.js App Router con TypeScript estricto, Prisma + SQLite y API Routes.

## Specs

- **S1**: «teniendo el este proyecto, quiero refactorizarlo para moverlo a un proyecto de Next.js. Todo con el fin de comenzar un nuevo proyecto con backend incorporado»
- **S2**: Persistencia y backend: **SQLite + Prisma**. (Respuesta del usuario en `ask_user_question`: "Base local en archivo, cero infraestructura, migrable después a Postgres. Ideal para arrancar ya con API routes reales.")
- **S3**: Lenguaje: **TypeScript estricto** (`strict: true`).
- **S4**: Alcance: **Base Next.js + app migrada** — "Proyecto Next.js (App Router) con el código actual extraído a componentes y el estado funcionando igual, ya conectado a la API."
- **S5**: El comportamiento funcional de la app (cálculo de métricas, semáforo, agenda, matriz, exportación CSV/JSON, importación, restauración de base, gestión de catálogo/expedientes) se preserva sin cambios de UX.
- **S6**: Three.js no se usa (0 referencias) y no se migra. Los assets vendorizados de React/Tailwind CDN se reemplazan por dependencias npm.

## Tasks

- T1 · S1,S2,S3,S4 · inline · scaffold Next.js 16 + TS estricto + Tailwind 3 + Prisma SQLite + repo git
- T2 · S5,S3 · inline · extraer dominio puro (`constants`, `logic`, `seed`) a `src/lib/feria` con tipos y tests de equivalencia contra el HTML legado
- T3 · S2,S5 · inline · schema Prisma + API `/api/state` (GET/PUT) y `/api/state/reset` (POST) con validación y tests
- T4 · S4,S5 · inline · portar componente `App` a TSX, conectar persistencia a la API, retirar vendor/localStorage
- T5 · S5,S6 · inline · verificación en navegador real, README y commits por unidad de trabajo

## Log

- L1: «teniendo el este proyecto, quiero refactorizarlo para moverlo a un proyecto de Next.js. Todo con el fin de comenzar un nuevo proyecto con backend incorporado»
- L2: Decisiones del usuario: backend SQLite + Prisma; TypeScript estricto; alcance "Base Next.js + app migrada".
- L3: Exploración: `index.html` 4316 líneas; App IIFE en 285–2686 (iconos 360–773 lucide-react inlined, dominio 774–1520, componente 1522–2686); React dev bundle tail inlined 3016–4307; DOM pre-renderizado en línea 283; `vendor/` (react, react-dom, tailwind CDN, three.min.js sin uso). Estado persistido: `{catalog, masters, decreto}` bajo `STORAGE_KEY = feria70_mzl_jerarquico_v3`.
- L4: Sin herramientas de memoria (Engram) en este runtime → no se crea mirror `odd/<feature>/tasks`; se registra solo el documento local.
