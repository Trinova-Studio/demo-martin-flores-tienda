# Martín Flores · Demo de tienda online

Propuesta de rediseño completa de [martinfloressl.es](https://www.martinfloressl.es), preparada por **Trinova Studio**.
Es una demo navegable (no un mockup): se puede buscar, filtrar, añadir al carrito y completar un pedido simulado.

> Todas las páginas llevan el aviso «Propuesta de rediseño · No es la web oficial · No se hacen compras reales» y `noindex`.

## Cómo abrirla

- **Lo más fácil:** doble clic en `index.html`. Funciona sin instalar nada (los productos van en `assets/js/productos.js`, no en un JSON, para que funcione también así).
- **Con servidor local** (recomendado para probar el carrito entre páginas en cualquier navegador):
  ```
  python -m http.server 5174
  ```
  y abrir http://localhost:5174. En Claude Code existe la configuración `demo-martin-flores-tienda` en `.claude/launch.json`.
- Necesita internet para las **fotos** (se cargan de la web actual de la tienda) y el **mapa** de Google. Sin conexión aparece una imagen de reserva.

## Páginas

| Archivo | Qué tiene |
|---|---|
| `index.html` | Hero «Tu tienda de fiestas en Triana», badges de confianza, categorías destacadas (Disfraces, Golosinas, Piñatas, Artículos de fiesta), favoritos de temporada, banner de Reyes y cabalgatas, testimonios, «Visítanos en Triana» con mapa, horario y estado «abierto ahora». |
| `categoria.html` | Listado con secciones (chips), buscador, precio máximo, solo disponibles, solo ofertas, orden y «ver más». La URL guarda la sección y la búsqueda (`?c=disfraces&q=rey`). |
| `producto.html?id=…` | Foto grande, precio, stock, tallas (disfraces), cantidad, añadir al carrito, «Consultar por WhatsApp» con el nombre del artículo, ventajas, descripción, valoraciones y relacionados. |
| `carrito.html` | Checkout en 3 pasos: carrito → datos → confirmación. Recogida en tienda o envío, barra de envío gratis, validación de formularios y pedido alternativo por WhatsApp. |
| `cuenta.html` | Mi cuenta: datos, pedidos con seguimiento, favoritos, direcciones, cambiar contraseña y borrar la cuenta. |
| `panel.html` | Panel privado de la tienda: pedidos (filtros, búsqueda, contacto, cambio de estado) y clientes. |
| `privacidad.html` | Política de privacidad (borrador para revisar). |
| `contacto.html` | Formulario validado con motivo, botón de WhatsApp que lleva el mismo mensaje, horario, mapa y datos de la tienda. |

## Funcionalidades

- **Cuentas de cliente con Supabase** (`assets/js/cuentas.js`): icono de persona arriba a la derecha → ventana para entrar o crear cuenta (correo + contraseña con confirmación por correo, o Google); con sesión, desplegable con Mis datos / pedidos / favoritos / direcciones, Panel de la tienda (solo la tienda) y Cerrar sesión. Se guardan carrito, favoritos (corazón en tarjetas y fichas), datos, direcciones y pedidos. Se puede comprar sin cuenta (teléfono y correo obligatorios) y al final se ofrece crearla: los pedidos hechos sin cuenta se unen a ella al entrar con el mismo correo. Seguridad en la base de datos (RLS, `supabase/esquema.sql`). **Cómo conectarlo: `supabase/LEEME.md`.** Sin configurar, la web funciona como antes.
- **Carrito persistente** en `localStorage` (clave `mf-carrito`), con contador en la cabecera sincronizado entre pestañas.
- **Vista rápida** en modal (`<dialog>`), que pide la talla antes de añadir un disfraz.
- **Animaciones con el scroll**: ver «Identidad visual». No se esconde nada esperando a que entre en pantalla.
- **Mobile-first**, probado a 360, 768 y 1440 px. Menú hamburguesa con foco atrapado y cierre con Esc; filtros en panel inferior en móvil.
- **Accesibilidad**: enlace «Saltar al contenido», etiquetas y mensajes de error asociados (`aria-describedby`, `aria-invalid`), contraste AA, navegación completa con teclado, estados anunciados (`aria-live`).
- **SEO**: título y descripción únicos por página (en ficha y categoría se generan según el producto), HTML semántico, datos estructurados `Store` (LocalBusiness) en inicio y contacto y `Product` en cada ficha.
- **Rendimiento**: sin librerías; Archivo desde Google Fonts; imágenes con `loading="lazy"` y tamaños fijos.

## Datos

- **Productos**: 138 artículos reales del catálogo de la tienda (nombre, precio, stock, foto), 24 por sección. Se generan con:
  ```
  python scripts/generar_productos.py ../martin-flores-github/data/catalogo.json
  ```
  (el catálogo lo descarga `martin-flores-github/scripts/catalogo.py` de la Store API de WooCommerce).
- **Tallas**: simuladas (infantiles o de adulto según la subcategoría). En la web real saldrían de las variaciones de WooCommerce.
- **Testimonios**: marcados como «Reseña de ejemplo». Hay que sustituirlos por reseñas reales (p. ej. de Google) antes de publicar.
- **Valoraciones de producto**: empiezan vacías y se guardan solo en el navegador de quien las escribe.
- **Envío**: 5,95 € y gratis desde 50 € son **valores de ejemplo** (`ENVIO` en `assets/js/app.js`); los fija la tienda.
- Datos de la tienda (teléfono, horario, dirección): objeto `TIENDA` en `assets/js/app.js`.

## Estructura

```
index.html, categoria.html, producto.html, carrito.html, contacto.html, cuenta.html, panel.html, privacidad.html
assets/css/estilos.css     estilos (variables, componentes, animaciones; índice al principio)
assets/css/fuente.css      (sin uso desde el 2.º rediseño; se puede borrar)
assets/js/app.js           común: cabecera, pie, carrito, vista rápida, avisos, animaciones
assets/js/productos.js     datos generados (no editar a mano)
assets/js/config.js         URL y clave publicable de Supabase (vacío = sin cuentas)
assets/js/cuentas.js        cuentas: botón, ventana de acceso, sesión, carrito, favoritos, pedidos
assets/js/cuenta.js · panel.js   páginas Mi cuenta y Panel de la tienda
assets/js/inicio.js · categoria.js · producto.js · carrito.js · contacto.js · pinata.js · pinata3d.js
supabase/esquema.sql        tablas y reglas de seguridad (pegar en el SQL Editor)
supabase/LEEME.md           pasos para conectar Supabase y Google
assets/img/                favicon e imagen de reserva (azulejo.svg y banderines.svg, sin uso)
scripts/generar_productos.py
```

## Identidad visual (2.º rediseño, 2026-12-21)

El escaparate de una tienda de barrio, no una landing de startup. Revisado con la lista de señales de «web hecha con IA».

- **Sin** fondo crema, serif con palabra en cursiva, antetítulos, flechas en botones, «·» entre palabras, píldoras, destellos, puntos verdes, degradados, tarjetas con icono ni cifras infladas.
- **Escaparate**: titular en mayúsculas estrechas, buscador grande y búsquedas habituales. Al lado, un mosaico de fotos reales del catálogo.
- **Franja amarilla** con las tres ventajas en texto llano.
- **Directorio de secciones** como el rótulo de una galería comercial: nombre grande, nº real de artículos de la web actual y foto al pasar el ratón.
- **Banda roja de Reyes** con tira de productos que se desliza.
- **Reseñas reales de Google Maps** (consultadas el 2026-12-21): la nota (4,9 con 643 opiniones) y tres fragmentos literales. Cada fila va encabezada por lo que compró o destacó esa persona y enlaza a la reseña en el perfil de su autor; hay otro enlace a todas las opiniones. Google no da enlaces fijos para cada reseña, por eso se enlaza al perfil. Antes de publicar, actualizar la nota y el número.
- **Logo original** de la tienda (`assets/img/logo-martin-flores.png`, PNG sin fondo, también sin blanco en los huecos de las letras), sin redibujar. Para la web real conviene pedir una versión más grande o en vectorial.
- **Precios como pegatina amarilla**; las ofertas, en rojo.

| Color | Uso |
|---|---|
| Blanco `#FFFFFF` / Gris `#F3F3F1` | Fondos (el gris, en fotos y bandas alternas) |
| Tinta `#151515` | Texto, filetes y botón secundario |
| Rojo `#C8102E` | Rojo del rótulo de la tienda: logo, botón principal, Reyes |
| Amarillo `#FFD43B` | Pegatinas de precio, contador y franja |
| Verde `#1C7A45` | WhatsApp y confirmaciones |

**Tipografía**: una sola familia, Archivo (Google Fonts, licencia OFL), con su eje de anchura. Estrecha y en mayúsculas para los rótulos y normal para leer. Se puede alojar en `assets/` al publicar.

**Animación con el scroll** (solo CSS, `animation-timeline`): las columnas del mosaico se mueven a distinta velocidad, los nombres del directorio entran deslizándose, y la tira de Reyes avanza en horizontal. En Safari y Firefox todo se ve quieto y completo. Con «reducir movimiento» activado, no se anima nada.

**Bienvenida con piñata en 3D** (solo en la portada, `assets/js/pinata.js` + `assets/js/pinata3d.js` con Three.js 0.170 desde jsDelivr): piñata 3D con sombreado por escalones y contorno de tinta (mismo diseño que la 2D: bandas de papel rizado, medallón festoneado con el logo, lazo y flecos), que cuelga girando despacio. **3 golpes**: péndulo, giro, aplastamiento, trocitos y grieta en 3D; al romperse se parte en trozos curvos, caen chuches, confeti y el medallón. Si no hay WebGL o no carga Three.js, sale la versión 2D (SVG) descrita a continuación, también con 3 golpes. Versión 2D: Fondo gris claro con banderines y confeti suave. Se rompe con 6 golpes: cada uno la balancea como un péndulo, muestra un «¡PAM!» con trocitos de papel y hace crecer una grieta que nace donde se golpea (radios que se ramifican y anillos, por debajo del logo). Al final explota en confeti (canvas). Sale una vez por sesión (`sessionStorage`), con botón «Saltar» y Escape; `role="dialog"`, `aria-modal`, el resto de la página `inert` y el foco vuelve a `<main>` al cerrar.

**Reseñas en carrusel infinito** (`inicio.js` + CSS): la lista real con 5 estrellas amarillas por reseña; el JS añade copias ocultas (`aria-hidden` + `inert`) y la pista se mueve `translateX(-50%)` en bucle. Se para al pasar el ratón, con el foco dentro y con el botón «Pausar». Con «reducir movimiento», sin bucle: scroll lateral con las 3 reseñas.

## Para pasarla a web real

1. Llevar el diseño a un tema de su WordPress/WooCommerce (o leer los productos en directo de la Store API).
2. Pasarela de pago real (tarjeta/Bizum) en el paso 2.
3. Reseñas reales, fotos de mejor calidad, textos legales y quitar `noindex` y el aviso de demo.
