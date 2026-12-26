/*! Copyright (c) 2026 Trinova Studio. Todos los derechos reservados. Ver LICENSE. */
/* =====================================================================
   Mapa de Triana (portada y contacto)
   - Fondo: foto aérea real del PNOA (Instituto Geográfico Nacional,
     CC BY 4.0 scne.es), guardada en assets/img/mapa-triana*.webp. No carga
     nada de terceros ni pone cookies.
   - Encima: calles y rutas a pie con coordenadas reales de OpenStreetMap
     (© colaboradores de OpenStreetMap, ODbL), en píxeles de la foto grande.
   - Se elige desde dónde se viene y el mapa encuadra y traza la ruta. Se
     puede arrastrar y ampliar (botones, dos dedos o Ctrl + rueda). Con un
     dedo en vertical se sigue bajando por la página.
   Uso: <div class="mapa" data-mapa></div>
   ===================================================================== */
document.addEventListener('DOMContentLoaded', () => {
  'use strict';
  const { $, $$ } = window.MF;
  const AN = 2880, AL = 2040;                 // tamaño de la foto grande
  const TIENDA = [1348, 864];
  const FOTO = 'assets/img/mapa-triana-1440.webp', FOTO_GRANDE = 'assets/img/mapa-triana.webp';
  const reducido = matchMedia('(prefers-reduced-motion: reduce)').matches;

  const PUREZA = 'L838 451L845 453L858 467L867 474L877 480L921 492L1052 533L1076 543L1090 551L1105 563L1134 590L1301 792L1355 858';
  const RUTAS = [
    { nombre: 'Puente de Triana', min: 7, metros: 510, origen: 'Puente de Isabel II, Sevilla', desde: [1047, 64], pasos: 'Cruza el puente hasta la plaza del Altozano y entra en la Calle Pureza.',
      d: `M1047 64L894 279L885 297L818 394L809 388L806 394L812 398L810 414L817 427L810 435${PUREZA}` },
    { nombre: 'Metro Plaza de Cuba', min: 8, metros: 600, origen: 'Metro Plaza de Cuba, Sevilla', desde: [1610, 1931], pasos: 'Ve por Gonzalo Segovia y Fortaleza hasta la Calle Troya, y de ahí a la Calle Pureza.',
      d: 'M1610 1931L1660 1899L1648 1879L1671 1863L1683 1860L1767 1802L1773 1799L1767 1787L1756 1750L1752 1722L1753 1703L1756 1683L1766 1644L1777 1617L1797 1593L1816 1577L1784 1513L1781 1490L1740 1404L1698 1324L1723 1307L1629 1190L1467 993L1455 979L1414 929L1355 858' },
    { nombre: 'Parking Mercado de Triana', min: 5, metros: 390, origen: 'Parking Mercado de Triana, Sevilla', desde: [892, 311], pasos: 'Sal a la plaza del Altozano y entra en la Calle Pureza.',
      d: `M892 311L890 306L888 298L851 351L818 397L813 408L815 420L817 427L810 435${PUREZA}` },
  ];
  // [nombre, x, y, lado del rótulo respecto al punto]
  const LUGARES = [
    ['Capilla de los Marineros', 1272, 696, 'izq'], ['Santa Ana', 1384, 1005, 'der'], ['Mercado de Triana', 760, 267, 'izq'],
    ['Plaza de toros', 1803, 210, 'izq'], ['Torre del Oro', 2228, 1121, 'izq'],
  ];
  const CALLES = [
    ['Calle Pureza', 'M921 492L1052 533L1090 551L1134 590L1301 792L1467 994L1629 1190L1723 1307', '4%', -13],
    ['Calle Betis', 'M1141 505L1308 643L1394 722L1490 828L1551 904L1700 1123L1793 1261L1946 1488', '14%', -9],
    ['Rodrigo de Triana', 'M672 738L707 767L841 820L1006 903L1139 980L1215 1043L1323 1180L1400 1286L1521 1429', '20%', 18],
    ['Pagés del Corro', 'M567 902L629 933L833 1001L932 1041L1048 1107L1185 1208L1333 1382L1521 1617', '14%', 18],
    ['San Jacinto', 'M462 760L551 690L616 630L655 585L713 513L766 448', '8%', -9],
  ];
  const lim = (v, a, b) => Math.max(a, Math.min(b, v));

  $$('[data-mapa]').forEach((caja, n) => {
    const id = `mapa${n}`;
    caja.innerHTML = `
      <div class="mapa__vista">
        <div class="mapa__plano" aria-hidden="true">
          <img src="${FOTO}" alt="" width="${AN}" height="${AL}" loading="lazy" decoding="async" draggable="false">
          <svg viewBox="0 0 ${AN} ${AL}" focusable="false">
            <path class="mapa__borde"/><path class="mapa__ruta" pathLength="1"/>
            ${CALLES.map(([t, d, en, dy], i) => `<path id="${id}-c${i}" d="${d}" fill="none"/><text class="mapa__calle" style="--dy:${dy}"><textPath href="#${id}-c${i}" startOffset="${en}">${t}</textPath></text>`).join('')}
            <path id="${id}-rio" d="M1290 340L1560 590L1790 900L2010 1230" fill="none"/><text class="mapa__rio"><textPath href="#${id}-rio" startOffset="6%">Guadalquivir</textPath></text>
          </svg>
        </div>
        <div class="mapa__lugares" aria-hidden="true">
          ${LUGARES.map(([t, , , lado]) => `<span class="mapa__lugar mapa__lugar--${lado}"><span class="mapa__texto">${t}</span></span>`).join('')}
          <span class="mapa__origen"><span class="mapa__texto"></span></span>
        </div>
        <button class="mapa__pin" type="button" aria-expanded="false" aria-controls="${id}-ficha" aria-label="Martín Flores, Calle Pureza 74: ver dirección y horario">
          <span class="mapa__disco"><img src="assets/img/iconos/pinatas.webp" alt=""></span>
          <span class="mapa__rotulo" aria-hidden="true">Martín Flores</span>
        </button>
        <div class="mapa__zoom">
          <button type="button" data-zoom="1.5" aria-label="Acercar el mapa">+</button><button type="button" data-zoom="0.6667" aria-label="Alejar el mapa">−</button>
        </div>
        <div class="mapa__ficha" id="${id}-ficha" hidden>
          <p class="mapa__nombre">Calle Pureza, 74</p>
          <p data-estado-tienda></p>
          <p>Lunes a viernes, 10:00–13:45 y 17:00–19:45<br>Sábado, 10:00–13:45</p>
        </div>
        <p class="mapa__credito">Foto: <a href="https://pnoa.ign.es/" target="_blank" rel="noopener">PNOA, CC BY 4.0 scne.es</a> · <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© OpenStreetMap</a></p>
      </div>
      <div class="mapa__guia">
        <p class="mapa__pregunta" id="${id}-desde">¿Desde dónde vienes?</p>
        <div class="mapa__rutas" role="group" aria-labelledby="${id}-desde">
          ${RUTAS.map((r, i) => `<button type="button" aria-pressed="false" data-ruta="${i}"><b>${r.nombre}</b><span>${r.min} min a pie</span></button>`).join('')}
        </div>
        <p class="mapa__pasos" aria-live="polite"></p>
      </div>`;

    const vista = $('.mapa__vista', caja), plano = $('.mapa__plano', caja), foto = $('img', plano), pin = $('.mapa__pin', caja), ficha = $('.mapa__ficha', caja);
    const origen = $('.mapa__origen', caja), trazo = $('.mapa__ruta', caja), borde = $('.mapa__borde', caja), pasos = $('.mapa__pasos', caja);
    const lugares = $$('.mapa__lugar', caja);
    const puntos = [...lugares.map((el, i) => [el, LUGARES[i][1], LUGARES[i][2]]), [pin, ...TIENDA]];
    let ruta = RUTAS[0], v = { x: TIENDA[0], y: TIENDA[1], k: 0.4 }, animacion = 0, tocado = false;

    /* ---------- Vista: centro (x, y) en píxeles de la foto y escala k ---------- */
    // Las medidas se guardan: preguntarlas en cada fotograma obligaba a recalcular la página entera
    let ancho = vista.clientWidth, alto = vista.clientHeight, rotulos = [], kPuesta = 0;
    const medir = () => { ancho = vista.clientWidth; alto = vista.clientHeight; rotulos = lugares.map(el => el.firstElementChild.offsetWidth + 16); };
    const minimo = () => Math.max(ancho / AN, alto / AL);
    const ajustar = q => {
      const k = lim(q.k, minimo(), 1.1), mw = ancho / 2 / k, mh = alto / 2 / k;
      return { k, x: lim(q.x, mw, AN - mw), y: lim(q.y, mh, AL - mh) };
    };
    function pintar(enMarcha) {
      const w = ancho, h = alto, tx = w / 2 - v.x * v.k, ty = h / 2 - v.y * v.k;
      plano.style.transform = `translate(${tx}px, ${ty}px) scale(${v.k})`;
      // Grosor de líneas y letras: rehacerlo es caro, así que en marcha solo va a saltos
      if (enMarcha ? Math.abs(v.k / kPuesta - 1) > 0.12 : v.k !== kPuesta) { kPuesta = v.k; plano.style.setProperty('--k', v.k); }
      for (const [el, x, y] of puntos) el.style.transform = `translate(${tx + x * v.k}px, ${ty + y * v.k}px)`;
      // Un rótulo que no cabe entero se esconde
      lugares.forEach((el, i) => {
        const [, x, y, lado] = LUGARES[i], px = tx + x * v.k, py = ty + y * v.k, a = rotulos[i];
        const x0 = lado === 'izq' ? px - a : px - 6, x1 = lado === 'izq' ? px + 6 : px + a;
        el.classList.toggle('mapa__lugar--fuera', x0 < 4 || x1 > w - 4 || py < 16 || py > h - 34 || (x1 > w - 64 && py < 118));
      });
      origen.style.transform = `translate(${tx + ruta.desde[0] * v.k}px, ${ty + ruta.desde[1] * v.k}px)`;
      // La foto grande solo se pide si de verdad hace falta más detalle
      if (v.k * Math.min(devicePixelRatio || 1, 2) > 0.95 && !foto.dataset.grande) {
        foto.dataset.grande = '1';
        const g = new Image(); g.onload = () => { foto.src = g.src; }; g.src = FOTO_GRANDE;
      }
    }
    function ir(meta, suave = true) {
      cancelAnimationFrame(animacion);
      meta = ajustar(meta);
      if (!suave || reducido) { v = meta; pintar(); return; }
      const a = { ...v }, t0 = performance.now();
      const paso = t => {
        const p = lim((t - t0) / 700, 0, 1), e = 1 - (1 - p) ** 3;
        v = { x: a.x + (meta.x - a.x) * e, y: a.y + (meta.y - a.y) * e, k: a.k * (meta.k / a.k) ** e };
        pintar(p < 1);
        if (p < 1) animacion = requestAnimationFrame(paso);
      };
      animacion = requestAnimationFrame(paso);
    }
    function encuadrar(suave) {
      medir();
      const [x, y] = ruta.desde, w = ancho, h = alto, dx = x - TIENDA[0], dy = y - TIENDA[1];
      // Lo que ocupan en pantalla el pin y la salida con su rótulo; arriba a la derecha están los botones
      const anchoPin = 50 + $('.mapa__rotulo', caja).offsetWidth, anchoOrigen = 20 + origen.firstElementChild.offsetWidth;
      const hueco = dy < 0 ? [0, 62] : [62, 0];
      const xs = ruta.d.match(/[ML]\d+/g).map(t => +t.slice(1) - TIENDA[0]), xMin = Math.min(...xs), xMax = Math.max(...xs);
      let k = 0.75, a, b, c, d;
      for (; k > 0.2; k -= 0.01) {
        a = Math.min(-44, xMin * k - 14) - 10; b = Math.max(anchoPin + hueco[0], dx * k + anchoOrigen + hueco[1], xMax * k + 10) + 8;
        c = Math.min(-88, dy * k - 18) - 12; d = Math.max(14, dy * k + 18) + 30;
        if (b - a <= w && d - c <= h) break;
      }
      ir({ k, x: TIENDA[0] + (a + b) / 2 / k, y: TIENDA[1] + (c + d) / 2 / k }, suave);
    }

    /* ---------- Rutas ---------- */
    function elegir(i, suave) {
      ruta = RUTAS[i];
      $$('[data-ruta]', caja).forEach((b, j) => b.setAttribute('aria-pressed', i === j));
      trazo.setAttribute('d', ruta.d); borde.setAttribute('d', ruta.d);
      origen.firstElementChild.textContent = ruta.nombre;
      origen.classList.toggle('mapa__origen--abajo', ruta.desde[1] > TIENDA[1]); // rótulo por encima, sin tapar el crédito
      const enlace = `https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent(ruta.origen)}&destination=${encodeURIComponent('Calle Pureza 74, 41010 Sevilla')}&travelmode=walking`;
      pasos.innerHTML = `${ruta.pasos} Son unos ${ruta.metros} metros. <a href="${enlace}" target="_blank" rel="noopener">Abrir la ruta en Google Maps</a>`;
      if (suave) { caja.classList.remove('mapa--visto'); void trazo.getBoundingClientRect(); caja.classList.add('mapa--visto'); }
      // El rótulo de un lugar se quita si coincide con la salida
      $$('.mapa__lugar', caja).forEach(el => { el.hidden = ruta.nombre.includes(el.textContent); });
      encuadrar(suave);
    }
    $$('[data-ruta]', caja).forEach((b, i) => b.addEventListener('click', () => { tocado = false; ver(false); elegir(i, true); }));

    /* ---------- Arrastrar y ampliar ---------- */
    const dedos = new Map();
    const zoom = (f, cx = ancho / 2, cy = alto / 2, suave) => {
      tocado = true;
      const k = lim(v.k * f, minimo(), 1.1), dx = cx - ancho / 2, dy = cy - alto / 2;
      ir({ k, x: v.x + dx / v.k - dx / k, y: v.y + dy / v.k - dy / k }, suave);
    };
    $$('[data-zoom]', caja).forEach(b => b.addEventListener('click', () => zoom(+b.dataset.zoom, undefined, undefined, true)));
    vista.addEventListener('wheel', e => {
      if (!e.ctrlKey) return; // la rueda sola sigue bajando la página
      e.preventDefault();
      const r = vista.getBoundingClientRect();
      zoom(Math.exp(-e.deltaY * 0.004), e.clientX - r.left, e.clientY - r.top);
    }, { passive: false });
    vista.addEventListener('pointerdown', e => {
      if (e.target.closest('button, a, .mapa__ficha') || e.button) return;
      cancelAnimationFrame(animacion);
      dedos.set(e.pointerId, [e.clientX, e.clientY]);
      vista.setPointerCapture(e.pointerId);
      vista.classList.add('mapa__vista--arrastra');
    });
    vista.addEventListener('pointermove', e => {
      const antes = dedos.get(e.pointerId);
      if (!antes) return;
      const ahora = [e.clientX, e.clientY], otro = [...dedos].find(([k]) => k !== e.pointerId)?.[1];
      dedos.set(e.pointerId, ahora);
      tocado = true;
      const reparto = otro ? 2 : 1;
      ir({ k: v.k, x: v.x - (ahora[0] - antes[0]) / v.k / reparto, y: v.y - (ahora[1] - antes[1]) / v.k / reparto }, false);
      if (otro) {
        const d = p => Math.hypot(p[0] - otro[0], p[1] - otro[1]) || 1, r = vista.getBoundingClientRect();
        zoom(d(ahora) / d(antes), (ahora[0] + otro[0]) / 2 - r.left, (ahora[1] + otro[1]) / 2 - r.top);
      }
    });
    const suelta = e => { dedos.delete(e.pointerId); if (!dedos.size) vista.classList.remove('mapa__vista--arrastra'); };
    vista.addEventListener('pointerup', suelta);
    vista.addEventListener('pointercancel', suelta);

    /* ---------- Ficha de la tienda ---------- */
    function ver(abierta) {
      ficha.hidden = !abierta;
      pin.setAttribute('aria-expanded', abierta);
      if (abierta) $('[data-estado-tienda]', ficha).textContent = window.MF.estadoTienda().texto;
    }
    pin.addEventListener('click', () => ver(ficha.hidden));
    caja.addEventListener('keydown', e => { if (e.key === 'Escape' && !ficha.hidden) { ver(false); pin.focus(); } });
    document.addEventListener('click', e => { if (!ficha.hidden && !vista.contains(e.target)) ver(false); });

    elegir(0, false);
    new ResizeObserver(() => { if (vista.clientWidth) { medir(); tocado ? ir(v, false) : encuadrar(false); } }).observe(vista);
    // La ruta se traza cuando el mapa entra en pantalla
    new IntersectionObserver((es, o) => es.forEach(e => { if (e.isIntersecting) { caja.classList.add('mapa--visto'); o.disconnect(); } }), { threshold: 0.3 }).observe(vista);
  });
});
