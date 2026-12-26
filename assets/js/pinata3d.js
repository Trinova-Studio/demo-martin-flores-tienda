/*! Copyright (c) 2026 Trinova Studio. Todos los derechos reservados. Ver LICENSE. */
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
     (relleno.webp, renderizado en Blender). En cada boca asoman caramelos de
     verdad, pegados al hueso, que se sueltan de uno en uno; mientras tanto
     va cayendo confeti (ver «Bocas»).
   - Materiales: papel de seda con sus cortes, arrugas y relieve
     (papel.webp y papel-relieve.webp, de scripts/papel_textura.py), oro en
     crin y pezuñas, ojos de cristal, cuerda y madera con fibra. La luz es un
     pequeño estudio propio (función estudio) más un sol con sombras.
   - Revelado: ver THREE.ShaderChunk.opaque_fragment, más abajo.
   - Palo: no se ve hasta que se golpea. Entonces coge impulso, entra
     girando desde el lado del clic, da en ese punto (ahí ocurre el golpe) y
     rebota. La madera cimbrea y deja un barrido continuo mientras corre.
   - Golpe: todo se congela un instante con el palo hundido (PAUSA), el
     cuerpo se abolla en ese punto (uHunde), la escena tiembla y se acerca, y
     saltan polvo, flecos arrancados, esquirlas de cartón y confeti. Una onda
     recorre los flecos (uOnda) y la piñata da un bote: la cuerda se afloja y,
     al caer, pega el tirón (salto). Cada golpe pega más fuerte.
   - Luz y sombra: el sol manda, el entorno solo rellena, y la piñata, el palo
     y los papeles dan sombra en la pared de detrás (pared y mancha), nítida o
     difusa según la distancia. La penumbra entre patas y flecos viene ya en
     el color del GLB (scripts/sombra_glb.py): no cuesta nada en la web.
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
import { crearConfeti, montoncito, piruleta } from './confeti3d.js';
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

/* Relleno (relleno.webp, de scripts/relleno_blender.py): papelitos, serpentinas y
   caramelos amontonados, renderizados en Blender en una baldosa sin costuras.
   Cartón (carton.webp): lo que se ve por dentro cuando los trozos ya vuelan. */
const LADO_RELLENO = 1; // unidades del modelo que ocupa la textura
const RELLENO = `
  uniform sampler2D uRelleno, uCarton;
  vec3 relleno(vec3 r) { return textureLod(uRelleno, (r.xy + r.z * vec2(0.8, 0.45)) / ${LADO_RELLENO.toFixed(1)}, 0.0).rgb; }
  vec3 cartonDentro(vec3 r) { // papel maché por la cara de dentro: kraft con tiras de periódico pegadas
    float tira = step(0.35, sin(r.x * 7.0 + r.y * 3.0) + sin(r.y * 9.0 - r.x * 4.0) + sin(r.z * 8.0));
    float v = abs(fract(r.y * 1.3 + r.z * 0.9 + tira * 0.3) * 2.0 - 1.0);
    return textureLod(uCarton, vec2(r.x * 1.2 + r.z * 0.7, 1.0 - (2.04 - tira + 0.92 * v) / 4.0), 0.0).rgb * (0.62 + 0.16 * sin(r.x * 13.0 + 2.0 * sin(r.y * 9.0)));
  }`;

const MAX_GOLPES = 2; // golpes que dejan grieta (el tercero la parte)
const GRIETA = glslGrieta(MAX_GOLPES) + RELLENO;

/* Abolladura: la zona golpeada se mete hacia dentro y vuelve casi del todo */
const CABEZA = `#include <common>
  uniform mat4 uReposo, uReposoInv;
  uniform vec3 uGolpe[${MAX_GOLPES}], uMira[${MAX_GOLPES}];
  uniform float uHunde[${MAX_GOLPES}], uOnda[${MAX_GOLPES}];
  varying vec3 vReposo;`;
const PUNTO = '#include <begin_vertex>\nvReposo = (uReposo * vec4(position, 1.0)).xyz;';
const ABOLLA = `
  vec3 hundido = vec3(0.0);
  for (int k = 0; k < ${MAX_GOLPES}; k++) {
    vec3 q = vReposo - uGolpe[k];
    hundido += uMira[k] * uHunde[k] * exp(-dot(q, q) / 0.075);
    if (uOnda[k] < 1.0) { // la onda del golpe recorre los flecos y los levanta al pasar
      float cresta = length(q) - uOnda[k] * 3.4;
      hundido += (normalize(q + vec3(1e-4)) * 0.45 - uMira[k]) * 0.085 * exp(-cresta * cresta / 0.022 - uOnda[k] * 4.0);
    }
  }
  transformed += (uReposoInv * vec4(hundido, 0.0)).xyz;`;

/* Estudio: entorno pequeño que reflejan los materiales. Paredes claras, una
   ventana grande a la izquierda, otra detrás y un relleno a la derecha. */
export function estudio(renderer) {
  const e = new THREE.Scene(), usar = [];
  const luz = (geo, color, fuerza, lado) => { const mat = new THREE.MeshBasicMaterial({ side: lado ?? THREE.DoubleSide }); mat.color.set(color).multiplyScalar(fuerza); usar.push(geo, mat); const o = new THREE.Mesh(geo, mat); e.add(o); return o; };
  luz(new THREE.SphereGeometry(20, 24, 16), '#e9eaee', 0.55, THREE.BackSide);
  luz(new THREE.CircleGeometry(16, 24).rotateX(-Math.PI / 2), '#b9a890', 0.5).position.y = -7;
  for (const [x, y, z, an, al, f, c] of [[-9, 7, 8, 7, 8, 7, '#fff3e2'], [10, 2, 7, 4, 9, 2.4, '#e6eeff'], [4, 9, -10, 12, 4, 6, '#ffffff'], [-2, 13, 2, 8, 8, 2.5, '#ffffff'], [-3, 1, 14, 1.6, 9, 5, '#fff1dc'], [6, 0, 12, 1, 9, 3.5, '#eef3ff']]) {
    const o = luz(new THREE.PlaneGeometry(an, al), c, f); o.position.set(x, y, z); o.lookAt(0, 0, 0);
  }
  const pm = new THREE.PMREMGenerator(renderer), t = pm.fromScene(e, 0.03);
  pm.dispose(); usar.forEach(u => u.dispose());
  return t.texture;
}

/* Revelado: el mismo acabado que las imágenes (scripts/revelado.py), pero dentro
   del sombreador de cada material y sin dibujar la pantalla dos veces, para no
   gastar gráfica en el móvil. Contraste alrededor del gris medio, luces cálidas
   y sombras frías, y viveza que sube solo lo apagado. Antes, según el material:
   - papel: la luz de detrás lo atraviesa y el canto coge un velo satinado;
   - oro: motas que destellan al moverse. */
THREE.ShaderChunk.opaque_fragment = `
#ifdef STANDARD
  {
    vec3 mfVista = normalize(vViewPosition);
    float mfCanto = 1.0 - saturate(dot(normal, mfVista));
    #if defined(USE_MAP) && NUM_DIR_LIGHTS > 1
      if (metalnessFactor < 0.5) {
        float detras = saturate(dot(-normal, directionalLights[1].direction)) * 0.30 + saturate(0.35 - dot(normal, directionalLights[0].direction)) * 0.16;
        outgoingLight += diffuseColor.rgb * (detras + 0.22 * mfCanto * mfCanto);
      } else {
        vec2 mota = floor(vMapUv * vec2(260.0, 50.0));
        vec3 azar = fract(sin(vec3(dot(mota, vec2(12.99, 78.23)), dot(mota, vec2(39.35, 11.14)), dot(mota, vec2(73.16, 52.24)))) * 43758.55);
        float brillo = max(0.0, dot(normalize(azar - 0.5), normalize(mfVista + directionalLights[0].direction)));
        outgoingLight += diffuseColor.rgb * vec3(1.0, 0.86, 0.6) * 5.0 * smoothstep(0.93, 0.995, brillo);
      }
    #endif
    float mfLuz = max(dot(outgoingLight, vec3(0.2126, 0.7152, 0.0722)), 1e-4);
    outgoingLight *= clamp(pow(mfLuz / 0.22, 0.09), 0.72, 1.12);
    outgoingLight *= mix(vec3(0.975, 0.985, 1.05), vec3(1.018, 1.0, 0.975), smoothstep(0.03, 0.75, mfLuz));
    float mfAlto = max(outgoingLight.r, max(outgoingLight.g, outgoingLight.b)), mfBajo = min(outgoingLight.r, min(outgoingLight.g, outgoingLight.b));
    outgoingLight = max(mix(vec3(dot(outgoingLight, vec3(0.2126, 0.7152, 0.0722))), outgoingLight, 1.0 + 0.16 * mfBajo / max(mfAlto, 1e-3)), 0.0);
  }
#endif
` + THREE.ShaderChunk.opaque_fragment;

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
  const nitidez = () => Math.min(estrecho ? Math.min(devicePixelRatio || 1, 1.85) : 1.5, Math.sqrt(1.7e6 / (innerWidth * innerHeight))) * calidad;

  renderer.debug.checkShaderErrors = false; // comprobarlos obliga a esperar a la gráfica
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1.22;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const cargador = new THREE.TextureLoader();
  const [gltf, texPapel, texRelieve, texRelleno, texCarton, texPalo, texPaloRelieve, texPaloBrillo] = await Promise.all([new GLTFLoader().loadAsync(MODELO), ...['papel', 'papel-relieve', 'relleno', 'carton', 'palo', 'palo-relieve', 'palo-brillo'].map(n => cargador.loadAsync(TEXTURA(n)))]).catch(e => { renderer.dispose(); throw e; });

  // Entre fase y fase deja pintar y atender toques; si la imagen se está moviendo por un golpe, espera a que acabe
  const respiro = async () => { do await new Promise(f => setTimeout(f, ocupada() ? 60 : 0)); while (ocupada() && !abandonada()); };
  await respiro();
  const escena = new THREE.Scene();
  const camara = new THREE.PerspectiveCamera(30, 1, 0.1, 60);
  camara.position.z = 12;
  const ALTO_VISIBLE = 2 * 12 * Math.tan(THREE.MathUtils.degToRad(15));
  escena.environment = estudio(renderer); escena.environmentIntensity = 0.8; // menos relleno: que se note de dónde viene la luz
  const sol = new THREE.DirectionalLight(0xffecd2, 3.3);
  sol.castShadow = true;
  sol.shadow.mapSize.setScalar(1024);
  sol.shadow.radius = 5; sol.shadow.bias = -0.0008; sol.shadow.normalBias = 0.035;
  const contra = new THREE.DirectionalLight(0xffffff, 1.5), frio = new THREE.DirectionalLight(0xc6daff, 0.4); // las otras dos luces de la plantilla de estudio
  contra.position.set(2.2, 4.6, -5); frio.position.set(6, 1.5, 4);
  escena.add(sol, sol.target, contra, frio);

  /* La pared de detrás: no se ve, solo recoge la sombra. Como en la realidad, es nítida
     donde el papel está cerca y se va difuminando según se aleja lo que la proyecta.
     Se calcula aparte, en una imagen pequeña (es difusa: no se nota) y la gráfica ni se entera. */
  const LADO_PARED = 6.4, FUERZA_SOMBRA = 0.27, manchaRT = new THREE.WebGLRenderTarget(320, 320, { depthBuffer: false });
  const pared = new THREE.Mesh(new THREE.PlaneGeometry(LADO_PARED, LADO_PARED), new THREE.MeshBasicMaterial({ color: 0x1b1420, alphaMap: manchaRT.texture, opacity: FUERZA_SOMBRA, transparent: true, depthWrite: false }));
  pared.renderOrder = -5; pared.visible = false; // hasta que haya mapa de sombras
  const mancha = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    uniforms: { uMapa: { value: null }, uSol: { value: sol.shadow.matrix }, uPared: { value: pared.matrixWorld } }, depthTest: false, depthWrite: false,
    vertexShader: `uniform mat4 uSol, uPared; varying vec4 vSol;
      void main() { vSol = uSol * uPared * vec4(position.xy * ${(LADO_PARED / 2).toFixed(1)}, 0.0, 1.0); gl_Position = vec4(position.xy, 0.0, 1.0); }`,
    fragmentShader: `#include <packing>
      uniform sampler2D uMapa; varying vec4 vSol;
      float tapa(vec2 p, float z) { return step(unpackRGBAToDepth(texture2D(uMapa, p)), z); }
      void main() {
        vec3 q = vSol.xyz / vSol.w; q.z -= 0.002;
        vec2 orilla = smoothstep(vec2(0.5), vec2(0.36), abs(q.xy - 0.5));
        float lejos = 0.0, n = 0.0, s = 0.0;
        for (int i = 0; i < 16; i++) { // ¿a qué distancia está lo que tapa la luz?
          float r = 0.034 * sqrt((float(i) + 0.5) / 16.0), a = float(i) * 2.39996, d = unpackRGBAToDepth(texture2D(uMapa, q.xy + r * vec2(cos(a), sin(a))));
          if (d < q.z) { lejos += q.z - d; n += 1.0; }
        }
        if (n > 0.5) {
          float ancho = clamp(lejos / n * 0.20, 0.007, 0.034);
          for (int i = 0; i < 36; i++) { float r = ancho * sqrt((float(i) + 0.5) / 36.0), a = float(i) * 2.39996; s += tapa(q.xy + r * vec2(cos(a), sin(a)), q.z); }
        }
        gl_FragColor = vec4(vec3(s / 36.0 * orilla.x * orilla.y), 1.0);
      }`,
  }));
  mancha.frustumCulled = false;
  const camaraMancha = new THREE.Camera();
  function sombraEnPared() { // usa el mapa de sombras del fotograma anterior
    if (!sol.shadow.map || !pared.material.opacity) return;
    mancha.material.uniforms.uMapa.value = sol.shadow.map.texture; pared.visible = true;
    renderer.setRenderTarget(manchaRT); renderer.render(mancha, camaraMancha); renderer.setRenderTarget(null);
  }
  escena.add(pared);

  /* ---------- Materiales físicos ---------- */
  texPapel.colorSpace = THREE.SRGBColorSpace;
  for (const t of [texPapel, texRelieve]) { t.flipY = false; t.anisotropy = 8; }
  const fisico = extra => new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, ...extra });
  // Los cortes de los flecos van en la transparencia de la textura
  const seda = { map: texPapel, normalMap: texRelieve, vertexColors: true, alphaTest: 0.5, alphaToCoverage: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.ZeroFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneFactor }; // bordes suavizados por la gráfica, sin transparencias
  const materiales = {
    papel: fisico({ ...seda, roughness: 0.70, normalScale: new THREE.Vector2(1.15, 1.15) }),
    oro: fisico({ ...seda, roughness: 0.3, metalness: 1, envMapIntensity: 1.5 }),
    ojo: fisico({ vertexColors: true, roughness: 0.04, metalness: 0, envMapIntensity: 1.6 }),
    logo: fisico({ vertexColors: true, roughness: 0.5, envMapIntensity: 0.8 }), // chapa y letras esmaltadas
    interior: fisico({ roughness: 0.8 }),
  };

  // El papel lleva las grietas: por dentro, oscuro; en el borde, cartón rasgado
  const lista = f => Array.from({ length: MAX_GOLPES }, f);
  for (const x of [texRelleno, texCarton]) { x.colorSpace = THREE.SRGBColorSpace; x.wrapS = x.wrapT = THREE.RepeatWrapping; x.anisotropy = 4; }
  const texForma = new THREE.DataTexture(new Uint8Array(LADO * LADO * MAX_GOLPES * 4).fill(255), LADO * MAX_GOLPES, LADO);
  texForma.minFilter = texForma.magFilter = THREE.LinearFilter; texForma.needsUpdate = true;
  const marcas = { uRelleno: { value: texRelleno }, uForma: { value: texForma }, uRota: { value: 0 }, uReposo: { value: new THREE.Matrix4() }, uReposoInv: { value: new THREE.Matrix4() }, uMira: { value: lista(() => V()) }, uHunde: { value: new Array(MAX_GOLPES).fill(0) }, uOnda: { value: new Array(MAX_GOLPES).fill(9) }, uCarton: { value: texCarton }, uGolpe: { value: lista(() => V()) }, uEjeU: { value: lista(() => V(1)) }, uEjeV: { value: lista(() => V(0, 1)) }, uLargo: { value: new Array(MAX_GOLPES).fill(0) } };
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
          diffuseColor.rgb = cartonDentro(vReposo) * 0.8;
        }
        diffuseColor.rgb *= 0.55 + 0.45 * smoothstep(0.0, 0.06, dGrieta); // el papel se oscurece junto al roto`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        { // y queda arrugado alrededor del golpe
          float arruga = 1.0 - smoothstep(0.02, 0.21, dGrieta);
          normal = normalize(normal + sin(vReposo.yzx * 43.0 + 2.2 * sin(vReposo.zxy * 27.0)) * 0.42 * arruga);
        }`);
  });
  alCompilar(materiales.ojo, 'abollado', s => abollado(s, marcas));
  // Lo que se ve entre dos trozos separados, y el fondo de las grietas, es relleno
  const conRelleno = (mat, clave, uniformes, fuerza) => alCompilar(mat, clave, s => {
    abollado(s, uniformes);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vReposo;\nuniform float uRota;\n${RELLENO}`)
      .replace('#include <color_fragment>', `diffuseColor.rgb = ${fuerza};`);
  });
  conRelleno(materiales.interior, 'interior', marcas, 'uRota > 0.5 ? cartonDentro(vReposo) : relleno(vReposo) * 0.6');
  // La malla de las grietas ya viene en la pose de reposo
  const enReposo = { ...marcas, uReposo: { value: new THREE.Matrix4() }, uReposoInv: { value: new THREE.Matrix4() } };
  materiales.fondo = fisico({ roughness: 0.7, vertexColors: true });
  conRelleno(materiales.fondo, 'fondo', enReposo, 'relleno(vReposo) * vColor');
  materiales.carton = fisico({ map: texCarton, bumpMap: texCarton, bumpScale: 2.2, vertexColors: true, roughness: 0.92, envMapIntensity: 0.9 });
  alCompilar(materiales.carton, 'carton', s => abollado(s, enReposo));

  // Un material de sombra por tipo de pieza: si comparten uno, Three.js lo reconfigura en cada objeto y fotograma.
  // Los de la piel se abollan igual que ella: si no, la zona hundida se da sombra a sí misma y sale a rayas
  const sombra = extra => new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, ...extra });
  const sombraPiel = materiales.sombraPiel = sombra(), sombraPapel = materiales.sombraPapel = sombra({ map: texPapel, alphaTest: 0.5 });
  for (const [x, clave] of [[sombraPiel, 'sombra-piel'], [sombraPapel, 'sombra-papel']]) alCompilar(x, clave, s => abollado(s, marcas));
  const sombraRaja = materiales.sombraRaja = sombra({ side: THREE.DoubleSide }), sombraConfeti = materiales.sombraConfeti = sombra({ side: THREE.DoubleSide });
  alCompilar(sombraRaja, 'sombra-raja', s => abollado(s, enReposo));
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
      if (mat === materiales.carton) { o.castShadow = true; o.customDepthMaterial = sombraRaja; } // los jirones dan sombra sobre el papel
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
      const pos = o.geometry.attributes.position, idx = o.geometry.index, sk = o.geometry.attributes.skinIndex, co = o.geometry.attributes.color, v = V();
      for (let i = 0; i < idx.count; i += 3) {
        const h = sk.getX(idx.getX(i));
        if (!dianas.has(h)) dianas.set(h, { tri: [], col: [] });
        for (let k = 0; k < 3; k++) { v.fromBufferAttribute(pos, idx.getX(i + k)).applyMatrix4(marcas.uReposo.value); dianas.get(h).tri.push(v.x, v.y, v.z); }
        let c = idx.getX(i); for (const k of [1, 2]) if (co && co.getX(idx.getX(i + k)) + co.getY(idx.getX(i + k)) > co.getX(c) + co.getY(c)) c = idx.getX(i + k); // el tono más vivo del fleco
        dianas.get(h).col.push(co ? co.getX(c) : 1, co ? co.getY(c) : 1, co ? co.getZ(c) : 1);
      }
    }
    for (const d of dianas.values()) { d.tri = new Float32Array(d.tri); d.col = new Float32Array(d.col); d.esfera = new THREE.Box3().setFromArray(d.tri).getBoundingSphere(new THREE.Sphere()); }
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

  const salto = { y: 0, v: 0 }; // el golpe la levanta, la cuerda se afloja y al caer pega el tirón

  await respiro();
  /* ---------- Partículas ---------- */
  // Papelitos de formas distintas; los dorados, metalizados. Se reparten según su peso
  const mucho = estrecho ? 1 : 1.9, papeles = [['papel', 230, 0.50], ['retal', 90, 0.19], ['disco', 80, 0.17], ['serpentina', 24, 0.05]].map(([tipo, max, peso]) => ({ peso, x: crearConfeti({ padre: efectos, max: Math.round(max * mucho), tipo, colores: COLORES, sombra: sombraConfeti }) }));
  papeles.push({ peso: 0.09, x: crearConfeti({ padre: efectos, max: Math.round(46 * mucho), tipo: 'disco', colores: ['#F2B632', '#F7D27A'], metal: 1, escala: 1.05, sombra: sombraConfeti }) });
  const confeti = {
    emitir(pos, vel, o) { let r = Math.random(), i = 0; while (i < papeles.length - 1 && (r -= papeles[i].peso) > 0) i++; papeles[i].x.emitir(pos, vel, o); },
  };
  const geosDulce = [...geosCaramelo, piruleta('#EE2F55')];
  const bolsas = geosDulce.map(geometria => crearConfeti({ padre: efectos, max: 26, geometria, escala: 1.25, sombra: sombraConfeti, apoyo: 0.05 }));
  const caramelos = geosCaramelo.length && {
    emitir: (pos, vel, o = {}) => bolsas[o.tono ?? Math.floor(Math.random() * bolsas.length)].emitir(pos, vel, { gravedad: 9, vida: 9, brio: 8, empuje: 0, ...o }),
  };
  const sueltos = []; // trozos ya desprendidos
  const flecos = crearConfeti({ padre: efectos, max: 150, tipo: 'fleco', colores: COLORES.slice(0, 4), sombra: sombraConfeti }); // flecos arrancados
  const astillas = crearConfeti({ padre: efectos, max: 90, tipo: 'astilla', textura: texCarton, sombra: sombraConfeti }); // esquirlas de cartón
  const lluvia = [...papeles.map(q => q.x), flecos, astillas, ...bolsas];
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
  materiales.papelitos = fisico({ vertexColors: true, roughness: 0.7 });
  const geoMonton = montoncito(64, 0.125, 0.07, COLORES);
  const enMundo = (b, donde) => donde.copy(b.local).applyMatrix4(deHueso(b.hueso).multiply(reposoInv));
  function abrirBoca(hueso, local, haciaFuera, numero) {
    const b = { hueso, local: local.clone(), asoman: [], t: 0, papel: 0, suelta: az(0.35, 0.6) };
    bocas.push(b);
    if (!geoCaramelo) return;
    const p = enMundo(b, V()), e = raiz.scale.x, lado = V().crossVectors(Y, haciaFuera).normalize(), alto = V().crossVectors(haciaFuera, lado);
    { // papelitos de verdad, apretados en el hueco
      const o = new THREE.Mesh(geoMonton, materiales.papelitos);
      o.position.copy(p).addScaledVector(haciaFuera, -0.125 * e); o.quaternion.setFromUnitVectors(Z, haciaFuera); o.rotateZ(numero * 2.1); o.scale.setScalar(e);
      o.frustumCulled = false; o.receiveShadow = true; escena.add(o); o.updateMatrixWorld(); piel.skeleton.bones[hueso].attach(o); b.monton = o;
    }
    for (let i = 0; i < 3 + numero; i++) { // caramelos encajados en la boca, a medio salir
      const tono = i % geosDulce.length, c = new THREE.Mesh(geosDulce[tono], materiales.caramelo), a = i * 2.4 + az(-0.4, 0.4), r = i ? az(0.045, 0.1) : 0;
      c.position.copy(p).addScaledVector(lado, Math.cos(a) * r * e).addScaledVector(alto, Math.sin(a) * r * e).addScaledVector(haciaFuera, az(-0.075, -0.02) * e);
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
    caramelos.emitir(pos, vel, { tam: az(0.75, 1), tono: c.userData.tono });
  }
  function vaciar(dt) {
    for (const b of bocas) {
      b.t += dt;
      const pos = efectos.worldToLocal(enMundo(b, va)).clone();
      const caudal = 9 + 30 * Math.exp(-b.t * 0.7); // mucho al abrirse, luego un goteo
      b.papel += caudal * dt;
      while (b.papel > 1) {
        b.papel--;
        confeti.emitir(pos.clone().add(V(az(-0.08, 0.08), az(-0.08, 0.05), 0.03)), V(az(-0.35, 0.35), az(-0.3, 0.5), az(0.25, 0.8)), { vida: az(5, 9), tam: az(0.75, 1.3), empuje: 0.15 });
      }
      if (caramelos && (b.suelta -= dt) < 0) {
        const c = b.asoman.length > 2 && b.asoman.pop(); // siempre queda alguno asomando
        const vel = V(az(-0.4, 0.4), az(0, 0.7), az(0.4, 0.9));
        if (c) soltar(c, vel);
        else caramelos.emitir(pos.add(V(az(-0.05, 0.05), -0.04, 0.05)), vel, { tam: az(0.7, 0.95) });
        b.suelta = az(0.3, 0.55) + Math.min(b.t, 6) * 0.13;
      }
    }
  }

  /* ---------- Palo: solo existe mientras golpea ---------- */
  const LARGO_PALO = 2.6;
  /* Palo de piñata, modelado en Blender como los demás (scripts/iconos_blender.py, «palo»):
     madera torneada en la mano, cintas de crepé en espiral y cordón dorado. De allí vienen
     horneados su color con la sombra de los recovecos (palo.webp), su relieve (palo-relieve.webp)
     y dónde brilla más o menos (palo-brillo.webp): pulido en la mano, mate donde el papel está pelado.
     Los flecos son tarjetas con el mismo papel de seda que la piñata. */
  const FORRO = 0.57 / LARGO_PALO; // a qué altura empieza el papel
  texPalo.colorSpace = THREE.SRGBColorSpace;
  for (const x of [texPalo, texPaloRelieve, texPaloBrillo]) { x.wrapS = THREE.RepeatWrapping; x.anisotropy = 8; }
  materiales.palo = fisico({ map: texPalo, normalMap: texPaloRelieve, normalScale: new THREE.Vector2(1.7, 1.7), roughnessMap: texPaloBrillo, roughness: 1, forceSinglePass: true, transparent: true, side: THREE.FrontSide });
  materiales.paloFlecos = fisico({ map: texPapel, normalMap: texRelieve, vertexColors: true, roughness: 0.7, alphaTest: 0.5, forceSinglePass: true, transparent: true });
  materiales.paloOro = fisico({ color: 0xE3A63A, metalness: 1, roughness: 0.3, transparent: true, side: THREE.FrontSide });
  /* La madera cimbrea en sus dos primeros modos: el arco entero (uFlexa) y la culebrilla
     rápida que deja un golpe seco, con un nodo cerca de la punta (uFlexa2). */
  const flexa = muelle(9, 7), flexa2 = muelle(23, 13), doblez = { uFlexa: { value: 0 }, uFlexa2: { value: 0 }, uHaciaDonde: { value: V(1) } };
  // Flecos: cada tira cuelga de su raíz, conserva el largo y se va hacia donde la llevan el peso, el aire y la inercia
  const cuelga = [0, 1].map(() => ({ x: V(), v: V() })), aire = { uCuelga: { value: cuelga.map(c => c.x) }, uRevuelo: { value: 0 }, uReloj: { value: 0 } };
  const DOBLA = `{ float alto = max(0.0, transformed.y / ${LARGO_PALO.toFixed(1)}); transformed += uHaciaDonde * alto * alto * (uFlexa + uFlexa2 * (1.0 - 1.28 * alto) * 3.5); }`;
  for (const [x, clave] of [[materiales.palo, 'palo'], [materiales.paloOro, 'palo'], [materiales.paloFlecos, 'paloFlecos']]) alCompilar(x, clave, s => {
    Object.assign(s.uniforms, doblez, clave === 'palo' ? {} : aire);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uFlexa, uFlexa2; uniform vec3 uHaciaDonde;' + (clave === 'palo' ? '' : '\nattribute vec3 aRaiz; attribute float aSuelto; uniform vec3 uCuelga[2]; uniform float uRevuelo, uReloj;'))
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n' + (clave === 'palo' ? '' : `
        vec3 tira = transformed - aRaiz; float largo = length(tira);
        if (largo > 0.0001) {
          vec3 lleva = uCuelga[aRaiz.y > 1.6 ? 0 : 1];
          lleva += uRevuelo * sin(uReloj * 38.0 + aRaiz.x * 90.0 + aRaiz.z * 130.0 + largo * 14.0) * vec3(aRaiz.x, 0.0, aRaiz.z) * 5.0;
          transformed = aRaiz + normalize(tira / largo + lleva * aSuelto) * largo;
          float cerca = length(transformed.xz), minimo = length(aRaiz.xz); // no atraviesan la madera
          if (cerca < minimo) transformed.xz = cerca > 0.001 ? transformed.xz * minimo / cerca : aRaiz.xz;
        }`) + DOBLA);
  });
  const radioPalo = y => 0.052 + 0.034 * Math.max(0, y / LARGO_PALO);
  const geometria = (pos, uv, ind, col) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); if (col) g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setIndex(ind); g.computeVertexNormals();
    return g;
  };
  const BANDA = 0.127, REDONDO = 0.055; // alto de cada cinta y del remate de los dos extremos
  const geoPalo = (() => { // mismo reparto de textura que el cilindro del horneado: u alrededor, v a lo largo
    const pos = [], uv = [], ind = [], R = 28, ys = [], abajo = -0.07, alto = LARGO_PALO + 0.14;
    for (let i = 0; i <= 7; i++) { const d = REDONDO * (1 - Math.cos(i / 7 * Math.PI / 2)); ys.push(abajo + d, abajo + alto - d); } // el remate, con anillos juntos para que sea redondo
    for (let i = 1; i < 130; i++) ys.push(abajo + REDONDO + (alto - 2 * REDONDO) * i / 130);
    ys.sort((a, b) => a - b);
    ys.forEach((y, i) => {
      const d = Math.min(1, Math.min(y - abajo, abajo + alto - y) / REDONDO), cierra = Math.sqrt(Math.max(0, 1 - (1 - d) ** 2));
      for (let k = 0; k <= R; k++) {
        const a = k / R * Math.PI * 2, vuelta = (((y - 0.57 + 2 * BANDA * k / R) / BANDA) % 1 + 1) % 1; // cada cinta se levanta hacia el canto y monta sobre la siguiente
        const papel = y > 0.57 && y < 2.56 ? 0.005 + 0.0075 * vuelta + 0.003 * Math.sin(y * 31 + a * 3) * Math.sin(y * 17 - a * 2) : y > 0.57 ? 0.009 : 0.0016 * Math.sin(y * 13 + a * 2);
        const g = (radioPalo(y) + papel) * cierra;
        pos.push(Math.cos(a) * g, y, Math.sin(a) * g); uv.push(k / R, (y - abajo) / alto);
        if (i < ys.length - 1 && k < R) { const q = i * (R + 1) + k; ind.push(q, q + R + 1, q + 1, q + 1, q + R + 1, q + R + 2); }
      }
    });
    const g = geometria(pos, uv, ind), n = g.attributes.normal; // sin costura donde se cierra la vuelta
    for (let i = 0; i < ys.length; i++) { const x = i * (R + 1), z = x + R, m = V(n.getX(x) + n.getX(z), n.getY(x) + n.getY(z), n.getZ(x) + n.getZ(z)).normalize(); n.setXYZ(x, m.x, m.y, m.z); n.setXYZ(z, m.x, m.y, m.z); }
    return g;
  })();
  const geoCordonPalo = (() => { // cordón de dos hebras: el grosor gira a lo largo del aro
    const pos = [], uv = [], ind = [], A = 96, B = 8;
    for (const [y, g, mete = 0] of [[0.57, 0.009, -0.008], [2.59, 0.013], [2.528, 0.0085], [0.708, 0.0085]]) {
      const b = pos.length / 3, r0 = radioPalo(y) + 0.014 + g * 0.4 + mete, trenzas = 11;
      for (let i = 0; i <= A; i++) for (let k = 0; k <= B; k++) {
        const a = i / A * Math.PI * 2, q = k / B * Math.PI * 2, s = g * (0.72 + 0.42 * Math.abs(Math.cos(q - a * trenzas))), r = r0 + Math.cos(q) * s;
        pos.push(Math.cos(a) * r, y + Math.sin(q) * s, Math.sin(a) * r); uv.push(i / A, k / B);
        if (i < A && k < B) { const x = b + i * (B + 1) + k; ind.push(x, x + 1, x + B + 1, x + 1, x + B + 2, x + B + 1); }
      }
    }
    return geometria(pos, uv, ind);
  })();
  const geoFlecosPalo = (() => {
    const pos = [], uv = [], col = [], ind = [], raiz = [], suelto = [], c = new THREE.Color(), AN = 5, AL = 5; let n = 0;
    for (const [y0, tono, largo] of [[2.52, '#D2102F', 0.21], [2.44, '#1A3AC8', 0.2], [2.36, '#FFB514', 0.2], [0.70, '#D2102F', 0.17], [0.64, '#1A3AC8', 0.16]]) for (let capa = 0; capa < 2; capa++) for (let k = 0; k < 6; k++) {
      const a0 = (k + capa * 0.5) / 6 * Math.PI * 2, b = pos.length / 3, corte = n++ % 6, l = largo * az(0.88, 1.08), sale = az(0.02, 0.05) + capa * 0.02, r0 = radioPalo(y0) + 0.014 + capa * 0.004;
      c.set(tono).multiplyScalar(az(0.9, 1.06));
      for (let j = 0; j <= AL; j++) for (let i = 0; i <= AN; i++) {
        const t = j / AL, s = i / AN, a = a0 + (s - 0.5) * 1.12, r = r0 + sale * t * t + 0.012 * t * Math.sin(s * 11 + n * 2), h = 0.5 + 0.55 * Math.min(1, t * 1.6);
        pos.push(Math.cos(a) * r, y0 - l * t, Math.sin(a) * r); uv.push((corte + 0.02 + 0.96 * s) * 0.88 / 6, 0.02 + 0.96 * t); col.push(c.r * h, c.g * h, c.b * h);
        const o = b + i; raiz.push(pos[o * 3], pos[o * 3 + 1], pos[o * 3 + 2]); suelto.push(t * az(0.85, 1.15)); // las puntas, más libres que el arranque
        if (i < AN && j < AL) { const q = b + j * (AN + 1) + i; ind.push(q, q + 1, q + AN + 1, q + 1, q + AN + 2, q + AN + 1); }
      }
    }
    // Jirones: papel rasgado que se levanta en el canto de cada cinta y tiembla con el aire
    for (let k = 0; k < 110; k++) {
      const a = az(0, Math.PI * 2), y1 = 0.72 + 1.5 * k / 110, m = Math.round((y1 - 0.57) / BANDA + a / Math.PI), y = 0.57 + BANDA * (m - a / Math.PI);
      if (y < 0.76 || y > 2.24) continue;
      const b = pos.length / 3, r0 = radioPalo(y) + 0.011, l = az(0.014, 0.042), w = az(0.16, 0.42), sale = az(0.003, 0.013), tuerce = az(-0.25, 0.25);
      c.set(((m - 1) % 2 + 2) % 2 ? '#FBF6EC' : '#D2102F').multiplyScalar(az(0.82, 1));
      for (let j = 0; j <= 2; j++) for (let i = 0; i <= 1; i++) {
        const f = j / 2, q = a + tuerce * f + (i - 0.5) * w * (1 - 0.55 * f), g = r0 + sale * f * f;
        pos.push(Math.cos(q) * g, y - 0.006 + l * f, Math.sin(q) * g); uv.push(0.94, 0.3 + 0.2 * f); col.push(c.r, c.g, c.b);
        raiz.push(pos[(b + i) * 3], pos[(b + i) * 3 + 1], pos[(b + i) * 3 + 2]); suelto.push(0.45 * f);
        if (j < 2 && !i) { const z = b + j * 2; ind.push(z, z + 1, z + 2, z + 1, z + 3, z + 2); }
      }
    }
    const g = geometria(pos, uv, ind, col);
    g.setAttribute('aRaiz', new THREE.Float32BufferAttribute(raiz, 3)); g.setAttribute('aSuelto', new THREE.Float32BufferAttribute(suelto, 1));
    return g;
  })();
  const palo = grupo(efectos); // el origen es la mano; la punta queda en +Y
  palo.add(new THREE.Mesh(geoPalo, materiales.palo), new THREE.Mesh(geoFlecosPalo, materiales.paloFlecos), new THREE.Mesh(geoCordonPalo, materiales.paloOro));
  palo.children.forEach(o => { o.receiveShadow = true; });
  palo.children[0].castShadow = true; palo.children[0].customDepthMaterial = sombraRigida;
  palo.visible = false;
  /* Estela: el barrido que ve el ojo cuando algo va muy rápido. Una sola lámina que
     abarca el arco recorrido en los últimos instantes: los colores del palo corridos
     en la dirección del golpe y más tenues cuanto más atrás. */
  const PASOS_E = 18, geoEstela = new THREE.PlaneGeometry(1, 1, PASOS_E, 1), lonaE = document.createElement('canvas'); lonaE.width = 64; lonaE.height = 256;
  const le = lonaE.getContext('2d');
  for (let y = 0; y < 256; y++) { // arriba, la punta
    const f = 1 - y / 256, forro = f > FORRO, [R, G, B] = !forro ? [176, 122, 66] : Math.random() < 0.5 ? [214, 52, 74] : [246, 226, 214], g = le.createLinearGradient(0, 0, 64, 0), k = az(0.55, 1) * (0.35 + 0.65 * f);
    for (const [q, a] of [[0, 0.62], [0.12, 0.40], [0.45, 0.16], [1, 0]]) g.addColorStop(q, `rgba(${R}, ${G}, ${B}, ${a * k})`);
    le.fillStyle = g; le.fillRect(0, y, 64, 1);
  }
  const texEstela = new THREE.CanvasTexture(lonaE); texEstela.colorSpace = THREE.SRGBColorSpace;
  materiales.estela = new THREE.MeshBasicMaterial({ map: texEstela, transparent: true, depthWrite: false, side: THREE.DoubleSide });
  geoEstela.attributes.position.setUsage(THREE.DynamicDrawUsage);
  const estela = new THREE.Mesh(geoEstela, materiales.estela); estela.visible = false; efectos.add(estela);
  let viaje = null; // { t, dado, base, eje, impacto… }
  const retroceso = muelle(4.5, 9), giroPalo = muelle(6, 7), haciaBase = V(), antesLocal = V(), qPalo = new THREE.Quaternion(), pesoLocal = V(), vientoLocal = V();
  function lanzarPalo(punto, impacto, rompe) {
    const p = efectos.worldToLocal(punto.clone()), s = p.x < 0 ? -1 : 1;
    const mano = V(s * 0.72, -0.5, 0.62).normalize(), haciaPunta = mano.clone().negate();
    palo.position.copy(p).addScaledVector(mano, LARGO_PALO * 0.9);
    palo.position.z += 0.05; // toca con el canto; se hunde con la abolladura
    viaje = { t: 0, dado: false, impacto, rompe, a: 0, w: 0, mano, sitio: palo.position.clone(), base: new THREE.Quaternion().setFromUnitVectors(Y, haciaPunta), eje: V().crossVectors(haciaPunta, V(-s * 0.75, -0.35, -0.6)).normalize() };
    haciaBase.crossVectors(viaje.eje, haciaPunta).applyQuaternion(viaje.base.clone().invert()); // hacia donde barre la punta
    for (const m of [retroceso, giroPalo, flexa, flexa2]) m.x = m.v = 0;
    giroPalo.x = az(-0.5, 0.5); cuelga.forEach(c => { c.x.set(0, 0, 0); c.v.set(0, 0, 0); });
  }
  // La ida la manda el brazo: coge impulso hacia atrás y sale disparado
  function anguloPalo(t) {
    const u = Math.min(1, t / GOLPEA), carga = Math.min(u / 0.42, 1), sale = Math.max(0, (u - 0.42) / 0.58);
    return -1.25 - 0.55 * Math.sin(carga * Math.PI / 2) + 1.8 * sale ** 2.6;
  }
  /* Desde que toca, el palo es un cuerpo rígido con su ángulo y su velocidad:
     - la piñata empuja como un muelle duro con mucho freno mientras el palo está dentro (de ahí sale el rebote);
       en el golpe que la rompe la cáscara cede y el palo pasa de largo;
     - la muñeca lo sujeta con un muelle blando y el peso tira de él;
     - el choque lo hace girar sobre sí, echa la mano atrás y lo deja vibrando. */
  const PASO_F = 1 / 480;
  function fisicaPalo(k, dt) {
    for (let queda = dt; queda > 1e-6; queda -= PASO_F) {
      const h = Math.min(PASO_F, queda);
      if (k.dado) {
        const u = k.t - GOLPEA, choca = k.a > 0 ? (k.rompe ? -10 * k.w : -11500 * k.a - 62 * k.w) : 0;
        const peso = -9 * Math.cos(k.a + 0.6);
        k.w += (choca - 58 * (k.a + 1.0) - 5.5 * k.w + (k.rompe && u < 0.16 ? 50 : 0) + peso) * h; k.a += k.w * h;
      }
      for (const m of [flexa, flexa2, retroceso, giroPalo]) mover(m, h);
      for (let i = 0; i < 2; i++) { // el fleco persigue la suma de su peso y el aire que le da
        const c = cuelga[i], y = i ? 0.6 : 2.4, brio = k.w * y * 0.075;
        vientoLocal.copy(pesoLocal).multiplyScalar(0.75).addScaledVector(haciaBase, -brio).clampLength(0, 2.2).sub(c.x);
        c.v.addScaledVector(vientoLocal, 620 * h).multiplyScalar(Math.exp(-9 * h)); c.x.addScaledVector(c.v, h);
      }
    }
  }
  function moverPalo(dt) {
    if (!viaje) return;
    const k = viaje;
    k.t += dt;
    if (!k.dado) { const a = anguloPalo(k.t); k.w = dt > 0 ? Math.min(30, (a - anguloPalo(k.t - dt)) / dt) : 0; k.a = a; }
    if (!k.dado && k.t >= GOLPEA) {
      k.dado = true; k.t = GOLPEA; k.a = 0; k.w = k.rompe ? 11 : 15; k.impacto();
      flexa.v = k.rompe ? 5 : 10; flexa2.v = k.rompe ? 3 : 7; retroceso.v = k.rompe ? 1 : 3.4; giroPalo.v = az(7, 13) * (Math.random() < 0.5 ? -1 : 1);
    }
    flexa.meta = k.dado ? 0 : -0.24 * Math.max(0, k.t / GOLPEA - 0.42);
    // el eje de la madera gira con giroPalo: lo que va en sus coordenadas (barrido y peso) gira al revés
    qPalo.setFromAxisAngle(Y, giroPalo.x); palo.quaternion.setFromAxisAngle(k.eje, k.a).multiply(k.base).multiply(qPalo);
    pesoLocal.set(0, -1, 0).applyQuaternion(qPalo.copy(palo.quaternion).invert());
    antesLocal.copy(haciaBase); haciaBase.applyAxisAngle(Y, -giroPalo.x);
    fisicaPalo(k, dt); doblez.uHaciaDonde.value.copy(haciaBase); haciaBase.copy(antesLocal);
    doblez.uFlexa.value = flexa.x; doblez.uFlexa2.value = flexa2.x;
    aire.uReloj.value += dt; aire.uRevuelo.value = Math.min(1, Math.abs(k.w) * 0.09);
    const vuelta = THREE.MathUtils.clamp((k.t - GOLPEA - 0.05) / 0.62, 0, 1), saca = Math.max(0, vuelta - 0.45);
    palo.position.copy(k.sitio).addScaledVector(k.mano, retroceso.x + 5 * saca * saca); // la mano recula y se lo lleva
    const seVe = materiales.palo.opacity = materiales.paloFlecos.opacity = materiales.paloOro.opacity = Math.min(1, k.t / GOLPEA * 6) * (1 - vuelta ** 5);
    materiales.paloFlecos.alphaTest = Math.max(0.01, 0.5 * seVe); // que los flecos se vayan a la vez que la madera
    palo.visible = true;
    const corre = k.t > GOLPEA * 0.5 && k.t < GOLPEA + 0.03;
    estela.visible = corre;
    if (corre) {
      const P = geoEstela.attributes.position, q = new THREE.Quaternion(), punta = V();
      estela.position.copy(palo.position);
      for (let i = 0; i <= PASOS_E; i++) {
        q.setFromAxisAngle(k.eje, anguloPalo(Math.max(GOLPEA * 0.42, k.t - i / PASOS_E * 0.05))).multiply(k.base); punta.copy(Y).applyQuaternion(q);
        P.setXYZ(i, punta.x * (LARGO_PALO + 0.07), punta.y * (LARGO_PALO + 0.07), punta.z * (LARGO_PALO + 0.07)); P.setXYZ(i + PASOS_E + 1, punta.x * 0.1, punta.y * 0.1, punta.z * 0.1);
      }
      P.needsUpdate = true;
    }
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
      confeti.emitir(pos, vel, { vida: az(5, 9), tam: az(0.75, 1.35), empuje: 0.3 });
    }
  }

  /* ---------- Colocación sobre el botón ---------- */
  let L = 5, W = 0, H = 0, suelo = -9; // suelo: el borde de abajo de la pantalla, en unidades de la piñata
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
    pared.scale.setScalar(escala); pared.position.set(raiz.position.x + 0.55 * escala, raiz.position.y - 0.9 * escala, -0.8 * escala);
    L = ((H / 2) * upp - raiz.position.y) / escala + 1.4; // cuelga desde fuera de la pantalla
    columpio.position.y = L; suelo = (-ALTO_VISIBLE / 2 - raiz.position.y) / escala;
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
    marcas.uOnda.value.forEach((o, i, a) => { a[i] = Math.min(9, o + dt); });
    if (salto.y > 0 || salto.v > 0) {
      salto.v -= 11 * dt; salto.y += salto.v * dt;
      if (salto.y <= 0) { const tiron = -salto.v; salto.y = 0; salto.v = tiron > 0.7 ? tiron * 0.28 : 0; m.aplasta.v -= tiron * 1.5; m.orejas.v += tiron * 4; m.cabeza.v += tiron * 1.2; m.cola.v -= tiron * 3; if (golpes && !rota && tiron > 0.7) porLasGrietas(Math.round(tiron * 9), 1.2); }
    }
    for (const s of sueltos) {
      s.v.y -= 9 * dt; s.v.multiplyScalar(Math.exp(-0.35 * dt)); s.w *= Math.exp(-0.5 * dt);
      if (s.o.position.y < suelo + 0.1 && s.v.y < 0) { s.v.y *= -0.32; s.v.x *= 0.65; s.v.z *= 0.65; s.w *= 0.55; s.o.position.y = suelo + 0.1; if (s.v.y < 0.5) s.v.set(0, 0, 0), s.w = 0; } // botan y se quedan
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
    colgada.position.y = -L + salto.y;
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
    const viento = m.z.v * 0.35; // el balanceo mueve el aire de alrededor
    lluvia.forEach(x => x.paso(dt, suelo, viento)); moverPolvo(dt);
    if (rota && cuerda.visible) { // sin peso, la cuerda sube de golpe y se pierde por arriba
      const u = (tRota - RECOGE[0]) / RECOGE[1];
      cuerda.position.y = L * 1.15 * Math.max(0, u) ** 2;
      cuerda.visible = u < 1;
    }
    if (sombraLenta && cuadro++ % 2) renderer.shadowMap.needsUpdate = true;
    if (rota) { pared.material.opacity = FUERZA_SOMBRA * Math.max(0, 1 - tRota / 0.9); pared.visible = false; } // la tienda no es una pared
    sombraEnPared();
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
    lanzarPalo(p, () => { const db = apunta(sx, sy) || da; impacto(db, db ? db.point : p, numero); }, numero >= golpesTotal);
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
      marcas.uOnda.value[n] = 0; salto.v = 1.15 + 0.45 * f;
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
      for (let i = 0; i < 48 + numero * 22; i++) {
        const a = az(0, Math.PI * 2), v = az(1, 6.5) * f;
        confeti.emitir(boca.clone(), V(Math.cos(a) * v + lado * 1.4, Math.sin(a) * v + 1.6, az(0.8, 4.5)), { vida: az(5, 9), tam: az(0.7, 1.45), empuje: az(0.15, 0.5) });
      }
      for (let i = 0; i < 16 + numero * 8; i++) {
        const a = az(0, Math.PI * 2), v = az(1.5, 5) * f;
        flecos.emitir(boca.clone(), V(Math.cos(a) * v + lado * 1.8, Math.sin(a) * v + 1.8, az(0.5, 3)), { vida: az(5, 9), tam: az(0.7, 1.25), empuje: az(0.15, 0.4) });
      }
      for (let i = 0; i < 9 + numero * 6; i++) { // esquirlas de cartón: pesan más y salen casi rectas
        const a = az(0, Math.PI * 2), v = az(1.5, 4.5) * f;
        astillas.emitir(boca.clone(), V(Math.cos(a) * v + lado, Math.sin(a) * v + 1.2, az(1, 3.5)), { vida: az(6, 9), tam: az(0.35, 0.95), gravedad: 8.5, brio: 18 });
      }
      if (caramelos && numero > 1) for (let i = 0; i < numero * 3; i++) caramelos.emitir(boca.clone(), V(az(-2.6, 2.6), az(0.8, 3.6), az(0.8, 2.6)), { tam: az(0.75, 1.05) });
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
      caramelos.emitir(centro.clone().add(V(az(-0.6, 0.6), az(-0.3, 0.3), az(-0.3, 0.3))), V(az(-3.4, 3.4), az(1.5, 6), az(-0.5, 2)), { tam: az(0.9, 1.3) });
    }
    // Lluvia: papelitos con más empuje y más aguante, que llenan la pantalla
    for (let i = 0; i < (estrecho ? 160 : 380); i++) {
      const a = az(0, Math.PI * 2), f = az(2, 9);
      confeti.emitir(centro.clone(), V(Math.cos(a) * f * 1.25, Math.sin(a) * f + 3.2, az(-1, 2)), { vida: 9, tam: az(0.8, 1.6), empuje: az(0.3, 0.8) });
    }
    levantarPolvo(desde || centro, 2.6);
    for (let i = 0; i < 110; i++) { const a = az(0, Math.PI * 2), f = az(2, 8); flecos.emitir(centro.clone(), V(Math.cos(a) * f, Math.sin(a) * f + 2.5, az(-1, 2.5)), { vida: 9, tam: az(0.8, 1.4), empuje: az(0.3, 0.7) }); }
    for (let i = 0; i < (estrecho ? 40 : 70); i++) { const a = az(0, Math.PI * 2), f = az(2, 7); astillas.emitir(centro.clone().add(V(az(-0.5, 0.5), az(-0.3, 0.3), 0.2)), V(Math.cos(a) * f, Math.sin(a) * f + 2, az(-0.5, 3)), { vida: 9, tam: az(0.4, 1.25), gravedad: 8.5, brio: 20 }); }
  }

  // Si el móvil retira la gráfica a mitad (poca memoria, otra app delante), se sigue sobre la imagen
  lienzo.addEventListener('webglcontextlost', e => { if (!vivo) return; e.preventDefault(); vivo = false; lienzo.remove(); if (!rota) alPerder(); });

  function parar() {
    if (!vivo) return;
    vivo = false;
    lienzo.remove();
    escena.traverse(o => { o.geometry?.dispose(); }); mancha.geometry.dispose(); mancha.material.dispose(); pared.material.dispose(); manchaRT.dispose();
    Object.values(materiales).forEach(x => x.dispose());
    escena.environment.dispose(); [texPapel, texRelieve, texRelleno, texCarton, texForma, texCuerda, texPalo, texPaloRelieve, texPaloBrillo, texEstela, texNube].forEach(t => t.dispose());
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
  geosDulce.forEach(g => ensayo.add(new THREE.Mesh(g, materiales.caramelo)));
  ensayo.add(new THREE.Mesh(geoMonton, materiales.papelitos));
  ensayo.add(new THREE.Mesh(geoPalo, materiales.palo), new THREE.Mesh(geoFlecosPalo, materiales.paloFlecos), new THREE.Mesh(geoCordonPalo, materiales.paloOro), new THREE.Mesh(geoEstela, materiales.estela), new THREE.Sprite(polvo[0].material));
  ensayo.children.forEach(o => { o.frustumCulled = o.castShadow = false; });
  palo.visible = true; palo.scale.setScalar(1e-4); // con su sombra
  lluvia.forEach(x => { x.emitir(V(), V(), { tam: 1e-4 }); x.paso(0.001); });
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
  sombraEnPared();
  ensayo.removeFromParent(); lluvia.forEach(x => x.limpiar());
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
  // Para las capturas de scripts/: el burro sin pared, o solo su sombra
  function foto(soloSombra) {
    colocar(); escena.updateMatrixWorld(); renderer.render(escena, camara); sombraEnPared();
    pared.visible = soloSombra; raiz.visible = !soloSombra;
    renderer.render(escena, camara);
    pared.visible = raiz.visible = true;
    return lienzo;
  }
  return { mostrar, golpe, romper, parar, foto, retardo: reducido ? 0 : GOLPEA * 1000, get rota() { return rota; } };
}
