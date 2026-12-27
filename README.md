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
bun run db:setup   # crea prisma/dev.db y siembra la base V13 (21 requisitos, 84 maestros, 78 hijos)
bun run dev        # http://localhost:3000
```

`DATABASE_URL` es opcional en desarrollo: si no se define, se usa `file:./dev.db`
(resuelto a `prisma/dev.db`). Los scripts `db:*` y `src/lib/db.ts` aplican el mismo
default; para apuntar a otra base exportá `DATABASE_URL`, por ejemplo:

```bash
DATABASE_URL="file:/ruta/absoluta/feria.db" bun run db:setup
```

## Scripts

| Script                | Qué hace                                              |
| --------------------- | ----------------------------------------------------- |
| `bun run dev`         | Servidor de desarrollo (Next + Bun)                   |
| `bun run build`       | Build de producción                                   |
| `bun run start`       | Sirve el build de producción                          |
| `bun test`            | Tests con el runner nativo de Bun                     |
| `bun lint`            | Linter nativo de Bun                                  |
| `bun fmt`             | Formateador nativo de Bun (`fmt:check` solo verifica) |
| `bun run typecheck`   | `tsc --noEmit`                                        |
| `bun run check`       | test + lint + fmt:check + typecheck                   |
| `bun run db:setup`    | `prisma db push` + seed                               |
| `bun run db:generate` | Regenera el cliente Prisma                            |

## Arquitectura

```
prisma/
  schema.prisma          # modelo FeriaState (documento JSON: catalog/masters/decreto)
  seed.ts                # siembra la base V13
src/
  app/
    layout.tsx           # layout raíz
    page.tsx             # server component: lee el estado de la DB y lo pasa al cliente
    error.tsx            # boundary de errores (convención App Router)
    globals.css          # Tailwind 4 (tema CSS-first con @theme inline) + estilos base
    api/state/route.ts        # GET  -> estado actual (se auto-inicializa si está vacío)
                              # PUT  -> valida (zod) y persiste el estado completo
    api/state/reset/route.ts  # POST -> restaura la base semilla V13
  components/feria/
    FeriaApp.tsx         # componente cliente con toda la UI y la lógica de interacción
  lib/
    db.ts                # singleton PrismaClient (DATABASE_URL o prisma/dev.db)
    feria/               # dominio puro extraído del HTML legado
      types.ts           # modelo tipado (CatalogReq, MasterExp, ChildExp, Decreto...)
      constants.ts       # fechas, tipos de expediente, perfiles, estados, decreto
      logic.ts           # resolveReqState, computeMetrics, makeReqs, cobertura de fechas...
      seed.ts            # catálogo y dataset semilla V13
      defaults.ts        # decreto por defecto + createInitialState()
    state/
      validation.ts      # esquemas zod del estado (ids únicos, parentId, estados válidos)
      repository.ts      # getState / saveState / resetState sobre Prisma
```

### Flujo de datos

1. `GET /` (server component) lee el estado desde SQLite vía Prisma y lo serializa como
   prop inicial de `FeriaApp` (SSR, sin parpadeo).
2. Cada interacción del usuario actualiza el estado en memoria del cliente; un efecto
   con debounce de 400 ms envía `PUT /api/state` con `{ catalog, masters, decreto }`.
3. `PUT /api/state` valida el payload completo con zod (estados dentro del ciclo
   permitido, ids de catálogo y maestros únicos, `parentId` de hijos coherente) y
   persiste en SQLite. Un payload inválido devuelve `400` con `{ error, issues }` y no
   toca la base.
4. Los respaldos JSON exportados desde la UI se re-importan por el mismo `PUT`, y
   "Restaurar V13" actualiza el estado local (que se persiste igual que cualquier
   cambio). `POST /api/state/reset` hace la restauración autoritativa en servidor.

## Tests y verificación

- `src/lib/feria/__tests__/domain.test.ts`: equivalencia del dominio con la SPA legada.
  Los valores esperados se obtuvieron ejecutando el bundle legado sobre `index.html`
  (oráculo): 21 requisitos (sha256 del catálogo), 84 maestros / 78 hijos
  (31 continuo, 7 marco+funciones, 5 itinerante, 41 único), KPIs agregados
  `{ aptos: 0, conBloqueantes: 145, alertasVigencia: 0, externos: 5 }` y hash sha256 del
  dataset con métricas calculadas; más pruebas de reglas (cobertura de fechas,
  herencia padre–hijo, override, jurisdicción externa, `makeReqs`, `emptyMeta`).
- `src/lib/state/__tests__/state-api.test.ts`: API sobre una SQLite temporal aislada
  (`prisma db push` a un archivo en `tmpdir`): auto-inicialización en `GET`, persistencia
  en `PUT`, y rechazo sin mutación de JSON malformado, payload inválido, ids duplicados,
  `parentId` inconsistente y estados fuera del ciclo; `reset` restaura la semilla.
- Verificación manual en navegador headless: SSR con KPIs 84/78/0/145/0/5, cambio del
  estado del decreto desde la UI persistido en SQLite y visible tras recargar (SSR), y
  restauración con `POST /api/state/reset`.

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
- `localhost` y datos son de ejemplo; no hay autenticación todavía (ver Riesgos).
