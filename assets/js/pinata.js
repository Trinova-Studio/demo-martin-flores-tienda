/* =====================================================================
   Bienvenida con piñata (solo en la portada)

   - La capa #bienvenida tapa la web hasta que se dan 3 golpes a la piñata
     o se pulsa «Saltar» (o Escape).
   - La piñata es 3D (assets/js/pinata3d.js, WebGL con Three.js). Si el
     navegador no tiene WebGL o no carga Three.js, se usa el dibujo SVG 2D
     de siempre con la misma lógica.
   - Cada golpe: balanceo de péndulo desde la cuerda, aplastamiento,
     rótulo «¡PAM!», trocitos de papel, una red de grietas que nace donde
     se golpea y crece con cada golpe, casilla del contador y un mensaje.
   - Al último golpe: lluvia de confeti en un <canvas> y la capa se funde
     (opacity + visibility). El confeti cae ya sobre la web.
   - Solo una vez por sesión: sessionStorage 'mf-pinata-vista'.
   - Accesibilidad: role="dialog" + aria-modal; el resto de la página queda
     inert mientras tanto; el foco no sale de la capa (Tab circula entre
     «Saltar» y la piñata) y, al cerrar, pasa a <main id="contenido">.
   Todo se anima con transform y opacity.
   ===================================================================== */
(() => {
  'use strict';
  const capa = document.getElementById('bienvenida');
  if (!capa || capa.hidden) return; // ya vista en esta sesión, o sin JS

  const GOLPES = 3;
  const CLAVE = 'mf-pinata-vista';
  const MENSAJES = ['¡Así se hace! Ya cruje…', '¡Uno más y se rompe!', '¡Rota! Pasa, pasa'];
  const reducido = matchMedia('(prefers-reduced-motion: reduce)').matches;

  const pinata = capa.querySelector('.pinata');
  const boton = capa.querySelector('.pinata__boton');
  const saltar = capa.querySelector('.bienvenida__saltar');
  const mensaje = capa.querySelector('.pinata__mensaje');
  const casillas = capa.querySelectorAll('.pinata__golpes li');
  let golpes = 0;
  let cerrada = false;

  /* El resto de la página, inert mientras está la piñata. Se hace al
     cargar el DOM para incluir lo que añade app.js (botón de WhatsApp). */
  let tapados = [];
  const taparPagina = () => {
    tapados = [...document.body.children].filter(el => el !== capa && el.tagName !== 'SCRIPT' && !el.inert);
    tapados.forEach(el => { el.inert = true; });
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', taparPagina);
  else taparPagina();
  /* ---------- Piñata 3D ----------
     Mientras carga se oculta el SVG (clase bienvenida--cargando). Si en
     4 s no está lista, o falla, se queda la 2D. */
  let motor = null;
  let cargando = true;
  const urlMotor = new URL('pinata3d.js', document.currentScript.src).href;
  capa.classList.add('bienvenida--cargando');
  const usar2D = () => { if (!cargando) return; cargando = false; capa.classList.remove('bienvenida--cargando'); };
  const espera = setTimeout(usar2D, 4000);
  import(urlMotor)
    .then(m => {
      if (!cargando || cerrada) return;
      motor = m.iniciar({ capa, boton, reducido, logo: crearLogo() });
      cargando = false;
      clearTimeout(espera);
      capa.classList.remove('bienvenida--cargando');
      capa.classList.add('bienvenida--3d');
    })
    .catch(err => { console.warn('Piñata 3D no disponible, se usa la 2D:', err); clearTimeout(espera); usar2D(); });
  function crearLogo() {
    const img = new Image();
    img.src = capa.querySelector('.pinata__dibujo image')?.getAttribute('href') || 'assets/img/logo-martin-flores.png';
    return img;
  }

  // El foco entra en la capa (no en la piñata, para no pintar el anillo de foco a quien usa ratón)
  capa.tabIndex = -1;
  capa.focus();

  /* ---------- Golpe ----------
     1. Péndulo: la piñata se balancea desde la cuerda hacia el lado contrario
        al golpe y va frenando (varias oscilaciones). Con composite 'add' los
        golpes seguidos se suman en vez de cortarse.
     2. Aplastamiento del dibujo (se encoge y rebota).
     3. Rótulo de impacto («¡PAM!», «¡ZAS!»…) donde se ha golpeado.
     4. Trocitos de papel que saltan y la grieta abre o crece. */
  const dibujo = capa.querySelector('.pinata__dibujo');
  const ONOMATOPEYAS = ['¡PAM!', '¡ZAS!', '¡TOC!', '¡PUM!', '¡CRAC!'];

  boton.addEventListener('click', e => {
    if (cerrada || cargando || golpes >= GOLPES) return;
    golpes++;
    casillas[golpes - 1]?.classList.add('dado');
    mensaje.textContent = MENSAJES[golpes - 1];
    const quedan = GOLPES - golpes;
    boton.setAttribute('aria-label', quedan ? `Golpear la piñata. Quedan ${quedan} golpe${quedan > 1 ? 's' : ''}` : 'Piñata rota');

    // Punto del golpe: donde se ha pulsado; con teclado (sin coordenadas), uno al azar en la bola
    const caja = boton.getBoundingClientRect();
    const centro = { x: caja.left + caja.width / 2, y: caja.top + caja.height * BOLA.y / 340 };
    const conRaton = e.clientX || e.clientY;
    const golpe = conRaton
      ? { x: e.clientX, y: e.clientY, conRaton: true }
      : { x: centro.x + (Math.random() - 0.5) * caja.width * 0.5, y: centro.y + (Math.random() - 0.5) * caja.width * 0.4, conRaton: false };

    if (motor) {
      // 3D: el motor hace el péndulo, la grieta y los trocitos; aquí solo el «¡PAM!»
      const punto = motor.golpe({ x: golpe.x, y: golpe.y, conRaton: golpe.conRaton, numero: golpes });
      if (!reducido) impacto(punto.x, punto.y);
      if (golpes >= GOLPES) setTimeout(romper, reducido ? 0 : 260);
      return;
    }

    // Grieta: el primer golpe la abre donde se ha pulsado; los siguientes la hacen crecer
    agrietar(golpe);

    if (!reducido) {
      const lado = golpe.x < centro.x ? -1 : 1; // golpe por la izquierda → se va a la derecha
      const a = (7 + golpes * 1.6) * lado;
      pinata.animate([
        { transform: 'rotate(0deg)' },
        { transform: `rotate(${a}deg)`, offset: 0.16 },
        { transform: `rotate(${-a * 0.62}deg)`, offset: 0.38 },
        { transform: `rotate(${a * 0.36}deg)`, offset: 0.58 },
        { transform: `rotate(${-a * 0.18}deg)`, offset: 0.76 },
        { transform: `rotate(${a * 0.07}deg)`, offset: 0.9 },
        { transform: 'rotate(0deg)' },
      ], { duration: 1600, easing: 'ease-in-out', composite: 'add' });
      dibujo.animate([
        { transform: 'scale(1, 1)' },
        { transform: `scale(1.1, .86) rotate(${lado * 3}deg)`, offset: 0.14 },
        { transform: 'scale(.95, 1.06)', offset: 0.42 },
        { transform: 'scale(1.02, .98)', offset: 0.7 },
        { transform: 'scale(1, 1)' },
      ], { duration: 380, easing: 'ease-out' });
      impacto(golpe.x, golpe.y);
      confeti(golpe.x, golpe.y, { total: 14, fuerza: 6, dura: 1100 });
    }

    if (golpes >= GOLPES) setTimeout(romper, reducido ? 0 : 260);
  });

  /* Rótulo de impacto: estrella amarilla con borde de tinta y una onomatopeya */
  function impacto(x, y) {
    const caja = capa.getBoundingClientRect();
    const el = document.createElement('div');
    el.className = 'pinata__impacto';
    el.setAttribute('aria-hidden', 'true');
    el.style.left = `${x - caja.left}px`;
    el.style.top = `${y - caja.top}px`;
    const puntas = 12;
    const estrella = Array.from({ length: puntas * 2 }, (_, i) => {
      const r = i % 2 ? 26 + Math.random() * 6 : 46 + Math.random() * 6;
      const ang = (i / (puntas * 2)) * Math.PI * 2;
      return `${(50 + Math.cos(ang) * r).toFixed(1)},${(50 + Math.sin(ang) * r).toFixed(1)}`;
    }).join(' ');
    el.innerHTML = `<svg viewBox="0 0 100 100"><polygon points="${estrella}"/></svg><span>${ONOMATOPEYAS[Math.floor(Math.random() * ONOMATOPEYAS.length)]}</span>`;
    capa.append(el);
    const giro = (Math.random() - 0.5) * 30;
    el.animate([
      { transform: `translate(-50%, -50%) scale(.3) rotate(${giro}deg)`, opacity: 1 },
      { transform: `translate(-50%, -50%) scale(1.12) rotate(${giro}deg)`, opacity: 1, offset: 0.35 },
      { transform: `translate(-50%, -70%) scale(1) rotate(${giro}deg)`, opacity: 0 },
    ], { duration: 650, easing: 'ease-out', fill: 'forwards' }).onfinish = () => el.remove();
  }

  /* ---------- Grieta (una sola red de fractura) ----------
     Como un golpe en papel duro o en cristal:
     - Golpe 1: se abre un punto de impacto (agujero) donde se pulsa y salen
       5 radios repartidos alrededor, casi rectos.
     - Golpes siguientes: cada radio se alarga y a veces se bifurca en una
       rama corta; en los golpes 2 y 4 aparece un anillo que une radios
       vecinos (la «tela de araña» típica de un impacto).
     - Los radios siguen el anillo de papel (ninguno va hacia el centro).
     - Las líneas son más gruesas cerca del impacto y se afinan hacia fuera.
     - Debajo de cada línea hay un filo claro desplazado: da relieve.
     Todo va recortado a la bola y por debajo del medallón del logo. */
  const NS = 'http://www.w3.org/2000/svg';
  const BOLA = { x: 140, y: 138, r: 98 };
  const grupoGrietas = capa.querySelector('.pinata__grietas');
  const azar = (min, max) => min + Math.random() * (max - min);
  let red = null; // { origen, rayos: [[{x,y}...]], puntas: [{x,y,dir,ancho,rayo}] }
  let capaFilos, capaLineas;

  // Pasa un punto de la pantalla a coordenadas del dibujo (tiene en cuenta el balanceo)
  function aDibujo(x, y) {
    const m = dibujo.getScreenCTM();
    if (!m) return null;
    const p = new DOMPoint(x, y).matrixTransform(m.inverse());
    return { x: p.x, y: p.y };
  }

  // Punto de impacto: el del golpe, llevado al anillo de papel (entre el medallón y el borde)
  function puntoDeImpacto(golpe) {
    const p = golpe.conRaton ? aDibujo(golpe.x, golpe.y) : null;
    let ang = azar(0, Math.PI * 2);
    if (p) ang = Math.atan2(p.y - BOLA.y, p.x - BOLA.x);
    const rad = azar(74, 80); // en medio del anillo de papel: la grieta tiene sitio para crecer
    return { x: BOLA.x + Math.cos(ang) * rad, y: BOLA.y + Math.sin(ang) * rad };
  }

  // Un tramo de grieta: filo claro + línea de tinta, con su grosor y dibujado progresivo
  let orden = 0;
  function tramo(a, b, ancho, retraso) {
    const d = `M${a.x.toFixed(1)} ${a.y.toFixed(1)} L${b.x.toFixed(1)} ${b.y.toFixed(1)}`;
    const filo = document.createElementNS(NS, 'path');
    filo.setAttribute('class', 'pinata__grieta-filo');
    filo.setAttribute('d', d);
    filo.setAttribute('transform', 'translate(.9 1.1)');
    filo.style.strokeWidth = (ancho * 0.9).toFixed(2);
    const linea = document.createElementNS(NS, 'path');
    linea.setAttribute('class', 'pinata__grieta-linea');
    linea.setAttribute('d', d);
    linea.style.strokeWidth = ancho.toFixed(2);
    capaFilos.append(filo);
    capaLineas.append(linea);
    if (reducido) return;
    [filo, linea].forEach(el => {
      const len = el.getTotalLength();
      el.style.strokeDasharray = len;
      el.animate([{ strokeDashoffset: len }, { strokeDashoffset: 0 }], { duration: 140, delay: retraso, easing: 'ease-out', fill: 'backwards' })
        .onfinish = () => { el.style.strokeDasharray = ''; };
    });
  }

  // Diferencia entre dos ángulos, de -π a π
  const difAng = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));

  /* Si la punta se acerca al borde de la bola o al medallón, se curva para
     seguir el anillo de papel: así la grieta rodea la piñata en vez de
     perderse por el borde. */
  function guiar(x, y, dir) {
    const r = Math.hypot(x - BOLA.x, y - BOLA.y);
    const fuera = r > BOLA.r - 18, dentro = r < 66;
    if (!fuera && !dentro) return dir;
    const th = Math.atan2(y - BOLA.y, x - BOLA.x);
    const t1 = th + Math.PI / 2, t2 = th - Math.PI / 2;
    const horario = Math.abs(difAng(dir, t1)) < Math.abs(difAng(dir, t2));
    const tangente = horario ? t1 : t2;
    const signo = horario ? 1 : -1; // girar más allá de la tangente = hacia el centro
    const objetivo = tangente + signo * (fuera ? 0.35 : -0.35);
    return dir + difAng(objetivo, dir) * 0.7;
  }

  // Alarga una punta un paso (casi recta, guiada por el anillo) y devuelve la nueva punta
  function alargar(punta, retraso) {
    const dir = guiar(punta.x, punta.y, punta.dir) + azar(-0.18, 0.18);
    const largo = azar(12, 17);
    const b = { x: punta.x + Math.cos(dir) * largo, y: punta.y + Math.sin(dir) * largo };
    tramo(punta, b, punta.ancho, retraso);
    red.rayos[punta.rayo].push(b);
    return { ...b, dir, ancho: Math.max(punta.ancho * 0.88, 1.7), rayo: punta.rayo };
  }

  // Anillo: une el punto «nivel» de cada radio con el del radio vecino, con un leve quiebro
  function anillo(nivel, retraso) {
    const n = red.rayos.length;
    for (let i = 0; i < n; i++) {
      const a = red.rayos[i][nivel], b = red.rayos[(i + 1) % n][nivel];
      if (!a || !b || Math.random() < 0.25) continue; // algún hueco, como en un impacto real
      const medio = { x: (a.x + b.x) / 2 + azar(-3, 3), y: (a.y + b.y) / 2 + azar(-3, 3) };
      tramo(a, medio, 1.8, retraso);
      tramo(medio, b, 1.6, retraso + 70);
    }
  }

  function agrietar(golpe) {
    if (!red) {
      capaFilos = document.createElementNS(NS, 'g');
      capaLineas = document.createElementNS(NS, 'g');
      grupoGrietas.append(capaFilos, capaLineas);
      const origen = puntoDeImpacto(golpe);
      red = { origen, rayos: [], puntas: [] };
      // Agujero del impacto: polígono irregular oscuro
      const lados = 7;
      const agujero = document.createElementNS(NS, 'polygon');
      agujero.setAttribute('class', 'pinata__agujero');
      agujero.setAttribute('points', Array.from({ length: lados }, (_, i) => {
        const a = (i / lados) * Math.PI * 2, r = i % 2 ? azar(2.5, 4) : azar(5, 7.5);
        return `${(origen.x + Math.cos(a) * r).toFixed(1)},${(origen.y + Math.sin(a) * r).toFixed(1)}`;
      }).join(' '));
      grupoGrietas.append(agujero);
      // 5 radios: uno hacia fuera y dos a cada lado, siguiendo el anillo de papel
      // (ninguno va hacia el centro, que tapa el medallón)
      const fuera = Math.atan2(origen.y - BOLA.y, origen.x - BOLA.x);
      [0, 1.2, -1.2, 2.2, -2.2].forEach((desvio, i) => {
        red.rayos.push([origen]);
        let punta = { ...origen, dir: fuera + desvio + azar(-0.15, 0.15), ancho: 4.8, rayo: i };
        punta = alargar(punta, i * 30);
        red.puntas.push(alargar(punta, i * 30 + 120));
      });
      return;
    }
    orden++;
    // Cada punta avanza dos pasos; a veces se bifurca en una rama corta y más fina
    const nuevas = [];
    red.puntas.forEach((p, i) => {
      const retraso = i * 25;
      const sigue = alargar(alargar(p, retraso), retraso + 110);
      nuevas.push(sigue);
      if (Math.random() < 0.4) {
        const lado = Math.random() < 0.5 ? -1 : 1;
        const rama = { ...p, dir: p.dir + lado * azar(0.45, 0.8), ancho: p.ancho * 0.6, rayo: p.rayo };
        const largo = azar(9, 14);
        const b = { x: rama.x + Math.cos(rama.dir) * largo, y: rama.y + Math.sin(rama.dir) * largo };
        tramo(rama, b, rama.ancho, retraso + 60);
      }
    });
    red.puntas = nuevas;
    if (orden === 1) anillo(2, 220);
    if (orden === 3) anillo(4, 220);
  }

  /* ---------- Rotura: confeti y salida ---------- */
  function romper() {
    const caja = boton.getBoundingClientRect();
    const x = caja.left + caja.width / 2;
    const y = caja.top + caja.height * BOLA.y / 340; // centro de la bola
    if (reducido) { cerrar(); return; }
    if (motor) {
      const c = motor.centro();
      motor.romper();
      confeti(c.x, c.y);
      setTimeout(cerrar, 1300);
      return;
    }
    pinata.animate([
      { transform: 'scale(1)', opacity: 1 },
      { transform: 'scale(1.25)', opacity: 0 },
    ], { duration: 220, easing: 'ease-in', fill: 'forwards' });
    confeti(x, y);
    setTimeout(cerrar, 650);
  }

  function cerrar() {
    if (cerrada) return;
    cerrada = true;
    try { sessionStorage.setItem(CLAVE, '1'); } catch (e) { /* sin sessionStorage */ }
    capa.classList.add('bienvenida--saliendo');
    capa.removeAttribute('aria-modal');
    document.documentElement.classList.remove('con-bienvenida');
    tapados.forEach(el => { el.inert = false; });
    // El foco pasa al contenido principal
    const principal = document.getElementById('contenido');
    if (principal) { principal.setAttribute('tabindex', '-1'); principal.focus({ preventScroll: true }); }
    const quitar = () => { motor?.parar(); motor = null; capa.remove(); };
    capa.addEventListener('transitionend', quitar, { once: true });
    setTimeout(quitar, 900); // por si no hay transición (reducir movimiento)
  }

  saltar.addEventListener('click', cerrar);

  /* ---------- Teclado: Escape salta; Tab no sale de la capa ---------- */
  capa.addEventListener('keydown', e => {
    if (cerrada) return;
    if (e.key === 'Escape') { e.preventDefault(); cerrar(); return; }
    if (e.key !== 'Tab') return;
    const enfocables = [saltar, boton];
    const i = enfocables.indexOf(document.activeElement);
    e.preventDefault();
    enfocables[(i + (e.shiftKey ? -1 : 1) + enfocables.length) % enfocables.length].focus();
  });

  /* ---------- Confeti con canvas ----------
     Papelitos y chuches (rectángulos y círculos) que salen de la piñata,
     caen con gravedad y se desvanecen; luego se borra el lienzo.
     Sin opciones: la lluvia grande al romperse. Con { total, fuerza, dura }:
     los trocitos pequeños que saltan en cada golpe. */
  function confeti(x, y, opciones = {}) {
    const lienzo = document.createElement('canvas');
    lienzo.className = 'confeti';
    lienzo.setAttribute('aria-hidden', 'true');
    document.body.append(lienzo);
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const W = innerWidth, H = innerHeight;
    lienzo.width = W * dpr; lienzo.height = H * dpr;
    const ctx = lienzo.getContext('2d');
    ctx.scale(dpr, dpr);

    const colores = ['#C8102E', '#FFD43B', '#fbbf24', '#FFFFFF', '#151515', '#1C7A45'];
    const total = opciones.total || (W < 600 ? 120 : 200);
    const maxFuerza = opciones.fuerza || 10;
    const piezas = Array.from({ length: total }, (_, i) => {
      const angulo = Math.random() * Math.PI * 2;
      const fuerza = 3 + Math.random() * maxFuerza;
      return {
        x, y,
        vx: Math.cos(angulo) * fuerza,
        vy: Math.sin(angulo) * fuerza - 7,
        w: 6 + Math.random() * 8, h: 4 + Math.random() * 7,
        giro: Math.random() * Math.PI, vGiro: (Math.random() - 0.5) * 0.35,
        color: colores[i % colores.length],
        circulo: Math.random() < 0.22,
      };
    });

    const DURA = opciones.dura || 2600, FUNDIDO = Math.min(700, DURA / 2);
    const inicio = performance.now();
    let antes = inicio;
    (function paso(ahora) {
      const t = ahora - inicio;
      const k = Math.min((ahora - antes) / 16.67, 3); // misma velocidad a 60 o 120 Hz
      antes = ahora;
      ctx.clearRect(0, 0, W, H);
      ctx.globalAlpha = Math.max(0, Math.min(1, (DURA - t) / FUNDIDO));
      for (const p of piezas) {
        p.vy += 0.32 * k;
        p.vx *= Math.pow(0.985, k);
        p.x += p.vx * k; p.y += p.vy * k;
        p.giro += p.vGiro * k;
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.giro);
        ctx.fillStyle = p.color;
        ctx.strokeStyle = '#151515';
        ctx.lineWidth = 1;
        if (p.circulo) { ctx.beginPath(); ctx.arc(0, 0, p.h * 0.7, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); }
        else { ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h); ctx.strokeRect(-p.w / 2, -p.h / 2, p.w, p.h); }
        ctx.restore();
      }
      if (t < DURA) requestAnimationFrame(paso);
      else lienzo.remove();
    })(inicio);
  }
})();
