/*! Copyright (c) 2026 Trinova Studio. Todos los derechos reservados. Ver LICENSE. */
/* =====================================================================
   Bienvenida con piñata (solo en la portada)

   - La capa #bienvenida tapa la web hasta que se dan 3 golpes a la piñata
     o se pulsa «Saltar» (o Escape). Sale una vez por sesión.
   - La piñata es 3D (pinata3d.js + el modelo de Blender). Mientras se
     prepara se ve ya la imagen del burrito, y el 3D la sustituye en el
     sitio en cuanto está listo. Si no hay WebGL o falla la carga, se queda
     la imagen, con las mismas grietas ya renderizadas y la misma lógica.
   - Los golpes responden siempre al momento. Si el 3D aún no está, se dan
     sobre la imagen; cuando llega, entra con esas grietas ya hechas, en
     cuanto la imagen deja de balancearse.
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
  const BALANCEO = 1500; // lo que se mueve la imagen tras un golpe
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
  let golpes = 0, cerrada = false, motor = null;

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
  const dados = []; // puntos golpeados
  let reserva = null, quieta = 0, espera = 0; // reserva: el 3D listo, esperando a que la imagen se pare
  const listo = () => capa.classList.remove('bienvenida--cargando');
  function relevar() { // el 3D sustituye a la imagen
    clearTimeout(espera);
    if (!reserva || cerrada) return;
    motor = reserva; reserva = null;
    motor.mostrar(dados);
    capa.classList.add('bienvenida--3d');
    listo();
  }
  capa.classList.add('bienvenida--cargando');
  import(new URL('pinata3d.js', document.currentScript.src).href)
    .then(mod => mod.iniciar({ capa, boton, reducido, golpesTotal: GOLPES, alPerder: volverALaImagen, abandonada: () => cerrada || golpes >= GOLPES, ocupada: () => performance.now() < quieta }))
    .then(m => {
      if (!m) return; // ya no hace falta: se ha roto la imagen o se ha saltado
      if (cerrada || golpes >= GOLPES) { m.parar(); return; }
      reserva = m;
      espera = setTimeout(relevar, Math.max(0, quieta - performance.now()));
    })
    .catch(err => { console.warn('Piñata 3D no disponible, se usa la imagen:', err); listo(); });

  // El foco entra en la capa (no en la piñata, para no pintar el anillo a quien usa ratón)
  capa.tabIndex = -1;
  capa.focus();

  /* ---------- Golpe ---------- */
  boton.addEventListener('click', e => {
    if (cerrada || golpes >= GOLPES) return;
    if (reserva) relevar(); // el 3D ya estaba listo: este golpe se da en él
    golpear({ x: e.clientX, y: e.clientY, conRaton: e.detail > 0 }); // con teclado, detail es 0
  });
  function golpear({ x, y, conRaton }) {
    if (cerrada || golpes >= GOLPES) return;
    golpes++;
    const quedan = GOLPES - golpes;
    boton.setAttribute('aria-label', quedan ? `Golpear la piñata. Quedan ${quedan} golpe${quedan > 1 ? 's' : ''}` : 'Piñata rota');

    const caja = boton.getBoundingClientRect();
    const p = conRaton ? { x, y }
      : { x: caja.left + caja.width * (0.3 + Math.random() * 0.4), y: caja.top + caja.height * (0.4 + Math.random() * 0.3) };

    dados.push({ ...p, conRaton: true });
    quieta = performance.now() + BALANCEO + 250;
    // El palo tarda un instante en llegar: lo demás ocurre cuando toca
    const este = golpes, llega = motor ? motor.retardo : reducido ? 0 : 200;
    if (!reducido) silba(llega / 1000);
    const enMotor = motor; // si el 3D entra a mitad, este golpe termina donde empezó
    if (motor) motor.golpe({ ...p, conRaton, numero: este });
    else if (!reducido) paloImagen(p, caja, llega);
    setTimeout(() => {
      if (cerrada) return;
      casillas[este - 1]?.classList.add('dado');
      mensaje.textContent = MENSAJES[este - 1];
      suena(este >= GOLPES, este);
      if (!enMotor) golpeImagen(p, caja, este);
    }, llega);
    if (golpes >= GOLPES) setTimeout(romper, llega + (reducido ? 350 : motor ? 60 : 0)); // el último golpe la parte en el acto (en 3D, al tocar el palo; esto abre la tienda)
  }

  /* ---------- Reserva sin WebGL: la imagen se balancea y se agrieta ---------- */
  function paloImagen(p, caja, llega) { // el palo entra girando, da y se va
    const el = document.createElement('i'), izq = p.x < caja.left + caja.width / 2, s = izq ? 1 : -1;
    el.className = 'palo';
    // la mano se coloca para que, con el palo a 56°, la punta caiga justo en el punto golpeado
    const L = 327, A = 56 * Math.PI / 180;
    el.style.cssText = `left:${p.x - s * L * Math.sin(A)}px;top:${p.y + L * Math.cos(A) - L}px`;
    document.body.append(el);
    const g = (a, x = 0, y = 0) => `translate(${-s * x}px, ${y}px) rotate(${s * a}deg)`, D = 760, T = llega / D;
    // rebote en tres tiempos, cada uno menor, y la mano se lo lleva
    el.animate([{ transform: g(-22), opacity: 0 }, { transform: g(-46), opacity: 1, offset: T * 0.45, easing: 'cubic-bezier(.6, 0, 1, .7)' }, { transform: g(56), opacity: 1, offset: T, easing: 'cubic-bezier(.1, .7, .4, 1)' }, { transform: g(24, 14, 8), opacity: 1, offset: T + 0.2, easing: 'ease-in-out' }, { transform: g(33, 18, 14), opacity: 1, offset: T + 0.38, easing: 'ease-in' }, { transform: g(6, 60, 70), opacity: 0 }],
      { duration: D }).onfinish = () => el.remove();
  }
  // Relleno: papelillos y caramelos que siguen cayendo por la grieta hasta que se rompe
  function goteo(p) {
    if (cerrada || motor || foto.parentElement.style.visibility === 'hidden') return;
    papelillos(p.x, p.y + 6, 2, 1.2);
    setTimeout(goteo, 260, p);
  }
  /* Las grietas de la imagen son las mismas del 3D, ya renderizadas: mismo
     trazado, mismo sitio y mismo tamaño, así el relevo no se nota. */
  const roto = capa.querySelector('.pinata__roto'), GRIETA = new URL('../img/', document.currentScript.src);
  function agrietarImagen(p, numero) {
    if (numero >= GOLPES) return; // el último la parte
    const caja = boton.getBoundingClientRect(), el = document.createElement('i'), lim = v => Math.max(12, Math.min(88, v * 100));
    [...roto.children].forEach(x => { x.style.transform = 'scale(1.22)'; }); // las anteriores crecen
    el.className = 'pinata__grieta';
    el.style.cssText = `left:${lim((p.x - caja.left) / caja.width)}%;top:${lim((p.y - caja.top) / caja.height)}%;background-image:url("${GRIETA.href}grieta-${numero}.webp");transform:scale(.25)`;
    roto.append(el); el.getBoundingClientRect(); // que arranque pequeña
    el.style.transform = 'scale(1)';
  }
  function volverALaImagen() {
    motor = null; capa.classList.remove('bienvenida--3d');
    roto.replaceChildren(); dados.forEach((p, i) => agrietarImagen(p, i + 1));
  }
  // Al romperse, el burro de la imagen sale en pedazos desde el golpe
  function partirImagen(p) {
    const caja = foto.getBoundingClientRect(), cx = p.x - caja.left, cy = p.y - caja.top, N = 11, R = caja.width * 1.5, giro = Math.random();
    for (let i = 0; i < N * 2; i++) { // dos anillos: los de dentro y los de fuera
      const dentro = i < N, a0 = (i % N + giro) / N * 6.2832, a1 = a0 + 6.2832 / N, r = caja.width * 0.24, pt = (a, l) => `${(cx + Math.cos(a) * l).toFixed(1)}px ${(cy + Math.sin(a) * l).toFixed(1)}px`;
      const el = document.createElement('span'), am = (a0 + a1) / 2, m = dentro ? r * 0.6 : r * 1.7, ox = cx + Math.cos(am) * m, oy = cy + Math.sin(am) * m;
      el.className = 'pinata__trozo';
      el.style.cssText = `left:${caja.left}px;top:${caja.top}px;width:${caja.width}px;height:${caja.height}px;transform-origin:${ox}px ${oy}px;clip-path:polygon(${dentro ? pt(a0, 0) : pt(a0, r) + ',' + pt(a1, r)},${pt(a1, dentro ? r : R)},${pt(a0, dentro ? r : R)})`;
      el.append(foto.cloneNode());
      document.body.append(el);
      const f = caja.width * (0.35 + Math.random() * 0.5), x = Math.cos(am) * f, y = Math.sin(am) * f - 70, g = (Math.random() - 0.5) * 420;
      el.animate([{ transform: 'none', easing: 'cubic-bezier(.1, .7, .5, 1)' }, { transform: `translate(${x}px, ${y}px) rotate(${g * 0.4}deg)`, offset: 0.35, easing: 'cubic-bezier(.5, 0, .9, .6)' }, { transform: `translate(${x * 1.7}px, ${y + innerHeight}px) rotate(${g}deg)` }], { duration: 1300 + Math.random() * 400, fill: 'forwards' }).onfinish = () => el.remove();
    }
  }
  function golpeImagen(p, caja, golpes) {
    agrietarImagen(p, golpes);
    if (reducido) return;
    const a = (p.x < caja.left + caja.width / 2 ? -1 : 1) * (12 + golpes * 4);
    foto.parentElement.animate([0, a, -a * 0.6, a * 0.35, -a * 0.15, 0].map(g => ({ transform: `rotate(${g}deg)` })), { duration: BALANCEO, easing: 'ease-in-out', composite: 'add' });
    capa.querySelector('.bienvenida__contenido').animate([0, 1, -0.7, 0.5, -0.3, 0].map(k => ({ transform: `translate(${k * (9 + golpes * 3)}px, ${-k * 5}px)` })), { duration: 380 });
    papelillos(p.x, p.y, 26 + golpes * 8, 9);
    goteo(p);
  }
  function papelillos(x, y, total, fuerza) {
    for (let i = 0; i < total; i++) {
      const el = document.createElement('i');
      el.className = 'papelillo';
      const t = 0.7 + Math.random() * 0.8, [an, al, forma] = [[12, 8, ''], [9, 9, 'border-radius:50%'], [13, 11, 'clip-path:polygon(8% 22%,46% 0,100% 30%,82% 100%,34% 84%,0 62%)'], [5, 22, 'border-radius:3px 9px']][i * 7 % 4]; // rectángulos, redondos, retales y tiras
      el.style.cssText = `left:${x}px;top:${y}px;width:${an * t}px;height:${al * t}px;${forma};background:linear-gradient(115deg, #fff5, #fff0 45%, #0003) ${COLORES[i % 5]}`;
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
    if (activo) { audio = audio || new (window.AudioContext || window.webkitAudioContext)(); audio.resume(); suena(false); setTimeout(prepararExplosion, 60); }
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
  /* Cañón de confeti: un «pop» blando de aire, el soplido y los papelitos
     que revolotean y caen. Para que suene natural: todo el ruido va filtrado
     (nunca blanco), los papeles son casi todos flojos y unos pocos más
     fuertes, hay algo de sala y el volumen se ajusta sin recortar picos.
     Se calcula una vez, al activar el sonido. */
  function explosionConfeti(ritmo) {
    const n = Math.round(ritmo * 2.6), izq = new Float32Array(n), der = new Float32Array(n);
    const az = (a, b) => a + Math.random() * (b - a), ruido = () => Math.random() * 2 - 1;
    const banda = (hz, q) => { // filtro que deja pasar solo la zona de hz
      const w = 2 * Math.PI * Math.min(hz, ritmo * 0.45) / ritmo, al = Math.sin(w) / (2 * q), a0 = 1 + al, b = al / a0, a1 = -2 * Math.cos(w) / a0, a2 = (1 - al) / a0;
      let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
      return x => { const y = b * (x - x2) - a1 * y1 - a2 * y2; x2 = x1; x1 = x; y2 = y1; y1 = y; return y; };
    };
    // El «pop» y el soplido
    const grave = banda(420, 0.7), medio = banda(1300, 0.7), aire = [0, 0], fin = Math.round(ritmo * 0.7);
    for (let i = 0; i < fin; i++) {
      const t = i / ritmo, sube = 1 - Math.exp(-t * 900), k = 1 - Math.exp(-2 * Math.PI * (450 + 2600 * Math.exp(-t * 11)) / ritmo);
      const tubo = Math.sin(2 * Math.PI * (92 * t + 1.5 * (1 - Math.exp(-t * 45)))) * Math.exp(-t * 34) * 0.32;
      const pop = tubo + (grave(ruido()) * 1.5 + medio(ruido()) * 0.75) * Math.exp(-t * 42);
      const soplo = Math.min(1, t * 35) * Math.exp(-t * 6.5) * 0.5;
      aire[0] += (ruido() - aire[0]) * k; aire[1] += (ruido() - aire[1]) * k;
      izq[i] += pop * sube + aire[0] * soplo; der[i] += pop * sube + aire[1] * soplo;
    }
    // Papelitos: roces cortos, cada uno con su tono y su sitio; más al abrirse la nube y sueltos al caer
    for (let j = 0; j < 340; j++) {
      const t0 = 0.05 + 0.16 * Math.random() - Math.log(1 - Math.random() * 0.96) * 0.52, ini = Math.round(t0 * ritmo), largo = Math.round(ritmo * az(0.012, 0.05));
      const filtro = banda(az(1500, 5200), az(0.8, 2)), fuerza = (0.09 + 0.42 * Math.random() ** 4) * Math.exp(-t0 * 0.55), lado = az(0.12, 0.88), gi = Math.sqrt(1 - lado), gd = Math.sqrt(lado);
      for (let i = 0; i < largo && ini + i < n; i++) {
        const u = i / largo, v = filtro(ruido()) * fuerza * Math.min(1, u * 7) * (1 - u) ** 2;
        izq[ini + i] += v * gi; der[ini + i] += v * gd;
      }
    }
    // Sala pequeña: ecos muy seguidos que pierden brillo, distintos en cada oído
    const salida = [izq, der].map((seco, o) => {
      const mojado = new Float32Array(n);
      for (const ms of o ? [23.9, 31.3, 38.3, 45.1] : [22.7, 29.9, 36.7, 43.3]) {
        const d = Math.round(ms * ritmo / 1000), cola = new Float32Array(d);
        let q = 0;
        for (let i = 0; i < n; i++) { const v = cola[i % d]; q += (v - q) * 0.35; cola[i % d] = seco[i] + q * 0.62; mojado[i] += v; }
      }
      let suave = 0; // y se liman los agudos, como en el aire
      return seco.map((v, i) => (suave += (v + mojado[i] * 0.09 - suave) * (1 - Math.exp(-2 * Math.PI * 7000 / ritmo))));
    });
    let pico = 0;
    for (const x of salida) for (const v of x) pico = Math.max(pico, Math.abs(v));
    return salida.map(x => x.map((v, i) => v / pico * 0.6 * Math.min(1, (n - i) / (ritmo * 0.4))));
  }
  let explosion = null;
  function prepararExplosion() {
    if (explosion) return;
    const canales = explosionConfeti(audio.sampleRate);
    explosion = audio.createBuffer(2, canales[0].length, audio.sampleRate);
    canales.forEach((c, i) => explosion.copyToChannel(c, i));
  }
  function suena(final, numero = 1) {
    if (!audio || sonido.getAttribute('aria-pressed') !== 'true') return;
    const t = audio.currentTime;
    if (final) { prepararExplosion(); const s = audio.createBufferSource(); s.buffer = explosion; s.connect(audio.destination); s.start(t); return; }
    // Golpe sordo de cartón
    const o = audio.createOscillator(), go = audio.createGain();
    o.frequency.setValueAtTime(190, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.2);
    go.gain.setValueAtTime(0.65 + numero * 0.08, t); go.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
    o.connect(go).connect(audio.destination); o.start(t); o.stop(t + 0.32);
    // Papel que cruje
    const b = audio.createBuffer(1, audio.sampleRate * 0.22, audio.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() < 0.25 ? Math.random() * 2 - 1 : 0) * (1 - i / d.length) ** 2;
    const s = audio.createBufferSource(), f = audio.createBiquadFilter(), g = audio.createGain();
    s.buffer = b; f.type = 'bandpass'; f.frequency.value = 2600; f.Q.value = 0.6; g.gain.value = 0.5;
    s.connect(f).connect(g).connect(audio.destination); s.start(t);
  }

  /* ---------- Rotura y salida ---------- */
  function romper() {
    if (cerrada) return;
    if (reducido) { cerrar(); return; }
    if (motor) motor.romper();
    else {
      const c = boton.getBoundingClientRect();
      partirImagen(dados[dados.length - 1]);
      foto.parentElement.style.visibility = 'hidden';
      papelillos(c.left + c.width / 2, c.top + c.height / 2, 90, 16);
    }
    setTimeout(cerrar, 900);
  }

  function cerrar() {
    if (cerrada) return;
    cerrada = true;
    clearTimeout(espera); // el 3D que estuviera esperando ya no entra
    try { sessionStorage.setItem(CLAVE, '1'); } catch (e) { /* sin sessionStorage */ }
    capa.classList.add('bienvenida--saliendo');
    capa.removeAttribute('aria-modal');
    document.documentElement.classList.remove('con-bienvenida');
    tapados.forEach(el => { el.inert = false; });
    const principal = document.getElementById('contenido');
    if (principal) { principal.setAttribute('tabindex', '-1'); principal.focus({ preventScroll: true }); }
    setTimeout(() => {
      reserva?.parar();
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
