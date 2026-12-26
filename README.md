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
| `index.html` | Bienvenida con piñata 3D, portada con buscador, seis secciones, selección de productos, Reyes y cabalgatas, nosotros y reseñas de Google, «Visítanos en Triana» con foto aérea y rutas a pie, horario y contacto. |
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
assets/js/inicio.js · categoria.js · producto.js · carrito.js · contacto.js · pinata.js · pinata3d.js · grietas3d.js
supabase/esquema.sql        tablas y reglas de seguridad (pegar en el SQL Editor)
supabase/LEEME.md           pasos para conectar Supabase y Google
assets/js/confeti3d.js · mapa.js   confeti de la piñata y mapa de Triana
assets/modelos/            pinata.glb y su papel (papel.webp, papel-relieve.webp). medallon.webp solo se usa para calcar el logo
assets/img/                portada, iconos 3D, favicon e imagen de reserva (azulejo.svg y banderines.svg, sin uso)
scripts/generar_productos.py · papel_textura.py · logo_contornos.py · pinata_blender.py · iconos_blender.py · portada_blender.py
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
| Rojo `#C8102E` | Único color de marca (el del rótulo): botón principal, ofertas, contador, ruta en el mapa |
| Verde, ámbar | Solo confirmaciones y estrellas de valoración |

**Microinteracciones**: «Añadir al carrito» se encoge hasta un círculo con el check y vuelve; el contador salta; el menú móvil se abre en círculo desde el botón; la ruta se traza al llegar al mapa. Con «reducir movimiento», no se anima nada.

**Mapa** (`assets/js/mapa.js`): foto aérea real del PNOA (Instituto Geográfico Nacional, CC BY 4.0 scne.es) guardada en `assets/img/mapa-triana*.webp`, sin cookies ni servicios de terceros. Encima, calles y tres rutas a pie reales (puente de Triana, metro Plaza de Cuba y parking del Mercado) con datos de OpenStreetMap. Se elige desde dónde se viene, se arrastra y se amplía. **Hay que mantener los dos créditos.**

## Bienvenida con piñata 3D (solo en la portada, una vez por sesión)

- `scripts/pinata_blender.py` modela el burro en Blender: 22 trozos, huesos (cabeza, orejas, cola, escarapela y uno por trozo) y los puntos de cada grieta. Sale `assets/modelos/pinata.glb`, comprimido con cuantización.
- **Materiales reales:** el burro lleva flecos de papel de seda (cortes, arrugas y relieve en `papel*.webp`, que genera `scripts/papel_textura.py`), oro en crin y pezuñas y ojos de cristal. El logo es una escarapela en relieve: las letras se calcan del original con `scripts/logo_contornos.py` y se levantan en el modelo. En modo `FOTO`, `pinata_blender.py` modela cada tira de papel una a una; con ese burro se hacen los iconos y la portada. La luz de estudio es la misma en todas las imágenes (función `estudio` de `iconos_blender.py`): desde el 2026-12-24, las tres luces y los ajustes de la plantilla 3D de Trinova. El revelado es Khronos PBR Neutral y no el AgX de la plantilla, que apagaba el rojo y el azul de la marca.
- **Golpe:** el palo coge impulso, la imagen se congela un instante al dar (`PAUSA`), el cuerpo se abolla, todo tiembla, los flecos se levantan en onda, la piñata da un bote y tira de la cuerda al caer, y saltan polvo, flecos, esquirlas de cartón y caramelos; cada golpe es más fuerte. Con movimiento reducido no hay nada de esto.
- `assets/js/pinata.js`: capa, diálogo accesible (foco atrapado, Escape, «Saltar»), **3 golpes** (`GOLPES`), sonido opcional y cierre.
- `assets/js/pinata3d.js` (Three.js 0.170 desde jsDelivr): carga el GLB, muelles amortiguados con paso fijo, cuerda, grietas y rotura. **Las grietas nacen donde se hace clic** y son huecos de verdad: ver `grietas3d.js`. Los trozos cercanos se separan. Por las grietas se ve el **relleno** (confeti y caramelos), que va cayendo hasta que se rompe. El **palo** solo aparece al golpear: entra girando, da en el punto del clic (0,2 s) y se va. Está modelado en Blender como los demás (`iconos_blender.py`, paso `palo`): madera torneada con muescas y pulida en la mano, crepé en espiral pelado donde pega, cordón dorado, jirones y flecos tira a tira. De ahí se hornean `palo.webp` (color con la sombra de los recovecos), `palo-relieve.webp` y `palo-brillo.webp`. **Físicas** (`fisicaPalo` en `pinata3d.js`, a 480 pasos por segundo): choca y rebota contra la piñata, en el último golpe pasa de largo, vibra en dos modos, gira sobre sí, la mano recula y los flecos cuelgan por su peso y se retrasan con el aire; la foto `assets/img/palo.webp` es para la versión sin 3D.
- `assets/js/grietas3d.js`: un único trazado por golpe da el recorte del papel (una textura que lee el sombreador) y la malla del hueco, apoyada en el relieve real del burro. El borde va por capas, como el papel maché: seda rasgada del color de su franja, periódico, cartón y canto ondulado (`carton.webp`, de `scripts/roto_textura.py`), con jirones y pétalos que se levantan. Entre dos trozos no se cose, para que al separarse se parta por la junta. Se calcula en JavaScript, no en la gráfica, para que salga igual en todos los móviles. La abolladura se aplica también al material de sombra: sin eso, la zona golpeada sale a rayas.
- `assets/js/confeti3d.js`: rectángulos rizados, redondos, retales, serpentinas, flecos, esquirlas de cartón, caramelos y piruletas; un `InstancedMesh` por tipo. El aire frena mucho a un papel de plano y casi nada de canto: por eso planea y da vueltas. Al llegar abajo, el papel se posa y los caramelos botan y ruedan.
- **Luz y sombra:** el sol manda y el entorno solo rellena. La piñata, el palo y los papeles dan sombra en la pared de detrás; se calcula en una imagen de 320 px (`mancha`), porque a pantalla completa bajaba de 60 a 45 imágenes por segundo. La penumbra entre patas y flecos se calcula con rayos en Blender (`scripts/sombra_glb.py`) y viaja en el color del GLB. El relleno que se ve por las roturas (`relleno.webp`) también es un render (`scripts/relleno_blender.py`).
- Sin WebGL, sin internet o abriendo `index.html` con doble clic, sale una imagen de la misma piñata con las mismas grietas ya renderizadas (`grieta-1.webp` y `grieta-2.webp`), palo, confeti que cae y la misma mecánica. **Para verla en 3D hace falta servidor local o la web publicada.**

**Texturas y postprocesado (2026-12-25):** cada material lleva varias capas (dobleces y fibras en el papel, martillado y pátina en el oro, pelo en el terciopelo, vetas en las piedras, irisado en perlas y celofán, poros y pulpa en la calabaza). El render se guarda con toda su luz (EXR) y `scripts/revelado.py` le da resplandor, contraste local, nitidez, curva y tono partido, y separa la sombra de los objetos. En el burro que se mueve, el mismo acabado va dentro del sombreador (`THREE.ShaderChunk.opaque_fragment` en `pinata3d.js`): sin dibujar la pantalla dos veces, para no perder fluidez en el móvil.

Regenerar los modelos e imágenes: con Blender abierto y por MCP, `scripts/todo_blender.py` (la orden está al principio); después, `scripts/monta_imagenes.py`. El GLB de la web sale de `scripts/pinata_blender.py`. Después de exportar el GLB, pasarle siempre `scripts/aligerar_glb.py` (un 23 % menos de descarga, misma forma) y luego, en Blender, `scripts/sombra_glb.py`.

**Si cambia el trazado de las grietas o la luz del 3D**, hay que repetir las capturas de carga (`pinata.webp`, `pinata-sombra.webp` y `grieta-*.webp`): con el servidor local encendido, `node scripts/captura.js <puerto> <carpeta>` y después `scripts/monta_imagenes.py`.

**Carga:** la imagen del burro se ve desde el principio y el 3D la releva al estar listo. `index.html` pide todos los archivos del 3D a la vez; los sombreadores se preparan de 3 en 3 (`A_LA_VEZ`) y todo se dibuja una vez antes de enseñarlo, para que el primer golpe no se congele. Un golpe dado antes de tiempo se da al momento sobre la imagen, y el 3D entra después con esa grieta ya hecha. Los datos del GLB se pasan a decimales al cargar (`aDecimales`): sin eso, Windows se para casi un segundo. El sonido final (cañón de confeti) se calcula en `pinata.js`, sin archivos.

**Reseñas en carrusel infinito** (`inicio.js` + CSS): la lista real con 5 estrellas amarillas por reseña; el JS añade copias (`aria-hidden` y sin foco, pero con los enlaces activos: con `inert` no respondían al clic) y la pista se mueve `translateX(-50%)` en bucle. Se para al pasar el ratón, con el foco dentro y con el botón «Pausar». Con «reducir movimiento», sin bucle: scroll lateral con las 3 reseñas.

**En móvil, pantallas táctiles o con movimiento reducido** (`.carrusel--pasa`): se desliza con el dedo y pasa sola cada 4,5 s, sin depender de animaciones CSS. Con movimiento reducido cambia con un fundido.

**Fondo quieto:** con el menú, los filtros, una ventana o la bienvenida abiertos, la página de detrás no se mueve (CSS `html:has(…)` + `MF.fondoQuieto(capa)` de `app.js`). Una capa nueva hay que añadirla en los dos sitios.

## Para pasarla a web real

1. Llevar el diseño a un tema de su WordPress/WooCommerce (o leer los productos en directo de la Store API).
2. Pasarela de pago real (tarjeta/Bizum) en el paso 2.
3. Reseñas reales, fotos de mejor calidad, textos legales y quitar `noindex` y el aviso de demo.

## Derechos
© 2026 Trinova Studio. Todos los derechos reservados. Prohibido copiar o reutilizar el diseño, el código o las imágenes sin permiso. Ver `LICENSE`.
