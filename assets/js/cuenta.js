/*! Copyright (c) 2026 Trinova Studio. Todos los derechos reservados. Ver LICENSE. */
/* =====================================================================
   Página «Mi cuenta» (cuenta.html)
   Secciones por ancla: #datos, #pedidos, #favoritos, #direcciones.
   Usa window.MFCuenta (cuentas.js) y window.MF (app.js).
   ===================================================================== */
document.addEventListener('DOMContentLoaded', () => {
  'use strict';
  const { $, $$, escapar, euros, porId, tarjeta, aviso, ICONOS } = window.MF;
  const C = window.MFCuenta;
  if (!C) return;
  const { sb, estado, ESTADOS } = C;
  const SECCIONES = ['datos', 'pedidos', 'favoritos', 'direcciones'];
  const fecha = f => new Date(f).toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric' });

  // Botones «Entrar» / «Crear cuenta» de la vista sin sesión
  $$('[data-abrir-acceso]').forEach(b => b.addEventListener('click', () => C.abrirAcceso(b.dataset.abrirAcceso, { origen: b })));

  /* ---------- Mostrar la vista que toca ---------- */
  function pintarVista() {
    $('#cuenta-cargando').hidden = estado.listo;
    if (!estado.listo) return;
    const dentro = !!estado.usuario;
    $('#cuenta-fuera').hidden = dentro;
    $('#cuenta-dentro').hidden = !dentro;
    if (!sb) {
      $('#titulo-fuera').textContent = 'Las cuentas aún no están conectadas';
      $('#cuenta-fuera p').textContent = 'En esta demo todavía no se ha conectado la base de datos. Cuando se conecte, aquí verás tus datos, pedidos, favoritos y direcciones.';
      $('#cuenta-fuera .acciones').hidden = true;
    }
    if (dentro) irA(seccionDelHash(), false);
  }

  const seccionDelHash = () => { const h = location.hash.slice(1); return SECCIONES.includes(h) ? h : 'datos'; };
  let actual = null;
  function irA(nombre, enfocar) {
    SECCIONES.forEach(s => { $('#seccion-' + s).hidden = s !== nombre; });
    $$('[data-seccion]').forEach(a => {
      if (a.dataset.seccion === nombre) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    });
    document.title = `${$('#t-' + nombre).textContent} | Martín Flores`;
    if (enfocar) $('#t-' + nombre).focus();
    if (nombre !== actual || enfocar) CARGAS[nombre]();
    actual = nombre;
  }
  window.addEventListener('hashchange', () => { if (estado.usuario) irA(seccionDelHash(), true); });

  /* ---------- Mis datos ---------- */
  function cargarDatos() {
    const p = estado.perfil || {};
    const meta = estado.usuario.user_metadata || {};
    $('#p-nombre').value = p.nombre || meta.nombre || meta.full_name || '';
    $('#p-telefono').value = p.telefono || '';
    $('#p-email').value = estado.usuario.email || '';
    // Quien entró solo con Google no tiene contraseña en la tienda
    const conClave = (estado.usuario.identities || []).some(i => i.provider === 'email') || estado.usuario.app_metadata?.provider === 'email';
    $('#clave-texto').textContent = conClave
      ? 'Puedes elegir una contraseña nueva cuando quieras.'
      : 'Entras con Google. Si quieres, también puedes crear una contraseña para entrar con tu correo.';
    $('#cambiar-clave').textContent = conClave ? 'Cambiar contraseña' : 'Crear contraseña';
  }

  $('#form-perfil').addEventListener('submit', async e => {
    e.preventDefault();
    const nombre = $('#p-nombre').value.trim(), telefono = $('#p-telefono').value.trim();
    const err = $('#e-perfil');
    const fallo = nombre.length < 2 ? 'Escribe tu nombre.'
      : telefono && !/^(\+34\s?)?[6789]\d{2}\s?\d{3}\s?\d{3}$/.test(telefono) ? 'Escribe un teléfono español válido (9 cifras).' : '';
    err.hidden = !fallo; err.textContent = fallo;
    if (fallo) return;
    const b = $('button[type="submit"]', e.target);
    b.disabled = true;
    const { error } = await C.guardarPerfil({ nombre, telefono: telefono || null });
    b.disabled = false;
    if (error) { err.hidden = false; err.textContent = C.traducir(error); return; }
    aviso('Datos guardados');
  });

  $('#cambiar-clave').addEventListener('click', e => C.abrirAcceso('nueva-clave', { origen: e.currentTarget }));

  $('#borrar-cuenta').addEventListener('click', async e => {
    const ok = confirm('¿Seguro que quieres borrar tu cuenta?\n\nSe borrarán tus datos, direcciones, favoritos y carrito. No se puede deshacer.');
    if (!ok) return;
    e.currentTarget.disabled = true;
    const { error } = await sb.rpc('borrar_mi_cuenta');
    if (error) { e.currentTarget.disabled = false; aviso('No se ha podido borrar la cuenta. Inténtalo más tarde.'); return; }
    await sb.auth.signOut();
    localStorage.removeItem('mf-carrito');
    alert('Tu cuenta se ha borrado. Gracias por haber comprado en Martín Flores.');
    location.href = 'index.html';
  });

  /* ---------- Mis pedidos ---------- */
  // Recogida: recibido → preparando → listo → entregado. Envío: … → enviado → entregado.
  const RECORRIDO = {
    recogida: ['recibido', 'preparando', 'listo', 'entregado'],
    envio: ['recibido', 'preparando', 'enviado', 'entregado'],
  };

  function lineaPedido(l) {
    const p = porId.get(l.id);
    const nombre = (p && p.nombre) || l.nombre || 'Artículo';
    return `<li class="linea">
      ${p ? `<img src="${p.img}" alt="" loading="lazy" width="76" height="95">` : '<span></span>'}
      <div>
        ${p ? `<a class="linea__nombre" href="producto.html?id=${p.id}">${escapar(nombre)}</a>` : `<span class="linea__nombre">${escapar(nombre)}</span>`}
        <span class="linea__var">${l.talla ? 'Talla ' + escapar(l.talla) + ', ' : ''}${l.cant} ud. × ${euros(l.precio)}</span>
      </div>
    </li>`;
  }

  function tarjetaPedido(p) {
    const pasos = RECORRIDO[p.entrega] || RECORRIDO.recogida;
    const i = pasos.indexOf(p.estado);
    const cancelado = p.estado === 'cancelado';
    const unidades = p.lineas.reduce((n, l) => n + l.cant, 0);
    return `<article class="pedido panel">
      <header class="pedido__cabeza">
        <div>
          <h3 class="pedido__numero">Pedido ${escapar(p.numero)}</h3>
          <p class="texto-suave">${fecha(p.creado)} · ${unidades} ${unidades === 1 ? 'artículo' : 'artículos'} · ${p.entrega === 'envio' ? 'Envío a domicilio' : 'Recogida en tienda'}</p>
        </div>
        <span class="estado estado--${p.estado}">${ESTADOS[p.estado] || p.estado}</span>
      </header>
      ${cancelado ? '<p class="pedido__cancelado">Este pedido se ha cancelado. Si tienes dudas, escríbenos por WhatsApp.</p>' : `
      <ol class="seguimiento" aria-label="Seguimiento del pedido">
        ${pasos.map((s, n) => `<li class="${n < i ? 'hecho' : n === i ? 'actual' : ''}"${n === i ? ' aria-current="step"' : ''}>${ESTADOS[s]}</li>`).join('')}
      </ol>`}
      <details class="pedido__detalle">
        <summary>Ver artículos</summary>
        <ul class="lineas">${p.lineas.map(lineaPedido).join('')}</ul>
      </details>
      <p class="pedido__total"><span>Total</span><strong>${euros(p.total)}</strong></p>
    </article>`;
  }

  async function cargarPedidos() {
    const caja = $('#lista-pedidos');
    caja.innerHTML = '<p class="texto-suave">Cargando pedidos…</p>';
    const { data, error } = await sb.from('pedidos').select('*').order('creado', { ascending: false });
    if (error) { caja.innerHTML = '<p class="error-campo">No se han podido cargar tus pedidos. Recarga la página.</p>'; return; }
    caja.innerHTML = data.length ? data.map(tarjetaPedido).join('') : `
      <div class="vacio"><p><strong>Todavía no has hecho ningún pedido.</strong></p>
      <p class="texto-suave">Si compraste sin entrar con este mismo correo, aparecerá aquí.</p>
      <a class="boton boton--principal" href="categoria.html">Ir a la tienda</a></div>`;
  }

  /* ---------- Mis favoritos ---------- */
  function cargarFavoritos() {
    const lista = $('#lista-favoritos');
    const productos = [...estado.favoritos].map(id => porId.get(id)).filter(Boolean);
    lista.innerHTML = productos.length ? productos.map(tarjeta).join('') : `
      <li class="vacio"><p><strong>Aún no tienes favoritos.</strong></p>
      <p class="texto-suave">Pulsa el corazón ${ICONOS.corazon.replace('<svg', '<svg width="18" height="18" style="vertical-align:-3px"')} de cualquier producto para guardarlo aquí.</p>
      <a class="boton boton--principal" href="categoria.html">Ir a la tienda</a></li>`;
  }
  // Si se quita un favorito desde esta misma página, se repinta la lista
  document.addEventListener('cuenta:cambio', () => { if (actual === 'favoritos' && estado.usuario) cargarFavoritos(); });

  /* ---------- Mis direcciones ---------- */
  let direcciones = [], editando = null;

  async function cargarDirecciones() {
    const { data, error } = await sb.from('direcciones').select('*').order('principal', { ascending: false }).order('creado');
    if (error) { $('#lista-direcciones').innerHTML = '<li class="error-campo">No se han podido cargar tus direcciones.</li>'; return; }
    direcciones = data;
    $('#lista-direcciones').innerHTML = data.length ? data.map(d => `
      <li class="direccion panel">
        <p class="direccion__nombre"><strong>${escapar(d.etiqueta || 'Dirección')}</strong>${d.principal ? ' <span class="estado estado--principal">Principal</span>' : ''}</p>
        <p>${escapar(d.nombre)}<br>${escapar(d.direccion)}<br>${escapar(d.cp)} ${escapar(d.ciudad)}${d.telefono ? '<br>Tel. ' + escapar(d.telefono) : ''}</p>
        <div class="acciones">
          <button class="boton boton--borde boton--peq" type="button" data-editar="${d.id}">Editar<span class="visualmente-oculto"> ${escapar(d.etiqueta || d.direccion)}</span></button>
          <button class="quitar" type="button" data-borrar="${d.id}">Eliminar<span class="visualmente-oculto"> ${escapar(d.etiqueta || d.direccion)}</span></button>
        </div>
      </li>`).join('') : '<li class="texto-suave">Aún no tienes direcciones guardadas. Se guardan también al hacer un pedido con envío.</li>';
  }

  function abrirFormDireccion(d) {
    editando = d ? d.id : null;
    const f = $('#form-direccion');
    $('#t-form-direccion').textContent = d ? 'Editar dirección' : 'Nueva dirección';
    $('#d-etiqueta').value = (d && d.etiqueta) || '';
    $('#d-nombre').value = (d && d.nombre) || (estado.perfil && estado.perfil.nombre) || '';
    $('#d-direccion').value = (d && d.direccion) || '';
    $('#d-cp').value = (d && d.cp) || '';
    $('#d-ciudad').value = (d && d.ciudad) || '';
    $('#d-telefono').value = (d && d.telefono) || '';
    $('#d-principal').checked = d ? d.principal : !direcciones.length;
    $('#e-direccion').hidden = true;
    f.hidden = false;
    $('#nueva-direccion').hidden = true;
    $('#d-etiqueta').focus();
  }
  function cerrarFormDireccion() {
    $('#form-direccion').hidden = true;
    $('#nueva-direccion').hidden = false;
    $('#nueva-direccion').focus();
  }

  $('#nueva-direccion').addEventListener('click', () => abrirFormDireccion(null));
  $('#cancelar-direccion').addEventListener('click', cerrarFormDireccion);
  $('#lista-direcciones').addEventListener('click', async e => {
    const ed = e.target.closest('[data-editar]'), bo = e.target.closest('[data-borrar]');
    if (ed) abrirFormDireccion(direcciones.find(d => d.id === ed.dataset.editar));
    if (bo && confirm('¿Eliminar esta dirección?')) {
      const { error } = await sb.from('direcciones').delete().eq('id', bo.dataset.borrar);
      aviso(error ? 'No se ha podido eliminar.' : 'Dirección eliminada');
      await cargarDirecciones();
      $('#nueva-direccion').focus();
    }
  });

  $('#form-direccion').addEventListener('submit', async e => {
    e.preventDefault();
    const d = {
      etiqueta: $('#d-etiqueta').value.trim() || null,
      nombre: $('#d-nombre').value.trim(),
      direccion: $('#d-direccion').value.trim(),
      cp: $('#d-cp').value.trim(),
      ciudad: $('#d-ciudad').value.trim(),
      telefono: $('#d-telefono').value.trim() || null,
      principal: $('#d-principal').checked,
    };
    const fallo = d.nombre.length < 2 ? 'Escribe quién recibe el pedido.'
      : d.direccion.length < 5 ? 'Escribe la dirección completa.'
      : !/^(0[1-9]|[1-4]\d|5[0-2])\d{3}$/.test(d.cp) ? 'El código postal tiene 5 cifras (p. ej. 41010).'
      : d.ciudad.length < 2 ? 'Escribe la población.' : '';
    const err = $('#e-direccion');
    err.hidden = !fallo; err.textContent = fallo;
    if (fallo) return;
    // Solo una dirección principal
    if (d.principal) await sb.from('direcciones').update({ principal: false }).eq('usuario', estado.usuario.id).neq('id', editando || '00000000-0000-0000-0000-000000000000');
    const { error } = editando
      ? await sb.from('direcciones').update(d).eq('id', editando)
      : await sb.from('direcciones').insert(d);
    if (error) { err.hidden = false; err.textContent = C.traducir(error); return; }
    aviso(editando ? 'Dirección actualizada' : 'Dirección guardada');
    await cargarDirecciones();
    cerrarFormDireccion();
  });

  const CARGAS = { datos: cargarDatos, pedidos: cargarPedidos, favoritos: cargarFavoritos, direcciones: cargarDirecciones };

  /* ---------- Arranque ---------- */
  let usuarioPintado;
  document.addEventListener('cuenta:cambio', () => {
    const id = estado.usuario && estado.usuario.id;
    if (id === usuarioPintado && estado.listo) { if (actual === 'datos' && id) cargarDatos(); return; }
    usuarioPintado = id;
    actual = null;
    pintarVista();
  });
  pintarVista();
});
