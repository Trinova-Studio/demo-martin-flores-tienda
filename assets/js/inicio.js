/*! Copyright (c) 2026 Trinova Studio. Todos los derechos reservados. Ver LICENSE. */
/* Página de inicio: secciones, selección de productos, tira de Reyes y
   carrusel de reseñas. Los productos salen del catálogo de la tienda. */
document.addEventListener('DOMContentLoaded', () => {
  'use strict';
  const { PRODUCTOS, CATEGORIAS, $, $$, tarjeta, escapar, euros, enlaceWhatsApp } = window.MF;
  const deCategoria = slug => PRODUCTOS.filter(p => p.cat === slug && p.stock);

  // Enlaces de WhatsApp con mensaje (data-texto) y número de la tienda
  $$('.js-whatsapp').forEach(a => { a.href = enlaceWhatsApp(a.dataset.texto || 'Hola, tengo una consulta'); });

  // Categorías: icono 3D propio (hecho en Blender)
  $('#lista-categorias').innerHTML = CATEGORIAS.map(c => `
    <li class="categoria"><a href="categoria.html?c=${c.slug}">
      <img src="assets/img/iconos/${c.slug}.webp" alt="" loading="lazy" width="420" height="420">
      <span class="categoria__nombre">${escapar(c.nombre)}</span>
      ${c.total ? `<span class="categoria__cuenta">${c.total.toLocaleString('es-ES', { useGrouping: 'always' })} artículos</span>` : ''}
    </a></li>`).join('');

  // Favoritos: dos con stock de cada una de las cuatro secciones principales
  const elegidos = ['disfraces', 'pinatas', 'golosinas', 'fiesta'].flatMap(s => deCategoria(s).slice(4, 6));
  $('#destacados').innerHTML = elegidos.map(tarjeta).join('');

  // Tira de Reyes: productos de Navidad y cabalgatas
  $('#tira-reyes').innerHTML = deCategoria('navidad').slice(0, 10).map(p => `
    <li><a href="producto.html?id=${p.id}">
      <img src="${p.img}" alt="" loading="lazy" width="324" height="405">
      <span>${escapar(p.nombre)}</span><b>${euros(p.precio)}</b>
    </a></li>`).join('');

  /* ---------- Carrusel infinito de reseñas ----------
     La lista real (ol) se queda tal cual para lectores de pantalla y teclado.
     Se añaden copias (aria-hidden y sin foco, pero con enlaces que se pueden
     pulsar: con inert no respondían al clic). Dos maneras de moverse:
     - Con ratón: la pista tiene dos mitades iguales y el CSS la mueve -50 %
       en bucle, siempre a la misma velocidad (24 s por cada 3 reseñas).
     - Táctil, pantalla estrecha o movimiento reducido (.carrusel--pasa): se
       desliza con el dedo y pasa sola de reseña en reseña. No depende de
       animaciones CSS, que muchos móviles apagan al ahorrar batería; con
       movimiento reducido cambia con un fundido, sin desplazarse. */
  const carrusel = $('#carrusel-resenas');
  if (carrusel) {
    const ventana = $('.carrusel__ventana', carrusel);
    const pista = $('.carrusel__pista', carrusel);
    const original = $('.resenas__lista', pista);
    const SEGUNDOS_POR_LISTA = 24, CADA = 4500, TRAS_TOCAR = 8000;
    const reducido = matchMedia('(prefers-reduced-motion: reduce)');
    const pasa = matchMedia('(max-width: 767px), (hover: none), (prefers-reduced-motion: reduce)');
    let montado = '', ancho = 0, pausado = false, visible = false, dedo = false, siguiente = 0;

    const montar = () => {
      carrusel.classList.toggle('carrusel--pasa', pasa.matches);
      ancho = original.getBoundingClientRect().width;
      if (!ancho) return;
      const n = Math.max(1, Math.ceil(carrusel.clientWidth / ancho));
      const listas = pasa.matches ? n + 2 : n * 2; // al deslizar hace falta una de más a cada lado
      if (montado !== `${listas}`) {
        montado = `${listas}`;
        $$('.resenas__lista--copia', pista).forEach(c => c.remove());
        for (let i = 1; i < listas; i++) {
          const copia = original.cloneNode(true);
          copia.classList.add('resenas__lista--copia');
          copia.removeAttribute('aria-label');
          copia.setAttribute('aria-hidden', 'true');
          $$('a', copia).forEach(a => { a.tabIndex = -1; }); // sin foco, pero se pueden pulsar
          pista.append(copia);
        }
        pista.style.setProperty('--duracion', `${n * SEGUNDOS_POR_LISTA}s`);
      }
      ventana.scrollLeft = pasa.matches ? ancho : 0;
    };

    // Siempre se está en la segunda lista: así hay reseñas a los dos lados y no se nota el salto
    const saltar = x => ventana.scrollTo({ left: x, behavior: 'instant' });
    const recolocar = () => {
      if (!pasa.matches || dedo || ventana.matches(':has(:focus-visible)')) return;
      if (ventana.scrollLeft < ancho - 2) saltar(ventana.scrollLeft + ancho);
      else if (ventana.scrollLeft >= ancho * 2 - 2) saltar(ventana.scrollLeft - ancho);
    };
    let quieto;
    ventana.addEventListener('scroll', () => { clearTimeout(quieto); quieto = setTimeout(recolocar, 140); }, { passive: true });
    const tocar = si => { dedo = si; siguiente = performance.now() + TRAS_TOCAR; };
    ventana.addEventListener('touchstart', () => tocar(true), { passive: true });
    for (const fin of ['touchend', 'touchcancel']) ventana.addEventListener(fin, () => tocar(false), { passive: true });

    const avanzar = () => {
      const paso = original.children[0].getBoundingClientRect().width;
      const x = (Math.round(ventana.scrollLeft / paso) + 1) * paso;
      if (!reducido.matches) { ventana.scrollTo({ left: x, behavior: 'smooth' }); return; }
      pista.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 220, fill: 'forwards' }).onfinish = e => {
        saltar(x);
        pista.animate([{ opacity: 0 }, { opacity: 1 }], 320);
        e.target.cancel();
      };
    };
    setInterval(() => {
      const ahora = performance.now();
      if (!pasa.matches || pausado || !visible || dedo || document.hidden || ahora < siguiente) return;
      if (ventana.matches(':has(:focus-visible)') || (matchMedia('(hover: hover)').matches && ventana.matches(':hover'))) return;
      siguiente = ahora + CADA;
      avanzar();
    }, 250);
    new IntersectionObserver(([e]) => {
      if (e.isIntersecting && !visible) siguiente = performance.now() + CADA; // tiempo para leer la primera
      visible = e.isIntersecting;
    }, { threshold: 0.4 }).observe(ventana);
    // Fuera de la pantalla no se mueve nada
    new IntersectionObserver(([e]) => carrusel.classList.toggle('carrusel--lejos', !e.isIntersecting), { rootMargin: '100px' }).observe(ventana);

    montar();
    let espera;
    addEventListener('resize', () => {
      clearTimeout(espera);
      espera = setTimeout(() => { if (carrusel.clientWidth !== anchoVisto) { anchoVisto = carrusel.clientWidth; montar(); } }, 200);
    });
    let anchoVisto = carrusel.clientWidth; // en el móvil, la barra del navegador cambia solo el alto: eso no cuenta
    pasa.addEventListener('change', montar);

    // Botón Pausar / Reanudar (lo que se mueve solo más de 5 s debe poder pararse)
    const boton = $('.carrusel__pausa', carrusel);
    boton.addEventListener('click', () => {
      pausado = carrusel.classList.toggle('carrusel--pausado');
      siguiente = performance.now() + 600;
      boton.textContent = pausado ? 'Reanudar' : 'Pausar';
    });
  }
});
