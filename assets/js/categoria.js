/*! Copyright (c) 2026 Trinova Studio. Todos los derechos reservados. Ver LICENSE. */
/* Listado de productos: secciones, búsqueda, filtros, orden y «ver más».
   El estado se refleja en la URL (?c=disfraces&q=rey) para poder compartir el enlace. */
document.addEventListener('DOMContentLoaded', () => {
  'use strict';
  const { PRODUCTOS, CATEGORIAS, $, euros, sinAcentos, tarjeta, nombreCategoria, escapar } = window.MF;
  const POR_PAGINA = 12;

  const TEXTOS = {
    '': 'Lo mismo que encuentras en nuestra tienda de Triana, para que lo pidas desde casa o lo recojas cuando vengas.',
    disfraces: 'Disfraces para niños y adultos: carnaval, cabalgatas, Halloween, santos y personajes. ¿No encuentras tu talla? Pregúntanos.',
    golosinas: 'Chuches por kilos, para cumpleaños y para tirar en la cabalgata. Pídenos precio para grandes cantidades.',
    pinatas: 'Piñatas mejicanas, temáticas y artesanas, de todos los tamaños. Las rellenamos si nos lo pides.',
    fiesta: 'Globos, decoración, bandas, velas y todo para cumpleaños, bodas, bautizos y despedidas.',
    halloween: 'Disfraces, maquillaje, pelucas y decoración para pasar miedo de verdad.',
    navidad: 'Reyes Magos, pajes, Papá Noel y todo para cabalgatas y belenes.',
  };

  const url = new URLSearchParams(location.search);
  const estado = {
    cat: CATEGORIAS.some(c => c.slug === url.get('c')) ? url.get('c') : '',
    texto: url.get('q') || '',
    max: 60, stock: false, oferta: false, orden: 'relevancia', mostrados: 0,
  };
  let lista = [];

  const rejilla = $('#rejilla'), verMas = $('#ver-mas');
  const fTexto = $('#filtro-texto'), fPrecio = $('#filtro-precio'), fStock = $('#filtro-stock'), fOferta = $('#filtro-oferta');
  fTexto.value = estado.texto;

  // Chips de secciones
  const chips = $('#chips');
  chips.innerHTML = [{ slug: '', nombre: 'Todo' }, ...CATEGORIAS]
    .map(c => `<button class="chip" type="button" data-cat="${c.slug}" aria-pressed="${c.slug === estado.cat}">${c.nombre}</button>`).join('');
  chips.addEventListener('click', e => {
    const b = e.target.closest('[data-cat]');
    if (!b) return;
    estado.cat = b.dataset.cat;
    chips.querySelectorAll('.chip').forEach(x => x.setAttribute('aria-pressed', x === b));
    aplicar();
  });

  function aplicar() {
    const palabras = sinAcentos(estado.texto).split(/\s+/).filter(Boolean);
    lista = PRODUCTOS.filter(p =>
      (!estado.cat || p.cat === estado.cat) &&
      (!estado.stock || p.stock) &&
      (!estado.oferta || p.antes > p.precio) &&
      (estado.max >= 60 || p.precio <= estado.max * 100) &&
      palabras.every(w => sinAcentos(p.nombre + ' ' + p.sub).includes(w)));
    const ordenes = {
      'precio-asc': (a, b) => a.precio - b.precio,
      'precio-desc': (a, b) => b.precio - a.precio,
      nombre: (a, b) => a.nombre.localeCompare(b.nombre, 'es'),
      relevancia: (a, b) => b.stock - a.stock, // disponibles primero
    };
    lista.sort(ordenes[estado.orden]);

    // Textos, título de la página y URL
    const nombre = estado.cat ? nombreCategoria(estado.cat) : 'Nuestra tienda';
    // Icono 3D de la sección en la cabecera del listado
    $('.cabecera-listado').style.setProperty('--icono', `url("${new URL(`assets/img/iconos/${estado.cat || 'fiesta'}.webp`, document.baseURI)}")`);
    $('#titulo-listado').textContent = estado.texto ? `Resultados para «${estado.texto}»` : nombre;
    $('#miga-actual').textContent = estado.cat ? nombre : 'Todo';
    $('#intro-listado').textContent = TEXTOS[estado.cat];
    document.title = `${estado.cat ? nombre + ' en Triana' : 'Tienda online: disfraces, golosinas y artículos de fiesta'} | Martín Flores`;
    document.querySelector('meta[name="description"]').content = `${nombre}: ${TEXTOS[estado.cat]}`;
    const q = new URLSearchParams();
    if (estado.cat) q.set('c', estado.cat);
    if (estado.texto) q.set('q', estado.texto);
    history.replaceState(null, '', q.toString() ? '?' + q : location.pathname);

    $('#resultado').textContent = `${lista.length} ${lista.length === 1 ? 'artículo' : 'artículos'}`;
    rejilla.innerHTML = lista.length ? '' : `<li class="vacio"><strong>No hemos encontrado nada con esos filtros.</strong><br>
      Prueba con otra palabra o <a href="contacto.html">pregúntanos</a>: en la tienda tenemos mucho más.</li>`;
    estado.mostrados = 0;
    pagina();
  }

  function pagina() {
    const siguientes = lista.slice(estado.mostrados, estado.mostrados + POR_PAGINA);
    rejilla.insertAdjacentHTML('beforeend', siguientes.map(tarjeta).join(''));
    estado.mostrados += siguientes.length;
    verMas.hidden = estado.mostrados >= lista.length;
  }

  verMas.addEventListener('click', () => {
    const desde = estado.mostrados;
    pagina();
    rejilla.children[desde]?.querySelector('a')?.focus({ preventScroll: true }); // foco al primero nuevo
  });

  // Filtros
  let t;
  fTexto.addEventListener('input', () => { clearTimeout(t); t = setTimeout(() => { estado.texto = fTexto.value.trim(); aplicar(); }, 200); });
  fPrecio.addEventListener('input', () => {
    estado.max = +fPrecio.value;
    $('#salida-precio').textContent = estado.max >= 60 ? 'sin límite' : 'hasta ' + euros(estado.max * 100);
    aplicar();
  });
  fStock.addEventListener('change', () => { estado.stock = fStock.checked; aplicar(); });
  fOferta.addEventListener('change', () => { estado.oferta = fOferta.checked; aplicar(); });
  $('#orden').addEventListener('change', e => { estado.orden = e.target.value; aplicar(); });
  $('#form-filtros').addEventListener('reset', () => setTimeout(() => {
    Object.assign(estado, { texto: '', max: 60, stock: false, oferta: false });
    $('#salida-precio').textContent = 'sin límite';
    aplicar();
  }));
  $('#form-filtros').addEventListener('submit', e => e.preventDefault());

  // Panel de filtros en móvil
  const panel = $('#filtros'), abrir = $('#abrir-filtros');
  const velo = document.createElement('div'); // oscurece el listado; al tocarlo se cierra
  velo.className = 'velo velo--filtros';
  panel.before(velo);
  if (matchMedia('(max-width: 899px)').matches) [panel, velo].forEach(MF.fondoQuieto);
  velo.addEventListener('click', () => alternar(false));
  const alternar = abierto => {
    panel.classList.toggle('abierto', abierto);
    velo.classList.toggle('visible', abierto);
    abrir.setAttribute('aria-expanded', abierto);
    (abierto ? fTexto : abrir).focus();
  };
  abrir.addEventListener('click', () => alternar(true));
  $('#cerrar-filtros').addEventListener('click', () => alternar(false));
  $('#ver-resultados').addEventListener('click', () => alternar(false));
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && panel.classList.contains('abierto')) alternar(false); });

  aplicar();
});
