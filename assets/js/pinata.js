/* =====================================================================
   Bienvenida con piñata (solo en la portada)

   - La capa #bienvenida tapa la web hasta que se dan 3 golpes a la piñata
     o se pulsa «Saltar» (o Escape). Sale una vez por sesión.
   - La piñata es 3D (pinata3d.js + el modelo de Blender). Si no hay WebGL,
     falla la carga o tarda demasiado, se queda la imagen del burrito con
     grietas dibujadas y la misma lógica.
   - Accesibilidad: role="dialog" + aria-modal; el resto de la página queda
     inert; Tab circula dentro de la capa; al cerrar, el foco pasa a <main>.
   - Sonido: apagado por defecto (botón «Sonido»). Se genera con Web Audio,
     sin archivos.
   ===================================================================== */
(() => {
  'use strict';
  const capa = document.getElementById('bienvenida');
  if (!capa || capa.hidden) return; // ya vista en esta sesión, o sin JS

  const GOLPES = 3;
  const ESPERA_3D = 9000; // con mala conexión, no se hace esperar más
  const CLAVE = 'mf-pinata-vista';
  const MENSAJES = ['¡Buena! Ya cruje', '¡Una más y se rompe!', '¡Rota! Pasa, pasa'];
  const COLORES = ['#FF5470', '#FFB81C', '#5C7BFF', '#0FA37F', '#FFFFFF'];
  const reducido = matchMedia('(prefers-reduced-motion: reduce)').matches;

  const boton = capa.querySelector('.pinata__boton');
  const foto = capa.querySelector('.pinata__foto');
  const saltar = capa.querySelector('.bienvenida__saltar');
  const sonido = capa.querySelector('.bienvenida__sonido');
  const mensaje = capa.querySelector('.pinata__mensaje');
  const casillas = capa.querySelectorAll('.pinata__golpes li');
  let golpes = 0, cerrada = false, motor = null, cargando = true;

  /* El resto de la página, inert mientras está la piñata. Se hace con el
     DOM listo para incluir lo que añade app.js (botón de WhatsApp). */
  let tapados = [];
  const taparPagina = () => {
    if (cerrada) return;
    tapados = [...document.body.children].filter(el => el !== capa && el.tagName !== 'SCRIPT' && !el.inert);
    tapados.forEach(el => { el.inert = true; });
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', taparPagina);
  else taparPagina();

  /* ---------- Carga del 3D ---------- */
  const listo = clase => { cargando = false; capa.classList.remove('bienvenida--cargando'); if (clase) capa.classList.add(clase); };
  const espera = setTimeout(() => { if (cargando) listo(); }, ESPERA_3D);
  capa.classList.add('bienvenida--cargando');
  import(new URL('pinata3d.js', document.currentScript.src).href)
    .then(mod => mod.iniciar({ capa, boton, reducido, golpesTotal: GOLPES }))
    .then(m => {
      if (!cargando || cerrada) { m.parar(); return; } // llegó tarde: ya se usa la imagen
      motor = m;
      clearTimeout(espera);
      listo('bienvenida--3d');
    })
    .catch(err => { console.warn('Piñata 3D no disponible, se usa la imagen:', err); clearTimeout(espera); if (cargando) listo(); });

  // El foco entra en la capa (no en la piñata, para no pintar el anillo a quien usa ratón)
  capa.tabIndex = -1;
  capa.focus();

  /* ---------- Golpe ---------- */
  boton.addEventListener('click', e => {
    if (cerrada || cargando || golpes >= GOLPES) return;
    golpes++;
    const quedan = GOLPES - golpes;
    boton.setAttribute('aria-label', quedan ? `Golpear la piñata. Quedan ${quedan} golpe${quedan > 1 ? 's' : ''}` : 'Piñata rota');

    const caja = boton.getBoundingClientRect();
    const conRaton = e.detail > 0; // con teclado, detail es 0
    const p = conRaton ? { x: e.clientX, y: e.clientY }
      : { x: caja.left + caja.width * (0.3 + Math.random() * 0.4), y: caja.top + caja.height * (0.4 + Math.random() * 0.3) };

    // El palo tarda un instante en llegar: lo demás ocurre cuando toca
    const este = golpes, llega = motor ? motor.retardo : reducido ? 0 : 200;
    if (!reducido) silba(llega / 1000);
    if (motor) motor.golpe({ ...p, conRaton, numero: este });
    else if (!reducido) paloImagen(p, caja, llega);
    setTimeout(() => {
      if (cerrada) return;
      casillas[este - 1]?.classList.add('dado');
      mensaje.textContent = MENSAJES[este - 1];
      suena(este >= GOLPES, este);
      if (!motor) golpeImagen(p, caja, este);
    }, llega);
    if (golpes >= GOLPES) setTimeout(romper, llega + (reducido ? 350 : motor ? 60 : 0)); // el último golpe la parte en el acto (en 3D, al tocar el palo; esto abre la tienda)
  });

  /* ---------- Reserva sin WebGL: la imagen se balancea y se agrieta ---------- */
  function paloImagen(p, caja, llega) { // el palo entra girando, da y se va
    const el = document.createElement('i'), izq = p.x < caja.left + caja.width / 2, s = izq ? 1 : -1;
    el.className = 'palo';
    el.style.cssText = `left:${p.x}px;top:${p.y}px`;
    document.body.append(el);
    const g = a => `rotate(${s * a}deg)`;
    el.animate([{ transform: g(-35), opacity: 0 }, { transform: g(-20), opacity: 1, offset: 0.12 }, { transform: g(-48), opacity: 1, offset: 0.2 }, { transform: g(56), opacity: 1, offset: 0.36, easing: 'ease-out' }, { transform: g(10), opacity: 0 }],
      { duration: llega / 0.36, easing: 'ease-in' }).onfinish = () => el.remove();
  }
  // Relleno: papelillos y caramelos que siguen cayendo por la grieta hasta que se rompe
  function goteo(p) {
    if (cerrada || foto.parentElement.style.visibility === 'hidden') return;
    papelillos(p.x, p.y + 6, 2, 1.2);
    setTimeout(goteo, 260, p);
  }
  function golpeImagen(p, caja, golpes) {
    // Las grietas dibujadas se reparten entre los golpes que haya
    const rajas = capa.querySelectorAll('.pinata__raja');
    // …y nacen donde se ha dado el primer golpe (el dibujo está centrado en 205,190 de 400)
    if (golpes === 1) {
      const lim = v => Math.max(0.3, Math.min(0.7, v));
      const dx = lim((p.x - caja.left) / caja.width) * 400 - 205, dy = lim((p.y - caja.top) / caja.height) * 400 - 190;
      rajas.forEach(r => r.setAttribute('transform', `translate(${dx.toFixed(0)} ${dy.toFixed(0)})`));
    }
    rajas.forEach((r, i) => { if (i < Math.ceil(rajas.length * golpes / GOLPES)) r.classList.add('visible'); });
    if (reducido) return;
    const a = (p.x < caja.left + caja.width / 2 ? -1 : 1) * (12 + golpes * 4);
    foto.parentElement.animate([0, a, -a * 0.6, a * 0.35, -a * 0.15, 0].map(g => ({ transform: `rotate(${g}deg)` })), { duration: 1500, easing: 'ease-in-out', composite: 'add' });
    capa.querySelector('.bienvenida__contenido').animate([0, 1, -0.7, 0.5, -0.3, 0].map(k => ({ transform: `translate(${k * (9 + golpes * 3)}px, ${-k * 5}px)` })), { duration: 380 });
    papelillos(p.x, p.y, 26 + golpes * 8, 9);
    goteo(p);
  }
  function papelillos(x, y, total, fuerza) {
    for (let i = 0; i < total; i++) {
      const el = document.createElement('i');
      el.className = 'papelillo';
      el.style.cssText = `left:${x}px;top:${y}px;background:${COLORES[i % 5]}`;
      document.body.append(el);
      const a = Math.random() * Math.PI * 2, f = fuerza * (8 + Math.random() * 22), g = Math.random() * 720;
      el.animate([
        { transform: 'translate(0, 0) rotate(0deg)', opacity: 1 },
        { transform: `translate(${Math.cos(a) * f}px, ${Math.sin(a) * f - 60}px) rotate(${g}deg)`, opacity: 1, offset: 0.4 },
        { transform: `translate(${Math.cos(a) * f * 1.3}px, ${Math.sin(a) * f + 420}px) rotate(${g * 2}deg)`, opacity: 0 },
      ], { duration: 1500 + Math.random() * 900, easing: 'cubic-bezier(.2, .6, .5, 1)' }).onfinish = () => el.remove();
    }
  }

  /* ---------- Sonido (opcional) ---------- */
  let audio = null;
  sonido.addEventListener('click', () => {
    const activo = sonido.getAttribute('aria-pressed') !== 'true';
    sonido.setAttribute('aria-pressed', activo);
    sonido.querySelector('span').textContent = activo ? 'sí' : 'no';
    if (activo) { audio = audio || new (window.AudioContext || window.webkitAudioContext)(); audio.resume(); suena(false); }
  });
  function silba(dura) { // el palo cortando el aire
    if (!audio || sonido.getAttribute('aria-pressed') !== 'true') return;
    const t = audio.currentTime, b = audio.createBuffer(1, audio.sampleRate * dura, audio.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (i / d.length) ** 3;
    const s = audio.createBufferSource(), f = audio.createBiquadFilter(), g = audio.createGain();
    s.buffer = b; f.type = 'bandpass'; f.Q.value = 1.4; g.gain.value = 0.35;
    f.frequency.setValueAtTime(300, t); f.frequency.exponentialRampToValueAtTime(1500, t + dura);
    s.connect(f).connect(g).connect(audio.destination); s.start(t);
  }
  function suena(final, numero = 1) {
    if (!audio || sonido.getAttribute('aria-pressed') !== 'true') return;
    const t = audio.currentTime;
    // Golpe sordo de cartón
    const o = audio.createOscillator(), go = audio.createGain();
    o.frequency.setValueAtTime(190, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.2);
    go.gain.setValueAtTime(0.65 + numero * 0.08, t); go.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
    o.connect(go).connect(audio.destination); o.start(t); o.stop(t + 0.32);
    // Papel que cruje
    const dura = final ? 0.9 : 0.22, b = audio.createBuffer(1, audio.sampleRate * dura, audio.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() < 0.25 ? Math.random() * 2 - 1 : 0) * (1 - i / d.length) ** 2;
    const s = audio.createBufferSource(), f = audio.createBiquadFilter(), g = audio.createGain();
    s.buffer = b; f.type = 'bandpass'; f.frequency.value = 2600; f.Q.value = 0.6; g.gain.value = 0.5;
    s.connect(f).connect(g).connect(audio.destination); s.start(t);
    if (final) [523, 659, 784, 1047].forEach((hz, i) => { // campanitas al romperse
      const n = audio.createOscillator(), gn = audio.createGain(), ti = t + 0.12 + i * 0.08;
      n.type = 'triangle'; n.frequency.value = hz;
      gn.gain.setValueAtTime(0.0001, ti); gn.gain.linearRampToValueAtTime(0.16, ti + 0.01); gn.gain.exponentialRampToValueAtTime(0.001, ti + 0.5);
      n.connect(gn).connect(audio.destination); n.start(ti); n.stop(ti + 0.55);
    });
  }

  /* ---------- Rotura y salida ---------- */
  function romper() {
    if (cerrada) return;
    if (reducido) { cerrar(); return; }
    if (motor) motor.romper();
    else {
      const c = boton.getBoundingClientRect();
      foto.parentElement.style.visibility = 'hidden';
      papelillos(c.left + c.width / 2, c.top + c.height / 2, 90, 16);
    }
    setTimeout(cerrar, 900);
  }

  function cerrar() {
    if (cerrada) return;
    cerrada = true;
    clearTimeout(espera);
    try { sessionStorage.setItem(CLAVE, '1'); } catch (e) { /* sin sessionStorage */ }
    capa.classList.add('bienvenida--saliendo');
    capa.removeAttribute('aria-modal');
    document.documentElement.classList.remove('con-bienvenida');
    tapados.forEach(el => { el.inert = false; });
    const principal = document.getElementById('contenido');
    if (principal) { principal.setAttribute('tabindex', '-1'); principal.focus({ preventScroll: true }); }
    setTimeout(() => {
      if (motor && !motor.rota) motor.parar(); // rota: se para sola cuando cae el confeti
      audio?.state === 'running' && setTimeout(() => audio.close(), 1200);
      capa.remove();
    }, reducido ? 0 : 750);
  }
  saltar.addEventListener('click', cerrar);

  /* ---------- Teclado: Escape salta; Tab no sale de la capa ---------- */
  capa.addEventListener('keydown', e => {
    if (cerrada) return;
    if (e.key === 'Escape') { e.preventDefault(); cerrar(); return; }
    if (e.key !== 'Tab') return;
    const f = [boton, sonido, saltar], i = f.indexOf(document.activeElement);
    e.preventDefault();
    f[i < 0 ? (e.shiftKey ? f.length - 1 : 0) : (i + (e.shiftKey ? -1 : 1) + f.length) % f.length].focus();
  });
})();
