/*! Copyright (c) 2026 Trinova Studio. Todos los derechos reservados. Ver LICENSE. */
/* =====================================================================
   Cuentas de cliente (Supabase) — en todas las páginas
   - Botón con el busto de una persona en la cabecera:
       · sin sesión → ventana emergente para entrar o crear cuenta
         (correo + contraseña con confirmación por correo, o Google);
       · con sesión → desplegable: mis datos, pedidos, favoritos,
         direcciones, panel de la tienda (si es la tienda) y salir.
   - Carrito guardado en la cuenta: al entrar se une con el del navegador
     y cada cambio se sube (con una pequeña espera).
   - Favoritos: corazón en tarjetas y fichas.
   - Pedidos: los guarda (también sin cuenta) y, al entrar, une a la cuenta
     los pedidos hechos como invitado con el mismo correo.
   API para otras páginas: window.MFCuenta.
   Depende de app.js (window.MF), config.js y supabase-js (CDN).
   Si no hay configuración, todo sigue funcionando sin cuentas.
   ===================================================================== */
(function () {
  'use strict';
  const MF = window.MF;
  if (!MF) return;
  const { $, $$, escapar, aviso, carrito, porId, ICONOS } = MF;

  const CONF = window.MF_SUPABASE || {};
  const sb = CONF.url && CONF.clave && window.supabase
    ? window.supabase.createClient(CONF.url, CONF.clave, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } })
    : null;
  const BASE = new URL('.', location.href).href;   // carpeta de la web: vale en local y en GitHub Pages
  const hashInicial = location.hash;               // Supabase lo limpia al leer la sesión del enlace

  const ICONO_BUSTO = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="8" r="4.2"/><path d="M3.8 21c.6-4.4 4-7.2 8.2-7.2s7.6 2.8 8.2 7.2"/></svg>';
  const ICONO_GOOGLE = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="#4285F4" d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.4h6.5a5.6 5.6 0 0 1-2.4 3.6v3h3.9c2.2-2.1 3.5-5.1 3.5-8.7Z"/><path fill="#34A853" d="M12 24c3.2 0 6-1.1 7.9-2.9l-3.9-3c-1.1.7-2.4 1.2-4 1.2-3.1 0-5.7-2.1-6.6-4.9H1.4v3.1A12 12 0 0 0 12 24Z"/><path fill="#FBBC05" d="M5.4 14.4a7.2 7.2 0 0 1 0-4.7V6.6h-4a12 12 0 0 0 0 10.8l4-3Z"/><path fill="#EA4335" d="M12 4.8c1.7 0 3.3.6 4.5 1.8l3.4-3.4A12 12 0 0 0 1.4 6.6l4 3.1C6.3 6.9 8.9 4.8 12 4.8Z"/></svg>';

  const estado = { conectado: !!sb, usuario: null, perfil: null, favoritos: new Set(), listo: false };
  let resolverListo;
  const listo = new Promise(r => { resolverListo = r; });
  const emitir = () => document.dispatchEvent(new CustomEvent('cuenta:cambio', { detail: estado }));
  const uid = () => estado.usuario && estado.usuario.id;
  const nombreCorto = () => {
    const meta = (estado.usuario && estado.usuario.user_metadata) || {};
    return String((estado.perfil && estado.perfil.nombre) || meta.nombre || meta.full_name || (estado.usuario && estado.usuario.email) || '').split(/[\s@]/)[0];
  };
  const correoValido = v => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.trim());

  /* ---------- Errores de Supabase, en español y sin tecnicismos ---------- */
  function traducir(error) {
    const m = String((error && (error.message || error.error_description)) || error || '');
    if (/invalid login credentials/i.test(m)) return 'Correo o contraseña incorrectos.';
    if (/email not confirmed/i.test(m)) return 'Aún no has confirmado tu correo. Busca el mensaje que te enviamos (mira también en spam).';
    if (/already (been )?registered|already exists/i.test(m)) return 'Ya hay una cuenta con ese correo. Entra o recupera tu contraseña.';
    if (/password.*(at least|characters|short)/i.test(m)) return 'La contraseña debe tener al menos 8 caracteres.';
    if (/weak|pwned|leaked/i.test(m)) return 'Esa contraseña es demasiado fácil o ha salido en alguna filtración. Elige otra.';
    if (/rate limit|too many|security purposes/i.test(m)) return 'Demasiados intentos seguidos. Espera unos minutos y vuelve a probar.';
    if (/provider is not enabled|unsupported provider/i.test(m)) return 'El acceso con Google aún no está activado. De momento, entra con tu correo.';
    if (/different from the old|same password/i.test(m)) return 'La contraseña nueva tiene que ser distinta de la anterior.';
    if (/failed to fetch|network|load failed/i.test(m)) return 'No hay conexión. Revisa internet y vuelve a probar.';
    return 'No se ha podido completar. Inténtalo de nuevo en un momento.';
  }

  /* =====================================================================
     Botón de la cabecera y desplegable
     ===================================================================== */
  function pintarBoton() {
    const fila = $('.cabecera__fila');
    if (!fila || $('.cuenta', fila)) return;
    const caja = document.createElement('div');
    caja.className = 'cuenta';
    caja.innerHTML = `
      <button class="icono-btn cuenta__boton" type="button" aria-haspopup="dialog" aria-label="Entrar o crear cuenta">${ICONO_BUSTO}<span class="cuenta__inicial" aria-hidden="true" hidden></span></button>
      <div class="cuenta__menu" id="cuenta-menu" hidden>
        <p class="cuenta__hola"></p>
        <ul>
          <li><a href="cuenta.html#datos">Mis datos</a></li>
          <li><a href="cuenta.html#pedidos">Mis pedidos</a></li>
          <li><a href="cuenta.html#favoritos">Mis favoritos <span class="cuenta__num" data-num-favoritos></span></a></li>
          <li><a href="cuenta.html#direcciones">Mis direcciones</a></li>
          <li class="cuenta__tienda" hidden><a href="panel.html">Panel de la tienda</a></li>
          <li><button class="cuenta__salir" type="button">Cerrar sesión</button></li>
        </ul>
      </div>`;
    fila.insertBefore(caja, $('a[href="carrito.html"]', fila));

    const boton = $('.cuenta__boton', caja), menu = $('.cuenta__menu', caja);
    const abrirMenu = abierto => {
      menu.hidden = !abierto;
      boton.setAttribute('aria-expanded', String(abierto));
      if (abierto) $('a', menu).focus();
    };
    boton.addEventListener('click', () => {
      if (!estado.usuario) abrirAcceso('entrar', { origen: boton });
      else abrirMenu(menu.hidden);
    });
    document.addEventListener('click', e => { if (!menu.hidden && !caja.contains(e.target)) abrirMenu(false); });
    caja.addEventListener('keydown', e => { if (e.key === 'Escape' && !menu.hidden) { abrirMenu(false); boton.focus(); } });
    caja.addEventListener('focusout', e => { if (!menu.hidden && e.relatedTarget && !caja.contains(e.relatedTarget)) abrirMenu(false); });
    $('.cuenta__salir', caja).addEventListener('click', salir);
  }

  function actualizarBoton() {
    const caja = $('.cuenta');
    if (!caja) return;
    const boton = $('.cuenta__boton', caja), inicial = $('.cuenta__inicial', caja);
    if (estado.usuario) {
      const n = nombreCorto();
      // Botón que despliega un menú (patrón «disclosure»)
      boton.removeAttribute('aria-haspopup');
      boton.setAttribute('aria-controls', 'cuenta-menu');
      if (!boton.hasAttribute('aria-expanded')) boton.setAttribute('aria-expanded', 'false');
      boton.setAttribute('aria-label', `Tu cuenta${n ? ', ' + n : ''}`);
      boton.classList.add('cuenta__boton--dentro');
      inicial.textContent = (n[0] || '·').toUpperCase();
      inicial.hidden = false;
      $('.cuenta__hola', caja).innerHTML = `Hola, <b>${escapar(n)}</b><span>${escapar(estado.usuario.email || '')}</span>`;
      $('.cuenta__tienda', caja).hidden = !(estado.perfil && estado.perfil.es_tienda);
    } else {
      boton.setAttribute('aria-haspopup', 'dialog');
      boton.removeAttribute('aria-controls');
      boton.removeAttribute('aria-expanded');
      boton.setAttribute('aria-label', 'Entrar o crear cuenta');
      boton.classList.remove('cuenta__boton--dentro');
      inicial.hidden = true;
      $('.cuenta__menu', caja).hidden = true;
    }
  }

  /* =====================================================================
     Ventana emergente: entrar, crear cuenta, recuperar y nueva contraseña
     ===================================================================== */
  let dlg;
  const TITULOS = { entrar: 'Entra en tu cuenta', registro: 'Crea tu cuenta', recuperar: 'Recupera tu contraseña', 'nueva-clave': 'Elige una contraseña nueva' };

  function campo(id, etiqueta, tipo, auto, extra = '') {
    return `<div class="campo"><label for="${id}">${etiqueta}</label><input id="${id}" type="${tipo}" autocomplete="${auto}" ${extra}></div>`;
  }

  function crearModal() {
    dlg = document.createElement('dialog');
    window.MF.fondoQuieto(dlg);
    dlg.id = 'acceso';
    dlg.className = 'modal acceso';
    dlg.setAttribute('aria-labelledby', 'acceso-titulo');
    dlg.innerHTML = `
      <button class="icono-btn modal__cerrar" type="button" aria-label="Cerrar">${ICONOS.cerrar}</button>
      <div class="acceso__cuerpo">
        <h2 class="acceso__titulo" id="acceso-titulo">Tu cuenta</h2>
        <p class="acceso__motivo" hidden></p>
        <p class="acceso__aviso"${sb ? ' hidden' : ''}>Las cuentas todavía no están conectadas a la base de datos en esta demo.</p>
        <div class="acceso__pestanas" role="tablist" aria-label="Entrar o crear cuenta">
          <button type="button" role="tab" id="pestana-entrar" aria-controls="form-entrar" data-vista="entrar">Entrar</button>
          <button type="button" role="tab" id="pestana-registro" aria-controls="form-registro" data-vista="registro">Crear cuenta</button>
        </div>
        <div class="acceso__google">
          <button class="boton boton--google boton--bloque" type="button" data-google>${ICONO_GOOGLE}<span>Continuar con Google</span></button>
          <p class="acceso__o"><span>o con tu correo</span></p>
        </div>

        <form class="acceso__form" id="form-entrar" role="tabpanel" aria-labelledby="pestana-entrar" novalidate>
          ${campo('a-email', 'Correo electrónico', 'email', 'email', 'required')}
          ${campo('a-clave', 'Contraseña', 'password', 'current-password', 'required')}
          <button class="acceso__enlace" type="button" data-vista="recuperar">¿Has olvidado tu contraseña?</button>
          <button class="boton boton--principal boton--bloque" type="submit">Entrar</button>
        </form>

        <form class="acceso__form" id="form-registro" role="tabpanel" aria-labelledby="pestana-registro" novalidate hidden>
          ${campo('r-nombre', 'Nombre y apellidos', 'text', 'name', 'required maxlength="120"')}
          ${campo('r-email', 'Correo electrónico', 'email', 'email', 'required')}
          ${campo('r-clave', 'Contraseña <small>(mínimo 8 caracteres)</small>', 'password', 'new-password', 'required minlength="8"')}
          <label class="check"><input type="checkbox" id="r-acepto"><span>He leído y acepto la <a href="privacidad.html" target="_blank" rel="noopener">política de privacidad</a>.</span></label>
          <button class="boton boton--principal boton--bloque" type="submit">Crear cuenta</button>
          <p class="acceso__nota">Te enviaremos un correo para confirmar tu cuenta.</p>
        </form>

        <form class="acceso__form" id="form-recuperar" novalidate hidden>
          <p>Escribe tu correo y te enviamos un enlace para elegir una contraseña nueva.</p>
          ${campo('c-email', 'Correo electrónico', 'email', 'email', 'required')}
          <button class="boton boton--principal boton--bloque" type="submit">Enviar enlace</button>
          <button class="acceso__enlace" type="button" data-vista="entrar">Volver a entrar</button>
        </form>

        <form class="acceso__form" id="form-nueva-clave" novalidate hidden>
          ${campo('n-clave', 'Contraseña nueva <small>(mínimo 8 caracteres)</small>', 'password', 'new-password', 'required minlength="8"')}
          <button class="boton boton--principal boton--bloque" type="submit">Guardar contraseña</button>
        </form>

        <p class="acceso__mensaje" aria-live="polite" hidden></p>
        <p class="acceso__demo">Demo preparada por Trinova Studio para Martín Flores. Puedes borrar tu cuenta cuando quieras desde «Mis datos». Al continuar con Google aceptas la <a href="privacidad.html" target="_blank" rel="noopener">política de privacidad</a>.</p>
      </div>`;
    document.body.append(dlg);

    $('.modal__cerrar', dlg).addEventListener('click', () => dlg.close());
    dlg.addEventListener('click', e => { if (e.target === dlg) dlg.close(); });
    dlg.addEventListener('close', () => { const o = dlg._origen; dlg._origen = null; if (o && o.isConnected) o.focus(); });
    $$('[data-vista]', dlg).forEach(b => b.addEventListener('click', () => vista(b.dataset.vista, true)));
    // Flechas entre pestañas (patrón tabs)
    $('.acceso__pestanas', dlg).addEventListener('keydown', e => {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      const otra = e.target.id === 'pestana-entrar' ? 'registro' : 'entrar';
      vista(otra, false);
      $('#pestana-' + otra, dlg).focus();
    });
    $('[data-google]', dlg).addEventListener('click', entrarConGoogle);
    $('#form-entrar', dlg).addEventListener('submit', entrar);
    $('#form-registro', dlg).addEventListener('submit', registrar);
    $('#form-recuperar', dlg).addEventListener('submit', recuperar);
    $('#form-nueva-clave', dlg).addEventListener('submit', nuevaClave);
  }

  function vista(nombre, enfocar) {
    ['entrar', 'registro', 'recuperar', 'nueva-clave'].forEach(v => { $('#form-' + v, dlg).hidden = v !== nombre; });
    const conPestanas = nombre === 'entrar' || nombre === 'registro';
    $('.acceso__pestanas', dlg).hidden = !conPestanas;
    $('.acceso__google', dlg).hidden = !conPestanas;
    $$('[role="tab"]', dlg).forEach(t => {
      const activa = t.dataset.vista === nombre;
      t.setAttribute('aria-selected', String(activa));
      t.tabIndex = activa ? 0 : -1;
    });
    $('#acceso-titulo', dlg).textContent = TITULOS[nombre];
    mensaje('');
    if (enfocar) { const i = $('#form-' + nombre + ' input', dlg); if (i) i.focus(); }
  }

  function mensaje(texto, tipo = 'error') {
    const m = $('.acceso__mensaje', dlg);
    m.hidden = !texto;
    m.textContent = texto;
    m.className = 'acceso__mensaje acceso__mensaje--' + tipo;
  }

  // Bloquea el botón mientras se espera a Supabase
  async function ocupado(form, texto, tarea) {
    const b = $('button[type="submit"]', form);
    const antes = b.textContent;
    b.disabled = true;
    b.textContent = texto;
    try { return await tarea(); } finally { b.disabled = false; b.textContent = antes; }
  }

  const sinConexion = () => { mensaje('Las cuentas todavía no están conectadas en esta demo.'); return true; };

  /** Abre la ventana. vista: 'entrar' | 'registro' | 'recuperar' | 'nueva-clave'.
      opciones: { motivo, email, nombre, origen } */
  function abrirAcceso(nombre = 'entrar', opciones = {}) {
    if (!dlg) crearModal();
    vista(nombre, false);
    const motivo = $('.acceso__motivo', dlg);
    motivo.hidden = !opciones.motivo;
    motivo.textContent = opciones.motivo || '';
    if (opciones.email) { $('#a-email', dlg).value = opciones.email; $('#r-email', dlg).value = opciones.email; $('#c-email', dlg).value = opciones.email; }
    if (opciones.nombre) $('#r-nombre', dlg).value = opciones.nombre;
    dlg._origen = opciones.origen || document.activeElement;
    if (!dlg.open) dlg.showModal();
    const primero = $$(`#form-${nombre} input`, dlg).find(i => !i.value) || $(`#form-${nombre} input`, dlg);
    if (primero) primero.focus();
  }

  async function entrar(e) {
    e.preventDefault();
    if (!sb && sinConexion()) return;
    const email = $('#a-email', dlg).value.trim(), password = $('#a-clave', dlg).value;
    if (!correoValido(email)) return mensaje('Escribe un correo válido, por ejemplo nombre@correo.es.');
    if (!password) return mensaje('Escribe tu contraseña.');
    const { error } = await ocupado(e.target, 'Entrando…', () => sb.auth.signInWithPassword({ email, password }));
    if (error) return mensaje(traducir(error));
    $('#a-clave', dlg).value = '';
    dlg.close();
  }

  async function registrar(e) {
    e.preventDefault();
    if (!sb && sinConexion()) return;
    const nombre = $('#r-nombre', dlg).value.trim(), email = $('#r-email', dlg).value.trim(), password = $('#r-clave', dlg).value;
    if (nombre.length < 2) return mensaje('Escribe tu nombre.');
    if (!correoValido(email)) return mensaje('Escribe un correo válido, por ejemplo nombre@correo.es.');
    if (password.length < 8) return mensaje('La contraseña debe tener al menos 8 caracteres.');
    if (!$('#r-acepto', dlg).checked) return mensaje('Para crear la cuenta tienes que aceptar la política de privacidad.');
    const { data, error } = await ocupado(e.target, 'Creando cuenta…', () => sb.auth.signUp({
      email, password,
      options: { data: { nombre, acepta_privacidad: new Date().toISOString() }, emailRedirectTo: BASE + 'cuenta.html' },
    }));
    if (error) return mensaje(traducir(error));
    // Supabase no dice si el correo ya existía: devuelve un usuario sin identidades
    if (data.user && Array.isArray(data.user.identities) && !data.user.identities.length) {
      return mensaje('Ya hay una cuenta con ese correo. Entra o recupera tu contraseña.');
    }
    $('#r-clave', dlg).value = '';
    if (data.session) { dlg.close(); aviso(`Cuenta creada. ¡Hola, ${escapar(nombre.split(' ')[0])}!`); return; }
    mensaje(`Te hemos enviado un correo a ${email}. Pulsa el enlace para activar tu cuenta (mira también en spam).`, 'ok');
  }

  async function recuperar(e) {
    e.preventDefault();
    if (!sb && sinConexion()) return;
    const email = $('#c-email', dlg).value.trim();
    if (!correoValido(email)) return mensaje('Escribe un correo válido, por ejemplo nombre@correo.es.');
    const { error } = await ocupado(e.target, 'Enviando…', () => sb.auth.resetPasswordForEmail(email, { redirectTo: BASE + 'cuenta.html' }));
    if (error && /rate limit|too many|security purposes/i.test(error.message)) return mensaje(traducir(error));
    // Mismo mensaje exista o no la cuenta, para no revelar qué correos están registrados
    mensaje('Si hay una cuenta con ese correo, te llegará un enlace en unos minutos (mira también en spam).', 'ok');
  }

  async function nuevaClave(e) {
    e.preventDefault();
    if (!sb && sinConexion()) return;
    const password = $('#n-clave', dlg).value;
    if (password.length < 8) return mensaje('La contraseña debe tener al menos 8 caracteres.');
    const { error } = await ocupado(e.target, 'Guardando…', () => sb.auth.updateUser({ password }));
    if (error) return mensaje(traducir(error));
    $('#n-clave', dlg).value = '';
    dlg.close();
    aviso('Contraseña cambiada. Ya estás dentro.');
  }

  async function entrarConGoogle() {
    if (!sb && sinConexion()) return;
    const { error } = await sb.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: location.href.split('#')[0] } });
    if (error) mensaje(traducir(error));
  }

  async function salir() {
    if (sb) await sb.auth.signOut();
    aviso('Has cerrado sesión.');
    if (/cuenta\.html|panel\.html/.test(location.pathname)) location.href = 'index.html';
  }

  /* =====================================================================
     Sesión: perfil, favoritos, carrito y pedidos de invitado
     ===================================================================== */
  async function cargarPerfil() {
    const { data } = await sb.from('perfiles').select('*').eq('id', uid()).maybeSingle();
    estado.perfil = data || null;
  }

  async function guardarPerfil(campos) {
    if (!sb || !uid()) return { error: new Error('Sin sesión') };
    const { data, error } = await sb.from('perfiles').update(campos).eq('id', uid()).select().maybeSingle();
    if (!error && data) { estado.perfil = data; actualizarBoton(); emitir(); }
    return { data, error };
  }

  async function cargarFavoritos() {
    const { data } = await sb.from('favoritos').select('producto');
    estado.favoritos = new Set((data || []).map(f => f.producto));
  }

  // Carrito: une el guardado en la cuenta con el del navegador (sin duplicar líneas)
  async function fusionarCarrito() {
    const { data } = await sb.from('carritos').select('lineas').eq('usuario', uid()).maybeSingle();
    const remoto = ((data && data.lineas) || []).filter(l => porId.has(l.id));
    const unido = new Map();
    [...remoto, ...carrito.leer()].forEach(l => {
      const k = l.id + '|' + (l.talla || '');
      const ya = unido.get(k);
      unido.set(k, ya ? { ...ya, cant: Math.max(ya.cant, l.cant) } : { id: l.id, talla: l.talla || '', cant: l.cant });
    });
    carrito.guardar([...unido.values()]); // dispara carrito:cambio → se sube
  }

  let subida;
  document.addEventListener('carrito:cambio', () => {
    if (!sb || !uid()) return;
    clearTimeout(subida);
    subida = setTimeout(() => {
      sb.from('carritos').upsert({ usuario: uid(), lineas: carrito.leer(), actualizado: new Date().toISOString() })
        .then(({ error }) => { if (error) console.warn('Carrito no guardado en la cuenta', error); });
    }, 600);
  });

  let ultimoUid = null;
  async function cambiarSesion(sesion, evento) {
    const usuario = (sesion && sesion.user) || null;
    estado.usuario = usuario;
    try {
      if (usuario && (usuario.id !== ultimoUid || evento === 'USER_UPDATED')) {
        const nuevo = usuario.id !== ultimoUid;
        ultimoUid = usuario.id;
        await Promise.all([cargarPerfil(), cargarFavoritos()]);
        if (nuevo) await fusionarCarrito();
        let unidos = 0;
        // Una vez por sesión del navegador y cuenta (o al entrar de nuevo)
        const marca = 'mf-reclamado-' + usuario.id;
        if (nuevo && (evento === 'SIGNED_IN' || !sessionStorage.getItem(marca))) {
          sessionStorage.setItem(marca, '1');
          const { data: n } = await sb.rpc('reclamar_pedidos');
          unidos = n || 0;
          if (n > 0) aviso(n === 1 ? 'Hemos guardado en tu cuenta 1 pedido que hiciste sin entrar.' : `Hemos guardado en tu cuenta ${n} pedidos que hiciste sin entrar.`);
        }
        if (evento === 'SIGNED_IN' && !unidos) {
          if (/type=signup/.test(hashInicial)) aviso(`Cuenta confirmada. ¡Bienvenido/a, ${escapar(nombreCorto())}!`);
          else if (!/type=recovery/.test(hashInicial)) aviso(`Hola, ${escapar(nombreCorto())}. Has entrado en tu cuenta.`);
        }
      } else if (!usuario && ultimoUid) {
        ultimoUid = null;
        estado.perfil = null;
        estado.favoritos = new Set();
        if (evento === 'SIGNED_OUT') carrito.vaciar(); // en un ordenador compartido no queda nada del cliente
      }
    } catch (err) {
      console.warn('Cuenta: error al cargar datos', err);
    }
    estado.listo = true;
    resolverListo(estado);
    actualizarBoton();
    pintarCorazones();
    emitir();
  }

  /* =====================================================================
     Favoritos (corazón en tarjetas y fichas de producto)
     ===================================================================== */
  function pintarCorazones() {
    $$('[data-favorito]').forEach(b => {
      const on = estado.favoritos.has(+b.dataset.favorito);
      if (b.getAttribute('aria-pressed') !== String(on)) b.setAttribute('aria-pressed', String(on));
      const t = $('[data-favorito-texto]', b);
      const texto = on ? 'Guardado en favoritos' : 'Guardar en favoritos';
      if (t && t.textContent !== texto) t.textContent = texto;
    });
    $$('[data-num-favoritos]').forEach(n => { const v = estado.favoritos.size ? String(estado.favoritos.size) : ''; if (n.textContent !== v) n.textContent = v; });
  }

  async function alternarFavorito(id) {
    if (!estado.usuario) {
      abrirAcceso('entrar', { motivo: 'Entra o crea tu cuenta para guardar tus favoritos.' });
      return;
    }
    const estaba = estado.favoritos.has(id);
    if (estaba) estado.favoritos.delete(id); else estado.favoritos.add(id);   // se pinta ya, sin esperar
    pintarCorazones();
    const { error } = estaba
      ? await sb.from('favoritos').delete().eq('usuario', uid()).eq('producto', id)
      : await sb.from('favoritos').insert({ producto: id });
    if (error) {
      if (estaba) estado.favoritos.add(id); else estado.favoritos.delete(id);
      pintarCorazones();
      aviso('No se ha podido guardar. Inténtalo de nuevo.');
      return;
    }
    const p = porId.get(id);
    aviso(estaba ? 'Quitado de tus favoritos' : `Guardado en favoritos${p ? ': ' + escapar(p.nombre) : ''} <a href="cuenta.html#favoritos">Ver</a>`);
    emitir();
  }

  document.addEventListener('click', e => {
    const b = e.target.closest('[data-favorito]');
    if (!b) return;
    e.preventDefault();
    alternarFavorito(+b.dataset.favorito);
  });

  // Las tarjetas se pintan después (filtros, «ver más»…): se marcan sus corazones al aparecer
  let pendiente = false;
  new MutationObserver(() => {
    if (pendiente) return;
    pendiente = true;
    requestAnimationFrame(() => { pendiente = false; pintarCorazones(); });
  }).observe(document.body, { childList: true, subtree: true });

  // Ficha de producto: botón de favorito junto a «Añadir al carrito»
  function corazonFicha() {
    const anadir = $('#boton-anadir');
    const id = +new URLSearchParams(location.search).get('id');
    if (!anadir || !porId.has(id) || $('.boton-favorito')) return;
    anadir.closest('.ficha__compra').insertAdjacentHTML('beforeend',
      `<button class="boton boton--borde boton-favorito" type="button" data-favorito="${id}" aria-pressed="false">${ICONOS.corazon}<span data-favorito-texto>Guardar en favoritos</span></button>`);
  }

  /* =====================================================================
     Pedidos
     ===================================================================== */
  const nuevoNumeroPedido = () =>
    'MF-' + (Date.now().toString(36) + Math.random().toString(36).slice(2, 6)).toUpperCase().slice(-8);

  /** Guarda un pedido (con o sin cuenta). Devuelve { ok, error, sinConexion, captcha }.
      Con CAPTCHA (config.js → turnstile) lo guarda la función «crear-pedido»,
      que comprueba el token antes; captcha: true si el token no vale. */
  const CAPTCHA = CONF.turnstile || '';
  async function guardarPedido(pedido, tokenCaptcha) {
    if (!sb) return { ok: false, sinConexion: true };
    if (CAPTCHA) {
      const { error } = await sb.functions.invoke('crear-pedido', { body: { pedido, captcha: tokenCaptcha || '' } });
      if (!error) return { ok: true };
      let codigo = '';
      try { codigo = (await error.context.json()).error; } catch (e) { /* sin cuerpo */ }
      console.warn('Pedido no guardado', codigo || error);
      return { ok: false, error, captcha: codigo === 'captcha' };
    }
    const { error } = await sb.from('pedidos').insert({ ...pedido, usuario: uid() || null });
    if (error) console.warn('Pedido no guardado', error);
    return { ok: !error, error };
  }

  /* =====================================================================
     Arranque
     ===================================================================== */
  document.addEventListener('DOMContentLoaded', () => {
    pintarBoton();
    corazonFicha();
    if (!sb) {
      estado.listo = true;
      resolverListo(estado);
      emitir();
      return;
    }
    sb.auth.onAuthStateChange((evento, sesion) => {
      if (evento === 'PASSWORD_RECOVERY') setTimeout(() => abrirAcceso('nueva-clave'), 0);
      // No se llama a Supabase dentro del aviso (puede bloquearse): se hace justo después
      setTimeout(() => cambiarSesion(sesion, evento), 0);
    });
  });

  // Estados de un pedido (los cambia la tienda desde panel.html)
  const ESTADOS = {
    recibido: 'Recibido', preparando: 'Preparando', listo: 'Listo para recoger',
    enviado: 'Enviado', entregado: 'Entregado', cancelado: 'Cancelado',
  };

  window.MFCuenta = {
    sb, estado, listo, BASE, ESTADOS,
    abrirAcceso, salir, traducir, CAPTCHA,
    guardarPerfil, alternarFavorito, guardarPedido, nuevoNumeroPedido,
  };
})();
