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
- Necesita internet para las **fotos** (se cargan de la web actual de la tienda) y las fuentes. Sin conexión aparece una imagen de reserva.

## Páginas

| Archivo | Qué tiene |
|---|---|
| `index.html` | Bienvenida con piñata 3D, portada con buscador, seis secciones, selección de productos, Reyes y cabalgatas, nosotros y reseñas de Google, «Visítanos en Triana» con mapa ilustrado, horario y contacto. |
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
- **Rendimiento**: Three.js solo en la bienvenida, resto sin librerías; Sansita y Figtree desde Google Fonts; imágenes con `loading="lazy"` y tamaños fijos.

## Datos

- **Productos**: 138 artículos reales del catálogo de la tienda (nombre, precio, stock, foto), 24 por sección. Se generan con:
  ```
  python scripts/generar_productos.py ../martin-flores-github/data/catalogo.json
  ```
  (el catálogo lo descarga `martin-flores-github/scripts/catalogo.py` de la Store API de WooCommerce).
- **Tallas**: simuladas (infantiles o de adulto según la subcategoría). En la web real saldrían de las variaciones de WooCommerce.
- **Reseñas**: fragmentos literales de Google Maps, con enlace al perfil de su autor. Consultadas el 2026-12-21.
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
assets/js/confeti3d.js · mapa.js   confeti de la piñata y mapa de Triana
assets/modelos/            pinata.glb (medallon.webp solo se usa al generar imágenes)
assets/img/                portada, iconos 3D, favicon e imagen de reserva (azulejo.svg y banderines.svg, sin uso)
scripts/generar_productos.py · pinata_blender.py · iconos_blender.py · portada_blender.py
```

## Identidad visual (5.º rediseño, 2026-12-22)

Sobria y con un solo gesto: la fiesta la ponen los objetos 3D y las fotos, no los adornos. Todo está en `assets/css/estilos.css`.

- **Bodegón 3D propio** en la portada (`assets/img/portada.webp`) y un icono 3D por sección, con los mismos objetos y la misma luz. El burro de la bienvenida es el personaje de la casa.
- **Retícula única**, fondo blanco o niebla, un solo radio (`--radio`), sin franjas ni tarjetas de colores, sin adornos geométricos.
- **Tipografía**: Sansita (titulares y precios) y Figtree (texto), de Google Fonts, licencia OFL.

| Color | Uso |
|---|---|
| Blanco `#FFFFFF` / Niebla `#F6F6F7` | Fondos |
| Tinta `#1C1E26` | Texto, pie, WhatsApp y botones secundarios |
| Rojo `#C8102E` | Único color de marca (el del rótulo): botón principal, ofertas, contador, calle Pureza en el mapa |
| Verde, ámbar | Solo confirmaciones y estrellas de valoración |

**Microinteracciones**: «Añadir al carrito» se encoge hasta un círculo con el check y vuelve; el contador salta; el menú móvil se abre en círculo desde el botón; la calle Pureza se dibuja al llegar al mapa. Con «reducir movimiento», no se anima nada.

**Mapa** (`assets/js/mapa.js`): SVG propio con el trazado de las calles de OpenStreetMap (hay que mantener la atribución). El pin abre la dirección y el horario.

## Bienvenida con piñata 3D (solo en la portada, una vez por sesión)

- `scripts/pinata_blender.py` modela el burro en Blender: 22 trozos, huesos (cabeza, orejas, cola y uno por trozo; el lazo y el medallón del modelo se ocultan en la bienvenida) y los puntos de cada grieta. Sale `assets/modelos/pinata.glb`, comprimido con cuantización.
- `assets/js/pinata.js`: capa, diálogo accesible (foco atrapado, Escape, «Saltar»), **3 golpes** (`GOLPES`), sonido opcional y cierre.
- `assets/js/pinata3d.js` (Three.js 0.170 desde jsDelivr): carga el GLB, muelles amortiguados con paso fijo, cuerda, grietas y rotura. **Las grietas nacen donde se hace clic**: el sombreador las dibuja sobre la pose de reposo, y los trozos cercanos se separan.
- `assets/js/confeti3d.js`: papelillos en un solo `InstancedMesh`; saltan del punto golpeado y de las grietas abiertas, hacia fuera.
- Sin WebGL, sin internet o abriendo `index.html` con doble clic, sale una imagen de la misma piñata con grietas dibujadas y la misma mecánica. **Para verla en 3D hace falta servidor local o la web publicada.**

Regenerar los modelos e imágenes: las órdenes están al principio de `scripts/pinata_blender.py`, `iconos_blender.py` y `portada_blender.py`.

**Reseñas en carrusel infinito** (`inicio.js` + CSS): la lista real con 5 estrellas amarillas por reseña; el JS añade copias ocultas (`aria-hidden` + `inert`) y la pista se mueve `translateX(-50%)` en bucle. Se para al pasar el ratón, con el foco dentro y con el botón «Pausar». Con «reducir movimiento», sin bucle: scroll lateral con las 3 reseñas.

## Para pasarla a web real

1. Llevar el diseño a un tema de su WordPress/WooCommerce (o leer los productos en directo de la Store API).
2. Pasarela de pago real (tarjeta/Bizum) en el paso 2.
3. Reseñas reales, fotos de mejor calidad, textos legales y quitar `noindex` y el aviso de demo.
