/*! Copyright (c) 2026 Trinova Studio. Todos los derechos reservados. Ver LICENSE. */
/* Ficha de producto: datos, tallas, cantidad, carrito, WhatsApp, valoraciones y relacionados.
   Se abre con producto.html?id=<id>. Sin id (o id desconocido) muestra el primer producto. */
document.addEventListener('DOMContentLoaded', () => {
  'use strict';
  const { PRODUCTOS, porId, $, $$, euros, escapar, tallasDe, fotoGrande, enlaceWhatsApp, nombreCategoria,
    anadirAlCarrito, tarjeta, ICONOS } = window.MF;

  const p = porId.get(+new URLSearchParams(location.search).get('id')) || PRODUCTOS[0];
  if (!p) return;
  const cat = nombreCategoria(p.cat);

  const DESCRIPCIONES = {
    disfraces: 'Disfraz completo listo para tu fiesta, cabalgata o carnaval. Si dudas con la talla, mándanos la edad o la altura por WhatsApp y te aconsejamos. También puedes venir a verlo a nuestra tienda de Triana.',
    golosinas: 'Golosinas de calidad para cumpleaños, bolsas de chuches y cabalgatas. Para pedidos grandes, pídenos precio por WhatsApp: preparamos cantidades para asociaciones y hermandades.',
    pinatas: 'Piñata para que el momento estrella de la fiesta sea inolvidable. Te la podemos dar rellena de golosinas: pregúntanos.',
    fiesta: 'Todo lo que necesitas para decorar y completar tu celebración. Combínalo con globos, velas y piñatas de la misma temática.',
    halloween: 'Para pasar miedo de verdad en Halloween. Combínalo con maquillaje, pelucas y complementos de la sección.',
    navidad: 'Para Navidad, belenes y cabalgatas de Reyes. Si salís en cabalgata, pregúntanos por grandes cantidades.',
  };

  /* --- Datos básicos --- */
  $('#nombre').textContent = p.nombre;
  $('#sub').textContent = p.sub || cat;
  $('#miga-producto').textContent = p.nombre;
  $('#miga-cat').textContent = cat;
  $('#miga-cat').href = $('#ver-seccion').href = `categoria.html?c=${p.cat}`;
  const foto = $('#foto');
  foto.alt = p.nombre;
  foto.onerror = () => { foto.onerror = null; foto.src = p.img; }; // si no hay foto grande, la miniatura
  foto.src = fotoGrande(p);
  // Precio como etiqueta de cartón (clase .precio del CSS)
  $('#precio').innerHTML = p.antes > p.precio
    ? `<span class="precio precio--oferta">${euros(p.precio)} <del><span class="visualmente-oculto">Antes </span>${euros(p.antes)}</del></span>`
    : `<span class="precio">${euros(p.precio)}</span>`;
  const stock = $('#stock');
  stock.className = 'ficha__stock ' + (p.stock ? 'si' : 'no');
  // Hay artículos (piñatas grandes, por ejemplo) que la tienda no envía
  const soloTienda = /recogida en tienda/i.test(p.sub || '');
  stock.textContent = p.stock ? (soloTienda ? 'Disponible. Solo recogida en la tienda' : 'Disponible. Envío a toda España o recogida en tienda') : 'Agotado ahora mismo. Pregúntanos si nos va a llegar';
  $('#descripcion').textContent = DESCRIPCIONES[p.cat] || '';
  $('#consultar').href = enlaceWhatsApp(`Hola, quería consultar por este artículo: ${p.nombre} (ref. ${p.id})`);
  $('#consultar').insertAdjacentHTML('afterbegin', ICONOS.whatsapp);
  $('#ventajas').innerHTML = [
    ...(soloTienda ? [] : [[ICONOS.camion, 'Envío a toda España']]),
    [ICONOS.tienda, 'Recogida gratis en Calle Pureza, 74 (Triana)'],
    [ICONOS.corazon, 'Atención personalizada por WhatsApp: 644 352 942'],
  ].map(([i, t]) => `<li>${i}<span>${t}</span></li>`).join('');

  /* --- SEO: título, descripción y datos estructurados del producto --- */
  document.title = `${p.nombre}, ${euros(p.precio)} | Martín Flores Triana`;
  $('meta[name="description"]').content = `${p.nombre} por ${euros(p.precio)} en Martín Flores, tu tienda de fiestas en Triana. ${DESCRIPCIONES[p.cat] || ''}`.slice(0, 158);
  const ld = document.createElement('script');
  ld.type = 'application/ld+json';
  function datosEstructurados(opiniones) {
    const datos = {
      '@context': 'https://schema.org', '@type': 'Product', name: p.nombre, image: fotoGrande(p), sku: String(p.id), category: cat,
      offers: { '@type': 'Offer', priceCurrency: 'EUR', price: (p.precio / 100).toFixed(2),
        availability: p.stock ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock',
        seller: { '@type': 'Organization', name: 'Martín Flores S.L.' } },
    };
    if (opiniones.length) datos.aggregateRating = { '@type': 'AggregateRating', ratingValue: media(opiniones).toFixed(1), reviewCount: opiniones.length };
    ld.textContent = JSON.stringify(datos);
  }
  document.head.append(ld);

  /* --- Tallas y cantidad --- */
  const tallas = tallasDe(p);
  if (tallas) {
    $('#bloque-tallas').hidden = false;
    $('#tallas').innerHTML = tallas.map((t, i) => `<input type="radio" name="talla" id="t${i}" value="${t}" required><label for="t${i}">${t}</label>`).join('');
  }
  const cant = $('#cantidad');
  $$('[data-paso]').forEach(b => b.addEventListener('click', () => {
    cant.value = Math.min(99, Math.max(1, (+cant.value || 1) + +b.dataset.paso));
  }));
  cant.addEventListener('change', () => { cant.value = Math.min(99, Math.max(1, Math.round(+cant.value) || 1)); });

  const boton = $('#boton-anadir');
  boton.insertAdjacentHTML('afterbegin', ICONOS.bolsa);
  if (!p.stock) { boton.disabled = true; cant.disabled = true; }
  $('#form-compra').addEventListener('submit', e => {
    e.preventDefault();
    const t = $('input[name="talla"]:checked');
    if (tallas && !t) {
      $('#error-talla').hidden = false;
      $('input[name="talla"]').focus();
      return;
    }
    $('#error-talla').hidden = true;
    anadirAlCarrito(p, +cant.value || 1, t ? t.value : '');
  });
  $('#tallas').addEventListener('change', () => { $('#error-talla').hidden = true; });

  /* --- Valoraciones (localStorage, solo en este navegador) --- */
  const CLAVE = 'mf-opiniones-' + p.id;
  const leer = () => { try { return JSON.parse(localStorage.getItem(CLAVE)) || []; } catch { return []; } };
  const media = ops => ops.reduce((s, o) => s + o.nota, 0) / ops.length;
  const estrellas = n => '★★★★★'.slice(0, Math.round(n)) + '☆☆☆☆☆'.slice(0, 5 - Math.round(n));

  function pintarOpiniones() {
    const ops = leer();
    $('#resumen-valoracion').innerHTML = ops.length
      ? `<span class="estrellas" aria-hidden="true">${estrellas(media(ops))}</span> ${media(ops).toFixed(1)} de 5 (${ops.length} ${ops.length === 1 ? 'valoración' : 'valoraciones'})`
      : '<span class="estrellas" aria-hidden="true">☆☆☆☆☆</span> Sé el primero en valorarlo';
    $('#lista-opiniones').innerHTML = ops.length ? ops.map(o => `
      <li><div class="estrellas" aria-label="${o.nota} de 5 estrellas">${estrellas(o.nota)}</div>
        <p style="margin:.4rem 0">${escapar(o.texto)}</p>
        <small class="texto-suave"><strong>${escapar(o.nombre)}</strong>, ${new Date(o.fecha).toLocaleDateString('es-ES')}</small></li>`).join('')
      : `<li><strong>Todavía no hay valoraciones de este artículo.</strong><p class="texto-suave" style="margin:.4rem 0 0">¿Lo has comprado? Cuéntanos qué tal: ayudas a otras familias a elegir.</p></li>`;
    datosEstructurados(ops);
  }

  const form = $('#form-opinion');
  form.addEventListener('submit', e => {
    e.preventDefault();
    const nota = $('input[name="nota"]:checked', form);
    const nombre = $('#op-nombre'), texto = $('#op-texto');
    const errores = [
      [!nota, $('#error-nota'), $('#n5')],
      [!nombre.value.trim(), $('#error-op-nombre'), nombre],
      [texto.value.trim().length < 10, $('#error-op-texto'), texto],
    ];
    errores.forEach(([mal, msg, campo]) => { msg.hidden = !mal; if (campo !== $('#n5')) campo.setAttribute('aria-invalid', mal); });
    const primero = errores.find(([mal]) => mal);
    if (primero) { primero[2].focus(); return; }
    const ops = leer();
    ops.unshift({ nota: +nota.value, nombre: nombre.value.trim(), texto: texto.value.trim(), fecha: Date.now() });
    localStorage.setItem(CLAVE, JSON.stringify(ops));
    form.reset();
    pintarOpiniones();
    window.MF.aviso('Gracias por tu valoración');
  });
  pintarOpiniones();

  /* --- Relacionados: misma sección, primero la misma subcategoría --- */
  const relacionados = PRODUCTOS.filter(x => x.cat === p.cat && x.id !== p.id)
    .sort((a, b) => (b.sub === p.sub) - (a.sub === p.sub) || b.stock - a.stock)
    .slice(0, 4);
  $('#relacionados').innerHTML = relacionados.map(tarjeta).join('');
});
