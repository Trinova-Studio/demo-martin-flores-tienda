/* Página de inicio: mosaico del escaparate, directorio de secciones,
   favoritos y tira de Reyes. Todo con productos reales del catálogo. */
document.addEventListener('DOMContentLoaded', () => {
  'use strict';
  const { PRODUCTOS, CATEGORIAS, $, $$, tarjeta, escapar, euros, enlaceWhatsApp } = window.MF;
  const deCategoria = slug => PRODUCTOS.filter(p => p.cat === slug && p.stock);

  // Enlaces de WhatsApp con mensaje (data-texto) y número de la tienda
  $$('.js-whatsapp').forEach(a => { a.href = enlaceWhatsApp(a.dataset.texto || 'Hola, tengo una consulta'); });

  // Mosaico: tres columnas de fotos reales (disfraces / piñatas y Reyes / golosinas y fiesta)
  const foto = (p, i) => `<a href="producto.html?id=${p.id}"><img src="${p.img}" alt="${escapar(p.nombre)}" width="324" height="405"${i ? ' loading="lazy"' : ''}></a>`;
  const columnas = [
    deCategoria('disfraces').slice(0, 3),
    [...deCategoria('pinatas').slice(0, 2), deCategoria('navidad')[0]],
    [...deCategoria('golosinas').slice(0, 2), deCategoria('fiesta')[0]],
  ];
  $('#mosaico').innerHTML = columnas.map(c => `<div class="mosaico__col">${c.filter(Boolean).map(foto).join('')}</div>`).join('');

  // Directorio de secciones: nombre grande, foto al pasar el ratón y nº real de artículos en la web actual
  $('#directorio').innerHTML = CATEGORIAS.map((c, i) => {
    const p = deCategoria(c.slug)[(i % 3) + 3] || deCategoria(c.slug)[0];
    return `<li><a href="categoria.html?c=${c.slug}">
        ${p ? `<img src="${p.img}" alt="" loading="lazy" width="150" height="190">` : ''}
        <span class="directorio__nombre">${escapar(c.nombre)}</span>
        ${c.total ? `<span class="directorio__cuenta"><b>${c.total.toLocaleString('es-ES')}</b>artículos</span>` : ''}
      </a></li>`;
  }).join('');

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
     Se añaden copias ocultas (aria-hidden + inert, sin foco) hasta que media
     pista cubra el ancho de la pantalla; la pista tiene dos mitades iguales y
     el CSS la mueve -50 % en bucle. La duración crece con el número de copias
     para que la velocidad sea siempre la misma (24 s por cada 3 reseñas). */
  const carrusel = $('#carrusel-resenas');
  if (carrusel) {
    const pista = $('.carrusel__pista', carrusel);
    const original = $('.resenas__lista', pista);
    const SEGUNDOS_POR_LISTA = 24;
    let porMitad = 0;
    const montar = () => {
      const ancho = original.getBoundingClientRect().width;
      if (!ancho) return;
      const n = Math.max(1, Math.ceil(carrusel.clientWidth / ancho));
      if (n === porMitad) return; // nada que cambiar
      porMitad = n;
      $$('.resenas__lista--copia', pista).forEach(c => c.remove());
      for (let i = 1; i < n * 2; i++) {
        const copia = original.cloneNode(true);
        copia.classList.add('resenas__lista--copia');
        copia.removeAttribute('aria-label');
        copia.setAttribute('aria-hidden', 'true');
        copia.inert = true;
        pista.append(copia);
      }
      pista.style.setProperty('--duracion', `${n * SEGUNDOS_POR_LISTA}s`);
    };
    montar();
    let espera;
    addEventListener('resize', () => { clearTimeout(espera); espera = setTimeout(montar, 200); });

    // Botón Pausar / Reanudar (las animaciones de más de 5 s deben poder pararse)
    const boton = $('.carrusel__pausa', carrusel);
    boton.addEventListener('click', () => {
      const pausado = carrusel.classList.toggle('carrusel--pausado');
      boton.textContent = pausado ? 'Reanudar' : 'Pausar';
    });
  }
});
