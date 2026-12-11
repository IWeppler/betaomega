# Crear un sitio nuevo

Lista de pasos para sumar un sitio o una app a la plataforma sin leer todo el código. Se arma con lo que se hizo en Katawmgil (K1, tipo `estrategias`) e Iqusion (I1, tipo `diccionario`). Ante la duda, **copiar lo que hace Iqusion**: es el ejemplo más reciente y completo. Para ver todo lo que tocó: `git show --stat b1058c4`.

Antes de esto leer `AGENTS.md`, [ARCHITECTURE.md](ARCHITECTURE.md) §1–4 y [PATTERNS.md](PATTERNS.md) §1–6. Si hay pantallas, también [DESIGN-SYSTEM.md](DESIGN-SYSTEM.md).

## 0. ¿Tipo nuevo o sitio de un tipo que ya existe?

| Si el sitio nuevo… | Entonces |
|---|---|
| es como uno que ya existe (otra tienda como Purificación, otro recetario como Comidas del cielo) | **No hay código.** Una fila en `sites` y sus dominios en `site_domains` (paso 2 y paso 8). Las diferencias van en `sites.options`. |
| es una herramienta que funciona en el navegador y se entrega con el código (como Matematrionica) | Agregarla a `configuredSites` en `lib/sites.ts`. Aparece en Aplicaciones desde el despliegue. El panel guarda su fila al cambiar por primera vez «Publicada» o «En la página de apps». |
| tiene fichas, pantallas o datos propios | **Tipo nuevo**: todos los pasos. El tipo se nombra en español (`estrategias`, `diccionario`) y su módulo en inglés (`modules/strategies`, `modules/dictionary`). |

## 1. Registro del tipo (`lib/sites.ts` y `lib/site-registry.ts`)

- `lib/sites.ts`: sumar el tipo a `siteKinds` y a `siteKindLabels` (nombre en el panel). Si necesita opciones propias, declarar `<Tipo>SiteOptions` (copiar `DictionarySiteOptions`) y su campo opcional en `Site`. `seedSites` está reservado para el respaldo histórico.
- `lib/site-registry.ts`, `siteFromRow`: `...(row.kind === "<tipo>" ? { <campo>: row.options as <Tipo>SiteOptions } : {})`.
- `platform/sites/index.ts`: reexportar el tipo de opciones.
- `platform/sites/public-cache.ts`: una etiqueta en `publicTags` si las páginas públicas se refrescan al guardar desde el panel.
- `tests/sites.test.mjs`: una prueba de que el sitio lleva sus opciones y no las de otros tipos (copiar la de Iqusion).

## 2. Base (`supabase/schema.sql`)

Para las apps de `configuredSites`, el alta y los dominios salen del código. El panel usa las tablas existentes al guardar los interruptores. Reservar los cambios de esquema de estas apps para tablas, columnas, funciones u otra infraestructura nueva.

Al final, idempotente ([PATTERNS.md §9](PATTERNS.md)), con un comentario de cabecera y uno de cierre:
- `insert into public.sites (...) values ('<id>', '<tipo>', '<Nombre>', 'https://<id>.vercel.app', null, null, '{"accent":"#…"}', false, <posición>) on conflict (id) do nothing;`. El sitio **nace inactivo** (`false`).
- `insert into public.site_domains` con `<id>.vercel.app` y `<id>.localhost`.
- Las tablas propias llevan `site_id` con clave foránea a `sites` y se leen con `siteTable` ([PATTERNS.md §2](PATTERNS.md)). Si es un documento único y chico, alcanza con `app_data` y `revision` ([PATTERNS.md §4](PATTERNS.md)), como Katawmgil.
- Archivos grandes (audio, video): bucket **privado** propio y subida directa desde el navegador con URL firmada (`platform/storage/server.ts`), porque una función de Vercel no acepta más de 4,5 MB. Ejemplo: el bucket `audio` de Hāzsheiel.
- `modules/<m>/schema.test.ts`: lee esa parte del SQL y comprueba lo importante. Las pruebas no corren SQL, porque no hay base de pruebas.

## 3. Módulo (`modules/<m>/`)

Copiar [docs/plantilla-modulo/](plantilla-modulo/README.md): `domain` (puro y con pruebas), `data` (lectura y escritura con `siteTable`), `api` (handlers del [patrón 8](PATTERNS.md)), `ui`, `panel.tsx` (secciones y proveedor), `index.ts` (lo público) y `server.ts` (lo de servidor, con `server-only`). `eslint` controla las dependencias sin configurar nada.

## 4. Panel (`app/panel/[site]/`)

- `kinds.tsx`: `<tipo>: { sections: [summary, ...<m>Panel.sections], provider: <m>Panel.provider }`.
- `page.tsx`: `if (site.kind === "<tipo>") return <<M>Summary />;` (el resumen del inicio).
- Una página por sección, `app/panel/[site]/<sección>/page.tsx`, de 5 líneas que importan la pantalla del módulo. Las rutas son compartidas entre tipos: si la sección ya existe para otro tipo, el nombre tiene que ser otro.
- API: `app/api/sites/[site]/<recurso>/route.ts`, que solo reexporta el handler del módulo.

## 5. Sitio público (`app/<tipo>/[site]/`)

`proxy.ts` reescribe cada host a `/<tipo>/<id>`, así que la carpeta lleva el nombre del tipo y **no hay que tocar el proxy**. Copiar `app/diccionario/[site]/`:
- `public-data.ts`: lee el sitio con `unstable_cache` y la etiqueta `publicTags.sites`, y devuelve `undefined` si es de otro tipo. También el ícono y los datos públicos.
- `layout.tsx`: metadatos, fuentes con `next/font`, `data-theme="<tipo>"` y el acento de `options` como `--color-accent`.
- `page.tsx`, `not-found.tsx`, `robots.txt/route.ts`, `icon/route.tsx`, `manifest.webmanifest/route.ts` y, cuando haya páginas para indexar, `sitemap.xml/route.ts`.

## 6. Tema y archivos

- `app/globals.css`: un bloque `[data-theme="<tipo>"]` con los tokens ([PATTERNS.md §18](PATTERNS.md)); es lo único que se agrega a ese archivo. Anotarlo en [DESIGN-SYSTEM.md](DESIGN-SYSTEM.md).
- Logo en `public/<id>-logo.*`, y los íconos con `scripts/generate-icons.mjs` más su entrada en `shared/lib/static-icons.ts`.
- Para elegir el logo del selector del panel y de las tarjetas que no tienen afiche propio, agregar la ruta pública en `appPanelIcons` de `lib/sites.ts`. La ruta del código tiene prioridad sobre `panel_icon` de la base.
- `app/central/posters.ts`: el afiche del sitio en la página de apps.

## 7. Cuentas (ya existen, no se crea nada)

Ingreso, registro, Google, sesión y perfil son comunes a todos los sitios (`platform/accounts`, fases C1–C4 del [ROADMAP](ROADMAP.md)).
- En el cliente: `useSiteAccount()` de `@/platform/accounts/ui/site-account` devuelve `account`, `signIn` (enlace a `/ingresar`, que vuelve a la página de origen con `volver`) y `profile`. Ejemplo: `modules/strategies/ui/age-gate.tsx` y `profile-link.tsx`.
- Para el registro directo: `SIGN_UP_PATH` (`/ingresar?modo=registro`).
- En el servidor: la sesión del sitio está en `platform/accounts/site-session.ts`. Los datos de la persona en el sitio llevan `account_id` y `site_id`. Ejemplo: los votos de Katawmgil (`modules/strategies/data/votes.ts`).
- Si el sitio guarda algo de la cuenta, sumarlo en `app/central/account-sites.ts` para que aparezca en `/perfil` y `/perfil/<sitio>`.

## 8. Documentación, pruebas y lo que hace el dueño

- [ARCHITECTURE.md](ARCHITECTURE.md) §1: una fila en la tabla de sitios. [ROADMAP.md](ROADMAP.md): fase con código propio (como `K1` o `I1`), su plan, la fila en "Estado" y la entrada en "Registro". Si el sitio tiene reglas propias largas, un `docs/<sitio>.md`.
- Verificar: `tsc`, `eslint`, `npm test`, `npm run build`. Con `next dev`, abrir `http://<id>.localhost:3000` (hace falta la fila en la base o una base simulada).
- Lo que hace el dueño (dejarlo escrito en el registro): agregar `<id>.vercel.app` al proyecto de Vercel, cargar el contenido y prenderlo en **Aplicaciones**. Aplicar `schema.sql` solo si la fase tiene cambios de base pendientes.
