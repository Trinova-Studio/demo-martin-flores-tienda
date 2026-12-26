/*! Copyright (c) 2026 Trinova Studio. Todos los derechos reservados. Ver LICENSE. */
/* =====================================================================
   Panel privado de la tienda (panel.html)
   Solo funciona con una cuenta marcada como tienda (perfiles.es_tienda):
   las reglas de la base de datos impiden que otra cuenta vea nada.
   - Pedidos: filtros, búsqueda, datos de contacto y cambio de estado.
   - Clientes: cuentas creadas y nº de pedidos de cada una.
   ===================================================================== */
document.addEventListener('DOMContentLoaded', () => {
  'use strict';
  const { $, $$, escapar, euros, aviso, sinAcentos } = window.MF;
  const C = window.MFCuenta;
  if (!C) return;
  const { sb, estado, ESTADOS } = C;
  const fecha = f => new Date(f).toLocaleString('es-ES', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  const ACTIVOS = ['recibido', 'preparando', 'listo', 'enviado'];
  let pedidos = [], clientes = null;

  $('#panel-entrar').addEventListener('click', e => C.abrirAcceso('entrar', { origen: e.currentTarget }));

  /* ---------- Acceso ---------- */
  let cargado = null;
  function comprobar() {
    $('#panel-cargando').hidden = estado.listo;
    if (!estado.listo) return;
    const esTienda = !!(estado.perfil && estado.perfil.es_tienda);
    $('#panel-fuera').hidden = esTienda;
    $('#panel-dentro').hidden = !esTienda;
    $('#panel-entrar').hidden = !!estado.usuario || !sb;
    $('#panel-fuera-texto').textContent = !sb
      ? 'La base de datos aún no está conectada en esta demo.'
      : estado.usuario
        ? 'Esta cuenta no tiene acceso al panel. Entra con la cuenta de Martín Flores.'
        : 'Entra con la cuenta de Martín Flores para ver los pedidos y los clientes.';
    const id = estado.usuario && estado.usuario.id;
    if (esTienda && cargado !== id) { cargado = id; cargarPedidos(); }
  }
  document.addEventListener('cuenta:cambio', comprobar);
  comprobar();

  /* ---------- Pestañas ---------- */
  const pestanas = $$('[role="tab"]');
  function mostrar(tab) {
    pestanas.forEach(t => {
      const on = t === tab;
      t.setAttribute('aria-selected', String(on));
      t.tabIndex = on ? 0 : -1;
      $('#' + t.getAttribute('aria-controls')).hidden = !on;
    });
    if (tab.id === 'pestana-clientes' && !clientes) cargarClientes();
  }
  pestanas.forEach(t => {
    t.addEventListener('click', () => mostrar(t));
    t.addEventListener('keydown', e => {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      const otra = pestanas[(pestanas.indexOf(t) + 1) % pestanas.length];
      mostrar(otra); otra.focus();
    });
  });

  /* ---------- Pedidos ---------- */
  async function cargarPedidos() {
    $('#panel-pedidos').innerHTML = '<p class="texto-suave">Cargando pedidos…</p>';
    const { data, error } = await sb.from('pedidos').select('*').order('creado', { ascending: false }).limit(500);
    if (error) { $('#panel-pedidos').innerHTML = '<p class="error-campo">No se han podido cargar los pedidos.</p>'; return; }
    pedidos = data;
    pintarCifras();
    pintarPedidos();
  }

  function pintarCifras() {
    const hoy = new Date().toDateString();
    const cuenta = e => pedidos.filter(p => p.estado === e).length;
    const deHoy = pedidos.filter(p => new Date(p.creado).toDateString() === hoy);
    $('#panel-cifras').innerHTML = [
      ['Nuevos', cuenta('recibido')],
      ['Preparando', cuenta('preparando')],
      ['Listos o enviados', cuenta('listo') + cuenta('enviado')],
      ['Hoy', `${deHoy.length} · ${euros(deHoy.reduce((s, p) => s + p.total, 0))}`],
    ].map(([t, n]) => `<div class="cifra"><span>${t}</span><strong>${n}</strong></div>`).join('');
  }

  function pintarPedidos() {
    const filtro = $('#filtro-estado').value;
    const q = sinAcentos($('#filtro-texto').value.trim());
    const lista = pedidos.filter(p =>
      (filtro === 'activos' ? ACTIVOS.includes(p.estado) : !filtro || p.estado === filtro) &&
      (!q || sinAcentos([p.numero, p.nombre, p.telefono, p.email].join(' ')).includes(q)));
    $('#panel-pedidos').innerHTML = lista.length ? lista.map(fichaPedido).join('')
      : '<div class="vacio"><p><strong>No hay pedidos con ese filtro.</strong></p></div>';
  }
  $('#filtro-estado').addEventListener('change', pintarPedidos);
  $('#filtro-texto').addEventListener('input', pintarPedidos);
  $('#recargar').addEventListener('click', cargarPedidos);

  function fichaPedido(p) {
    const opciones = Object.entries(ESTADOS)
      .filter(([k]) => p.entrega === 'envio' ? k !== 'listo' : k !== 'enviado')
      .map(([k, t]) => `<option value="${k}"${k === p.estado ? ' selected' : ''}>${t}</option>`).join('');
    const d = p.direccion;
    const tel = String(p.telefono).replace(/\D/g, '');
    return `<article class="pedido panel pedido--tienda">
      <header class="pedido__cabeza">
        <div>
          <h2 class="pedido__numero">${escapar(p.numero)} <span class="estado estado--${p.estado}">${ESTADOS[p.estado]}</span></h2>
          <p class="texto-suave">${fecha(p.creado)} · ${p.entrega === 'envio' ? 'Envío a domicilio' : 'Recogida en tienda'}${p.usuario ? ' · Cliente con cuenta' : ' · Sin cuenta'}</p>
        </div>
        <div class="campo pedido__estado">
          <label for="estado-${p.id}">Cambiar estado</label>
          <select id="estado-${p.id}" data-estado="${p.id}">${opciones}</select>
        </div>
      </header>
      <div class="pedido__datos">
        <div>
          <h3>Cliente</h3>
          <p><strong>${escapar(p.nombre)}</strong><br>
          <a href="tel:${escapar(p.telefono)}">${escapar(p.telefono)}</a> ·
          <a href="https://wa.me/${tel.length === 9 ? '34' + tel : tel}?text=${encodeURIComponent(`Hola ${p.nombre.split(' ')[0]}, te escribimos de Martín Flores por tu pedido ${p.numero}`)}" target="_blank" rel="noopener">WhatsApp</a><br>
          <a href="mailto:${escapar(p.email)}?subject=${encodeURIComponent('Tu pedido ' + p.numero)}">${escapar(p.email)}</a></p>
          ${d ? `<p>${escapar(d.direccion)}<br>${escapar(d.cp)} ${escapar(d.ciudad)}</p>` : ''}
          ${p.notas ? `<p class="pedido__notas"><strong>Notas:</strong> ${escapar(p.notas)}</p>` : ''}
        </div>
        <div>
          <h3>Artículos</h3>
          <ul class="pedido__lineas">${p.lineas.map(l => `<li><span>${l.cant} × ${escapar(l.nombre)}${l.talla ? ` (talla ${escapar(l.talla)})` : ''}</span><span>${euros(l.precio * l.cant)}</span></li>`).join('')}</ul>
          <p class="pedido__total"><span>Total${p.envio ? ` (envío ${euros(p.envio)})` : ''}</span><strong>${euros(p.total)}</strong></p>
        </div>
      </div>
    </article>`;
  }

  // Cambio de estado: se guarda al momento y el cliente lo ve en «Mis pedidos»
  $('#panel-pedidos').addEventListener('change', async e => {
    const sel = e.target.closest('[data-estado]');
    if (!sel) return;
    const p = pedidos.find(x => x.id === sel.dataset.estado);
    const antes = p.estado;
    sel.disabled = true;
    const { error } = await sb.from('pedidos').update({ estado: sel.value }).eq('id', p.id);
    sel.disabled = false;
    if (error) { sel.value = antes; aviso('No se ha podido cambiar el estado.'); return; }
    p.estado = sel.value;
    aviso(`Pedido ${escapar(p.numero)}: ${ESTADOS[p.estado]}`);
    pintarCifras();
    const etiqueta = sel.closest('.pedido').querySelector('.pedido__numero .estado');
    etiqueta.className = `estado estado--${p.estado}`;
    etiqueta.textContent = ESTADOS[p.estado];
    sel.focus();
  });

  /* ---------- Clientes ---------- */
  async function cargarClientes() {
    const cuerpo = $('#panel-clientes');
    cuerpo.innerHTML = '<tr><td colspan="4">Cargando clientes…</td></tr>';
    const { data, error } = await sb.from('perfiles').select('id, nombre, email, telefono, creado, es_tienda').order('creado', { ascending: false });
    if (error) { cuerpo.innerHTML = '<tr><td colspan="4">No se han podido cargar los clientes.</td></tr>'; return; }
    clientes = data.filter(c => !c.es_tienda);
    const porCliente = pedidos.reduce((m, p) => (p.usuario && m.set(p.usuario, (m.get(p.usuario) || 0) + 1), m), new Map());
    cuerpo.innerHTML = clientes.length ? clientes.map(c => `<tr>
      <td>${escapar(c.nombre || '—')}</td>
      <td><a href="mailto:${escapar(c.email)}">${escapar(c.email)}</a>${c.telefono ? `<br><a href="tel:${escapar(c.telefono)}">${escapar(c.telefono)}</a>` : ''}</td>
      <td>${new Date(c.creado).toLocaleDateString('es-ES')}</td>
      <td>${porCliente.get(c.id) || 0}</td>
    </tr>`).join('') : '<tr><td colspan="4">Todavía no hay clientes con cuenta.</td></tr>';
  }
});
