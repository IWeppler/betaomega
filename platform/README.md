# platform

Lo que usan todos los módulos, sin conocer ninguno. Dónde va cada cosa: [CONVENTIONS.md §3](../docs/CONVENTIONS.md).

Por ahora casi todo es una **fachada**: reexporta el código legado sin moverlo, y esa es una excepción aceptada a la regla "`platform/` no importa `app/`" ([ARCHITECTURE.md §4.2](../docs/ARCHITECTURE.md)). Cuando un archivo legado se reescribe a fondo, se mueve detrás de su fachada y se borra el original; no antes.

| Importar desde | Entorno | Qué trae |
|---|---|---|
| `@/platform/db` | Servidor | `siteTable`, `siteDocument`, `rpc` y sus errores, y `panelTable` solo para las tablas `panel_*` y `account*`, que no son de un sitio. El cliente `supabase` crudo queda afuera a propósito. |
| `@/platform/sites` | Cliente y servidor | `siteKinds`, `siteKindLabels` (cómo llama el panel a cada tipo) y los tipos de sitio, con las opciones de productos, de estrategias y de diccionario. |
| `@/platform/sites/server` | Servidor | `listPanelSites` y `setSiteActive` (todos los sitios y prender o apagar uno: solo detrás de una sesión, para «Aplicaciones»), `getSite`, `listSites` (solo sitios activos: lo público) y `getPanelSite` (también los inactivos: solo detrás de una sesión). Caché pública: `publicRevalidate`, `publicTags` y `refreshPublic`, que llama toda ruta que guarde algo visible en un sitio público con ISR. |
| `@/platform/auth` | Cliente y servidor | `canOpen`, `visibleSections`. |
| `@/platform/auth/server` | Servidor | `isAdmin`, `sameOrigin`, `equal`. |
| `@/platform/panel` | Pantallas del panel | `SaveForm`, `PageHeader`, `PanelContext`, `useSite`, `usePanel`, herramientas de lista, el panel lateral de edición (`SideSheet`, `EditorFrame`), el campo para subir fotos (`ImageField`) y los tipos del registro del panel. |
| `@/platform/money` | Cliente y servidor | Centavos, `percentOf` (el redondeo único), `formatCents` y la lectura de precios escritos por una persona (`centsFromPesos`, `pesosFromCents`). No es fachada: es código propio y puro. Desde `domain/` se importa por ruta relativa con extensión `.ts`. |
| `@/platform/catalog` | Cliente y servidor | Tipos, validación, datos iniciales y reglas de visualización del catálogo existente. La adaptación valida documentos por esta entrada. `@/platform/catalog/store` expone los adaptadores de tienda/carrito para el servidor y las pruebas; `@/platform/catalog/server` expone `readCatalog` con `server-only`. Los componentes cliente usan solo la entrada principal. |

| `@/platform/products` | Cliente y servidor | Tipos y reglas puras de los sitios de productos (`lib/products.ts`): buscador, orden por publicación, la etiqueta «Nuevo» y la miniatura del video. Las lecturas siguen en `lib/product-store.ts`: el módulo recibe las fichas por props. |

| `platform/accounts` | Cliente y servidor | Cuentas de visitantes, una para todos los sitios (ROADMAP, C1–C4). `index.ts` puro: destinos válidos de `volver`, cookies, Google. `signInRoute` decide adónde va cada rol. `roleOf` lee el rol de la cuenta. `@/platform/accounts/server` (servidor): `currentAccount`, `isAdminAccount` (rol `admin` en la base), ingreso con Google, `openPanel`, salir y `endAccountSession`. Registro y contraseñas en `credentials.ts` y `password.ts`; traspaso y sesión de cada sitio en `site-session.ts` (`siteAccountOf` para las rutas de un sitio). Pantallas: `/ingresar` en `ui/sign-in.tsx` y `ui/ways-in.tsx`; en los sitios, `useSiteAccount` y `confirmAdultOnAccount` (`ui/site-account.ts`). |

| `platform/notifications` | Cliente y servidor | Avisos del panel ([tareas-notificaciones.md](../docs/tareas-notificaciones.md)): eventos, textos y enlaces, filtro por sitio y códigos para vincular Telegram. Código propio y puro, como `money`. `@/platform/notifications/server` (servidor): `notify()` para avisar después de responder y `sendNotice()` para mandar ya. |

| `@/platform/storage/server` | Servidor | Archivos privados de un sitio en Supabase Storage (hoy el bucket `audio` de Expresión): `signedUploadUrl` (el navegador sube directo, sin pasar por una función de Vercel), `storedFile` y `removeFiles`. Toda ruta tiene que empezar con la carpeta del sitio. |

Se agrega a una fachada lo que un módulo necesite cuando lo necesite.

**Cuidado con `@/platform/panel`.** `PageHeader` vive en `shell.tsx`, que importa `kinds.tsx`, que importa el `panel.tsx` de cada módulo. Eso cierra un ciclo, así que `panel.tsx` no puede usar nada de esta fachada mientras se carga, solo dentro de sus funciones. Los tipos no cuentan, porque desaparecen al compilar. Lo mismo vale para lo que `panel.tsx` importe, como el proveedor del módulo. Con el sauna registrado se comprobó que el ciclo no molesta mientras se cumpla esta regla.
