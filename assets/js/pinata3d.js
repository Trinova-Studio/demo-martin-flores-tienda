/* =====================================================================
   Piñata 3D de la bienvenida (la carga pinata.js)

   - Carga assets/modelos/pinata.glb, modelada en Blender con
     scripts/pinata_blender.py: un burrito de papel con esqueleto. Cada
     trozo tiene su hueso (frag_NN), además de cabeza, orejas y cola.
   - Movimiento: nada está pregrabado. Muelles amortiguados para el
     péndulo, el giro, el aplastamiento, la vibración, la cabeza, las
     orejas y la cola. El golpe da un empujón y la física hace el resto.
   - Grietas: nacen en el punto exacto del clic. Se dibujan en el
     sombreador del papel (ver GRIETA) sobre la posición de reposo de cada
     punto, así siguen pegadas aunque la piñata se mueva. Además, los
     trozos cercanos al golpe se separan y dejan ver el interior.
   - Confeti: el GLB trae ~340 puntos situados justo en las juntas
     (Rig.grietas). Se emite desde los que están abiertos, en la dirección
     en la que mira la superficie: sale por la grieta y hacia fuera.
   - Rotura: los huesos se sueltan del esqueleto y cada trozo vuela con su
     propia velocidad, con caramelos y mucho confeti.
   ===================================================================== */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { crearConfeti } from './confeti3d.js';

const MODELO = new URL('../modelos/pinata.glb', import.meta.url).href;
const COLORES = ['#FF5470', '#FFB81C', '#1F3FE0', '#0FA37F', '#5C7BFF'];
const ANCHO_MODELO = 2.95;                       // unidades que ocupa la piñata de ancho
const CENTRO = new THREE.Vector3(-0.08, 0.28, 0); // centro visual del modelo
const COLGADO_Y = 0.62;                           // altura del nudo de la cuerda
const EJE_X = 0.08;                               // la cuerda no está en x = 0
const FRENTE = 0.42;                              // giro de reposo: enseña la cara

const az = (a, b) => a + Math.random() * (b - a);
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

/* Grietas dibujadas en el papel. Por cada golpe: 5 ramas en zigzag que salen
   del punto golpeado, se afinan y crecen (uLargo). Devuelve la distancia al
   borde de la grieta más cercana (negativa = dentro). */
const MAX_GOLPES = 6;
const GRIETA = `
  varying vec3 vReposo;
  uniform vec3 uGolpe[${MAX_GOLPES}], uEjeU[${MAX_GOLPES}], uEjeV[${MAX_GOLPES}];
  uniform float uLargo[${MAX_GOLPES}];
  float azar(float n) { return fract(sin(n * 12.9898) * 43758.5453); }
  float quiebro(float x, float s) { float i = floor(x); return mix(azar(i + s), azar(i + 1.0 + s), x - i) * 2.0 - 1.0; }
  float grieta(vec3 p) {
    float d = 1.0;
    for (int k = 0; k < ${MAX_GOLPES}; k++) {
      if (uLargo[k] < 0.01) continue;
      vec3 q = p - uGolpe[k];
      if (abs(dot(q, cross(uEjeU[k], uEjeV[k]))) > 0.55) continue; // no atraviesa al otro lado
      vec2 c = vec2(dot(q, uEjeU[k]), dot(q, uEjeV[k]));
      float r = length(c), a = atan(c.y, c.x), sem = float(k) * 31.7 + 3.0;
      d = min(d, r - min(uLargo[k], 0.6) * 0.07 * (1.0 + 0.45 * quiebro((a + 3.1416) * 2.4, sem)));
      for (int j = 0; j < 5; j++) {
        float s = sem + float(j) * 7.3;
        float giro = (float(j) + 0.8 * (azar(s) - 0.5)) * 1.2566 + sem, largo = uLargo[k] * (0.5 + 0.5 * azar(s + 2.0));
        float x = dot(c, vec2(cos(giro), sin(giro))), y = dot(c, vec2(-sin(giro), cos(giro)));
        if (x < 0.0 || x > largo) continue;
        d = min(d, abs(y - quiebro(x * 7.0, s) * 0.1 * min(1.0, x * 4.0)) - 0.019 * (1.0 - x / largo));
      }
    }
    return d;
  }`;

/* Muelle amortiguado: hz = oscilaciones por segundo, amort = freno */
const muelle = (hz, amort) => ({ x: 0, v: 0, meta: 0, w: Math.PI * 2 * hz, amort });
function mover(m, dt) {
  m.v += (-m.w * m.w * (m.x - m.meta) - m.amort * m.v) * dt;
  m.x += m.v * dt;
}

export async function iniciar({ capa, boton, reducido, golpesTotal }) {
  /* ---------- Renderizador (si no hay WebGL, lanza y se usa la imagen) ---------- */
  const lienzo = document.createElement('canvas');
  lienzo.className = 'pinata3d';
  lienzo.setAttribute('aria-hidden', 'true');
  const renderer = new THREE.WebGLRenderer({ canvas: lienzo, antialias: true, alpha: true, powerPreference: 'high-performance' });
  const estrecho = innerWidth < 700;
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, estrecho ? 1.75 : 1.5));

  const gltf = await new GLTFLoader().loadAsync(MODELO).catch(e => { renderer.dispose(); throw e; });

  const escena = new THREE.Scene();
  const camara = new THREE.PerspectiveCamera(30, 1, 0.1, 60);
  camara.position.z = 12;
  const ALTO_VISIBLE = 2 * 12 * Math.tan(THREE.MathUtils.degToRad(15));
  escena.add(new THREE.HemisphereLight(0xffffff, 0xd9dbe2, 1.55));
  const sol = new THREE.DirectionalLight(0xffffff, 2.0);
  sol.position.set(-3, 5, 6);
  escena.add(sol);

  /* ---------- Materiales de dibujo (sombra por escalones) ---------- */
  const tonos = new THREE.DataTexture(new Uint8Array([90, 150, 215, 255]), 4, 1, THREE.RedFormat);
  tonos.minFilter = tonos.magFilter = THREE.LinearFilter;
  tonos.needsUpdate = true;
  const toon = extra => new THREE.MeshToonMaterial({ gradientMap: tonos, side: THREE.DoubleSide, ...extra });
  const materiales = {
    papel: toon({ vertexColors: true }),
    interior: toon({ vertexColors: true, color: 0xa88a6c, emissive: 0x4a2a10, emissiveIntensity: 0 }),
  };

  // El papel lleva las grietas: por dentro, oscuro; en el borde, cartón rasgado
  const lista = f => Array.from({ length: MAX_GOLPES }, f);
  const marcas = { uReposo: { value: new THREE.Matrix4() }, uGolpe: { value: lista(() => V()) }, uEjeU: { value: lista(() => V(1)) }, uEjeV: { value: lista(() => V(0, 1)) }, uLargo: { value: new Array(MAX_GOLPES).fill(0) } };
  const metaLargo = new Array(MAX_GOLPES).fill(0);
  materiales.papel.onBeforeCompile = s => {
    Object.assign(s.uniforms, marcas);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform mat4 uReposo;\nvarying vec3 vReposo;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvReposo = (uReposo * vec4(position, 1.0)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${GRIETA}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float dGrieta = grieta(vReposo);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.72, 0.52, 0.33), 1.0 - smoothstep(0.010, 0.014, dGrieta));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.07, 0.035, 0.02), 1.0 - smoothstep(-0.002, 0.002, dGrieta));`);
  };

  const modelo = gltf.scene;
  const mallas = [];
  let geoCaramelo = null;
  const rig = modelo.getObjectByName('Rig');
  const caramelo = modelo.getObjectByName('Caramelo');
  if (caramelo) {
    caramelo.updateMatrixWorld(true);
    geoCaramelo = caramelo.geometry.clone();
    // El GLB va cuantizado (enteros): se pasa a decimales antes de aplicar su escala
    for (const n of ['position', 'normal']) {
      const a = geoCaramelo.attributes[n], f = new Float32Array(a.count * 3);
      for (let i = 0; i < a.count; i++) f.set([a.getX(i), a.getY(i), a.getZ(i)], i * 3);
      geoCaramelo.setAttribute(n, new THREE.BufferAttribute(f, 3));
    }
    geoCaramelo.applyMatrix4(caramelo.matrixWorld);
    caramelo.removeFromParent();
  }
  modelo.traverse(o => {
    if (!o.isMesh) return;
    if (o.material.name === 'logo') { o.visible = false; return; } // aquí el burro va sin medallón
    o.material = materiales[o.material.name] || materiales.papel;
    o.frustumCulled = false;
    mallas.push(o);
  });

  /* ---------- Jerarquía ----------
     raiz (en el sitio del botón) > columpio (punto de cuelgue: péndulo)
       > colgada > giro (sobre la cuerda) > aplasta > modelo
     efectos: lo que ya va por libre (confeti, caramelos y trozos) */
  const grupo = padre => { const g = new THREE.Group(); padre.add(g); return g; };
  const raiz = grupo(escena), efectos = grupo(raiz), columpio = grupo(raiz), colgada = grupo(columpio), giro = grupo(colgada), aplasta = grupo(giro);
  aplasta.add(modelo);
  modelo.position.set(-EJE_X, -COLGADO_Y, 0); // el nudo queda en el origen
  // Cuerda trenzada: cilindro con una textura de hebras en diagonal, y su nudo sobre el lomo
  const hebra = document.createElement('canvas'); hebra.width = hebra.height = 32;
  const px = hebra.getContext('2d');
  px.fillStyle = '#C39A62'; px.fillRect(0, 0, 32, 32);
  px.strokeStyle = '#8A6638'; px.lineWidth = 5;
  for (const k of [-32, 0, 32]) { px.beginPath(); px.moveTo(k - 4, 36); px.lineTo(k + 36, -4); px.stroke(); }
  const texCuerda = new THREE.CanvasTexture(hebra);
  texCuerda.colorSpace = THREE.SRGBColorSpace; texCuerda.wrapS = texCuerda.wrapT = THREE.RepeatWrapping;
  materiales.cuerda = toon({ map: texCuerda });
  const cuerda = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.034, 1, 10, 1, true).translate(0, -0.5, 0), materiales.cuerda);
  columpio.add(cuerda);
  materiales.nudo = toon({ color: 0xb58b54 });
  for (const [y, radio, gx, gz] of [[-0.10, 0.075, 1.35, 0.2], [-0.04, 0.07, 1.75, -0.35], [0.02, 0.06, 1.5, 0.3]]) {
    const vuelta = new THREE.Mesh(new THREE.TorusGeometry(radio, 0.034, 8, 20), materiales.nudo);
    vuelta.position.y = y; vuelta.rotation.set(gx, gz, 0);
    colgada.add(vuelta);
  }

  /* ---------- Huesos: pose de reposo en ejes del modelo ---------- */
  escena.updateMatrixWorld(true);
  const invModelo = modelo.matrixWorld.clone().invert();
  const huesos = {};
  rig.traverse(o => {
    if (!o.isBone) return;
    const m = new THREE.Matrix4().multiplyMatrices(invModelo, o.matrixWorld);
    const p = V(), q = new THREE.Quaternion(), s = V();
    m.decompose(p, q, s);
    huesos[o.name] = { o, pos0: o.position.clone(), rot0: o.quaternion.clone(), centro: p, inv: m.clone().invert(), libre: false };
  });
  for (const h of Object.values(huesos)) {
    const padre = huesos[h.o.parent?.name];
    h.qPadre = padre ? new THREE.Quaternion().setFromRotationMatrix(padre.inv.clone().invert()) : new THREE.Quaternion();
    h.qPadreInv = h.qPadre.clone().invert();
  }
  // En reposo todos los huesos dan la misma matriz: de vértice (cuantizado) a ejes del modelo
  const piel = mallas.find(o => o.isSkinnedMesh && o.material === materiales.papel);
  const deHueso = i => new THREE.Matrix4().multiplyMatrices(piel.skeleton.bones[i].matrixWorld, piel.skeleton.boneInverses[i]).multiply(piel.bindMatrix);
  marcas.uReposo.value.multiplyMatrices(invModelo, deHueso(0));
  // El lazo y el soporte del medallón se encogen: queda solo el burro
  for (const n of ['lazo', 'medallon']) huesos[n]?.o.scale.setScalar(1e-4);

  const qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), va = V(), vb = V(), vc = V();
  // Coloca un hueso: giro (eje y ángulo) y desplazamiento, ambos en ejes del modelo
  function posar(h, eje, ang, despl) {
    if (!h || h.libre) return;
    qa.setFromAxisAngle(eje, ang);
    qb.copy(h.qPadreInv).multiply(qa).multiply(h.qPadre);
    h.o.quaternion.copy(qb).multiply(h.rot0);
    h.o.position.copy(h.pos0);
    if (despl) h.o.position.add(vb.copy(despl).applyQuaternion(h.qPadreInv));
  }

  const trozos = Object.keys(huesos).filter(n => n.startsWith('frag_')).sort().map(n => {
    const h = huesos[n], c = h.centro;
    const fuera = V(c.x < -0.6 ? (c.x + 0.6) * 0.8 : (c.x - 0.1) * 0.45, (c.y - 0.05) * (c.y < -0.5 ? 0.35 : 0.9), c.z * 1.25);
    if (fuera.lengthSq() < 1e-4) fuera.set(0, 1, 0);
    return { h, fuera: fuera.normalize(), abre: muelle(3.4, 9), eje: V(az(-1, 1), az(-1, 1), az(-1, 1)).normalize(), tuerce: az(0.5, 1.3) * (Math.random() < 0.5 ? -1 : 1), despl: V() };
  });

  /* Puntos de las grietas (del GLB), en coordenadas del hueso de su trozo */
  const datos = rig.userData.grietas || [];
  const grietas = [];
  for (let i = 0; i + 7 < datos.length; i += 8) {
    const a = trozos[datos[i + 6]], b = trozos[datos[i + 7]];
    if (!a || !b) continue;
    const p = V(datos[i], datos[i + 1], datos[i + 2]), n = V(datos[i + 3], datos[i + 4], datos[i + 5]);
    grietas.push({ a, b, p, pl: p.clone().applyMatrix4(a.h.inv), nl: n.clone().transformDirection(a.h.inv) });
  }

  /* ---------- Muelles ---------- */
  const m = {
    z: muelle(0.75, 1.25), x: muelle(0.8, 1.5), gira: muelle(0.42, 1.3), aplasta: muelle(3.1, 8.5), vibra: muelle(13, 11),
    cabeza: muelle(2.1, 4), orejas: muelle(3.6, 5), cola: muelle(1.7, 2.4),
  };

  /* ---------- Partículas ---------- */
  const confeti = crearConfeti({ padre: efectos, max: estrecho ? 420 : 800, colores: COLORES });
  const caramelos = geoCaramelo && crearConfeti({ padre: efectos, max: 46, geometria: geoCaramelo, escala: 1.25 });
  const sueltos = []; // trozos ya desprendidos

  // Papelitos por las grietas abiertas; «cerca» (opcional) da prioridad al sitio del golpe
  function porLasGrietas(cantidad, fuerza, cerca) {
    let suma = 0;
    const pesos = grietas.map(g => {
      let w = va.copy(g.a.despl).sub(g.b.despl).length() + (g.a.abre.x + g.b.abre.x) * 0.12;
      if (w < 0.012) return 0;
      if (cerca) w *= Math.exp(-g.p.distanceToSquared(cerca) / 0.35) + 0.04;
      suma += w;
      return w;
    });
    if (!suma) return;
    for (let k = 0; k < cantidad; k++) {
      let r = Math.random() * suma, i = 0;
      while (i < pesos.length - 1 && (r -= pesos[i]) > 0) i++;
      const g = grietas[i];
      const pos = efectos.worldToLocal(va.copy(g.pl).applyMatrix4(g.a.h.o.matrixWorld)).clone();
      const dir = vb.copy(g.nl).transformDirection(g.a.h.o.matrixWorld); // raiz no gira: vale como dirección local
      const vel = dir.clone().multiplyScalar(fuerza * az(0.55, 1.25)).add(vc.set(az(-0.6, 0.6), az(0.2, 1.5), az(-0.4, 0.8)));
      confeti.emitir(pos, vel, { vida: az(1.3, 2.3), tam: az(0.75, 1.35) });
    }
  }

  /* ---------- Colocación sobre el botón ---------- */
  let L = 5, W = 0, H = 0;
  function colocar() {
    if (W !== innerWidth || H !== innerHeight) {
      W = innerWidth; H = innerHeight;
      renderer.setSize(W, H, false);
      camara.aspect = W / H;
      camara.updateProjectionMatrix();
    }
    if (rota) return;
    const r = boton.getBoundingClientRect(), upp = ALTO_VISIBLE / H;
    const escala = Math.max(r.width, 40) * upp / ANCHO_MODELO;
    raiz.scale.setScalar(escala);
    raiz.position.set((r.left + r.width / 2 - W / 2) * upp + (EJE_X - CENTRO.x) * escala, -(r.top + r.height / 2 - H / 2) * upp + (COLGADO_Y - CENTRO.y) * escala, 0);
    L = ((H / 2) * upp - raiz.position.y) / escala + 1.4; // cuelga desde fuera de la pantalla
    columpio.position.y = L;
    colgada.position.y = -L;
    cuerda.scale.y = L + 0.12;
    texCuerda.repeat.set(1, L * 5);
  }

  /* ---------- Bucle ---------- */
  let vivo = true, rota = false, tRota = 0, golpes = 0, reloj = 0, antes = performance.now(), resto = 0;
  const X = V(1, 0, 0), Y = V(0, 1, 0), Z = V(0, 0, 1);

  function fisica(dt) {
    for (const k in m) mover(m[k], dt);
    metaLargo.forEach((l, i) => { marcas.uLargo.value[i] += (l - marcas.uLargo.value[i]) * Math.min(1, dt * 16); });
    // Lo que cuelga va con retraso: el balanceo del cuerpo empuja cabeza, orejas y cola
    const empuje = m.z.v * 9 + m.x.v * 5;
    m.cabeza.v -= empuje * 0.5 * dt * 3;
    m.orejas.v -= (empuje * 0.9 + m.cabeza.v * 2) * dt * 3;
    m.cola.v += empuje * 1.6 * dt * 3;
    trozos.forEach(t => mover(t.abre, dt));
    for (const s of sueltos) {
      s.v.y -= 9 * dt;
      s.o.position.addScaledVector(s.v, dt);
      s.o.quaternion.premultiply(qa.setFromAxisAngle(s.eje, s.w * dt));
    }
  }

  function pintar() {
    const calma = reducido ? 0 : 1;
    columpio.rotation.set(m.x.x, 0, m.z.x + Math.sin(reloj * 1.15) * 0.018 * calma);
    giro.rotation.y = FRENTE + m.gira.x + Math.sin(reloj * 0.55) * 0.17 * calma;
    colgada.position.x = m.vibra.x;
    const s = m.aplasta.x;
    aplasta.scale.set(1 + s * 0.55, 1 - s, 1 + s * 0.55);
    if (rota) return;
    posar(huesos.cabeza, Z, THREE.MathUtils.clamp(m.cabeza.x, -0.16, 0.16) + Math.sin(reloj * 1.15 + 1) * 0.012 * calma);
    posar(huesos.oreja_D, Z, THREE.MathUtils.clamp(m.orejas.x, -0.5, 0.5));
    posar(huesos.oreja_I, Z, THREE.MathUtils.clamp(m.orejas.x * 0.85, -0.5, 0.5));
    posar(huesos.cola, Z, THREE.MathUtils.clamp(m.cola.x, -0.7, 0.7) + Math.sin(reloj * 2.1) * 0.05 * calma);
    for (const t of trozos) {
      t.despl.copy(t.fuera).multiplyScalar(t.abre.x);
      posar(t.h, t.eje, t.abre.x * t.tuerce, t.despl);
    }
  }

  function bucle(ahora) {
    if (!vivo) return;
    requestAnimationFrame(bucle);
    const dt = Math.min((ahora - antes) / 1000, 0.05);
    antes = ahora; reloj += dt; resto += dt;
    // Paso fijo de 1/120 s: se mueve igual a 30, 60 o 144 Hz
    while (resto >= 1 / 120) { fisica(1 / 120); resto -= 1 / 120; }
    colocar();
    pintar();
    escena.updateMatrixWorld();
    // Con la piñata abierta, el propio balanceo va sacudiendo papelitos
    if (!rota && golpes && !reducido) {
      const ritmo = (Math.abs(m.z.v) + Math.abs(m.x.v)) * golpes * 9 * dt;
      const n = Math.floor(ritmo) + (Math.random() < ritmo % 1 ? 1 : 0);
      if (n) porLasGrietas(n, 0.9);
    }
    confeti.paso(dt);
    caramelos?.paso(dt);
    renderer.render(escena, camara);
    if (rota && (tRota += dt) > 3.4) {
      lienzo.style.opacity = Math.max(0, 1 - (tRota - 3.4) / 0.6); // la cuerda y el último papelillo se funden
      if (tRota > 4) parar();
    }
  }

  /* ---------- Golpe ---------- */
  const rayo = new THREE.Raycaster();
  function golpe({ x, y, conRaton, numero }) {
    golpes = numero;
    // Con teclado, un punto al azar del costado
    if (!conRaton) { const e = modelo.localToWorld(V(az(-0.4, 0.6), az(-0.3, 0.25), 0.5)).project(camara); x = (e.x + 1) / 2 * innerWidth; y = (1 - e.y) / 2 * innerHeight; }
    const apunta = (px, py) => {
      rayo.setFromCamera(new THREE.Vector2((px / innerWidth) * 2 - 1, 1 - (py / innerHeight) * 2), camara);
      return rayo.intersectObject(piel, false)[0];
    };
    piel.boundingSphere = null;
    let da = apunta(x, y);
    if (!da) { // fuera de la silueta: se acerca hacia la barriga hasta tocar al burro
      const c = modelo.localToWorld(V(0.1, -0.05, 0)).project(camara), cx = (c.x + 1) / 2 * innerWidth, cy = (1 - c.y) / 2 * innerHeight;
      for (let k = 1; k <= 6 && !da; k++) da = apunta(x + (cx - x) * k / 6, y + (cy - y) * k / 6);
    }
    const p = da ? da.point : modelo.localToWorld(V(0.1, 0, 0.45));
    const enPantalla = p.clone().project(camara);

    // Del punto tocado a la pose de reposo, deshaciendo el movimiento de su hueso: ahí nace la grieta
    const aReposo = da ? marcas.uReposo.value.clone().multiply(deHueso(piel.geometry.attributes.skinIndex.getX(da.face.a)).invert()) : modelo.matrixWorld.clone().invert();
    const local = p.clone().applyMatrix4(aReposo);
    const mira = rayo.ray.direction.clone().transformDirection(aReposo);
    const n = (numero - 1) % MAX_GOLPES;
    marcas.uGolpe.value[n].copy(local);
    marcas.uEjeU.value[n].crossVectors(Y, mira).normalize();
    marcas.uEjeV.value[n].crossVectors(mira, marcas.uEjeU.value[n]).normalize();
    metaLargo[n] = 0.85;
    for (let k = 0; k < n; k++) metaLargo[k] *= 1.28; // las grietas anteriores también crecen
    if (reducido) metaLargo.forEach((l, i) => { marcas.uLargo.value[i] = l; });

    // Los trozos de esa zona se separan; el resto ni se entera
    const fuerza = numero * 5 / golpesTotal; // con menos golpes, cada uno abre más
    const dano = (0.05 + fuerza * 0.018) * 6 / golpesTotal;
    for (const t of trozos) {
      const cerca = Math.exp(-t.h.centro.distanceToSquared(local) / 0.26);
      t.abre.meta = Math.min(0.19, t.abre.meta + dano * cerca * 0.8);
      if (reducido) t.abre.x = t.abre.meta; else t.abre.v += cerca * 2.4;
    }
    materiales.interior.emissiveIntensity = 0.1 + 0.25 * numero / golpesTotal;

    if (!reducido) {
      const cx = raiz.position.x, lado = p.x < cx ? 1 : -1; // golpe por la izquierda: se va a la derecha
      const brazo = THREE.MathUtils.clamp(Math.abs(p.x - cx) / raiz.scale.x, 0.25, 1.2);
      m.z.v += lado * (0.85 + numero * 0.14);
      m.x.v += 0.75 + numero * 0.08;
      m.gira.v += -lado * brazo * 2.4;
      m.aplasta.v += 3.0;
      m.vibra.v += lado * 3.6;
      m.cabeza.v += lado * 2.2;
      m.orejas.v -= lado * 7;
      m.cola.v += lado * 6;
      // Salpicadura: papelillos que saltan del punto golpeado, hacia quien mira
      const boca = efectos.worldToLocal(p.clone());
      for (let i = 0; i < 34 + numero * 14; i++) {
        const a = az(0, Math.PI * 2), f = az(0.6, 3.6);
        confeti.emitir(boca.clone(), V(Math.cos(a) * f, Math.sin(a) * f + 1.3, az(0.8, 3)), { vida: az(1.2, 2.2), tam: az(0.7, 1.35) });
      }
      // Y un instante después, por las grietas ya abiertas
      setTimeout(() => { if (vivo && !rota) porLasGrietas(26 + fuerza * 14, 3.1, local); }, 45);
    }
    return { x: (enPantalla.x + 1) / 2 * innerWidth, y: (1 - enPantalla.y) / 2 * innerHeight };
  }

  /* ---------- Rotura ---------- */
  function romper() {
    if (rota) return;
    porLasGrietas(estrecho ? 170 : 330, 5.2);
    rota = true;
    // El lienzo pasa al body: el confeti sigue cayendo sobre la tienda cuando la capa se funde
    lienzo.classList.add('pinata3d--fuera');
    document.body.append(lienzo);
    const centro = efectos.worldToLocal(modelo.localToWorld(V(0.05, 0.05, 0)));
    for (const [nombre, h] of Object.entries(huesos)) {
      if (!/^(frag_|oreja|cola)/.test(nombre)) continue;
      h.libre = true;
      efectos.attach(h.o);
      const d = h.o.position.clone().sub(centro);
      const v = d.clone().normalize().multiplyScalar(az(2.4, 4.6)).add(V(az(-0.6, 0.6), az(1.6, 3.6), az(0.2, 1.4)));
      sueltos.push({ o: h.o, v, eje: V(az(-1, 1), az(-1, 1), az(-1, 1)).normalize(), w: az(2, 7) });
    }
    if (caramelos) for (let i = 0; i < 44; i++) {
      caramelos.emitir(centro.clone().add(V(az(-0.6, 0.6), az(-0.3, 0.3), az(-0.3, 0.3))), V(az(-3.4, 3.4), az(1.5, 6), az(-0.5, 2)), { vida: az(2.2, 3.4), tam: az(0.9, 1.4), gravedad: 9, freno: 0.35 });
    }
    // Lluvia: papelitos con más empuje y más aguante, que llenan la pantalla
    for (let i = 0; i < (estrecho ? 160 : 380); i++) {
      const a = az(0, Math.PI * 2), f = az(2, 9);
      confeti.emitir(centro.clone(), V(Math.cos(a) * f * 1.25, Math.sin(a) * f + 3.2, az(-1, 2)), { vida: az(2.4, 4), tam: az(0.8, 1.7), gravedad: 4.6, freno: 1.7 });
    }
    m.z.v += az(-1.4, 1.4); // la cuerda, ya sin peso, se queda bailando
  }

  function parar() {
    if (!vivo) return;
    vivo = false;
    lienzo.remove();
    escena.traverse(o => { o.geometry?.dispose(); });
    Object.values(materiales).forEach(x => x.dispose());
    renderer.dispose();
  }

  capa.append(lienzo);
  colocar();
  renderer.compile(escena, camara); // evita el tirón del primer fotograma
  requestAnimationFrame(t => { antes = t; bucle(t); });
  return { golpe, romper, parar, get rota() { return rota; } };
}
