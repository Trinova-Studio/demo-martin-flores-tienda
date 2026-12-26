/*! Copyright (c) 2026 Trinova Studio. Todos los derechos reservados. Ver LICENSE. */
/* =====================================================================
   Martín Flores: código común a todas las páginas
   - Datos de la tienda (TIENDA) y del envío (ENVIO): cambiar aquí.
   - Cabecera y pie: se pintan desde aquí para no repetirlos en cada HTML.
   - Carrito: guardado en localStorage (clave "mf-carrito").
   - Vista rápida (modal), avisos (toast) y tarjetas de producto.
   Depende de assets/js/productos.js (window.MF_PRODUCTOS / MF_CATEGORIAS).
   ===================================================================== */
(function () {
  'use strict';

  /* ---------- Configuración ---------- */
  const TIENDA = {
    nombre: 'Martín Flores',
    telefono: '644 352 942',
    whatsapp: '34644352942',
    fijo: '954 27 16 87',          // teléfono fijo de la tienda (ficha de Google Maps)
    fijoTel: '+34954271687',
    email: 'info.martinflores@gmail.com',
    direccion: 'Calle Pureza, 74, 41010 Sevilla (Triana)',
    redes: {
      instagram: 'https://www.instagram.com/martin_flores_sl/',
      facebook: 'https://www.facebook.com/mfloressl',
      x: 'https://twitter.com/Martin_Flores_',
    },
    mapa: 'https://www.google.com/maps/search/?api=1&query=Calle+Pureza+74+Sevilla',
    // 0 = domingo … 6 = sábado. Tramos en minutos desde medianoche.
    horario: {
      1: [[600, 825], [1020, 1185]], 2: [[600, 825], [1020, 1185]], 3: [[600, 825], [1020, 1185]],
      4: [[600, 825], [1020, 1185]], 5: [[600, 825], [1020, 1185]], 6: [[600, 825]], 0: [],
    },
  };
  // Valores de ejemplo para la demo: los fija la tienda antes de publicar.
  const ENVIO = { coste: 595, gratisDesde: 5000 };

  const PRODUCTOS = window.MF_PRODUCTOS || [];
  const CATEGORIAS = window.MF_CATEGORIAS || [];
  const porId = new Map(PRODUCTOS.map(p => [p.id, p]));

  /* ---------- Utilidades ---------- */
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const euros = c => (c / 100).toLocaleString('es-ES', { style: 'currency', currency: 'EUR' });
  const sinAcentos = s => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const escapar = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const nombreCategoria = slug => (CATEGORIAS.find(c => c.slug === slug) || {}).nombre || '';
  // Las fotos del catálogo vienen recortadas a 324×405; quitando el sufijo se pide la original.
  const fotoGrande = p => p.img.replace(/-\d+x\d+(\.\w+)$/, '$1');
  const enlaceWhatsApp = texto => `https://wa.me/${TIENDA.whatsapp}?text=${encodeURIComponent(texto)}`;
  const tallasDe = p => p.tallas === 'infantil' ? ['1-2 años', '3-4 años', '5-6 años', '7-9 años', '10-12 años']
    : p.tallas === 'adulto' ? ['S', 'M', 'L', 'XL'] : null;

  /* ---------- Iconos (SVG en línea, sin peticiones extra) ---------- */
  const ICONOS = {
    bolsa: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 8h14l-1.2 11.2a2 2 0 0 1-2 1.8H8.2a2 2 0 0 1-2-1.8L5 8Z"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/></svg>',
    lupa: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>',
    menu: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16"/></svg>',
    cerrar: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>',
    mas: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>',
    whatsapp: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm0 18.2c-1.6 0-3.1-.4-4.4-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2Zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8-.2-.1-.4-.1-.6.1l-.8 1c-.1.2-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.2-.4.2-.4.7-1.3.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5c-.2 0-.4.1-.7.3-.2.3-.9.9-.9 2.2s.9 2.5 1 2.7c.1.2 1.8 2.8 4.4 3.9 1.6.7 2.3.8 3.1.6.5-.1 1.5-.6 1.7-1.2.2-.6.2-1.1.2-1.2-.1-.1-.3-.2-.5-.3Z"/></svg>',
    camion: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6h11v10H3zM14 9h4l3 3v4h-7"/><circle cx="7" cy="18" r="2"/><circle cx="17.5" cy="18" r="2"/></svg>',
    tienda: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 10v10h16V10M3 4h18l-1 6H4L3 4ZM9 20v-6h6v6"/></svg>',
    corazon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20s-7-4.4-9-9a4.8 4.8 0 0 1 9-3 4.8 4.8 0 0 1 9 3c-2 4.6-9 9-9 9Z"/></svg>',
    escudo: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3 4 6v6c0 4.5 3.4 8 8 9 4.6-1 8-4.5 8-9V6l-8-3Z"/><path d="m9 12 2 2 4-4"/></svg>',
    // Redes: iconos propios, del mismo trazo que el resto
    instagram: '<svg viewBox="0 0 48 48" aria-hidden="true"><rect width="48" height="48" rx="10" fill="var(--c1)"/><rect x="13" y="14" width="22" height="20" rx="6" fill="none" stroke="var(--c2)" stroke-width="3"/><circle cx="24" cy="24" r="5" fill="none" stroke="var(--c2)" stroke-width="3"/><circle cx="31" cy="18" r="1.8" fill="var(--c2)"/></svg>',
    facebook: '<svg viewBox="0 0 48 48" aria-hidden="true"><rect width="48" height="48" rx="10" fill="var(--c1)"/><path fill="none" stroke="var(--c2)" stroke-width="4" stroke-linecap="round" d="M29 14.5c-5-1-7 1-7 5.5v15M17.5 24.5h10"/></svg>',
    x: '<svg viewBox="0 0 48 48" aria-hidden="true"><rect width="48" height="48" rx="10" fill="var(--c1)"/><path fill="none" stroke="var(--c2)" stroke-width="4" stroke-linecap="round" d="M17 17l14 15M31 17 17 32"/></svg>',
    ok: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 12 5 5 9-10"/></svg>',
  };

  /* ---------- Carrito (localStorage) ---------- */
  const CLAVE = 'mf-carrito';
  const carrito = {
    leer() {
      try { return (JSON.parse(localStorage.getItem(CLAVE)) || []).filter(l => porId.has(l.id)); }
      catch { return []; }
    },
    guardar(lineas) {
      localStorage.setItem(CLAVE, JSON.stringify(lineas));
      document.dispatchEvent(new CustomEvent('carrito:cambio'));
    },
    anadir(id, cant = 1, talla = '') {
      const lineas = this.leer();
      const l = lineas.find(x => x.id === id && x.talla === talla);
      if (l) l.cant = Math.min(99, l.cant + cant); else lineas.push({ id, talla, cant });
      this.guardar(lineas);
    },
    cambiar(id, talla, cant) {
      let lineas = this.leer();
      if (cant <= 0) lineas = lineas.filter(x => !(x.id === id && x.talla === talla));
      else lineas.forEach(x => { if (x.id === id && x.talla === talla) x.cant = Math.min(99, cant); });
      this.guardar(lineas);
    },
    vaciar() { this.guardar([]); },
    unidades() { return this.leer().reduce((n, l) => n + l.cant, 0); },
    subtotal() { return this.leer().reduce((s, l) => s + porId.get(l.id).precio * l.cant, 0); },
  };
  // Si se cambia el carrito en otra pestaña, actualizamos el contador
  window.addEventListener('storage', e => { if (e.key === CLAVE) document.dispatchEvent(new CustomEvent('carrito:cambio')); });

  /* ---------- Cabecera y pie ---------- */
  const PAGINAS = [
    ['index.html#nosotros', 'Nosotros'],
    ['index.html#visitanos', 'Visítanos'],
    ['contacto.html', 'Contacto'],
  ];

  function pintarCabecera() {
    const cab = $('header.cabecera');
    if (!cab) return;
    const actual = location.pathname.split('/').pop() || 'index.html';
    const cat = new URLSearchParams(location.search).get('c') || '';
    const q = new URLSearchParams(location.search).get('q') || '';
    const esActual = href => href === actual;
    cab.innerHTML = `
      <div class="contenedor cabecera__fila">
        <a class="logo" href="index.html" aria-label="Martín Flores, ir al inicio">
          <img class="logo__img" src="assets/img/logo-martin-flores.png" alt="Martín Flores" width="212" height="78">
          <span class="logo__lema">Triana, desde 1948</span>
        </a>
        <nav class="menu" id="menu" aria-label="Principal">
          <button class="icono-btn menu__cerrar" type="button" aria-label="Cerrar menú">${ICONOS.cerrar}</button>
          <ul class="menu__lista">
            <li class="menu__grupo">
              <button class="menu__abre" type="button" aria-expanded="false" aria-controls="menu-categorias">Categorías</button>
              <ul class="menu__categorias" id="menu-categorias">
                ${CATEGORIAS.map(c => `<li><a href="categoria.html?c=${c.slug}"${actual === 'categoria.html' && cat === c.slug ? ' aria-current="page"' : ''}><img src="assets/img/iconos/${c.slug}.webp" alt="" width="56" height="56" loading="lazy">${c.nombre}</a></li>`).join('')}
                <li class="menu__todo"><a href="categoria.html"${actual === 'categoria.html' && !cat ? ' aria-current="page"' : ''}>Ver toda la tienda</a></li>
              </ul>
            </li>
            ${PAGINAS.map(([h, t]) => `<li><a href="${h}"${esActual(h) ? ' aria-current="page"' : ''}>${t}</a></li>`).join('')}</ul>
          <div class="menu__extra">
            <a class="boton boton--whatsapp" href="${enlaceWhatsApp('Hola, tengo una consulta')}" target="_blank" rel="noopener">${ICONOS.whatsapp} WhatsApp ${TIENDA.telefono}</a>
            <p>Teléfono de la tienda: <a href="tel:${TIENDA.fijoTel}">${TIENDA.fijo}</a></p>
            <p class="texto-suave">${TIENDA.direccion}</p>
          </div>
        </nav>
        <form class="buscador" role="search" action="categoria.html">
          <label class="visualmente-oculto" for="buscar">Buscar en la tienda</label>
          <input id="buscar" name="q" type="search" placeholder="Buscar en la tienda" value="${escapar(q)}" autocomplete="off">
          <button type="submit" aria-label="Buscar">${ICONOS.lupa}</button>
        </form>
        <a class="icono-btn" href="carrito.html" aria-label="Carrito">${ICONOS.bolsa}<span class="contador" hidden></span></a>
        <button class="icono-btn boton-menu" type="button" aria-label="Abrir menú" aria-expanded="false" aria-controls="menu"><span class="rayas" aria-hidden="true"><i></i><i></i><i></i></span></button>
      </div>`;

    // Aviso de demo, encima de la cabecera
    cab.insertAdjacentHTML('beforebegin', `
      <a class="saltar" href="#contenido">Saltar al contenido</a>
      <div class="aviso-demo" role="note"><strong>Propuesta de rediseño</strong> preparada por Trinova Studio para Martín Flores. No es la web oficial y no se hacen compras reales.</div>`);

    // Menú hamburguesa (móvil y tablet)
    const menu = $('#menu'), abrir = $('.boton-menu', cab), cerrar = $('.menu__cerrar', cab);
    const velo = document.createElement('div');
    velo.className = 'velo';
    // Dentro de la cabecera: así queda debajo del menú (mismo contexto de apilado)
    cab.append(velo);
    const fijo = () => matchMedia('(min-width: 1100px)').matches;
    const alternar = (abierto) => {
      menu.classList.toggle('abierto', abierto);
      velo.classList.toggle('visible', abierto);
      abrir.setAttribute('aria-expanded', abierto);
      // Esperamos un fotograma: el panel aún está oculto (visibility) en este instante
      if (abierto) setTimeout(() => $('a', menu).focus(), 50); else abrir.focus();
    };
    fondoQuieto(menu);
    abrir.addEventListener('click', () => alternar(true));
    cerrar.addEventListener('click', () => alternar(false));
    velo.addEventListener('click', () => alternar(false));
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && menu.classList.contains('abierto') && !fijo()) alternar(false); });
    // Mantener el foco dentro del menú abierto
    menu.addEventListener('keydown', e => {
      if (e.key !== 'Tab' || fijo() || !menu.classList.contains('abierto')) return;
      const f = $$('a, button', menu).filter(x => x.offsetParent);
      if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f.at(-1).focus(); }
      else if (!e.shiftKey && document.activeElement === f.at(-1)) { e.preventDefault(); f[0].focus(); }
    });

    // Desplegable de categorías (escritorio): clic, teclado o pasar el ratón
    const grupo = $('.menu__grupo', cab), abre = $('.menu__abre', cab);
    const desplegar = si => { grupo.classList.toggle('abierto', si); abre.setAttribute('aria-expanded', si); };
    let salida;
    abre.addEventListener('click', e => desplegar(e.detail && matchMedia('(hover: hover)').matches && fijo() ? true : !grupo.classList.contains('abierto')));
    grupo.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse' && fijo()) { clearTimeout(salida); desplegar(true); } });
    grupo.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse' && fijo()) salida = setTimeout(() => desplegar(false), 180); });
    grupo.addEventListener('focusout', e => { if (fijo() && !grupo.contains(e.relatedTarget)) desplegar(false); });
    grupo.addEventListener('keydown', e => { if (e.key === 'Escape' && fijo()) { desplegar(false); abre.focus(); } });
    document.addEventListener('click', e => { if (fijo() && !grupo.contains(e.target)) desplegar(false); });
    // Enlaces a secciones de la misma página: cierran el menú móvil
    $$('a[href*="#"]', menu).forEach(a => a.addEventListener('click', () => { if (menu.classList.contains('abierto')) alternar(false); }));

    actualizarContador(false);
    document.addEventListener('carrito:cambio', () => actualizarContador(true));
  }

  function actualizarContador(animar) {
    const c = $('.cabecera .contador');
    if (!c) return;
    const n = carrito.unidades();
    c.textContent = n;
    c.hidden = !n;
    c.parentElement.setAttribute('aria-label', n ? `Carrito, ${n} ${n === 1 ? 'artículo' : 'artículos'}` : 'Carrito vacío');
    if (animar) { c.classList.remove('salta'); void c.offsetWidth; c.classList.add('salta'); }
  }

  function pintarPie() {
    const pie = $('footer.pie');
    if (!pie) return;
    // Pie: marca, WhatsApp y solo los enlaces que de verdad se usan
    pie.innerHTML = `
      <div class="contenedor">
        <div class="pie__cta">
          <h2>¿Listo para tu próxima fiesta?</h2>
          <a class="boton boton--blanco boton--grande" href="${enlaceWhatsApp('Hola, estoy preparando una fiesta')}" target="_blank" rel="noopener">${ICONOS.whatsapp} Escríbenos</a>
        </div>
        <div class="pie__grid">
          <div class="pie__marca">
            <img class="pie__logo" src="assets/img/logo-martin-flores.png" alt="Martín Flores" width="212" height="78" loading="lazy">
            <p>Si no encuentras algo en la web, pregunta: en la tienda hay mucho más.</p>
            <ul class="redes">
              ${[['instagram', 'Instagram'], ['facebook', 'Facebook'], ['x', 'X']].map(([r, n]) => `<li><a href="${TIENDA.redes[r]}" target="_blank" rel="noopener" aria-label="Martín Flores en ${n}">${ICONOS[r]}</a></li>`).join('')}
            </ul>
          </div>
          <div><h2>Categorías</h2><ul>${CATEGORIAS.map(c => `<li><a href="categoria.html?c=${c.slug}">${c.nombre}</a></li>`).join('')}</ul></div>
          <div><h2>Enlaces</h2><ul><li><a href="index.html#nosotros">Nosotros</a></li><li><a href="index.html#visitanos">Visítanos</a></li><li><a href="contacto.html">Contacto</a></li><li><a href="cuenta.html">Mi cuenta</a></li><li><a href="carrito.html">Carrito</a></li></ul></div>
          <div><h2>La tienda</h2><ul><li>${TIENDA.direccion}</li><li>Teléfono: <a href="tel:${TIENDA.fijoTel}">${TIENDA.fijo}</a></li><li>WhatsApp: <a href="${enlaceWhatsApp('Hola, tengo una consulta')}" target="_blank" rel="noopener">${TIENDA.telefono}</a></li><li><a href="mailto:${TIENDA.email}">${TIENDA.email}</a></li><li>Lunes a viernes: 10:00–13:45 y 17:00–19:45</li><li>Sábado: 10:00–13:45</li></ul></div>
        </div>
        <div class="pie__legal"><span>© ${new Date().getFullYear()} Martín Flores S.L.</span><span><a href="privacidad.html">Privacidad y cookies</a>. Aviso legal (pendiente). Demo de rediseño hecha por Trinova Studio.</span><span>© 2026 Trinova Studio. Todos los derechos reservados. Prohibido copiar o reutilizar el diseño, el código o las imágenes sin permiso.</span></div>
      </div>`;
    // Botón flotante de WhatsApp (siempre a mano en móvil)
    if (!$('.whatsapp-flotante')) {
      document.body.insertAdjacentHTML('beforeend', `<a class="whatsapp-flotante" href="${enlaceWhatsApp('Hola, tengo una consulta')}" target="_blank" rel="noopener" aria-label="Escríbenos por WhatsApp">${ICONOS.whatsapp}</a>`);
    }
  }

  /* ---------- Aviso (toast) ---------- */
  let toastTimer;
  function aviso(html) {
    let t = $('.toast');
    if (!t) {
      t = document.createElement('div');
      t.className = 'toast';
      t.setAttribute('role', 'status');
      t.setAttribute('aria-live', 'polite');
      document.body.append(t);
    }
    t.innerHTML = html;
    requestAnimationFrame(() => t.classList.add('visible'));
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove('visible'), 3800);
  }

  function anadirAlCarrito(p, cant = 1, talla = '') {
    carrito.anadir(p.id, cant, talla);
    aviso(`${ICONOS.ok.replace('<svg', '<svg width="20" height="20"')} <span>Añadido: ${escapar(p.nombre)}${talla ? ', talla ' + talla : ''}</span> <a href="carrito.html">Ver carrito</a>`);
  }

  /* ---------- Tarjeta de producto ---------- */
  function tarjeta(p) {
    const oferta = p.antes > p.precio;
    const necesitaTalla = !!tallasDe(p);
    return `
      <li><article class="tarjeta">
        <div class="tarjeta__foto">
          <img src="${p.img}" alt="${escapar(p.nombre)}" loading="lazy" decoding="async" width="324" height="405" onerror="this.onerror=null;this.src='assets/img/sin-foto.svg'">
          ${!p.stock ? '<span class="tarjeta__etiqueta tarjeta__etiqueta--agotado">Agotado</span>' : oferta ? `<span class="tarjeta__etiqueta">-${Math.round(100 - p.precio * 100 / p.antes)} %</span>` : ''}
          <button class="tarjeta__favorito" type="button" data-favorito="${p.id}" aria-pressed="false" aria-label="Guardar en favoritos: ${escapar(p.nombre)}">${ICONOS.corazon}</button>
          <button class="tarjeta__rapida" type="button" data-rapida="${p.id}">Vista rápida<span class="visualmente-oculto">: ${escapar(p.nombre)}</span></button>
        </div>
        <div class="tarjeta__cuerpo">
          <span class="tarjeta__sub">${escapar(p.sub || nombreCategoria(p.cat))}</span>
          <h3 class="tarjeta__nombre"><a href="producto.html?id=${p.id}">${escapar(p.nombre)}</a></h3>
          <div class="tarjeta__pie">
            <span class="precio${oferta ? ' precio--oferta' : ''}">${euros(p.precio)}${oferta ? `<del><span class="visualmente-oculto">Antes </span>${euros(p.antes)}</del>` : ''}</span>
            <button class="tarjeta__anadir" type="button" data-anadir="${p.id}" ${p.stock ? '' : 'disabled'}
              aria-label="${necesitaTalla ? 'Elegir talla' : 'Añadir al carrito'}: ${escapar(p.nombre)}"><span class="tarjeta__texto">${!p.stock ? 'Agotado' : necesitaTalla ? 'Elegir talla' : 'Añadir al carrito'}</span>${ICONOS.ok}</button>
          </div>
        </div>
      </article></li>`;
  }

  // Un solo manejador para todas las tarjetas de la página
  document.addEventListener('click', e => {
    const rapida = e.target.closest('[data-rapida]');
    const mas = e.target.closest('[data-anadir]');
    if (rapida) { vistaRapida(porId.get(+rapida.dataset.rapida), rapida); }
    else if (mas) {
      const p = porId.get(+mas.dataset.anadir);
      if (tallasDe(p)) vistaRapida(p, mas);   // los disfraces piden talla antes de añadir
      else { anadirAlCarrito(p); celebrar(mas); }
    }
  });

  // El botón se encoge hasta ser un círculo, enseña el check y vuelve
  function celebrar(boton) {
    clearTimeout(boton._vuelta);
    boton.classList.add('hecho');
    boton._vuelta = setTimeout(() => boton.classList.remove('hecho'), 1500);
  }

  /* ---------- Vista rápida (modal accesible con <dialog>) ---------- */
  function vistaRapida(p, origen) {
    let d = $('#vista-rapida');
    if (!d) {
      d = document.createElement('dialog');
      d.id = 'vista-rapida';
      d.className = 'modal';
      d.setAttribute('aria-labelledby', 'vr-titulo');
      document.body.append(d);
      fondoQuieto(d);
      d.addEventListener('click', e => { if (e.target === d) d.close(); }); // clic fuera = cerrar
      d.addEventListener('close', () => d._origen && d._origen.focus());
    }
    const tallas = tallasDe(p);
    d._origen = origen;
    d.innerHTML = `
      <button class="icono-btn modal__cerrar" type="button" aria-label="Cerrar vista rápida">${ICONOS.cerrar}</button>
      <div class="modal__cuerpo">
        <img src="${fotoGrande(p)}" alt="${escapar(p.nombre)}" onerror="this.onerror=null;this.src='${p.img}'">
        <div>
          <span class="tarjeta__sub">${escapar(p.sub || nombreCategoria(p.cat))}</span>
          <h2 id="vr-titulo">${escapar(p.nombre)}</h2>
          <p class="ficha__precio"><span class="precio${p.antes > p.precio ? ' precio--oferta' : ''}">${euros(p.precio)}${p.antes > p.precio ? `<del>${euros(p.antes)}</del>` : ''}</span></p>
          <p class="ficha__stock ${p.stock ? 'si' : 'no'}">${p.stock ? 'Disponible. También para recoger en Triana' : 'Agotado ahora mismo. Pregúntanos por WhatsApp'}</p>
          <form class="vr-form">
            ${tallas ? `<fieldset class="opciones"><legend>Talla</legend><div class="tallas">${tallas.map((t, i) => `<input type="radio" name="talla" id="vr-t${i}" value="${t}"><label for="vr-t${i}">${t}</label>`).join('')}</div><p class="error-campo" id="vr-error" hidden>Elige una talla</p></fieldset>` : ''}
            <div class="acciones" style="margin-top:1rem">
              <button class="boton boton--principal" type="submit" ${p.stock ? '' : 'disabled'}>${ICONOS.bolsa} Añadir al carrito</button>
              <a class="boton boton--borde" href="producto.html?id=${p.id}">Ver ficha completa</a>
            </div>
          </form>
        </div>
      </div>`;
    $('.modal__cerrar', d).addEventListener('click', () => d.close());
    $('.vr-form', d).addEventListener('submit', e => {
      e.preventDefault();
      const t = $('input[name="talla"]:checked', d);
      if (tallas && !t) { $('#vr-error', d).hidden = false; $('input[name="talla"]', d).focus(); return; }
      anadirAlCarrito(p, 1, t ? t.value : '');
      d.close();
    });
    d.showModal();
    (tallas ? $('input[name="talla"]', d) : $('.boton--principal', d)).focus();
  }

  /* ---------- Horario: abierto ahora ---------- */
  let relojMadrid = null; // crearlo cuesta: se hace una sola vez
  function horaMadrid() {
    relojMadrid ||= new Intl.DateTimeFormat('es-ES', { timeZone: 'Europe/Madrid', weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
    const partes = relojMadrid.formatToParts(new Date());
    const dias = { dom: 0, lun: 1, mar: 2, mié: 3, jue: 4, vie: 5, sáb: 6 };
    const g = t => (partes.find(x => x.type === t) || {}).value;
    return { dia: dias[g('weekday').replace('.', '')] ?? new Date().getDay(), min: +g('hour') * 60 + +g('minute') };
  }
  function estadoTienda() {
    const { dia, min } = horaMadrid();
    const tramos = TIENDA.horario[dia] || [];
    const abierto = tramos.find(([a, b]) => min >= a && min < b);
    const fmt = m => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
    if (abierto) return { abierta: true, texto: `Abierto ahora, hasta las ${fmt(abierto[1])}`, dia };
    const luego = tramos.find(([a]) => min < a);
    return { abierta: false, texto: luego ? `Cerrado ahora. Abrimos a las ${fmt(luego[0])}` : 'Cerrado ahora', dia };
  }
  function pintarEstadoTienda() {
    const e = estadoTienda();
    $$('[data-estado-tienda]').forEach(el => { el.textContent = e.texto; el.classList.toggle('abierta', e.abierta); });
    $$('.horario tr[data-dias]').forEach(tr => tr.classList.toggle('hoy', tr.dataset.dias.split(',').includes(String(e.dia))));
  }

  /* ---------- Fondo quieto ----------
     Con una capa abierta (menú, filtros, ventana o bienvenida), el dedo solo
     puede mover lo que esté dentro de ella. El CSS ya lo bloquea; esto cubre
     los navegadores (sobre todo iPhone) que al llegar al final de la capa
     siguen moviendo la página de detrás. */
  function fondoQuieto(capa) { // se escucha en cada capa y no en toda la página, que haría el scroll más pesado
    let x0 = 0, y0 = 0;
    capa.addEventListener('touchstart', e => { x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; }, { passive: true });
    capa.addEventListener('touchmove', e => {
      if (e.touches.length > 1 || !e.cancelable) return; // con dos dedos se amplía: eso se deja
      const dx = x0 - e.touches[0].clientX, dy = y0 - e.touches[0].clientY;
      if (Math.abs(dx) > Math.abs(dy) || e.target.closest('input[type="range"]')) return; // en horizontal no hay fondo que mover
      for (let el = e.target; el && capa.contains(el); el = el.parentElement) {
        const sobra = el.scrollHeight - el.clientHeight;
        if (sobra < 1 || !/auto|scroll/.test(getComputedStyle(el).overflowY)) continue;
        if (dy > 0 ? el.scrollTop < sobra - 1 : el.scrollTop > 0) return; // aún queda por mover aquí dentro
      }
      e.preventDefault();
    }, { passive: false });
  }

  /* Las animaciones con el scroll las hace solo el CSS (sección 14) con
     animation-timeline: no hace falta JavaScript. */

  /* ---------- Arranque ---------- */
  document.addEventListener('DOMContentLoaded', () => {
    pintarCabecera();
    pintarPie();
    pintarEstadoTienda();
    if ($('#bienvenida')) fondoQuieto($('#bienvenida'));
    // La cabecera y el pie se pintan aquí: si la dirección lleva #seccion, se vuelve a colocar
    if (location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView();
  });

  // API para los scripts de cada página
  window.MF = { TIENDA, ENVIO, PRODUCTOS, CATEGORIAS, porId, carrito, $, $$, euros, escapar, sinAcentos, nombreCategoria,
    fotoGrande, enlaceWhatsApp, tallasDe, ICONOS, tarjeta, aviso, anadirAlCarrito, vistaRapida, estadoTienda, fondoQuieto };
})();
