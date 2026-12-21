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
});
