/* =====================================================================
   Piñata 3D de la bienvenida (la carga pinata.js)

   - Carga assets/modelos/pinata.glb, modelada en Blender con
     scripts/pinata_blender.py: un burrito de papel con esqueleto. Cada
     trozo tiene su hueso (frag_NN), además de cabeza, orejas y cola.
   - Movimiento: nada está pregrabado. Muelles amortiguados para el
     péndulo, el giro, el aplastamiento, la vibración, la cabeza, las
     orejas y la cola. El golpe da un empujón y la física hace el resto.
   - Grietas: nacen en el punto exacto del clic y son huecos de verdad
     (grietas3d.js). El sombreador recorta el papel y una malla con los
     mismos huesos pone el cartón rasgado, las paredes y el fondo, así que
     siguen pegadas aunque la piñata se mueva. Además, los trozos cercanos
     al golpe se separan y dejan ver el interior.
   - Confeti: el GLB trae ~340 puntos situados justo en las juntas
     (Rig.grietas). Se emite desde los que están abiertos, en la dirección
     en la que mira la superficie: sale por la grieta y hacia fuera.
   - Relleno: por las grietas no se ve negro, sino papelillos y caramelos
     (textura de texturaRelleno). En cada boca asoman caramelos de
     verdad, pegados al hueso, que se sueltan de uno en uno; mientras tanto
     va cayendo confeti (ver «Bocas»).
   - Materiales: papel de seda con sus cortes, arrugas y relieve
     (papel.webp y papel-relieve.webp, de scripts/papel_textura.py), oro en
     crin y pezuñas, ojos de cristal, cuerda y madera con fibra. La luz es un
     pequeño estudio propio (función estudio) más un sol con sombras.
   - Palo: no se ve hasta que se golpea. Entonces coge impulso, entra
     girando desde el lado del clic, da en ese punto (ahí ocurre el golpe) y
     rebota. Deja una estela mientras corre.
   - Golpe: todo se congela un instante con el palo hundido (PAUSA), el
     cuerpo se abolla en ese punto (uHunde), la escena tiembla y se acerca, y
     saltan polvo, flecos arrancados y confeti. Cada golpe pega más fuerte.
   - Carga: el trabajo va repartido para no congelar el móvil. Los
     sombreadores se preparan en segundo plano (compileAsync) mientras se ve
     la imagen de la piñata, y todo se dibuja una vez, por tandas, antes de
     enseñarlo: el parón de la gráfica al estrenar cada material ocurre
     detrás de la imagen y no en el primer golpe. iniciar() lo deja listo y
     mostrar() lo pone en pantalla, con los golpes que ya se hayan dado.
   - Rotura: los huesos se sueltan del esqueleto y cada trozo vuela con su
     propia velocidad, con caramelos y mucho confeti. La cuerda, ya sin
     peso, sale disparada hacia arriba (RECOGE).
   ===================================================================== */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { crearConfeti } from './confeti3d.js';
import { LADO, glslGrieta, trazar, formaVacia, pintarForma, crearRaja, relieve } from './grietas3d.js';

const MODELO = new URL('../modelos/pinata.glb', import.meta.url).href;
const TEXTURA = n => new URL(`../modelos/${n}.webp`, import.meta.url).href;
const COLORES = ['#EE2F55', '#FFB514', '#1A3AC8', '#0A8F6C', '#E2A93B', '#FBF6EC'];
const ANCHO_MODELO = 2.95;                       // unidades que ocupa la piñata de ancho
const CENTRO = new THREE.Vector3(-0.08, 0.28, 0); // centro visual del modelo
const COLGADO_Y = 0.62;                           // altura del nudo de la cuerda
const EJE_X = 0.08;                               // la cuerda no está en x = 0
const GOLPEA = 0.27;                              // segundos que tarda el palo en llegar (con el impulso)
const PAUSA = [0, 0.07, 0.09, 0.13];              // segundos congelados en cada golpe
const RECOGE = [0.08, 0.38];                      // la cuerda, al romperse: cuándo empieza a subir y cuánto tarda
const A_LA_VEZ = 3;                               // sombreadores que se preparan a la vez
const FRENTE = 0.42;                              // giro de reposo: enseña la cara

const az = (a, b) => a + Math.random() * (b - a);
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

/* Relleno: papelillos sueltos, unos encima de otros y cada uno con su giro.
   Cuatro capas; las de abajo, más en sombra, y cada papel oscurece un poco lo
   que tiene debajo. Se dibuja una vez en una textura que se repite sin
   costuras: calcularlo en el sombreador tardaba demasiado en prepararse. */
const LADO_RELLENO = 1.5; // unidades del modelo que ocupa la textura
export function texturaRelleno() {
  const T = 512, N = 16, celda = T / N, c = document.createElement('canvas'), k = new THREE.Color();
  c.width = c.height = T;
  const x = c.getContext('2d'), tono = (color, luz) => k.set(color).multiplyScalar(luz).getStyle();
  x.fillStyle = k.setRGB(0.16, 0.07, 0.04).getStyle(); x.fillRect(0, 0, T, T);
  for (let l = 0; l < 4; l++) for (let i = 0; i < N * N; i++) {
    const cx = (i % N + 0.5 + l * 0.37 + az(-0.13, 0.13)) * celda, cy = (Math.floor(i / N) + 0.5 + l * 0.71 + az(-0.13, 0.13)) * celda;
    const t = Math.random(), color = t < 0.22 ? '#FF5470' : t < 0.44 ? '#FFB81C' : t < 0.62 ? '#3D5BFF' : t < 0.82 ? '#13B58D' : '#FFFFFF';
    const giro = az(0, 6.28), luz = 0.5 + 0.17 * l, an = celda * 0.72, al = celda * 0.46, brillo = Math.random();
    const papel = x.createLinearGradient(-an / 2, 0, an / 2, 0);
    papel.addColorStop(0, tono(color, luz * 0.83)); papel.addColorStop(1, tono(color, luz * (0.85 + 0.4 * brillo)));
    for (const dx of [-T, 0, T]) for (const dy of [-T, 0, T]) { // lo que se sale por un lado entra por el otro
      if (Math.abs(cx + dx - T / 2) > T / 2 + celda || Math.abs(cy + dy - T / 2) > T / 2 + celda) continue;
      x.setTransform(Math.cos(giro), Math.sin(giro), -Math.sin(giro), Math.cos(giro), cx + dx, cy + dy);
      x.fillStyle = 'rgba(20, 8, 4, .22)';
      x.fillRect(-an / 2 - 2.5, -al / 2 - 2.5, an + 5, al + 5); x.fillRect(-an / 2 - 1, -al / 2 - 1, an + 2, al + 2);
      x.fillStyle = papel; x.fillRect(-an / 2, -al / 2, an, al);
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
const RELLENO = `
  uniform sampler2D uRelleno;
  vec3 relleno(vec3 r) { return textureLod(uRelleno, (r.xy + r.z * vec2(0.8, 0.45)) / ${LADO_RELLENO.toFixed(1)}, 0.0).rgb; }`;

const MAX_GOLPES = 2; // golpes que dejan grieta (el tercero la parte)
const GRIETA = glslGrieta(MAX_GOLPES) + RELLENO;

/* Abolladura: la zona golpeada se mete hacia dentro y vuelve casi del todo */
const CABEZA = `#include <common>
  uniform mat4 uReposo, uReposoInv;
  uniform vec3 uGolpe[${MAX_GOLPES}], uMira[${MAX_GOLPES}];
  uniform float uHunde[${MAX_GOLPES}];
  varying vec3 vReposo;`;
const PUNTO = '#include <begin_vertex>\nvReposo = (uReposo * vec4(position, 1.0)).xyz;';
const ABOLLA = `
  vec3 hundido = vec3(0.0);
  for (int k = 0; k < ${MAX_GOLPES}; k++) {
    vec3 q = vReposo - uGolpe[k];
    hundido += uMira[k] * uHunde[k] * exp(-dot(q, q) / 0.075);
  }
  transformed += (uReposoInv * vec4(hundido, 0.0)).xyz;`;

/* Estudio: entorno pequeño que reflejan los materiales. Paredes claras, una
   ventana grande a la izquierda, otra detrás y un relleno a la derecha. */
export function estudio(renderer) {
  const e = new THREE.Scene(), usar = [];
  const luz = (geo, color, fuerza, lado) => { const mat = new THREE.MeshBasicMaterial({ side: lado ?? THREE.DoubleSide }); mat.color.set(color).multiplyScalar(fuerza); usar.push(geo, mat); const o = new THREE.Mesh(geo, mat); e.add(o); return o; };
  luz(new THREE.SphereGeometry(20, 24, 16), '#e9eaee', 0.55, THREE.BackSide);
  luz(new THREE.CircleGeometry(16, 24).rotateX(-Math.PI / 2), '#b9a890', 0.5).position.y = -7;
  for (const [x, y, z, an, al, f, c] of [[-9, 7, 8, 7, 8, 7, '#fff3e2'], [10, 2, 7, 4, 9, 2.4, '#e6eeff'], [4, 9, -10, 12, 4, 6, '#ffffff'], [-2, 13, 2, 8, 8, 2.5, '#ffffff']]) {
    const o = luz(new THREE.PlaneGeometry(an, al), c, f); o.position.set(x, y, z); o.lookAt(0, 0, 0);
  }
  const pm = new THREE.PMREMGenerator(renderer), t = pm.fromScene(e, 0.03);
  pm.dispose(); usar.forEach(u => u.dispose());
  return t.texture;
}

/* Muelle amortiguado: hz = oscilaciones por segundo, amort = freno */
const muelle = (hz, amort) => ({ x: 0, v: 0, meta: 0, w: Math.PI * 2 * hz, amort });
function mover(m, dt) {
  m.v += (-m.w * m.w * (m.x - m.meta) - m.amort * m.v) * dt;
  m.x += m.v * dt;
}

export async function iniciar({ capa, boton, reducido, golpesTotal, alPerder = () => {}, abandonada = () => false, ocupada = () => false }) {
  /* ---------- Renderizador (si no hay WebGL, lanza y se usa la imagen) ---------- */
  const lienzo = document.createElement('canvas');
  lienzo.className = 'pinata3d';
  lienzo.setAttribute('aria-hidden', 'true');
  const renderer = new THREE.WebGLRenderer({ canvas: lienzo, antialias: true, alpha: true, powerPreference: 'high-performance' });
  const estrecho = innerWidth < 700;
  // Nitidez: 1,5 por píxel, con un tope de puntos en total para que en pantallas grandes no se atragante la gráfica
  let calidad = 1; // baja sola, antes del primer golpe, si el equipo no llega (ver bucle)
  const nitidez = () => Math.min(estrecho ? Math.min(devicePixelRatio || 1, 2) : 1.5, Math.sqrt(2.5e6 / (innerWidth * innerHeight))) * calidad;

  renderer.debug.checkShaderErrors = false; // comprobarlos obliga a esperar a la gráfica
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1.22;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const cargador = new THREE.TextureLoader();
  const [gltf, texPapel, texRelieve] = await Promise.all([new GLTFLoader().loadAsync(MODELO), cargador.loadAsync(TEXTURA('papel')), cargador.loadAsync(TEXTURA('papel-relieve'))]).catch(e => { renderer.dispose(); throw e; });

  // Entre fase y fase deja pintar y atender toques; si la imagen se está moviendo por un golpe, espera a que acabe
  const respiro = async () => { do await new Promise(f => setTimeout(f, ocupada() ? 60 : 0)); while (ocupada() && !abandonada()); };
  await respiro();
  const escena = new THREE.Scene();
  const camara = new THREE.PerspectiveCamera(30, 1, 0.1, 60);
  camara.position.z = 12;
  const ALTO_VISIBLE = 2 * 12 * Math.tan(THREE.MathUtils.degToRad(15));
  escena.environment = estudio(renderer);
  const sol = new THREE.DirectionalLight(0xfff1de, 2.5);
  sol.castShadow = true;
  sol.shadow.mapSize.setScalar(1024);
  sol.shadow.radius = 5; sol.shadow.bias = -0.0008; sol.shadow.normalBias = 0.035;
  const contra = new THREE.DirectionalLight(0xffffff, 1.5), frio = new THREE.DirectionalLight(0xcfe0ff, 0.45); // las otras dos luces de la plantilla de estudio
  contra.position.set(2.2, 4.6, -5); frio.position.set(6, 1.5, 4);
  escena.add(sol, sol.target, contra, frio);

  /* ---------- Materiales físicos ---------- */
  texPapel.colorSpace = THREE.SRGBColorSpace;
  for (const t of [texPapel, texRelieve]) { t.flipY = false; t.anisotropy = 8; }
  const fisico = extra => new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, ...extra });
  // Los cortes de los flecos van en la transparencia de la textura
  const seda = { map: texPapel, normalMap: texRelieve, vertexColors: true, alphaTest: 0.5, alphaToCoverage: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.ZeroFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneFactor }; // bordes suavizados por la gráfica, sin transparencias
  const materiales = {
    papel: fisico({ ...seda, roughness: 0.78, normalScale: new THREE.Vector2(0.9, 0.9) }),
    oro: fisico({ ...seda, roughness: 0.3, metalness: 1, envMapIntensity: 1.5 }),
    ojo: fisico({ vertexColors: true, roughness: 0.04, metalness: 0, envMapIntensity: 1.6 }),
    logo: fisico({ vertexColors: true, roughness: 0.5, envMapIntensity: 0.8 }), // chapa y letras esmaltadas
    interior: fisico({ roughness: 0.8 }),
  };

  // El papel lleva las grietas: por dentro, oscuro; en el borde, cartón rasgado
  const lista = f => Array.from({ length: MAX_GOLPES }, f);
  const texRelleno = texturaRelleno();
  const texForma = new THREE.DataTexture(new Uint8Array(LADO * LADO * MAX_GOLPES * 4).fill(255), LADO * MAX_GOLPES, LADO);
  texForma.minFilter = texForma.magFilter = THREE.LinearFilter; texForma.needsUpdate = true;
  const marcas = { uRelleno: { value: texRelleno }, uForma: { value: texForma }, uRota: { value: 0 }, uReposo: { value: new THREE.Matrix4() }, uReposoInv: { value: new THREE.Matrix4() }, uMira: { value: lista(() => V()) }, uHunde: { value: new Array(MAX_GOLPES).fill(0) }, uGolpe: { value: lista(() => V()) }, uEjeU: { value: lista(() => V(1)) }, uEjeV: { value: lista(() => V(0, 1)) }, uLargo: { value: new Array(MAX_GOLPES).fill(0) } };
  const metaLargo = new Array(MAX_GOLPES).fill(0), hunde = lista(() => muelle(5.5, 13));
  // «clave» distingue los sombreadores: si dos comparten texto, Three.js los daría por iguales
  const alCompilar = (mat, clave, f) => { mat.onBeforeCompile = f; mat.customProgramCacheKey = () => clave; };
  const abollado = (s, uniformes) => { Object.assign(s.uniforms, uniformes); s.vertexShader = s.vertexShader.replace('#include <common>', CABEZA).replace('#include <begin_vertex>', PUNTO + ABOLLA); };
  for (const n of ['papel', 'logo', 'oro']) alCompilar(materiales[n], 'agrietado', s => {
    abollado(s, marcas);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${GRIETA}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float dGrieta = grieta(vReposo);
        if (dGrieta < 0.0) { // el hueco de verdad lo pone la malla de grietas3d.js; con los trozos ya volando, se rellena
          if (uRota < 0.5) discard;
          diffuseColor.rgb = relleno(vReposo) * 0.7;
        }
        diffuseColor.rgb *= 0.55 + 0.45 * smoothstep(0.0, 0.06, dGrieta); // el papel se oscurece junto al roto`);
  });
  alCompilar(materiales.ojo, 'abollado', s => abollado(s, marcas));
  // Lo que se ve entre dos trozos separados, y el fondo de las grietas, es relleno
  const conRelleno = (mat, clave, uniformes, fuerza) => alCompilar(mat, clave, s => {
    abollado(s, uniformes); s.uniforms.uRelleno = marcas.uRelleno;
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vReposo;\n${RELLENO}`)
      .replace('#include <color_fragment>', `diffuseColor.rgb = relleno(vReposo) * ${fuerza};`);
  });
  conRelleno(materiales.interior, 'interior', marcas, '0.8');
  // La malla de las grietas ya viene en la pose de reposo
  const enReposo = { ...marcas, uReposo: { value: new THREE.Matrix4() }, uReposoInv: { value: new THREE.Matrix4() } };
  materiales.fondo = fisico({ roughness: 0.7, vertexColors: true });
  conRelleno(materiales.fondo, 'fondo', enReposo, 'vColor');
  materiales.carton = fisico({ vertexColors: true, roughness: 0.95, envMapIntensity: 0.9 });
  alCompilar(materiales.carton, 'carton', s => abollado(s, enReposo));

  // Un material de sombra por tipo de pieza: si comparten uno, Three.js lo reconfigura en cada objeto y fotograma.
  // Los de la piel se abollan igual que ella: si no, la zona hundida se da sombra a sí misma y sale a rayas
  const sombra = extra => new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, ...extra });
  const sombraPiel = materiales.sombraPiel = sombra(), sombraPapel = materiales.sombraPapel = sombra({ map: texPapel, alphaTest: 0.5 });
  for (const [x, clave] of [[sombraPiel, 'sombra-piel'], [sombraPapel, 'sombra-papel']]) alCompilar(x, clave, s => abollado(s, marcas));
  const sombraRigida = materiales.sombraRigida = sombra();
  /* El GLB viaja comprimido en enteros. En decimales la gráfica los lee tal
     cual; con enteros, Windows rehace cada sombreador al dibujarlo por primera
     vez y se congela casi un segundo. */
  function aDecimales(geo) {
    for (const [n, a] of Object.entries(geo.attributes)) {
      if (a.array instanceof Float32Array) continue;
      const k = a.itemSize, f = new Float32Array(a.count * k);
      for (let i = 0; i < a.count; i++) for (let j = 0; j < k; j++) f[i * k + j] = a.getComponent(i, j);
      geo.setAttribute(n, new THREE.BufferAttribute(f, k));
    }
  }
  const modelo = gltf.scene;
  const mallas = [];
  let geoCaramelo = null, geosCaramelo = [];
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
    geosCaramelo = ['#EE2F55', '#FFB514', '#1A4BE0'].map(tono => {
      const g = geoCaramelo.clone(), a = g.attributes.color, k = new THREE.Color(tono), f = new Float32Array((a?.count || 0) * 3);
      if (!a) return g;
      for (let i = 0; i < a.count; i++) {
        const blanco = Math.min(1, a.getY(i) / Math.max(a.getX(i), 0.01)) ** 1.8;
        f.set([k.r, k.g, k.b].map(v => (v + (1 - v) * blanco) * Math.min(1, a.getX(i) * 1.05)), i * 3);
      }
      g.setAttribute('color', new THREE.BufferAttribute(f, 3));
      return g;
    });
    caramelo.removeFromParent();
  }
  modelo.traverse(o => {
    if (!o.isMesh) return;
    o.material = materiales[o.material.name] || materiales.papel;
    o.frustumCulled = false;
    aDecimales(o.geometry);
    o.castShadow = o.receiveShadow = true;
    o.customDepthMaterial = o.material.map ? sombraPapel : sombraPiel;
    mallas.push(o);
  });

  /* ---------- Jerarquía ----------
     raiz (en el sitio del botón) > columpio (punto de cuelgue: péndulo)
       > colgada > giro (sobre la cuerda) > aplasta > modelo
     efectos: lo que ya va por libre (confeti, caramelos y trozos) */
  const grupo = padre => { const g = new THREE.Group(); padre.add(g); return g; };
  const raiz = grupo(escena), efectos = grupo(raiz), columpio = grupo(raiz), colgada = grupo(columpio), giro = grupo(colgada), aplasta = grupo(giro);
  const cuerda = grupo(colgada);
  aplasta.add(modelo);
  modelo.position.set(-EJE_X, -COLGADO_Y, 0); // el nudo queda en el origen
  /* Cuerda de yute: tres hebras retorcidas de verdad (geometría, no dibujo),
     con fibras en la textura y pelillos sueltos. Sale del nudo hacia arriba. */
  const fibra = document.createElement('canvas'); fibra.width = 64; fibra.height = 256;
  const px = fibra.getContext('2d');
  px.fillStyle = '#B98B52'; px.fillRect(0, 0, 64, 256);
  for (let i = 0; i < 620; i++) { // hilos en diagonal, al revés que la torsión de la cuerda
    const x = az(-40, 64), y = az(-20, 256), l = az(18, 60);
    px.strokeStyle = [`rgba(82, 52, 22, ${az(0.2, 0.6)})`, `rgba(236, 203, 148, ${az(0.2, 0.6)})`, `rgba(150, 106, 56, ${az(0.2, 0.6)})`][i % 3];
    px.lineWidth = az(0.6, 1.8);
    for (const d of [-256, 0, 256]) { px.beginPath(); px.moveTo(x, y + d); px.quadraticCurveTo(x + l * 0.3, y + d + l * 0.5, x + l * 0.45, y + d + l); px.stroke(); }
  }
  const texCuerda = new THREE.CanvasTexture(fibra);
  texCuerda.colorSpace = THREE.SRGBColorSpace; texCuerda.wrapS = texCuerda.wrapT = THREE.RepeatWrapping; texCuerda.anisotropy = 4;
  materiales.cuerda = fisico({ map: texCuerda, bumpMap: texCuerda, bumpScale: 2.5, roughness: 0.95, vertexColors: true, envMapIntensity: 0.8, forceSinglePass: true, transparent: true }); // transparent: para compartir sombreador con el palo
  function soga(curva, radio, { paso = radio * 4.6, pelos = 60, punta = 0 } = {}) {
    const largo = curva.getLength(), n = Math.ceil(largo / paso * 11), LADOS = 7, marco = curva.computeFrenetFrames(n, false);
    const pos = [], uv = [], col = [], ind = [], u = V(), w = V(), c = V(), q = V();
    const centros = [];
    for (let h = 0; h < 3; h++) for (let i = 0; i <= n; i++) {
      const t = i / n, a = t * largo / paso * Math.PI * 2 + h * 2.094, grueso = radio * (1 + 0.07 * Math.sin(i * 0.61 + h * 2) + 0.05 * Math.sin(i * 0.23));
      const abre = 1 + Math.max(0, t - 1 + punta / largo) * largo / Math.max(punta, 0.01) * 1.6; // el cabo se destrenza
      u.copy(marco.normals[i]); w.copy(marco.binormals[i]);
      curva.getPointAt(t, c).addScaledVector(u, Math.cos(a) * grueso * 0.52 * abre).addScaledVector(w, Math.sin(a) * grueso * 0.52 * abre);
      if (i % 4 === 0) centros.push([c.clone(), u.clone(), w.clone(), marco.tangents[i]]);
      for (let l = 0; l <= LADOS; l++) {
        const b = l / LADOS * Math.PI * 2;
        q.copy(c).addScaledVector(u, Math.cos(b) * grueso * 0.55).addScaledVector(w, Math.sin(b) * grueso * 0.55);
        pos.push(q.x, q.y, q.z); uv.push(l / LADOS, t * largo * 5);
        const hondo = 0.42 + 0.58 * THREE.MathUtils.smoothstep(Math.cos(b - a), -0.7, 0.75); // en el surco entre hebras no entra la luz
        col.push(hondo, hondo * 0.97, hondo * 0.93);
        if (i < n && l < LADOS) { const k = h * (n + 1) * (LADOS + 1) + i * (LADOS + 1) + l; ind.push(k, k + 1, k + LADOS + 1, k + 1, k + LADOS + 2, k + LADOS + 1); }
      }
    }
    for (let i = 0; i < pelos; i++) { // pelillos sueltos
      const [o, eu, ew, et] = centros[Math.floor(Math.random() * centros.length)], a = az(0, 6.3), l = radio * az(0.8, 1.9), k = pos.length / 3;
      const f = eu.clone().multiplyScalar(Math.cos(a)).addScaledVector(ew, Math.sin(a)), d = f.clone().multiplyScalar(0.7).addScaledVector(et, az(-1, 1)).normalize(), g = V().crossVectors(d, f).normalize().multiplyScalar(radio * 0.035);
      const base = o.clone().addScaledVector(f, radio * 0.45), fin = base.clone().addScaledVector(d, l);
      for (const v of [base.clone().add(g), base.clone().sub(g), fin]) { pos.push(v.x, v.y, v.z); uv.push(0.5, 0.5); col.push(1.15, 1.1, 1); }
      ind.push(k, k + 1, k + 2);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    geo.setIndex(ind); geo.computeVertexNormals();
    const o = new THREE.Mesh(geo, materiales.cuerda);
    o.castShadow = o.receiveShadow = true; o.customDepthMaterial = sombraRigida; o.frustumCulled = false; cuerda.add(o);
    return o;
  }
  const curva = p => new THREE.CatmullRomCurve3(p);
  soga(new THREE.LineCurve3(V(0, -0.1, 0), V(0, 7.5, 0)), 0.05, { pelos: 420 });
  // Lazada que abraza el lomo, cuatro vueltas de nudo y el cabo suelto, deshilachado
  soga(curva(Array.from({ length: 13 }, (_, i) => { const a = i / 12 * Math.PI * 2; return V(Math.sin(a) * 0.12, -0.11 - Math.cos(a) * 0.13, Math.sin(a) * 0.05); })), 0.042);
  soga(curva([...Array.from({ length: 41 }, (_, i) => { const a = i / 40 * Math.PI * 8; return V(Math.cos(a) * 0.076, 0.02 + i / 40 * 0.27, Math.sin(a) * 0.076); }), V(0.14, 0.31, 0.06), V(0.2, 0.22, 0.09), V(0.23, 0.08, 0.1)]), 0.038, { pelos: 150, punta: 0.14 });

  await respiro();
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
  const reposoInv = marcas.uReposoInv.value.copy(marcas.uReposo.value).invert();
  // Una malla por grieta, con los mismos huesos que la piñata: cada tramo sigue a su trozo
  const enganche = new THREE.Matrix4().multiplyMatrices(piel.bindMatrix, reposoInv);
  const rajas = Array.from({ length: MAX_GOLPES }, () => {
    const raja = crearRaja();
    raja.hecha = 0;
    raja.mallas = [[raja.carton, materiales.carton], [raja.fondo, materiales.fondo]].map(([geo, mat]) => {
      const o = new THREE.SkinnedMesh(geo, mat);
      o.frustumCulled = false; o.receiveShadow = true;
      piel.parent.add(o); o.updateMatrixWorld(true); o.bind(piel.skeleton, enganche);
      return o;
    });
    return raja;
  });
  const vacias = rajas.map((_, k) => formaVacia(k));
  function agrietar(n, golpe, U, W, mira) { // el trazado se adapta a la superficie que hay bajo el golpe
    montarDianas();
    const r = relieve(dianas, golpe, U, W, mira), trazo = trazar(n, r.sup);
    pintarForma(texForma.image.data, MAX_GOLPES, n, trazo, vacias[n]); texForma.needsUpdate = true;
    rajas[n].preparar(n, trazo, { golpe, U, V: W, mira, ...r });
    rajas[n].hecha = -1;
  }
  /* Dónde da el palo. Cada trozo se mueve entero con su hueso, así que en vez
     de mover los 30.000 triángulos se lleva el rayo a la pose de reposo de cada
     hueso y solo se miran los trozos por los que pasa. */
  const dianas = new Map(); // hueso → { esfera, tri: [x, y, z × 3 …] }
  function montarDianas() { // se monta con la piñata ya en pantalla (o al primer golpe, si llega antes)
    if (dianas.size) return;
    for (const o of mallas.filter(o => o.material === materiales.papel || o.material === materiales.logo)) {
      const pos = o.geometry.attributes.position, idx = o.geometry.index, sk = o.geometry.attributes.skinIndex, v = V();
      for (let i = 0; i < idx.count; i += 3) {
        const h = sk.getX(idx.getX(i));
        if (!dianas.has(h)) dianas.set(h, { tri: [] });
        for (let k = 0; k < 3; k++) { v.fromBufferAttribute(pos, idx.getX(i + k)).applyMatrix4(marcas.uReposo.value); dianas.get(h).tri.push(v.x, v.y, v.z); }
      }
    }
    for (const d of dianas.values()) { d.tri = new Float32Array(d.tri); d.esfera = new THREE.Box3().setFromArray(d.tri).getBoundingSphere(new THREE.Sphere()); }
  }
  function buscarImpacto(rayo) {
    montarDianas();
    const m = new THREE.Matrix4(), inv = new THREE.Matrix4(), r = new THREE.Ray(), a = V(), b = V(), c = V(), q = V();
    let mejor = null, lejos = Infinity;
    for (const [hueso, d] of dianas) {
      m.multiplyMatrices(deHueso(hueso), reposoInv);
      r.copy(rayo).applyMatrix4(inv.copy(m).invert());
      if (!r.intersectsSphere(d.esfera)) continue;
      for (let i = 0; i < d.tri.length; i += 9) {
        if (!r.intersectTriangle(a.fromArray(d.tri, i), b.fromArray(d.tri, i + 3), c.fromArray(d.tri, i + 6), false, q)) continue;
        q.applyMatrix4(m);
        const l = q.distanceToSquared(rayo.origin);
        if (l < lejos) { lejos = l; mejor = { point: q.clone(), hueso }; }
      }
    }
    return mejor;
  }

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
    z: muelle(0.75, 1.25), x: muelle(0.8, 1.5), gira: muelle(0.42, 1.3), aplasta: muelle(3.1, 8.5), vibra: muelle(12, 9), acerca: muelle(2.6, 9),
    cabeza: muelle(2.1, 4), orejas: muelle(3.6, 5), cola: muelle(1.7, 2.4),
  };

  await respiro();
  /* ---------- Partículas ---------- */
  const confeti = crearConfeti({ padre: efectos, max: estrecho ? 420 : 800, colores: COLORES });
  const bolsas = geosCaramelo.map(geometria => crearConfeti({ padre: efectos, max: 34, geometria, escala: 1.25 }));
  const caramelos = bolsas.length && {
    emitir: (pos, vel, o = {}) => bolsas[o.tono ?? Math.floor(Math.random() * bolsas.length)].emitir(pos, vel, o),
    paso: dt => bolsas.forEach(x => x.paso(dt)),
  };
  const sueltos = []; // trozos ya desprendidos
  // Flecos arrancados: tiras largas de papel, algo rizadas
  const geoTira = new THREE.PlaneGeometry(0.032, 0.26, 1, 5);
  for (let i = 0, p = geoTira.attributes.position; i < p.count; i++) p.setZ(i, 0.05 * Math.cos(p.getY(i) * 11));
  geoTira.computeVertexNormals();
  const flecos = crearConfeti({ padre: efectos, max: 150, geometria: geoTira, colores: COLORES.slice(0, 4), escala: 1 });
  // Polvo de cartón: nubes que se abren y se van
  const nube = document.createElement('canvas'); nube.width = nube.height = 64;
  const pn = nube.getContext('2d'), gr = pn.createRadialGradient(32, 32, 2, 32, 32, 32);
  gr.addColorStop(0, 'rgba(226, 206, 176, .75)'); gr.addColorStop(0.5, 'rgba(226, 206, 176, .28)'); gr.addColorStop(1, 'rgba(226, 206, 176, 0)');
  pn.fillStyle = gr; pn.fillRect(0, 0, 64, 64);
  const texNube = new THREE.CanvasTexture(nube); texNube.colorSpace = THREE.SRGBColorSpace;
  const polvo = Array.from({ length: 14 }, () => {
    const o = new THREE.Sprite(new THREE.SpriteMaterial({ map: texNube, transparent: true, depthWrite: false, opacity: 0, toneMapped: false }));
    o.visible = false; o.userData = { t: 9, v: V() }; efectos.add(o);
    return o;
  });
  function levantarPolvo(pos, fuerza) {
    for (const o of polvo) {
      const a = az(0, Math.PI * 2), f = az(0.5, 2.2) * fuerza;
      o.userData.t = 0; o.userData.v.set(Math.cos(a) * f, Math.sin(a) * f + 0.4, az(0.2, 0.9)); o.userData.tam = az(0.35, 0.75) * fuerza;
      o.position.copy(pos); o.position.z += 0.15; o.material.rotation = a; o.visible = true;
    }
  }
  function moverPolvo(dt) {
    for (const o of polvo) {
      if (!o.visible) continue;
      const u = o.userData; u.t += dt;
      u.v.multiplyScalar(Math.exp(-4.5 * dt)); o.position.addScaledVector(u.v, dt);
      o.scale.setScalar(u.tam * (0.35 + 1.5 * Math.min(1, u.t * 2.4) ** 0.5));
      o.material.opacity = 0.5 * Math.max(0, 1 - u.t / 0.75);
      o.visible = u.t < 0.75;
    }
  }

  /* ---------- Bocas: por donde se ha golpeado se va saliendo el relleno ---------- */
  const bocas = []; // { hueso, local, asoman: [mallas], t }
  materiales.caramelo = fisico({ vertexColors: true, roughness: 0.2, envMapIntensity: 1.3 });
  const enMundo = (b, donde) => donde.copy(b.local).applyMatrix4(deHueso(b.hueso).multiply(reposoInv));
  function abrirBoca(hueso, local, haciaFuera, numero) {
    const b = { hueso, local: local.clone(), asoman: [], t: 0, papel: 0, suelta: az(0.35, 0.6) };
    bocas.push(b);
    if (!geoCaramelo) return;
    const p = enMundo(b, V()), e = raiz.scale.x, lado = V().crossVectors(Y, haciaFuera).normalize(), alto = V().crossVectors(haciaFuera, lado);
    for (let i = 0; i < 4 + numero; i++) { // caramelos encajados en la boca, a medio salir
      const tono = i % geosCaramelo.length, c = new THREE.Mesh(geosCaramelo[tono], materiales.caramelo), a = i * 2.4 + az(-0.4, 0.4), r = i ? az(0.045, 0.1) : 0;
      c.position.copy(p).addScaledVector(lado, Math.cos(a) * r * e).addScaledVector(alto, Math.sin(a) * r * e).addScaledVector(haciaFuera, az(-0.05, 0.01) * e);
      c.rotation.set(az(0, 6), az(0, 6), az(0, 6));
      c.scale.setScalar(e * az(0.75, 1));
      c.frustumCulled = false; c.castShadow = c.receiveShadow = true; c.customDepthMaterial = sombraRigida;
      escena.add(c); c.updateMatrixWorld();
      piel.skeleton.bones[hueso].attach(c);
      c.userData.tono = tono;
      b.asoman.push(c);
    }
  }
  function soltar(c, vel) { // de caramelo encajado a caramelo que cae
    const pos = efectos.worldToLocal(c.getWorldPosition(V()));
    c.removeFromParent();
    caramelos.emitir(pos, vel, { vida: 2.6, tam: az(0.75, 1), gravedad: 7, freno: 0.3, tono: c.userData.tono });
  }
  function vaciar(dt) {
    for (const b of bocas) {
      b.t += dt;
      const pos = efectos.worldToLocal(enMundo(b, va)).clone();
      const caudal = 9 + 30 * Math.exp(-b.t * 0.7); // mucho al abrirse, luego un goteo
      b.papel += caudal * dt;
      while (b.papel > 1) {
        b.papel--;
        confeti.emitir(pos.clone().add(V(az(-0.08, 0.08), az(-0.08, 0.05), 0.03)), V(az(-0.35, 0.35), az(-0.3, 0.5), az(0.25, 0.8)), { vida: az(1.8, 2.8), tam: az(0.75, 1.3), gravedad: 5.5, freno: 1.7 });
      }
      if (caramelos && (b.suelta -= dt) < 0) {
        const c = b.asoman.length > 2 && b.asoman.pop(); // siempre queda alguno asomando
        const vel = V(az(-0.4, 0.4), az(0, 0.7), az(0.4, 0.9));
        if (c) soltar(c, vel);
        else caramelos.emitir(pos.add(V(az(-0.05, 0.05), -0.04, 0.05)), vel, { vida: 2.6, tam: az(0.7, 0.95), gravedad: 7, freno: 0.3 });
        b.suelta = az(0.3, 0.55) + Math.min(b.t, 6) * 0.13;
      }
    }
  }

  /* ---------- Palo: solo existe mientras golpea ---------- */
  const LARGO_PALO = 2.6;
  // Madera con veta y tres vueltas de cinta: roja, blanca y roja
  const lona = document.createElement('canvas'); lona.width = 128; lona.height = 1024;
  const lp = lona.getContext('2d');
  lp.fillStyle = '#A06C36'; lp.fillRect(0, 0, 128, 1024);
  for (let i = 0; i < 260; i++) {
    const x = az(0, 128), y = az(-200, 1024), l = az(120, 520), c = az(-5, 5);
    lp.strokeStyle = Math.random() < 0.7 ? `rgba(92, 54, 20, ${az(0.08, 0.34)})` : `rgba(240, 205, 150, ${az(0.08, 0.25)})`;
    lp.lineWidth = az(0.6, 2.4); lp.beginPath(); lp.moveTo(x, y); lp.bezierCurveTo(x + c, y + l / 3, x - c, y + l * 2 / 3, x + c / 2, y + l); lp.stroke();
  }
  for (const [x, y] of [[34, 420], [92, 700]]) for (let r = 12; r > 1; r -= 2) { lp.strokeStyle = `rgba(80, 44, 16, ${0.65 - r * 0.04})`; lp.lineWidth = 1.4; lp.beginPath(); lp.ellipse(x, y, r * 0.5, r * 1.5, 0, 0, 7); lp.stroke(); }
  [['#B80E28', 190, 90], ['#F4EEE2', 280, 30], ['#B80E28', 310, 30]].forEach(([c, y, h]) => {
    lp.fillStyle = c; lp.fillRect(0, y, 128, h);
    for (let k = 0; k < h; k += 3) { lp.fillStyle = `rgba(0, 0, 0, ${az(0, 0.12)})`; lp.fillRect(0, y + k, 128, 1); }
    lp.fillStyle = 'rgba(0, 0, 0, .35)'; lp.fillRect(0, y + h - 2, 128, 2);
  });
  const texPalo = new THREE.CanvasTexture(lona);
  texPalo.colorSpace = THREE.SRGBColorSpace; texPalo.anisotropy = 4;
  materiales.palo = fisico({ map: texPalo, bumpMap: texPalo, bumpScale: 1.5, roughness: 0.55, vertexColors: true, forceSinglePass: true, transparent: true });
  const geoPalo = new THREE.CapsuleGeometry(0.078, LARGO_PALO, 8, 20).translate(0, LARGO_PALO / 2, 0);
  { // más grueso en la punta que en la mano
    const p = geoPalo.attributes.position, uv = geoPalo.attributes.uv; // la veta, repartida a lo largo
    for (let i = 0; i < p.count; i++) { uv.setY(i, (p.getY(i) + 0.08) / (LARGO_PALO + 0.16)); const k = 0.68 + 0.42 * THREE.MathUtils.clamp(p.getY(i) / LARGO_PALO, 0, 1); p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); }
    geoPalo.computeVertexNormals();
    geoPalo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(p.count * 3).fill(1), 3));
  }
  const palo = grupo(efectos); // el origen es la mano; la punta queda en +Y
  palo.add(new THREE.Mesh(geoPalo, materiales.palo));
  palo.children[0].castShadow = true; palo.children[0].customDepthMaterial = sombraRigida;
  palo.visible = false;
  // Estela: el mismo palo un instante antes, cada vez más tenue
  const estela = [0.30, 0.20, 0.13, 0.08, 0.04].map((fuerza, i) => {
    const material = materiales['estela' + i] = new THREE.MeshBasicMaterial({ map: texPalo, transparent: true, opacity: 0, depthWrite: false });
    const o = new THREE.Mesh(geoPalo, material); o.visible = false; o.userData.fuerza = fuerza; efectos.add(o);
    return o;
  });
  let viaje = null; // { t, dado, base, eje, impacto }
  function lanzarPalo(punto, impacto) {
    const p = efectos.worldToLocal(punto.clone()), s = p.x < 0 ? -1 : 1;
    const mano = V(s * 0.72, -0.5, 0.62).normalize(), haciaPunta = mano.clone().negate();
    palo.position.copy(p).addScaledVector(mano, LARGO_PALO * 0.9);
    palo.position.z += 0.05; // toca con el canto; se hunde con la abolladura
    viaje = { t: 0, dado: false, impacto, base: new THREE.Quaternion().setFromUnitVectors(Y, haciaPunta), eje: V().crossVectors(haciaPunta, V(-s * 0.75, -0.35, -0.6)).normalize() };
  }
  // Ángulo del palo: coge impulso hacia atrás, sale disparado, atraviesa un poco y rebota
  function anguloPalo(t) {
    if (t < GOLPEA) {
      const u = t / GOLPEA, carga = Math.min(u / 0.42, 1), sale = Math.max(0, (u - 0.42) / 0.58);
      return -1.25 - 0.55 * Math.sin(carga * Math.PI / 2) + 1.8 * sale ** 2.6;
    }
    const u = t - GOLPEA, r = THREE.MathUtils.clamp((u - 0.05) / 0.42, 0, 1);
    return 0.13 * Math.min(1, u / 0.05) * (1 - r) - 1.35 * (1 - (1 - r) ** 2.4);
  }
  function moverPalo(dt) {
    if (!viaje) return;
    const k = viaje;
    k.t += dt;
    if (!k.dado && k.t >= GOLPEA) { k.dado = true; k.t = GOLPEA; k.impacto(); }
    const vuelta = THREE.MathUtils.clamp((k.t - GOLPEA - 0.05) / 0.42, 0, 1);
    palo.quaternion.setFromAxisAngle(k.eje, anguloPalo(k.t)).multiply(k.base);
    materiales.palo.opacity = Math.min(1, k.t / GOLPEA * 6) * (1 - vuelta ** 3);
    palo.visible = true;
    const corre = k.t > GOLPEA * 0.5 && k.t < GOLPEA + 0.03;
    estela.forEach((o, i) => {
      o.visible = corre;
      o.position.copy(palo.position);
      o.quaternion.setFromAxisAngle(k.eje, anguloPalo(Math.max(GOLPEA * 0.42, k.t - (i + 1) * 0.011))).multiply(k.base);
      o.material.opacity = o.userData.fuerza;
    });
    if (vuelta >= 1) { palo.visible = false; viaje = null; }
  }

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
      renderer.setPixelRatio(nitidez());
      renderer.setSize(W, H, false);
      camara.aspect = W / H;
      camara.updateProjectionMatrix();
    }
    if (rota) return;
    const r = boton.getBoundingClientRect(), upp = ALTO_VISIBLE / H;
    const escala = Math.max(r.width, 40) * upp / ANCHO_MODELO;
    raiz.scale.setScalar(escala);
    // El sol acompaña a la piñata: así su sombra aprovecha todo el mapa
    const r3 = 2.6 * escala, cs = sol.shadow.camera;
    if (Math.abs(cs.right - r3) > 1e-3) { cs.left = cs.bottom = -r3; cs.right = cs.top = r3; cs.near = 0.5; cs.far = 20; cs.updateProjectionMatrix(); }
    raiz.position.set((r.left + r.width / 2 - W / 2) * upp + (EJE_X - CENTRO.x) * escala, -(r.top + r.height / 2 - H / 2) * upp + (COLGADO_Y - CENTRO.y) * escala, 0);
    sol.target.position.set(raiz.position.x, raiz.position.y - 0.4 * escala, 0);
    sol.position.set(-3.6, 5.4, 6).add(sol.target.position);
    L = ((H / 2) * upp - raiz.position.y) / escala + 1.4; // cuelga desde fuera de la pantalla
    columpio.position.y = L;
    colgada.position.y = -L;
  }

  /* ---------- Bucle ---------- */
  let vivo = true, rota = false, pausa = 0, tRota = 0, golpes = 0, reloj = 0, antes = performance.now(), resto = 0;
  const ritmo = [];
  let sombraLenta = false, cuadro = 0;
  const X = V(1, 0, 0), Y = V(0, 1, 0), Z = V(0, 0, 1);

  function fisica(dt) {
    for (const k in m) mover(m[k], dt);
    metaLargo.forEach((l, i) => { marcas.uLargo.value[i] += (l - marcas.uLargo.value[i]) * Math.min(1, dt * 16); });
    hunde.forEach((h, i) => { mover(h, dt); marcas.uHunde.value[i] = h.x; });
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
    // Congelado en el golpe, el burro tiembla en el sitio
    colgada.position.x = m.vibra.x + (pausa > 0 ? az(-0.035, 0.035) : 0);
    if (Math.abs(camara.zoom - 1 - m.acerca.x) > 1e-4) { camara.zoom = 1 + m.acerca.x; camara.updateProjectionMatrix(); }
    const s = m.aplasta.x;
    aplasta.scale.set(1 + s * 0.55, 1 - s, 1 + s * 0.55);
    if (rota) return;
    rajas.forEach((r, i) => { const l = marcas.uLargo.value[i]; const quieta = Math.abs(l - metaLargo[i]) < 0.004; if (l > 0.01 && Math.abs(l - r.hecha) > (quieta ? 0.004 : 0.05)) { r.rehacer(l); r.hecha = l; } }); // mientras crece, a saltos pequeños
    posar(huesos.cabeza, Z, THREE.MathUtils.clamp(m.cabeza.x, -0.16, 0.16) + Math.sin(reloj * 1.15 + 1) * 0.012 * calma);
    posar(huesos.oreja_D, Z, THREE.MathUtils.clamp(m.orejas.x, -0.5, 0.5));
    posar(huesos.oreja_I, Z, THREE.MathUtils.clamp(m.orejas.x * 0.85, -0.5, 0.5));
    posar(huesos.cola, Z, THREE.MathUtils.clamp(m.cola.x, -0.7, 0.7) + Math.sin(reloj * 2.1) * 0.05 * calma);
    posar(huesos.medallon, Z, THREE.MathUtils.clamp(m.cola.x * 0.14, -0.12, 0.12));
    for (const t of trozos) {
      t.despl.copy(t.fuera).multiplyScalar(t.abre.x);
      posar(t.h, t.eje, t.abre.x * t.tuerce, t.despl);
    }
  }

  function bucle(ahora) {
    if (!vivo) return;
    requestAnimationFrame(bucle);
    // En reposo se mira si el equipo llega a 50 fps; si no, se baja un poco la nitidez (dos veces como mucho) y, si aún no basta, las sombras van a medio ritmo
    if (!golpes && !sombraLenta && ahora > antes) {
      ritmo.push(ahora - antes);
      if (ritmo.length === 40) { if (ritmo.sort((a, b) => a - b)[20] > 20) { if (calidad > 0.7) { calidad *= 0.8; W = 0; } else { sombraLenta = true; renderer.shadowMap.autoUpdate = false; } } ritmo.length = 0; }
    }
    let dt = Math.min((ahora - antes) / 1000, 0.05);
    antes = ahora;
    if (pausa > 0) { pausa -= dt; dt *= 0.06; } // el instante del golpe, casi parado
    reloj += dt; resto += dt;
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
    moverPalo(dt);
    if (!rota && !reducido) vaciar(dt);
    confeti.paso(dt); flecos.paso(dt); moverPolvo(dt);
    if (caramelos) caramelos.paso(dt);
    if (rota && cuerda.visible) { // sin peso, la cuerda sube de golpe y se pierde por arriba
      const u = (tRota - RECOGE[0]) / RECOGE[1];
      cuerda.position.y = L * 1.15 * Math.max(0, u) ** 2;
      cuerda.visible = u < 1;
    }
    if (sombraLenta && cuadro++ % 2) renderer.shadowMap.needsUpdate = true;
    renderer.render(escena, camara);
    if (rota && (tRota += dt) > 3.4) {
      lienzo.style.opacity = Math.max(0, 1 - (tRota - 3.4) / 0.6); // el último papelillo se funde
      if (tRota > 4) parar();
    }
  }

  /* ---------- Golpe ---------- */
  const rayo = new THREE.Raycaster();
  const apunta = (px, py) => {
    rayo.setFromCamera(new THREE.Vector2((px / innerWidth) * 2 - 1, 1 - (py / innerHeight) * 2), camara);
    return buscarImpacto(rayo.ray);
  };
  function golpe({ x, y, conRaton, numero, quieto }) { // quieto: ya se dio sobre la imagen; solo se marca la grieta
    if (viaje && !viaje.dado) { viaje.dado = true; viaje.impacto(); } // dos clics muy seguidos
    // Con teclado, un punto al azar del costado
    if (!conRaton) { const e = modelo.localToWorld(V(az(-0.4, 0.6), az(-0.3, 0.25), 0.5)).project(camara); x = (e.x + 1) / 2 * innerWidth; y = (1 - e.y) / 2 * innerHeight; }
    let da = apunta(x, y);
    if (!da) { // fuera de la silueta: se acerca hacia la barriga hasta tocar al burro
      const c = modelo.localToWorld(V(0.1, -0.05, 0)).project(camara), cx = (c.x + 1) / 2 * innerWidth, cy = (1 - c.y) / 2 * innerHeight;
      for (let k = 1; k <= 6 && !da; k++) da = apunta(x + (cx - x) * k / 6, y + (cy - y) * k / 6);
    }
    const p = da ? da.point : modelo.localToWorld(V(0.1, 0, 0.45));
    if (reducido || quieto) { impacto(da, p, numero, true); return; }
    // Entre el clic y el golpe la piñata se ha movido un poco: se vuelve a mirar qué hay en ese punto
    const s = p.clone().project(camara), sx = (s.x + 1) / 2 * innerWidth, sy = (1 - s.y) / 2 * innerHeight;
    lanzarPalo(p, () => { const db = apunta(sx, sy) || da; impacto(db, db ? db.point : p, numero); });
  }

  // La escena entera tiembla: lado del golpe primero, y se apaga enseguida
  function temblar(lado, f, numero) {
    const px_ = 13 * f, pasos = [0, 1, -0.75, 0.55, -0.4, 0.25, -0.12, 0];
    capa.querySelector('.bienvenida__contenido')?.animate(pasos.map((k, i) => ({ transform: `translate(${(k * lado * px_).toFixed(1)}px, ${(i % 2 ? k * px_ * 0.55 : -k * px_ * 0.3).toFixed(1)}px)` })), { duration: 380 + numero * 60, easing: 'linear' });
    navigator.vibrate?.(30 + numero * 25);
  }

  // El golpe en sí: grieta, boca por la que sale el relleno, sacudida y salpicadura
  function impacto(da, p, numero, quieto = reducido) {
    if (rota) return;
    golpes = numero;
    if (numero >= golpesTotal && !quieto) { // el último no empuja: la parte ahí mismo
      const boca = efectos.worldToLocal(p.clone());
      pausa = 0.05;
      m.acerca.x += 0.07;
      temblar(p.x < raiz.position.x ? 1 : -1, 1.6, numero);
      romper(boca);
      return;
    }

    // Del punto tocado a la pose de reposo, deshaciendo el movimiento de su hueso: ahí nace la grieta
    const hueso = da ? da.hueso : 0;
    const aReposo = da ? marcas.uReposo.value.clone().multiply(deHueso(hueso).invert()) : modelo.matrixWorld.clone().invert();
    const local = p.clone().applyMatrix4(aReposo);
    const mira = rayo.ray.direction.clone().transformDirection(aReposo);
    const n = (numero - 1) % MAX_GOLPES;
    marcas.uGolpe.value[n].copy(local);
    marcas.uMira.value[n].copy(mira);
    marcas.uEjeU.value[n].crossVectors(Y, mira).normalize();
    marcas.uEjeV.value[n].crossVectors(mira, marcas.uEjeU.value[n]).normalize();
    metaLargo[n] = 0.85; marcas.uLargo.value[n] = 0;
    agrietar(n, local.clone(), marcas.uEjeU.value[n], marcas.uEjeV.value[n], marcas.uMira.value[n]);
    if (da) abrirBoca(hueso, local, camara.position.clone().sub(p).normalize(), numero);
    for (let k = 0; k < n; k++) metaLargo[k] *= 1.28; // las grietas anteriores también crecen
    if (quieto) metaLargo.forEach((l, i) => { marcas.uLargo.value[i] = l; });

    // Los trozos de esa zona se separan; el resto ni se entera
    const fuerza = numero * 5 / golpesTotal; // con menos golpes, cada uno abre más
    const dano = (0.05 + fuerza * 0.018) * 6 / golpesTotal;
    for (const t of trozos) {
      const cerca = Math.exp(-t.h.centro.distanceToSquared(local) / 0.26);
      t.abre.meta = Math.min(0.19, t.abre.meta + dano * cerca * 0.8);
      if (quieto) t.abre.x = t.abre.meta; else t.abre.v += cerca * (3 + numero);
    }

    if (!quieto) {
      const cx = raiz.position.x, lado = p.x < cx ? 1 : -1; // golpe por la izquierda: se va a la derecha
      const brazo = THREE.MathUtils.clamp(Math.abs(p.x - cx) / raiz.scale.x, 0.25, 1.2);
      const f = 1 + (numero - 1) * 0.3; // cada golpe, más fuerte que el anterior
      pausa = PAUSA[Math.min(numero, PAUSA.length - 1)];
      hunde[n].x = 0.17 * f; hunde[n].v = 0.8; hunde[n].meta = 0.045; // se abolla y no vuelve del todo
      m.z.v += lado * (estrecho ? 1.05 : 1.75) * f; // en móvil, que no se salga de la pantalla
      m.x.v += 1.35 * f;
      m.gira.v += -lado * brazo * 3.4 * f;
      m.aplasta.x += 0.10 * f; m.aplasta.v += 3.2 * f;
      m.vibra.v += lado * 9 * f;
      m.cabeza.v += lado * 5 * f;
      m.orejas.v -= lado * 15;
      m.cola.v += lado * 13;
      m.acerca.x += 0.045 * f;
      temblar(lado, f, numero);
      // Salpicadura: papelillos, flecos arrancados y polvo que saltan del punto golpeado
      const boca = efectos.worldToLocal(p.clone());
      levantarPolvo(boca, 0.8 + f * 0.35);
      for (let i = 0; i < 60 + numero * 26; i++) {
        const a = az(0, Math.PI * 2), v = az(1, 6.5) * f;
        confeti.emitir(boca.clone(), V(Math.cos(a) * v + lado * 1.4, Math.sin(a) * v + 1.6, az(0.8, 4.5)), { vida: az(1.2, 2.4), tam: az(0.7, 1.45) });
      }
      for (let i = 0; i < 16 + numero * 8; i++) {
        const a = az(0, Math.PI * 2), v = az(1.5, 5) * f;
        flecos.emitir(boca.clone(), V(Math.cos(a) * v + lado * 1.8, Math.sin(a) * v + 1.8, az(0.5, 3)), { vida: az(1.4, 2.6), tam: az(0.7, 1.25), gravedad: 6, freno: 2 });
      }
      if (caramelos && numero > 1) for (let i = 0; i < numero * 3; i++) caramelos.emitir(boca.clone(), V(az(-2.6, 2.6), az(0.8, 3.6), az(0.8, 2.6)), { vida: 2.6, tam: az(0.75, 1.05), gravedad: 9, freno: 0.3 });
      // Y un instante después, por las grietas ya abiertas
      setTimeout(() => { if (vivo && !rota) porLasGrietas(26 + fuerza * 14, 3.1, local); }, 45);
    }
  }

  /* ---------- Rotura ---------- */
  function romper(desde) { // desde: punto del golpe; los trozos salen despedidos de ahí
    if (rota) return;
    if (viaje && !viaje.dado) { viaje.dado = true; viaje.impacto(); }
    if (rota) return; // el propio impacto ya la ha partido
    porLasGrietas(estrecho ? 170 : 330, 5.2);
    if (caramelos) for (const b of bocas) b.asoman.splice(0).forEach(c => soltar(c, V(az(-3, 3), az(1.5, 5), az(0.5, 2))));
    rajas.forEach(r => r.mallas.forEach(o => { o.visible = false; })); marcas.uRota.value = 1;
    rota = true; calidad *= 0.78; W = 0; // con todo volando no se nota, y la explosión no pierde fotogramas
    // El lienzo pasa al body: el confeti sigue cayendo sobre la tienda cuando la capa se funde
    lienzo.classList.add('pinata3d--fuera');
    document.body.append(lienzo);
    const centro = efectos.worldToLocal(modelo.localToWorld(V(0.05, 0.05, 0)));
    for (const [nombre, h] of Object.entries(huesos)) {
      if (!/^(frag_|oreja|cola|medallon)/.test(nombre)) continue;
      h.libre = true;
      efectos.attach(h.o);
      const d = h.o.position.clone().sub(desde || centro);
      const v = d.clone().normalize().multiplyScalar(az(3, 5) + 3.5 * Math.exp(-d.lengthSq() / 0.6)).add(V(az(-0.6, 0.6), az(1.6, 3.6), az(0.2, 1.4)));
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
    levantarPolvo(desde || centro, 2.6);
    for (let i = 0; i < 110; i++) { const a = az(0, Math.PI * 2), f = az(2, 8); flecos.emitir(centro.clone(), V(Math.cos(a) * f, Math.sin(a) * f + 2.5, az(-1, 2.5)), { vida: az(2, 3.4), tam: az(0.8, 1.4), gravedad: 5, freno: 1.8 }); }
  }

  // Si el móvil retira la gráfica a mitad (poca memoria, otra app delante), se sigue sobre la imagen
  lienzo.addEventListener('webglcontextlost', e => { if (!vivo) return; e.preventDefault(); vivo = false; lienzo.remove(); if (!rota) alPerder(); });

  function parar() {
    if (!vivo) return;
    vivo = false;
    lienzo.remove();
    escena.traverse(o => { o.geometry?.dispose(); });
    Object.values(materiales).forEach(x => x.dispose());
    escena.environment.dispose(); [texPapel, texRelieve, texRelleno, texForma, texCuerda, texPalo, texNube].forEach(t => t.dispose());
    renderer.dispose();
  }

  /* ---------- Ensayo: se dibuja todo una vez antes de enseñarlo ---------- */
  // Espera a que la gráfica acabe de verdad lo que se le ha mandado
  const gl = renderer.getContext();
  async function graficaLibre() {
    const v = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0), t = performance.now();
    gl.flush();
    do await new Promise(f => setTimeout(f, 8)); while (v && gl.clientWaitSync(v, 0, 0) === gl.TIMEOUT_EXPIRED && performance.now() - t < 4000);
    gl.deleteSync(v);
  }
  colocar();
  const ensayo = grupo(escena);
  ensayo.scale.setScalar(1e-4);
  if (geoCaramelo) geosCaramelo.forEach(g => ensayo.add(new THREE.Mesh(g, materiales.caramelo)));
  ensayo.add(new THREE.Mesh(geoPalo, materiales.palo), new THREE.Mesh(geoPalo, materiales.estela0), new THREE.Sprite(polvo[0].material));
  ensayo.children.forEach(o => { o.frustumCulled = o.castShadow = false; });
  palo.visible = true; palo.scale.setScalar(1e-4); // con su sombra
  const motas = [confeti, flecos, ...bolsas];
  motas.forEach(x => { x.emitir(V(), V(), { vida: 0.02, tam: 1e-4 }); x.paso(0.001); });
  // Los sombreadores se preparan de pocos en pocos (todos a la vez bloquean la pantalla más de un segundo)
  // y luego se dibuja un material cada vez: varios parones muy cortos en lugar de uno largo
  const piezas = [];
  escena.traverse(o => { if ((o.isMesh || o.isSprite) && o.visible) piezas.push(o); });
  const tandas = new Map();
  for (const o of piezas) { o.visible = false; if (!tandas.has(o.material)) tandas.set(o.material, []); tandas.get(o.material).push(o); }
  escena.updateMatrixWorld();
  const porPreparar = [...tandas.values()];
  await Promise.all(Array.from({ length: A_LA_VEZ }, async () => {
    while (porPreparar.length && !abandonada()) {
      await respiro();
      await Promise.all((porPreparar.shift() || []).map(o => renderer.compileAsync(o, camara, escena)));
    }
  }));
  for (const tanda of tandas.values()) {
    await respiro();
    if (abandonada()) { parar(); return null; }
    colocar(); // la ventana ha podido cambiar durante la espera
    tanda.forEach(o => { o.visible = true; });
    renderer.render(escena, camara);
    await graficaLibre();
    if (abandonada()) { parar(); return null; }
    tanda.forEach(o => { o.visible = false; });
  }
  piezas.forEach(o => { o.visible = true; });
  ensayo.removeFromParent();
  palo.visible = false; palo.scale.setScalar(1);
  await respiro();
  montarDianas();
  await respiro();
  apunta(innerWidth / 2, innerHeight * 0.45); // en caliente para el primer golpe
  { // y una grieta de ensayo, para que la primera no cueste más que las otras
    const U = V(-1), W = V(0, 1), mira = V(0, 0, -1);
    for (let k = 0; k < MAX_GOLPES; k++) { agrietar(k, V(0, 0, 0.4), U, W, mira); rajas[k].rehacer(0.5); }
    renderer.render(escena, camara);
    rajas.forEach(r => r.mallas.forEach(o => o.geometry.setDrawRange(0, 0)));
  }
  renderer.render(escena, camara);
  await graficaLibre();
  if (abandonada()) { parar(); return null; }

  function mostrar(dados = []) { // dados: golpes que ya se han dado sobre la imagen
    if (!vivo) return;
    colocar(); pintar(); escena.updateMatrixWorld(); // primero en su postura: si no, las grietas caen en otro sitio
    dados.forEach((d, i) => golpe({ ...d, numero: i + 1, quieto: true }));
    pintar(); escena.updateMatrixWorld();
    renderer.render(escena, camara);
    capa.append(lienzo);
    requestAnimationFrame(t => { antes = t; bucle(t); });
  }
  return { mostrar, golpe, romper, parar, retardo: reducido ? 0 : GOLPEA * 1000, get rota() { return rota; } };
}
