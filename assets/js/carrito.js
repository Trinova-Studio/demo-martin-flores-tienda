/*! Copyright (c) 2026 Trinova Studio. Todos los derechos reservados. Ver LICENSE. */
/* Carrito y checkout en 3 pasos: carrito → datos → confirmación.
   No hay pasarela de pago (demo). Al confirmar, el pedido se guarda en Supabase
   (con o sin cuenta; si no hay cuenta, teléfono y correo son obligatorios para
   poder contactar). Con sesión, los datos se rellenan solos y la dirección se
   guarda en la cuenta. Sin sesión, al final se ofrece crear la cuenta: el pedido
   se une a ella al entrar (mismo correo).
   CAPTCHA: si config.js tiene la clave «turnstile», en el paso 2 sale el
   recuadro de Cloudflare Turnstile y sin él no se puede confirmar; el token
   viaja con el pedido y lo comprueba la función de Supabase «crear-pedido». */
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
    if (n === 2) pintarCaptcha();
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
    if (captcha.clave && !captcha.token) {
      errorCaptcha(captcha.fallo ? 'No se ha podido cargar la comprobación. Recarga la página o haz el pedido por WhatsApp.' : 'Espera un momento a que termine la comprobación de seguridad (o márcala si te la pide).');
      return;
    }
    confirmar();
  });

  /* --- CAPTCHA (Cloudflare Turnstile) ---
     Se carga solo en el paso 2 y si hay clave. Casi siempre se resuelve solo
     (sin hacer nada); a veces pide marcar una casilla. Cada token vale para
     un pedido: tras usarlo se pide otro. */
  const captcha = { clave: (window.MFCuenta && window.MFCuenta.CAPTCHA) || '', token: '', id: null, fallo: false };
  const errorCaptcha = texto => { const e = $('#e-captcha'); e.hidden = !texto; e.textContent = texto || ''; };
  let cargaCaptcha = null;
  function cargarTurnstile() {
    if (window.turnstile) return Promise.resolve();
    if (!cargaCaptcha) cargaCaptcha = new Promise((ok, mal) => {
      const s = document.createElement('script');
      s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
      s.async = true;
      s.onload = ok;
      s.onerror = mal;
      document.head.append(s);
    });
    return cargaCaptcha;
  }
  async function pintarCaptcha() {
    if (!captcha.clave || captcha.id !== null) return;
    $('#captcha-pedido').hidden = false;
    captcha.id = 'cargando';
    try { await cargarTurnstile(); } catch (e) { captcha.fallo = true; captcha.id = null; errorCaptcha('No se ha podido cargar la comprobación de seguridad. Revisa tu conexión o haz el pedido por WhatsApp.'); return; }
    captcha.id = window.turnstile.render($('#captcha-pedido .captcha__widget'), {
      sitekey: captcha.clave,
      language: 'es',
      action: 'pedido',
      callback: t => { captcha.token = t; captcha.fallo = false; errorCaptcha(''); },
      'expired-callback': () => { captcha.token = ''; },
      'error-callback': () => { captcha.token = ''; captcha.fallo = true; return false; },
    });
  }
  function nuevoCaptcha() {
    captcha.token = '';
    if (window.turnstile && typeof captcha.id === 'string' && captcha.id !== 'cargando') window.turnstile.reset(captcha.id);
  }

  /* --- Con cuenta: rellenar los datos al llegar al paso 2 --- */
  const C = window.MFCuenta;
  let rellenado = false;
  async function rellenarDatos() {
    if (!C || !C.estado.usuario || rellenado) return;
    rellenado = true;
    const { estado, sb } = C;
    const meta = estado.usuario.user_metadata || {};
    const poner = (id, v) => { const c = $('#' + id); if (c && !c.value && v) c.value = v; };
    poner('nombre', (estado.perfil && estado.perfil.nombre) || meta.nombre || meta.full_name);
    poner('telefono', estado.perfil && estado.perfil.telefono);
    poner('email', estado.usuario.email);
    const { data } = await sb.from('direcciones').select('*').order('principal', { ascending: false }).limit(1);
    const d = data && data[0];
    if (d) { poner('direccion', d.direccion); poner('cp', d.cp); poner('ciudad', d.ciudad); }
  }
  document.addEventListener('cuenta:cambio', () => {
    if (paso === 2) rellenarDatos();
    // Si crea la cuenta o entra desde la confirmación, el pedido ya queda en su cuenta
    if (paso === 3 && C.estado.usuario && !$('#oferta-cuenta').hidden) {
      $('#oferta-cuenta').hidden = true;
      $('#oferta-guardado').hidden = false;
    }
  });
  $('#continuar').addEventListener('click', rellenarDatos);

  /* --- Paso 3: confirmación --- */
  async function confirmar() {
    const lineas = carrito.leer();
    const sub = carrito.subtotal(), envio = costeEnvio(), total = sub + envio;
    const numero = C ? C.nuevoNumeroPedido() : 'MF-' + Date.now().toString().slice(-6);
    const v = id => $('#' + id).value.trim();
    const conEnvio = entrega() === 'envio';

    // Guardar el pedido (si hay base de datos conectada)
    const boton = $('#form-datos button[type="submit"]');
    boton.disabled = true;
    boton.textContent = 'Enviando pedido…';
    const r = C ? await C.guardarPedido({
      numero, nombre: v('nombre'), email: v('email'), telefono: v('telefono'),
      entrega: entrega(),
      direccion: conEnvio ? { direccion: v('direccion'), cp: v('cp'), ciudad: v('ciudad') } : null,
      notas: v('notas') || null,
      lineas: lineas.map(l => { const p = porId.get(l.id); return { id: l.id, nombre: p.nombre, talla: l.talla, cant: l.cant, precio: p.precio }; }),
      subtotal: sub, envio, total,
    }, captcha.token) : { ok: false, sinConexion: true };
    boton.disabled = false;
    boton.textContent = 'Confirmar pedido';
    if (captcha.clave) nuevoCaptcha(); // el token ya se ha gastado
    if (r.captcha) {
      errorCaptcha('La comprobación de seguridad ha caducado. Espera a que se vuelva a completar y pulsa otra vez «Confirmar pedido».');
      return;
    }
    if (!r.ok && !r.sinConexion) {
      $('#e-acepto').hidden = false;
      $('#e-acepto').textContent = 'No hemos podido enviar el pedido. Revisa tu conexión y vuelve a probar, o hazlo por WhatsApp.';
      return;
    }

    // Con cuenta: guardar teléfono y dirección para la próxima vez
    const dentro = C && C.estado.usuario;
    if (r.ok && dentro) {
      if (!(C.estado.perfil && C.estado.perfil.telefono)) C.guardarPerfil({ telefono: v('telefono') });
      if (conEnvio) {
        const { data } = await C.sb.from('direcciones').select('id').eq('direccion', v('direccion')).eq('cp', v('cp')).limit(1);
        if (!data || !data.length) {
          const { count } = await C.sb.from('direcciones').select('id', { count: 'exact', head: true });
          await C.sb.from('direcciones').insert({ nombre: v('nombre'), telefono: v('telefono'), direccion: v('direccion'), cp: v('cp'), ciudad: v('ciudad'), principal: !count });
        }
      }
    }
    // Sin cuenta: ofrecer crearla (el pedido se une al entrar con el mismo correo)
    const oferta = $('#oferta-cuenta');
    oferta.hidden = !(r.ok && !dentro);
    $('#oferta-guardado').hidden = !(r.ok && dentro);
    $('#oferta-crear').onclick = e => C.abrirAcceso('registro', {
      email: v('email'), nombre: v('nombre'), origen: e.currentTarget,
      motivo: 'Crea tu cuenta con este mismo correo y tu pedido quedará guardado en ella.',
    });
    $('#oferta-entrar').onclick = e => C.abrirAcceso('entrar', { email: v('email'), origen: e.currentTarget });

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
