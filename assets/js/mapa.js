/* =====================================================================
   Mapa ilustrado de Triana (portada y contacto)
   Las calles son las de verdad: trazos simplificados de OpenStreetMap
   (© colaboradores de OpenStreetMap, licencia ODbL). El pin está en el
   número 74 de la Calle Pureza. Al pulsarlo se abre la ficha con la
   dirección, el estado y el horario.
   Uso: <div class="mapa" data-mapa></div>
   ===================================================================== */
document.addEventListener('DOMContentLoaded', () => {
  'use strict';
  const { TIENDA, $ } = window.MF;
  const CALLES = {
    grande: 'M137 -2L281 -203M549 871L492 795L368 647L334 610L244 544L168 501L75 463L-30 430L-71 410L-90 397L-151 338M-59 13L-56 18L-18 45L61 98L73 100M-43 -55L-37 -40L-39 -33L-57 3L-59 13M-498 -477L-479 -471L-438 -445L-326 -358L-227 -277L-152 -189L-43 -55M73 100L137 -2M743 164L853 287M476 -139L655 64M958 404L1002 456L1015 474M853 287L917 358M917 358L958 404M655 64L743 164',
    media: 'M743 164L800 125M853 287L1026 156M762 74L898 253M958 404L1106 350M869 5L900 45M878 118L916 169M971 -81L955 -64L885 -7L848 19L700 114M73 100L89 104L111 116M685 675L492 795M409 338L459 282M206 270L156 376M159 245L206 270M669 686L723 794L725 809L746 852M103 475L8 607L-57 691L-77 714L-166 790L-233 857M50 641L-30 738M183 805L273 690M111 116L125 106L157 56M244 544L289 469M518 470L492 493L438 528M407 487L483 428M368 647L424 592M573 411L510 460M151 249L156 252M676 562L624 599M597 728L501 613L418 500L341 408L303 377L259 347L216 410M236 846L93 734L118 700L88 671M273 690L186 622M848 19L823 -13M-39 -33L-25 -52M281 188L305 150M-99 308L-33 374M281 188L225 276L220 279L206 270M-52 262L21 322L156 376L303 461L353 502L380 534L474 661L553 755M68 106L73 100M216 410L217 416L168 501M296 457L409 338M409 338L685 675M685 675L731 644M88 671L50 641M184 27L160 -2L87 -48L33 -87L12 -124L-28 -173L-31 -185L-38 -195L-117 -260L-228 -389L-250 -420L-320 -498L-385 -559L-413 -630L-430 -735L-470 -730M157 56L167 51L175 51L198 61L414 240L470 292L517 343L566 403L840 807L844 827L832 909M111 116L132 134L247 168L271 180L300 206L409 338M289 469L296 457',
    peque: 'M878 68L989 185M1022 160L1003 129L992 104L944 18L943 13M915 -31L943 13M885 -7L839 -69L831 -105L842 -133M161 142L150 179L172 218L109 357M-249 186L-189 141L-152 127L-124 96L-68 20L-59 13M101 33L90 48L92 53M800 125L878 68M878 68L919 28L943 13L969 1L1003 -18L1007 -12L1032 -32L1056 -59M992 104L949 143L865 211M-383 -271L-342 -218L-297 -148L-251 -87L-192 -2L-170 48L-152 127L-81 191L-46 226M91 81L140 15L145 4M91 81L92 95L97 102L106 105L115 103L120 99M92 53L78 72L80 73M101 33L130 -6M78 72L61 77L60 93M-158 319L-139 317L-126 308L-42 230L-24 211L42 127L42 122L54 111L56 98',
  };
  const RIO = 'M205 -40L245 30L345 112L455 205L520 262L572 325L610 392L659 445L776 614L830 690L940 690L940 546L755 302L690 215L610 135L500 45L400 -40Z';

  document.querySelectorAll('[data-mapa]').forEach((caja, n) => {
    const id = `mapa${n}`;
    caja.innerHTML = `
      <svg class="mapa__dibujo" viewBox="0 0 900 640" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
        <defs>
          <path id="${id}-pureza" d="M430 366L690 685"/><path id="${id}-pureza2" d="M118 121L262 176L300 206L404 330"/>
          <path id="${id}-betis" d="M600 443L835 797"/><path id="${id}-rodrigo" d="M160 377L303 461L353 502L474 661"/>
          <path id="${id}-pages" d="M80 465L244 544L368 647"/><path id="${id}-rio" d="M470 160L640 320L860 610"/><path id="${id}-jacinto" d="M-60 247L42 125"/>
        </defs>
        <rect width="900" height="640" fill="#EFEFF1"/>
        <path d="${RIO}" fill="#D3DAE1"/>
        <g fill="none" stroke="#fff" stroke-linecap="round" stroke-linejoin="round">
          <path d="${CALLES.peque}" stroke-width="9"/><path d="${CALLES.media}" stroke-width="13"/><path d="${CALLES.grande}" stroke-width="22"/>
        </g>
        <path class="mapa__pureza" d="M73 100L111 116L132 134L271 180L300 206L409 338L685 675" pathLength="1" fill="none" stroke="#C8102E" stroke-width="17" stroke-linecap="round" stroke-linejoin="round"/>
        <g class="mapa__hito"><path d="M437 518L496 484L512 470L487 439L453 458L419 482Z" fill="#BFC1C8" stroke="none" stroke-linejoin="round"/></g>
        <g class="mapa__hito"><path d="M384 295L366 274L395 254L410 273Z" fill="#BFC1C8" stroke="none" stroke-linejoin="round"/></g>
        <g class="mapa__rotulos">
          <text dy="-13"><textPath href="#${id}-pureza2" startOffset="4%">Calle Pureza</textPath></text>
          <text dy="21"><textPath href="#${id}-betis" startOffset="8%">Calle Betis</textPath></text>
          <text dy="22"><textPath href="#${id}-rodrigo" startOffset="2%">Rodrigo de Triana</textPath></text>
          <text dy="21"><textPath href="#${id}-pages" startOffset="4%">Pagés del Corro</textPath></text>
          <text class="mapa__rio" dy="6"><textPath href="#${id}-rio" startOffset="8%">Guadalquivir</textPath></text>
          <text x="522" y="500">Santa Ana</text>
          <text x="352" y="246" text-anchor="end">Capilla de los Marineros</text>
          <text x="96" y="76">Altozano</text>
        </g>
      </svg>
      <button class="mapa__pin" type="button" aria-expanded="false" aria-controls="${id}-ficha" aria-label="Martín Flores, Calle Pureza 74: ver dirección y horario">
        <span class="mapa__pulso" aria-hidden="true"></span><span class="mapa__pulso" aria-hidden="true"></span>
        <svg viewBox="0 0 64 80" aria-hidden="true"><path d="M32 78C24 64 4 50 4 30a28 28 0 0 1 56 0c0 20-20 34-28 48Z" fill="#C8102E" stroke="#fff" stroke-width="4"/><path d="M32 13l5 10.6 11.6 1.5-8.500 8 2.200 11.5L32 39l-10.300 5.600 2.200-11.5-8.500-8L27 23.600Z" fill="#fff"/></svg>
      </button>
      <div class="mapa__ficha" id="${id}-ficha" hidden>
        <p class="mapa__nombre">Calle Pureza, 74</p>
        <p data-estado-tienda></p>
        <p>Lunes a viernes, 10:00–13:45 y 17:00–19:45<br>Sábado, 10:00–13:45</p>
        <a class="boton boton--principal boton--peq" href="${TIENDA.mapa}" target="_blank" rel="noopener">Cómo llegar</a>
      </div>
      <a class="mapa__credito" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© OpenStreetMap</a>`;

    const pin = $('.mapa__pin', caja), ficha = $('.mapa__ficha', caja);
    const ver = abierta => {
      ficha.hidden = !abierta;
      pin.setAttribute('aria-expanded', abierta);
      if (abierta) $('[data-estado-tienda]', ficha).textContent = window.MF.estadoTienda().texto;
    };
    pin.addEventListener('click', () => ver(ficha.hidden));
    caja.addEventListener('keydown', e => { if (e.key === 'Escape' && !ficha.hidden) { ver(false); pin.focus(); } });
    document.addEventListener('click', e => { if (!ficha.hidden && !caja.contains(e.target)) ver(false); });
    // La Calle Pureza se traza cuando el mapa entra en pantalla
    new IntersectionObserver((es, o) => es.forEach(e => { if (e.isIntersecting) { caja.classList.add('mapa--visto'); o.disconnect(); } }), { threshold: 0.3 }).observe(caja);
  });
});
