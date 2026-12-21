/* Carrito y checkout simulado en 3 pasos: carrito → datos → confirmación.
   No hay pasarela de pago: al confirmar se genera un número de pedido y se vacía el carrito. */
document.addEventListener('DOMContentLoaded', () => {
  'use strict';
  const { carrito, porId, ENVIO, $, euros, escapar, enlaceWhatsApp, ICONOS } = window.MF;

  let paso = 1;
  const entrega = () => $('input[name="entrega"]:checked').value;
  const costeEnvio = () => entrega() === 'envio' && carrito.subtotal() < ENVIO.gratisDesde ? ENVIO.coste : 0;

  /* --- Paso 1: líneas del carrito --- */
  function lineaHTML(l, editable) {
    const p = porId.get(l.id);
    return `<li class="linea">
      <img src="${p.img}" alt="" loading="lazy" width="76" height="95">
      <div>
        <a class="linea__nombre" href="producto.html?id=${p.id}">${escapar(p.nombre)}</a>
        <span class="linea__var">${l.talla ? 'Talla ' + escapar(l.talla) + ', ' : ''}${euros(p.precio)} / ud.</span>
        <div class="linea__acciones">
          ${editable ? `<div class="cantidad" role="group" aria-label="Cantidad de ${escapar(p.nombre)}">
            <button type="button" data-cambio="-1" data-id="${p.id}" data-talla="${escapar(l.talla)}" aria-label="Quitar una unidad">−</button>
            <input type="number" min="0" max="99" value="${l.cant}" data-id="${p.id}" data-talla="${escapar(l.talla)}" aria-label="Unidades">
            <button type="button" data-cambio="1" data-id="${p.id}" data-talla="${escapar(l.talla)}" aria-label="Añadir una unidad">+</button>
          </div>
          <button class="quitar" type="button" data-quitar="${p.id}" data-talla="${escapar(l.talla)}">Eliminar<span class="visualmente-oculto"> ${escapar(p.nombre)}</span></button>`
          : `<span class="texto-suave">${l.cant} ud.</span>`}
          <strong>${euros(p.precio * l.cant)}</strong>
        </div>
      </div>
    </li>`;
  }

  function pintar() {
    const lineas = carrito.leer();
    const vacio = !lineas.length;
    $('#lineas').innerHTML = lineas.map(l => lineaHTML(l, true)).join('');
    $('#carrito-vacio').hidden = !vacio;
    $('#resumen').hidden = vacio && paso < 3;
    const sub = carrito.subtotal(), envio = costeEnvio();
    $('#r-subtotal').textContent = euros(sub);
    $('#r-envio').textContent = entrega() === 'recogida' ? 'Recogida gratis' : envio ? euros(envio) : 'Gratis';
    $('#r-total').textContent = euros(sub + envio);
    const falta = ENVIO.gratisDesde - sub;
    $('#aviso-gratis').innerHTML = falta > 0
      ? `Te faltan <strong>${euros(falta)}</strong> para el envío gratis.<div class="barra-progreso" aria-hidden="true"><span style="width:${Math.min(100, sub * 100 / ENVIO.gratisDesde)}%"></span></div>`
      : '<strong style="color:var(--verde)">Envío gratis conseguido</strong><div class="barra-progreso" aria-hidden="true"><span style="width:100%"></span></div>';
    $('#texto-envio').textContent = `${euros(ENVIO.coste)}, gratis desde ${euros(ENVIO.gratisDesde)}.`;
    // Pedido por WhatsApp con el contenido del carrito
    const texto = 'Hola, quiero hacer este pedido:\n' + lineas.map(l => {
      const p = porId.get(l.id);
      return `- ${l.cant} x ${p.nombre}${l.talla ? ' (talla ' + l.talla + ')' : ''}, ref. ${p.id}`;
    }).join('\n') + `\nTotal: ${euros(sub)}`;
    $('#pedir-whatsapp').href = enlaceWhatsApp(texto);
  }

  // Cambiar cantidades y eliminar (delegación de eventos)
  $('#lineas').addEventListener('click', e => {
    const b = e.target.closest('[data-cambio], [data-quitar]');
    if (!b) return;
    const id = +(b.dataset.id || b.dataset.quitar), talla = b.dataset.talla;
    const actual = (carrito.leer().find(l => l.id === id && l.talla === talla) || { cant: 0 }).cant;
    const nueva = b.dataset.quitar ? 0 : actual + +b.dataset.cambio;
    carrito.cambiar(id, talla, nueva);
    window.MF.aviso(nueva ? 'Carrito actualizado' : 'Artículo eliminado del carrito');
    // Devolvemos el foco a un sitio lógico tras repintar
    const mismo = $(`#lineas [data-cambio="${b.dataset.cambio}"][data-id="${id}"][data-talla="${CSS.escape(talla)}"]`);
    (mismo || $('#lineas button') || $('#titulo-paso')).focus();
  });
  $('#lineas').addEventListener('change', e => {
    const i = e.target.closest('input[data-id]');
    if (i) carrito.cambiar(+i.dataset.id, i.dataset.talla, Math.max(0, Math.round(+i.value) || 0));
  });
  document.addEventListener('carrito:cambio', pintar);

  /* --- Navegación entre pasos --- */
  function irA(n) {
    paso = n;
    $('#vista-carrito').hidden = n !== 1;
    $('#vista-datos').hidden = n !== 2;
    $('#checkout').hidden = n === 3;
    $('#vista-confirmacion').hidden = n !== 3;
    $('#continuar').hidden = n !== 1;
    $('#pedir-whatsapp').hidden = n !== 1;
    [1, 2, 3].forEach(i => {
      const li = $('#paso-' + i);
      li.classList.toggle('hecho', i < n);
      if (i === n) li.setAttribute('aria-current', 'step'); else li.removeAttribute('aria-current');
    });
    const titulos = { 1: 'Tu carrito', 2: 'Tus datos', 3: 'Pedido confirmado' };
    $('#titulo-paso').textContent = titulos[n];
    document.title = `${titulos[n]} | Martín Flores, tienda de fiestas en Triana`;
    $('#titulo-paso').focus();
    scrollTo({ top: 0, behavior: 'smooth' });
    pintar();
  }
  $('#continuar').addEventListener('click', () => irA(2));
  $('#volver').addEventListener('click', () => irA(1));

  // Mostrar la dirección solo con envío a domicilio
  $('#form-datos').addEventListener('change', e => {
    if (e.target.name !== 'entrega') return;
    $('#bloque-direccion').hidden = entrega() !== 'envio';
    pintar();
  });

  /* --- Paso 2: validación básica --- */
  const reglas = {
    nombre: v => v.trim().split(/\s+/).length >= 2 || 'Escribe tu nombre y al menos un apellido.',
    telefono: v => /^(\+34\s?)?[6789]\d{2}\s?\d{3}\s?\d{3}$/.test(v.trim()) || 'Escribe un teléfono español válido (9 cifras).',
    email: v => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.trim()) || 'Escribe un correo válido, por ejemplo nombre@correo.es.',
    direccion: v => entrega() !== 'envio' || v.trim().length >= 5 || 'Escribe la dirección completa.',
    cp: v => entrega() !== 'envio' || /^(0[1-9]|[1-4]\d|5[0-2])\d{3}$/.test(v.trim()) || 'El código postal tiene 5 cifras (p. ej. 41010).',
    ciudad: v => entrega() !== 'envio' || v.trim().length >= 2 || 'Escribe la población.',
  };
  function validarCampo(id) {
    const campo = $('#' + id), r = reglas[id](campo.value), msg = $('#e-' + id);
    const ok = r === true;
    campo.setAttribute('aria-invalid', !ok);
    msg.hidden = ok;
    msg.textContent = ok ? '' : r;
    return ok;
  }
  // Validar al salir de cada campo (solo si ya se ha escrito algo)
  Object.keys(reglas).forEach(id => $('#' + id).addEventListener('blur', e => { if (e.target.value) validarCampo(id); }));

  $('#form-datos').addEventListener('submit', e => {
    e.preventDefault();
    const malos = Object.keys(reglas).filter(id => !validarCampo(id));
    const acepto = $('#acepto').checked;
    $('#e-acepto').hidden = acepto;
    $('#e-acepto').textContent = acepto ? '' : 'Necesitamos que aceptes la política de privacidad.';
    $('#acepto').setAttribute('aria-invalid', !acepto);
    if (malos.length || !acepto) { (malos.length ? $('#' + malos[0]) : $('#acepto')).focus(); return; }
    confirmar();
  });

  /* --- Paso 3: confirmación --- */
  function confirmar() {
    const lineas = carrito.leer();
    const total = carrito.subtotal() + costeEnvio();
    const numero = 'MF-' + Date.now().toString().slice(-6);
    $('#numero-pedido').textContent = numero;
    $('#correo-pedido').textContent = $('#email').value.trim();
    $('#siguiente-paso').textContent = entrega() === 'recogida'
      ? 'Te escribiremos por WhatsApp cuando esté listo para recoger en Calle Pureza, 74.'
      : 'Lo preparamos en la tienda y te avisamos cuando salga hacia tu casa.';
    $('#lineas-confirmadas').innerHTML = lineas.map(l => lineaHTML(l, false)).join('');
    $('#total-confirmado').textContent = euros(total);
    $('#icono-ok').innerHTML = ICONOS.ok;
    $('#whatsapp-pedido').href = enlaceWhatsApp(`Hola, os escribo por mi pedido ${numero}`);
    carrito.vaciar();
    irA(3);
  }

  irA(1);
  // Al entrar, el foco no debe saltar al título: lo devolvemos al principio
  document.activeElement.blur();
  scrollTo(0, 0);
});
