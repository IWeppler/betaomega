# Fases cerradas

Sacadas de [ROADMAP.md](../ROADMAP.md) el 2026-12-07 para que se lea más rápido. El detalle de cada una está en [registro-hasta-2026-12.md](registro-hasta-2026-12.md).

## Estado al cerrarse

| Fase | Qué | Modelo sugerido | Estado |
|---|---|---|---|
| H1–H2 | Ñekurel: precio por kg de hierbas y formulario de tónicos con ingredientes y pasos. [Detalle](tareas-panel-nekurel.md) | — | **Hecho** (2026-11-11). Verificado localmente con catálogo en memoria |
| H3 | Ñekurel: precio automático del tónico por proporciones y peso. [Detalle](tareas-panel-nekurel.md) | — | **Hecho** (2026-11-11). Cálculo y guardado verificados contra una base simulada local. Adaptación H4 aplicada e integración H5 implementada; completar los precios que falten |
| H4 | Ñekurel: adaptación del catálogo existente. [Informe](nekurel-adaptacion-datos.md) | — | **Aplicado y verificado en Supabase** (2026-11-11), revisión 21 → 22. Nueve presentaciones de 1 kg y ocho preparaciones conservadas como pasos. Faltan cargar 27 precios por kg y completar «Dexintoxicante» |
| H5 | Ñekurel: integración de precios en tienda, equipo y pedidos. [Informe](nekurel-integracion-precios.md) | — | **Desplegado y verificado** (2026-11-11). Ñekurel público activo; completar los precios que sigan pendientes |
| 1 | Base multisitio para Ñekurel | Opus 5.5 | Hecho |
| 2 | Panel central BetaOmega | Opus 5.5 y Sonnet 5.5 | Hecho (falta sacar la administración de `/equipo`, ver backlog) |
| 3 | Sitio de recetas (Comidas del cielo) | Opus 5.5 y Sonnet 5.5 | Hecho |
| 5 | Mejoras del panel de recetas (a–e) | Sonnet 5.5 | Hecho (foto por paso no hecha) |
| — | Sitios de productos (Purificación, Yakuchil) | Sonnet 5.5 | Hecho |
| 6a | Registro de sitios en base y capa de datos con `siteId` | Sonnet 5.5 | Hecho (`schema.sql` corrido) |
| 6b | Secciones y datos del panel por tipo de sitio | Sonnet 5.5 | Hecho |
| R0 | Documentación base y orden del repositorio | Haiku 5.5 | **Hecho** (2026-11-05) |
| R0b | Estructura objetivo y sistema de diseño documentados | Haiku 5.5 | **Hecho** (2026-11-05) |
| R2 | Cierre de la capa de datos y entorno de pruebas | Opus 5.5 | **Hecho** (2026-11-05), sin base de pruebas por decisión. Falta correr `schema.sql` |
| E1 | Estructura de módulos y reglas automáticas | Opus 5.5 | **Hecho** (2026-11-05) |
| E2 | Base de estilos: Tailwind y `globals.css` limpio | Sonnet 5.5 | **Hecho** (2026-11-05) |
| S1 | Sauna: definición y modelo de datos | Opus 5.5 | **Hecho** (2026-11-05). `schema.sql` corrido |
| S2 | Sauna: reservas y panel básico | Opus 5.5 (lógica) y Sonnet 5.5 (pantallas) | **Hecho** (2026-11-06). Falta volver a correr `schema.sql`; `sauna_reserve` no se ejecutó completa en ninguna base |
| S2c | Sauna: ajustes de uso del panel (guardar, agenda, horarios y precios). Encargo: [tareas-panel-sauna.md](archivo/tareas-panel-sauna.md) | Sonnet 5.5 | **Hecho** (2026-11-06). Escrituras verificadas con proxy, sin modificar producción; limitaciones en el registro |
| S6 | Sauna: sitio público completo | Sonnet 5.5 | **Hecho; activado a pedido el 2026-11-07** en https://fropexio.vercel.app. El usuario informó haber completado los datos. Pagos (S3) y revisión final (S7) siguen pendientes |

## Planes

### R2. Cierre de la capa de datos y entorno de pruebas

**Objetivo.** Que todo dato de un sitio pase por la misma capa con alcance.

**Hacer.**
1. ~~Entorno de pruebas: un segundo proyecto de Supabase o una base local.~~ **Descartado por decisión** (ver §5).
2. Validar las claves foráneas que quedaron `not valid`: confirmar que no hay filas huérfanas y correr `alter table <t> validate constraint <t>_site_fk` para `recipes`, `recipe_comments` y `site_metrics`.
3. Documentos de `app_data` por sitio (`site:<id>`, `products:<id>`): moverlos a una tabla `site_documents (site_id, name, data, revision)` con clave foránea y acceso por `siteTable`, o decidir y dejar escrito por qué se quedan.
4. `product-store` y `site-store` pasan por la capa con alcance.
5. El catálogo de Ñekurel (`catalog`, `usage`) ganan `siteId` (lo lee `sites.catalog_key`).
6. Unificar el gestor de paquetes: `package.json` declara pnpm, hay `pnpm-lock.yaml` **y** `package-lock.json`. Elegir uno, borrar el otro y confirmar qué usa Vercel.
7. Normalizar los finales de línea (hay mezcla CRLF/LF; Git avisa en cada archivo): agregar `.gitattributes`.

**Hecho cuando.** Ninguna consulta a una tabla de sitio se arma sin `siteTable`; hay un solo lockfile.

### E1. Estructura de módulos y reglas automáticas

**Objetivo.** Que el sauna nazca en la estructura objetivo ([ARCHITECTURE.md §4.1](ARCHITECTURE.md)) y que las reglas de dependencia las haga cumplir `eslint`, no la memoria. **No se mueve ni se edita código existente** (salvo configuración).

**Hacer.**
1. Crear `modules/`, `platform/` y `shared/` con un `README.md` corto en cada una que apunte a [CONVENTIONS.md §3](CONVENTIONS.md). Los alias ya resuelven (`@/*` apunta a la raíz).
2. `platform/` como **fachada** que reexporta lo legado, sin mover nada: `platform/db` (`lib/supabase.ts`, `lib/site-table.ts`), `platform/sites` (registro y tipos), `platform/auth` (`isAdmin`, `sameOrigin`, `lib/panel-access.ts`), `platform/panel` (shell, `SaveForm`, herramientas de lista). `platform/money` queda para S1.
3. Reglas de `eslint` por carpeta (flat config, `no-restricted-imports` o `import/no-restricted-paths`, que ya trae `eslint-config-next`; **verificar cuál sirve** y que falle de verdad):
   - `modules/*` no importa `app/`, ni otro módulo, ni rutas internas de otro módulo.
   - `modules/*/domain` no importa `react`, `next/*`, `platform/db` ni `data/` / `ui/`.
   - `platform/*` no importa `modules/`.
   - El código legado no importa `modules/`.
4. Instalar `server-only` y usarlo en cada `server.ts`; comprobar que un componente cliente que lo importe rompe el build.
5. `npm test` incluye `modules/**/*.test.ts` y `platform/**/*.test.ts` además de `tests/*.test.mjs` (verificar que el runner de Node con `--experimental-strip-types` carga `.test.ts`; si no, usar `.test.mjs`).
6. Plantilla de módulo: una carpeta de ejemplo documentada (no código vivo) para copiar al crear uno nuevo.

**Hecho cuando.** Un `import` prohibido escrito a propósito en un archivo de prueba hace fallar `eslint` (y se borra después); un test dentro de `modules/` corre con `npm test`; `git diff` solo toca configuración, `package.json` y carpetas nuevas.

### E2. Base de estilos: Tailwind y un `globals.css` limpio

**Objetivo.** Que el sauna y todo lo nuevo se construya solo con utilidades de Tailwind, sin heredar el CSS de Ñekurel. Detalle: [DESIGN-SYSTEM.md](DESIGN-SYSTEM.md).

**Hacer.**
1. **Separar sin cambiar el aspecto:** mover de `app/globals.css` todo lo que no son tokens ni reinicio a un archivo transitorio `app/legacy.css` (movimiento mecánico), importado por la herboristería y por el panel. `globals.css` queda con `@import "tailwindcss"`, tokens y reglas base.
2. **Capa de prioridad:** declarar `legacy.css` dentro de `@layer legacy`, ordenada **antes** de `utilities`, para que las utilidades ganen sin `!`. **Verificar** que Tailwind v4 acepta esa declaración de orden y que no cambia el aspecto. Quitar las utilidades con `!` del shell del panel.
3. **Tokens y temas:** pasar los valores a `@theme` con nombres semánticos y escribir los bloques `[data-theme="herboristeria|panel|recetas|productos"]` según la tabla de [DESIGN-SYSTEM.md §3](DESIGN-SYSTEM.md). Los layouts activan su tema; los CSS de recetas y productos siguen igual hasta E3.
4. Evaluar un plugin de `eslint` para Tailwind (Tailwind ignora sin error las clases mal escritas).
5. **Fotos antes/después** de cada área (herboristería, panel, recetas, productos) en ancho de celular y de escritorio.

**Hecho cuando.** Las cuatro áreas se ven igual que antes; `globals.css` tiene menos de 400 líneas; un layout nuevo que importe solo `globals.css` y use utilidades se ve correcto sin CSS de legado; ninguna utilidad `!` en código nuevo.

**Riesgo.** Cambiar la prioridad de las reglas puede alterar detalles finos (orden entre `button` y utilidades). Por eso la verificación visual es parte de la fase, no un extra.

### S1. Sauna: definición y modelo de datos

**Hacer.**
1. ~~Resolver con el cliente las preguntas de [SAUNA.md §9](SAUNA.md).~~ Hecho: las respuestas están registradas ahí.
2. Escribir el esquema (§5 de SAUNA.md, **incluidas las tablas de packs**) al final de `supabase/schema.sql`, idempotente, con `site_id` y claves foráneas, y las funciones SQL de ese mismo apartado. Las de packs (`sauna_buy_pack`, `sauna_confirm_pack_payment`) pueden quedar para S4b, pero `sauna_reserve` ya contempla el uso de una sesión.
3. `platform/money/` (centavos, porcentaje con redondeo único) y `modules/sauna/domain/` (precio, seña, descuento, `transition` de estados, pago tardío, usos de códigos, tramos de reintegro, reglas de pack) con sus tests al lado. Ver [PATTERNS.md](PATTERNS.md), patrones 14 y 17.
4. Dejar `sauna_reserve` con el bloqueo y las comprobaciones de los patrones 11 y 12. **Las reservas simultáneas no se prueban**, porque no hay base de pruebas (ver §5): queda como pendiente para S7.
5. Agregar `sauna` a `siteKinds`, a `panelKinds` (importando `modules/sauna/panel.tsx`, con las secciones registradas y su `permission`) y el sitio `fropexio` a la tabla `sites` (con `active = false` hasta S6). Todo el código del sauna va en `modules/sauna/` (E1).

**Hecho cuando.** Todo el cálculo de dinero tiene tests; el modelo de §5 de SAUNA.md quedó confirmado o corregido; el registro de la fase dice que las funciones SQL no se ejecutaron en ninguna base.

### S2. Sauna: reservas y panel básico

**Pantallas solo con utilidades de Tailwind** (E2), componentes en `modules/sauna/ui/`. Agenda con vistas de día, semana y mes; botón para no habilitar más turnos por hoy; horarios, precios, señas y cierres en el panel; flujo de reserva del sitio (sin cobro todavía: la reserva queda `held`/`confirmed` manual), con aceptación de términos y mayoría de edad; página `/reserva/<token>`; mensajes de WhatsApp (confirmación, recordatorio).

### S6. Sauna: sitio público completo

Diseño del sitio según [SAUNA.md §12](SAUNA.md) (portada con recomendaciones, indicaciones, contraindicaciones, qué traer, qué incluye el turno, precios, packs, cómo llegar y política visible), tema y tipografías, SEO (`sitemap`, `robots`, `og`), accesibilidad y probado en celular. Borrador de términos y consentimiento, con mínimo de 18 años. **El sitio no se activa hasta que el cliente o un profesional revise los textos legales y de salud.** Activar el sitio.
