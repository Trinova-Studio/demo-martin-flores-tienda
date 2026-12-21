/* =====================================================================
   Piñata en 3D (WebGL con Three.js) — la carga pinata.js

   El mismo diseño que la piñata 2D, llevado a volumen:
   - Bola de papel rizado: 9 bandas (amarillo, blanco, granate) con el
     borde de abajo en dientes, un poco levantado y ondulado, y una línea
     de tinta en cada borde. Contorno negro alrededor (estilo cómic).
   - Medallón festoneado con el logo original, curvado sobre la bola.
   - Lazo amarillo con nudo rojo, cuerda de tinta hasta arriba y flecos
     de papel colgando en corro por debajo.
   Movimiento:
   - Cuelga y gira despacio para que se vea el volumen.
   - Cada golpe: péndulo (hacia el lado contrario al golpe y hacia el
     fondo), giro, aplastamiento con rebote, trocitos de papel y una
     grieta que nace donde se golpea y crece con el segundo golpe.
   - Al romperse: la bola se parte en trozos curvos, caen chuches,
     confeti, los flecos y el medallón; la cuerda y el lazo se quedan.
   La piñata se coloca encima del <button> de la piñata (que sigue siendo
   el que recibe clics y teclado), así la maquetación no cambia.
   ===================================================================== */
import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.min.js';

const COL = {
  rojo: 0xC8102E, granate: 0x8E0A20, amarillo: 0xFFD43B, blanco: 0xFFFFFF,
  tinta: 0x151515, verde: 0x1C7A45,
};
const BANDAS = [COL.amarillo, COL.blanco, COL.granate];
const N_BANDAS = 9;
// Proporciones del dibujo 2D (viewBox 280×340, bola en 140,138 r 98)
const SVG = { w: 280, h: 340, cy: 138, r: 98 };

export function iniciar({ capa, boton, reducido, logo }) {
  /* ---------- Renderizador (si no hay WebGL, lanza y pinata.js usa la 2D) ---------- */
  const lienzo = document.createElement('canvas');
  lienzo.className = 'pinata3d';
  lienzo.setAttribute('aria-hidden', 'true');
  const renderer = new THREE.WebGLRenderer({ canvas: lienzo, antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
  renderer.setClearColor(0x000000, 0);
  capa.append(lienzo);

  const escena = new THREE.Scene();
  const camara = new THREE.PerspectiveCamera(30, 1, 0.1, 100);
  camara.position.set(0, 0, 12);
  const ALTO_VISIBLE = 2 * 12 * Math.tan(THREE.MathUtils.degToRad(15)); // a z = 0

  escena.add(new THREE.HemisphereLight(0xffffff, 0xb9b2a8, 1.05));
  const sol = new THREE.DirectionalLight(0xffffff, 2.7);
  sol.position.set(-3, 4, 5);
  escena.add(sol);

  /* ---------- Materiales ---------- */
  // Sombreado por escalones (toon), como un dibujo con luz y sombra
  const tonos = new THREE.DataTexture(new Uint8Array([60, 140, 205, 255]), 4, 1, THREE.RedFormat);
  tonos.minFilter = tonos.magFilter = THREE.NearestFilter;
  tonos.needsUpdate = true;
  const matCache = new Map();
  const toon = (color, extra = {}) => {
    const clave = color + JSON.stringify(extra);
    if (!matCache.has(clave)) matCache.set(clave, new THREE.MeshToonMaterial({ color, gradientMap: tonos, ...extra }));
    return matCache.get(clave);
  };
  const tinta = new THREE.MeshBasicMaterial({ color: COL.tinta });
  // Contorno: copia de la malla, solo caras traseras, empujada hacia fuera por su normal
  const matContorno = grosor => {
    const m = new THREE.MeshBasicMaterial({ color: COL.tinta, side: THREE.BackSide });
    m.onBeforeCompile = s => {
      s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', `vec3 transformed = position + normal * ${grosor.toFixed(4)};`);
    };
    return m;
  };
  const conContorno = (malla, grosor = 0.022) => {
    const c = new THREE.Mesh(malla.geometry, matContorno(grosor));
    malla.add(c);
    return malla;
  };

  /* ---------- Jerarquía ----------
     raiz (en el sitio del botón, escalada a su tamaño)
       └ columpio (en el punto de cuelgue, fuera de pantalla: péndulo)
           ├ cuerda
           └ colgada (bajada L)
               └ giro (giro sobre la cuerda)
                   ├ lazo
                   └ aplasta (aplastamiento al golpear)
                       └ cuerpo (bola, medallón, grietas) + flecos
     efectos (trozos que salen volando; no se balancean) */
  const raiz = new THREE.Group();
  const columpio = new THREE.Group();
  const colgada = new THREE.Group();
  const giro = new THREE.Group();
  const aplasta = new THREE.Group();
  const cuerpo = new THREE.Group();
  const efectos = new THREE.Group();
  escena.add(raiz);
  raiz.add(columpio, efectos);
  columpio.add(colgada);
  colgada.add(giro);
  giro.add(aplasta);
  aplasta.add(cuerpo);

  /* ---------- Bola de papel rizado ---------- */
  const DIENTES = 44;           // dientes por vuelta en cada borde
  const COLUMNAS = DIENTES * 8;
  const FILAS = 7;
  const PROF_DIENTE = 0.065;    // lo que cuelga cada diente sobre la banda de abajo
  const ALTO_BANDA = 2 / N_BANDAS;
  const tri = f => { const x = (f * DIENTES / (Math.PI * 2)) % 1; return 1 - Math.abs(x * 2 - 1); }; // 0…1…0 por diente
  const dirEsfera = (fi, y) => {
    const yy = THREE.MathUtils.clamp(y, -1, 1), r = Math.sqrt(1 - yy * yy);
    return new THREE.Vector3(Math.cos(fi) * r, yy, Math.sin(fi) * r);
  };

  const piezasBola = []; // para el raycast
  for (let b = 0; b < N_BANDAS; b++) {
    const yArriba = 1 - b * ALTO_BANDA + (b === 0 ? 0 : 0.02);
    const yAbajo = 1 - (b + 1) * ALTO_BANDA;
    const pos = [], idx = [], borde = [];
    for (let i = 0; i <= COLUMNAS; i++) {
      const fi = (i / COLUMNAS) * Math.PI * 2;
      const yb = yAbajo - PROF_DIENTE * tri(fi + Math.PI / DIENTES * (b % 2));
      for (let j = 0; j <= FILAS; j++) {
        const s = j / FILAS;
        const y = THREE.MathUtils.lerp(yArriba, yb, s);
        // el papel se levanta hacia el borde y ondula un poco
        const lev = 0.006 + 0.034 * s * s + 0.006 * Math.sin(fi * DIENTES * 2) * s;
        const p = dirEsfera(fi, y).multiplyScalar(1 + lev);
        pos.push(p.x, p.y, p.z);
        if (j === FILAS && i < COLUMNAS) borde.push(p.clone().multiplyScalar(1.002));
      }
    }
    for (let i = 0; i < COLUMNAS; i++) for (let j = 0; j < FILAS; j++) {
      const a = i * (FILAS + 1) + j, c = (i + 1) * (FILAS + 1) + j;
      idx.push(a, c, a + 1, c, c + 1, a + 1);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    const banda = new THREE.Mesh(g, toon(BANDAS[b % 3], { side: THREE.DoubleSide }));
    cuerpo.add(banda);
    piezasBola.push(banda);
    // línea de tinta en el borde de dientes (la última banda no tiene borde visible)
    if (b < N_BANDAS - 1) {
      const linea = new THREE.Mesh(new THREE.TubeGeometry(new Polilinea(borde, true), borde.length, 0.011, 4, true), tinta);
      cuerpo.add(linea);
    }
  }
  // Núcleo (tapa huecos) y contorno de la silueta
  const nucleo = new THREE.Mesh(new THREE.SphereGeometry(0.995, 48, 32), toon(COL.granate));
  cuerpo.add(nucleo);
  piezasBola.push(nucleo);
  const silueta = new THREE.Mesh(new THREE.SphereGeometry(1.082, 64, 40), new THREE.MeshBasicMaterial({ color: COL.tinta, side: THREE.BackSide }));
  cuerpo.add(silueta);

  /* ---------- Medallón con el logo (textura dibujada en un canvas) ---------- */
  const texMedallon = (() => {
    const T = 1024, c = document.createElement('canvas');
    c.width = c.height = T;
    const x = c.getContext('2d');
    const k = (T / 2) / 63; // px por unidad del SVG (el festón llega a 61,5)
    x.translate(T / 2, T / 2);
    x.lineJoin = 'round';
    // festón: 22 círculos con borde de tinta, tapados por el círculo blanco
    for (let i = 0; i < 22; i++) {
      const a = (i / 22) * Math.PI * 2;
      x.beginPath(); x.arc(Math.cos(a) * 54 * k, Math.sin(a) * 54 * k, 7.5 * k, 0, Math.PI * 2);
      x.fillStyle = '#fff'; x.fill(); x.lineWidth = 2.6 * k; x.strokeStyle = '#151515'; x.stroke();
    }
    x.beginPath(); x.arc(0, 0, 54 * k, 0, Math.PI * 2); x.fillStyle = '#fff'; x.fill();
    x.beginPath(); x.arc(0, 0, 46 * k, 0, Math.PI * 2);
    x.setLineDash([4 * k, 4 * k]); x.lineWidth = 2 * k; x.strokeStyle = '#C8102E'; x.stroke();
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
    const pintarLogo = img => {
      const w = 84 * k, h = w * img.naturalHeight / img.naturalWidth;
      x.setLineDash([]);
      x.drawImage(img, -w / 2, -h / 2, w, h);
      tex.needsUpdate = true;
    };
    if (logo.complete && logo.naturalWidth) pintarLogo(logo);
    else logo.addEventListener('load', () => pintarLogo(logo), { once: true });
    return tex;
  })();
  // Plano subdividido llevado a la superficie de la bola (casquete)
  const RADIO_MED = 63 / 98 / 1.1; // radio del medallón en la proyección frontal / altura
  const gMed = new THREE.PlaneGeometry(RADIO_MED * 2, RADIO_MED * 2, 40, 40);
  {
    const p = gMed.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i);
      const v = new THREE.Vector3(x, y, Math.sqrt(Math.max(0, 1 - x * x - y * y))).normalize().multiplyScalar(1.1);
      p.setXYZ(i, v.x, v.y, v.z);
    }
    gMed.computeVertexNormals();
  }
  const medallon = new THREE.Mesh(gMed, toon(0xffffff, { map: texMedallon, transparent: true, alphaTest: 0.5, side: THREE.DoubleSide }));
  cuerpo.add(medallon);
  piezasBola.push(medallon);

  /* ---------- Lazo, nudo y cuerda ---------- */
  const lazo = new THREE.Group();
  lazo.position.y = 1.07;
  giro.add(lazo);
  const amarillo = toon(COL.amarillo);
  [-1, 1].forEach(lado => {
    const lazada = conContorno(new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.055, 12, 28), amarillo), 0.02);
    lazada.scale.set(1.25, 0.7, 0.85);
    lazada.position.set(lado * 0.2, 0.08, 0);
    lazada.rotation.z = lado * 0.35;
    lazo.add(lazada);
    const cola = conContorno(new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.3, 0.03), amarillo), 0.018);
    cola.position.set(lado * 0.09, -0.08, 0.08);
    cola.rotation.z = lado * 0.5;
    cola.rotation.x = -0.35;
    lazo.add(cola);
  });
  lazo.add(conContorno(new THREE.Mesh(new THREE.SphereGeometry(0.075, 20, 14), toon(COL.rojo)), 0.02));

  const gCuerda = new THREE.CylinderGeometry(0.024, 0.024, 1, 8, 1, true);
  gCuerda.translate(0, -0.5, 0); // de y = 0 (cuelgue) hacia abajo
  const cuerda = new THREE.Mesh(gCuerda, tinta);
  columpio.add(cuerda);

  /* ---------- Flecos de papel en corro por debajo ---------- */
  const COLORES_FLECOS = [COL.rojo, COL.amarillo, COL.blanco, COL.granate];
  const flecos = [];
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2 + 0.2;
    const largo = 0.5 + ((i * 7) % 5) * 0.075;
    const g = new THREE.BoxGeometry(0.085, largo, 0.014);
    g.translate(0, -largo / 2, 0);
    const tira = conContorno(new THREE.Mesh(g, toon(COLORES_FLECOS[i % 4])), 0.014);
    const soporte = new THREE.Group(); // gira hacia fuera; la tira se balancea dentro
    soporte.position.set(Math.cos(a) * 0.46, -0.84, Math.sin(a) * 0.46);
    soporte.rotation.y = -a + Math.PI / 2;
    soporte.add(tira);
    tira.rotation.x = 0.22;
    aplasta.add(soporte);
    flecos.push({ soporte, tira, fase: i * 1.7, vel: 0, ang: 0 });
  }

  /* ---------- Muelles (péndulo, giro, aplastamiento) ---------- */
  const muelle = (w, amort) => ({ x: 0, v: 0, w, amort });
  const pasoMuelle = (m, dt) => { m.v += (-m.w * m.w * m.x - m.amort * m.v) * dt; m.x += m.v * dt; };
  const penduloZ = muelle(Math.PI * 2 * 0.85, 1.5); // lateral
  const penduloX = muelle(Math.PI * 2 * 0.85, 1.7); // hacia el fondo
  const giroM = muelle(Math.PI * 2 * 0.55, 1.2);
  const aplastaM = muelle(Math.PI * 2 * 3.2, 9);

  /* ---------- Colocación sobre el botón ---------- */
  let L = 6, escala = 1;
  function colocar() {
    const W = innerWidth, H = innerHeight;
    if (renderer.domElement.width !== Math.round(W * renderer.getPixelRatio()) || renderer.domElement.height !== Math.round(H * renderer.getPixelRatio())) {
      renderer.setSize(W, H, false);
      camara.aspect = W / H;
      camara.updateProjectionMatrix();
    }
    const r = boton.getBoundingClientRect();
    const upp = ALTO_VISIBLE / H; // unidades por píxel en z = 0
    const cx = r.left + r.width / 2, cy = r.top + r.height * SVG.cy / SVG.h;
    escala = Math.max(r.width * SVG.r / SVG.w, 30) * upp;
    raiz.position.set((cx - W / 2) * upp, -(cy - H / 2) * upp, 0);
    raiz.scale.setScalar(escala);
    // el punto de cuelgue queda por encima de la pantalla
    L = ((H / 2) * upp - raiz.position.y) / escala + 1.2;
    columpio.position.y = L;
    colgada.position.y = -L;
    cuerda.scale.y = Math.max(L - 1.1, 0.1);
  }

  /* ---------- Grietas ---------- */
  const R_GRIETA = 1.058;
  const gSeg = new THREE.CylinderGeometry(1, 1, 1, 6, 1);
  gSeg.translate(0, 0.5, 0);
  const gNudo = new THREE.SphereGeometry(1, 8, 6);
  const EJE_Y = new THREE.Vector3(0, 1, 0);
  const crecen = []; // { malla, largo, nudo, t0 }
  let reloj = 0;
  let red = null;
  const azar = (a, b) => a + Math.random() * (b - a);

  function base(n) {
    const ayuda = Math.abs(n.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : EJE_Y;
    const t1 = new THREE.Vector3().crossVectors(ayuda, n).normalize();
    const t2 = new THREE.Vector3().crossVectors(n, t1).normalize();
    return { n, t1, t2 };
  }
  const sobre = (B, u, v, r = R_GRIETA) => B.n.clone().addScaledVector(B.t1, u).addScaledVector(B.t2, v).normalize().multiplyScalar(r);

  function segmento(a, b, radio, retraso) {
    const d = new THREE.Vector3().subVectors(b, a), largo = d.length();
    const m = new THREE.Mesh(gSeg, tinta);
    m.position.copy(a);
    m.quaternion.setFromUnitVectors(EJE_Y, d.normalize());
    m.scale.set(radio, reducido ? largo : 0.0001, radio);
    const nudo = new THREE.Mesh(gNudo, tinta);
    nudo.position.copy(b);
    nudo.scale.setScalar(radio);
    nudo.visible = reducido;
    cuerpo.add(m, nudo);
    if (!reducido) crecen.push({ malla: m, largo, nudo, t0: reloj + retraso / 1000 });
  }

  // Punto de impacto: el del golpe, pero fuera del medallón (el logo se ve siempre)
  function puntoDeImpacto(local) {
    const p = (local ? local.clone() : new THREE.Vector3(azar(-1, 1), azar(-0.6, 0.6), 0.9)).normalize();
    const angFrente = Math.acos(THREE.MathUtils.clamp(p.z, -1, 1));
    const MIN = 0.78;
    if (angFrente < MIN) {
      let az = Math.atan2(p.y, p.x);
      if (Math.hypot(p.x, p.y) < 0.05) az = azar(0, Math.PI * 2);
      p.set(Math.cos(az) * Math.sin(MIN), Math.sin(az) * Math.sin(MIN), Math.cos(MIN));
    }
    return p;
  }

  // Avanza una punta en el plano tangente (u, v) y devuelve la nueva
  function alargar(B, punta, retraso) {
    const dir = punta.dir + azar(-0.2, 0.2), largo = azar(0.1, 0.14);
    const nu = punta.u + Math.cos(dir) * largo, nv = punta.v + Math.sin(dir) * largo;
    segmento(sobre(B, punta.u, punta.v), sobre(B, nu, nv), punta.ancho, retraso);
    red.rayos[punta.rayo].push({ u: nu, v: nv });
    return { u: nu, v: nv, dir, ancho: Math.max(punta.ancho * 0.86, 0.009), rayo: punta.rayo };
  }

  function agrietar(local) {
    if (!red) {
      const n = puntoDeImpacto(local);
      const B = base(n);
      red = { B, rayos: [], puntas: [], orden: 0 };
      // agujero oscuro irregular con un filo claro
      const anillo = (rMin, rMax, radio, color) => {
        const lados = 9, pos = [], c = n.clone().multiplyScalar(radio);
        for (let i = 0; i < lados; i++) {
          const a0 = (i / lados) * Math.PI * 2, a1 = ((i + 1) / lados) * Math.PI * 2;
          const r0 = i % 2 ? rMin : rMax, r1 = (i + 1) % 2 ? rMin : rMax;
          const p0 = sobre(B, Math.cos(a0) * r0, Math.sin(a0) * r0, radio), p1 = sobre(B, Math.cos(a1) * r1, Math.sin(a1) * r1, radio);
          pos.push(c.x, c.y, c.z, p0.x, p0.y, p0.z, p1.x, p1.y, p1.z);
        }
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
        const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide }));
        cuerpo.add(m);
        return m;
      };
      anillo(0.05, 0.085, R_GRIETA - 0.002, 0xffffff);
      const hueco = anillo(0.035, 0.065, R_GRIETA + 0.001, COL.tinta);
      if (!reducido) { hueco.scale.setScalar(0.6); crecen.push({ hueco, t0: reloj }); }
      // 5 radios: uno hacia fuera del medallón y dos a cada lado
      const fuera3 = n.clone().sub(new THREE.Vector3(0, 0, 1));
      const fuera = Math.atan2(fuera3.dot(B.t2), fuera3.dot(B.t1));
      [0, 1.25, -1.25, 2.3, -2.3].forEach((desvio, i) => {
        red.rayos.push([{ u: 0, v: 0 }]);
        let punta = { u: 0, v: 0, dir: fuera + desvio + azar(-0.15, 0.15), ancho: 0.024, rayo: i };
        punta = alargar(B, punta, i * 30);
        red.puntas.push(alargar(B, punta, i * 30 + 120));
      });
      return;
    }
    red.orden++;
    const { B } = red;
    const nuevas = [];
    red.puntas.forEach((p, i) => {
      const retraso = i * 25;
      nuevas.push(alargar(B, alargar(B, p, retraso), retraso + 110));
      if (Math.random() < 0.5) { // rama corta y más fina
        const dir = p.dir + (Math.random() < 0.5 ? -1 : 1) * azar(0.45, 0.8), largo = azar(0.08, 0.12);
        segmento(sobre(B, p.u, p.v), sobre(B, p.u + Math.cos(dir) * largo, p.v + Math.sin(dir) * largo), p.ancho * 0.6, retraso + 60);
      }
    });
    red.puntas = nuevas;
    // anillo que une radios vecinos (la «tela de araña» del impacto)
    const nivel = red.orden === 1 ? 2 : 4, nR = red.rayos.length;
    for (let i = 0; i < nR; i++) {
      const a = red.rayos[i][nivel], b = red.rayos[(i + 1) % nR][nivel];
      if (!a || !b || Math.random() < 0.2) continue;
      const m = { u: (a.u + b.u) / 2 + azar(-0.02, 0.02), v: (a.v + b.v) / 2 + azar(-0.02, 0.02) };
      segmento(sobre(B, a.u, a.v), sobre(B, m.u, m.v), 0.012, 220);
      segmento(sobre(B, m.u, m.v), sobre(B, b.u, b.v), 0.011, 290);
    }
  }

  /* ---------- Partículas (trocitos, trozos, chuches, confeti) ---------- */
  const particulas = []; // { obj, v, w (giro), vida, t }
  const G = 11; // gravedad en unidades de la bola por s²
  const gPapel = new THREE.PlaneGeometry(0.09, 0.06);
  const PAPELES = [COL.rojo, COL.amarillo, COL.blanco, COL.granate];
  const matPapel = PAPELES.map(c => toon(c, { side: THREE.DoubleSide }));
  function lanzar(obj, v, vidaMax = 2.6) {
    efectos.add(obj);
    particulas.push({ obj, v, w: new THREE.Vector3(azar(-9, 9), azar(-9, 9), azar(-9, 9)), vida: vidaMax, t: 0 });
  }
  // de coordenadas del cuerpo a las de «efectos»
  const aEfectos = v => efectos.worldToLocal(cuerpo.localToWorld(v.clone()));

  function trocitos(localImpacto, total) {
    const origen = aEfectos(localImpacto.clone().multiplyScalar(1.05));
    const normal = aEfectos(localImpacto.clone().multiplyScalar(2)).sub(origen).normalize();
    for (let i = 0; i < total; i++) {
      const m = new THREE.Mesh(gPapel, matPapel[i % 4]);
      m.position.copy(origen);
      m.rotation.set(azar(0, 6), azar(0, 6), azar(0, 6));
      const v = normal.clone().multiplyScalar(azar(2, 4.5)).add(new THREE.Vector3(azar(-2, 2), azar(1, 4), azar(-1, 2)));
      lanzar(m, v, 1.3);
    }
  }

  /* ---------- Bucle ---------- */
  let antes = performance.now(), vivo = true, rota = false, giroIdle = 0;
  const v3 = new THREE.Vector3();
  function bucle(ahora) {
    if (!vivo) return;
    const dt = Math.min((ahora - antes) / 1000, 1 / 30);
    antes = ahora;
    reloj += dt;
    colocar();

    if (!reducido) {
      pasoMuelle(penduloZ, dt); pasoMuelle(penduloX, dt); pasoMuelle(giroM, dt); pasoMuelle(aplastaM, dt);
      // un vaivén muy suave al colgar, para que se lea el volumen
      giroIdle = Math.sin(reloj * 0.55) * 0.28;
      columpio.rotation.z = penduloZ.x + Math.sin(reloj * 0.9) * 0.004;
      columpio.rotation.x = penduloX.x;
      giro.rotation.y = giroIdle + giroM.x;
      const a = THREE.MathUtils.clamp(aplastaM.x, -0.25, 0.25);
      aplasta.scale.set(1 + a, 1 - a * 1.2, 1 + a);
      // flecos: se quedan atrás cuando la piñata se mueve
      flecos.forEach(f => {
        const empuje = -(penduloZ.v * 0.35 + giroM.v * 0.15);
        f.vel += ((empuje + Math.sin(reloj * 1.6 + f.fase) * 0.06) - f.ang) * 40 * dt - f.vel * 4 * dt;
        f.ang += f.vel * dt;
        f.tira.rotation.z = f.ang;
        f.tira.rotation.x = 0.22 - penduloX.v * 0.05;
      });
    }
    // grietas que se van dibujando
    for (let i = crecen.length - 1; i >= 0; i--) {
      const c = crecen[i];
      const k = THREE.MathUtils.clamp((reloj - c.t0) / 0.14, 0, 1);
      if (c.hueco) c.hueco.scale.setScalar(0.6 + 0.4 * k);
      else { c.malla.scale.y = Math.max(c.largo * k, 0.0001); if (k >= 1) c.nudo.visible = true; }
      if (k >= 1) crecen.splice(i, 1);
    }
    // partículas
    for (let i = particulas.length - 1; i >= 0; i--) {
      const p = particulas[i];
      p.t += dt;
      p.v.y -= G * dt;
      p.v.multiplyScalar(Math.pow(0.6, dt));
      p.obj.position.addScaledVector(p.v, dt);
      p.obj.rotation.x += p.w.x * dt; p.obj.rotation.y += p.w.y * dt; p.obj.rotation.z += p.w.z * dt;
      if (p.t > p.vida) { efectos.remove(p.obj); particulas.splice(i, 1); }
    }
    renderer.render(escena, camara);
    requestAnimationFrame(bucle);
  }
  colocar();
  renderer.render(escena, camara);
  requestAnimationFrame(bucle);

  /* ---------- Raycast: de un punto de la pantalla a la bola ---------- */
  const rayo = new THREE.Raycaster();
  function tocar(x, y) {
    const ndc = new THREE.Vector2((x / innerWidth) * 2 - 1, -(y / innerHeight) * 2 + 1);
    rayo.setFromCamera(ndc, camara);
    const hit = rayo.intersectObjects(piezasBola, false)[0];
    return hit ? cuerpo.worldToLocal(hit.point.clone()) : null;
  }
  const aPantalla = local => {
    v3.copy(local);
    cuerpo.localToWorld(v3).project(camara);
    return { x: (v3.x + 1) / 2 * innerWidth, y: (1 - v3.y) / 2 * innerHeight };
  };

  /* ---------- API para pinata.js ---------- */
  return {
    // Centro de la bola en pantalla (para el confeti 2D y el teclado)
    centro() { return aPantalla(new THREE.Vector3(0, 0, 0)); },

    // Un golpe. Devuelve el punto de la pantalla donde poner el «¡PAM!»
    golpe({ x, y, conRaton, numero }) {
      cuerpo.updateMatrixWorld(true);
      let local = conRaton ? tocar(x, y) : null;
      const impacto = puntoDeImpacto(local);
      if (!local) local = impacto.clone().multiplyScalar(1.05);
      agrietar(impacto);
      if (!reducido) {
        const fuerza = 1 + numero * 0.35;
        // hacia el lado contrario al golpe y hacia el fondo
        const lado = Math.sign(local.x) || (Math.random() < 0.5 ? -1 : 1);
        penduloZ.v += -lado * (0.55 + Math.abs(local.x) * 0.5) * fuerza * penduloZ.w * 0.9 / L;
        penduloX.v += (0.25 + Math.max(local.z, 0) * 0.5) * fuerza * penduloX.w * 0.8 / L;
        giroM.v += -local.x * 2.6 * fuerza + azar(-0.6, 0.6);
        aplastaM.v += 2.6;
        trocitos(impacto, 14);
      }
      return conRaton && tocar(x, y) ? { x, y } : aPantalla(local);
    },

    // La piñata se rompe en trozos
    romper() {
      if (rota) return;
      rota = true;
      cuerpo.updateMatrixWorld(true);
      // trozos curvos de la bola (casquetes de esfera), con el color de su banda
      const FI = 9, TE = 7;
      for (let i = 0; i < FI; i++) for (let j = 0; j < TE; j++) {
        const fi0 = (i / FI) * Math.PI * 2 + azar(-0.05, 0.05), te0 = (j / TE) * Math.PI;
        const g = new THREE.SphereGeometry(1.03, 4, 3, fi0, Math.PI * 2 / FI, te0, Math.PI / TE);
        g.computeBoundingSphere();
        const c = g.boundingSphere.center.clone();
        g.translate(-c.x, -c.y, -c.z);
        const banda = Math.min(N_BANDAS - 1, Math.floor((1 - c.clone().normalize().y) / ALTO_BANDA));
        const trozo = new THREE.Mesh(g, toon(BANDAS[banda % 3], { side: THREE.DoubleSide }));
        trozo.add(new THREE.LineSegments(new THREE.EdgesGeometry(g, 40), new THREE.LineBasicMaterial({ color: COL.tinta })));
        trozo.position.copy(c);
        cuerpo.add(trozo);
        efectos.attach(trozo);
        const dir = aEfectos(c.clone().multiplyScalar(2)).sub(aEfectos(c)).normalize();
        lanzar(trozo, dir.multiplyScalar(azar(3, 6.5)).add(new THREE.Vector3(0, azar(1.5, 4), azar(0, 1.5))));
      }
      // el medallón con el logo sale hacia delante dando vueltas
      efectos.attach(medallon);
      lanzar(medallon, new THREE.Vector3(azar(-0.8, 0.8), 3, 2.2));
      particulas[particulas.length - 1].w.set(azar(-2, 2), azar(5, 7), azar(-1, 1));
      // los flecos caen
      flecos.forEach(f => {
        efectos.attach(f.soporte);
        lanzar(f.soporte, new THREE.Vector3(azar(-2.5, 2.5), azar(0, 3), azar(-1, 2)));
      });
      // chuches: caramelos envueltos
      const centro = aEfectos(new THREE.Vector3());
      const gCaramelo = new THREE.SphereGeometry(0.09, 14, 10);
      gCaramelo.scale(1.35, 1, 1);
      const gAla = new THREE.ConeGeometry(0.07, 0.11, 10);
      const CHUCHES = [COL.rojo, COL.amarillo, COL.verde, COL.blanco, 0xF07AA0];
      for (let i = 0; i < 26; i++) {
        const mat = toon(CHUCHES[i % CHUCHES.length]);
        const cara = new THREE.Mesh(gCaramelo, mat);
        [-1, 1].forEach(l => {
          const ala = new THREE.Mesh(gAla, mat);
          ala.rotation.z = l * Math.PI / 2;
          ala.position.x = l * 0.17;
          cara.add(ala);
        });
        conContorno(cara, 0.012);
        cara.position.copy(centro).add(new THREE.Vector3(azar(-0.3, 0.3), azar(-0.3, 0.3), azar(-0.3, 0.3)));
        const a = azar(0, Math.PI * 2);
        lanzar(cara, new THREE.Vector3(Math.cos(a) * azar(1.5, 5), azar(2, 6.5), Math.sin(a) * azar(0.5, 3)));
      }
      // confeti
      for (let i = 0; i < 70; i++) {
        const m = new THREE.Mesh(gPapel, matPapel[i % 4]);
        m.position.copy(centro);
        const a = azar(0, Math.PI * 2), f = azar(2, 8);
        lanzar(m, new THREE.Vector3(Math.cos(a) * f, azar(2, 9), Math.sin(a) * f * 0.6));
      }
      // fuera la bola entera; quedan cuerda y lazo
      cuerpo.visible = false;
      penduloZ.v += 0.6 / L * penduloZ.w;
      giroM.v += 4;
    },

    parar() {
      vivo = false;
      renderer.dispose();
      renderer.forceContextLoss();
      lienzo.remove();
    },
  };
}

/* Curva que une puntos con tramos rectos (para la línea de tinta en zigzag) */
class Polilinea extends THREE.Curve {
  constructor(puntos, cerrada) { super(); this.p = cerrada ? [...puntos, puntos[0]] : puntos; }
  getPoint(t, destino = new THREE.Vector3()) {
    const n = this.p.length - 1, f = Math.min(t * n, n - 1e-6), i = Math.floor(f);
    return destino.lerpVectors(this.p[i], this.p[i + 1], f - i);
  }
}
