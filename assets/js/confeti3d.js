/*! Copyright (c) 2026 Trinova Studio. Todos los derechos reservados. Ver LICENSE. */
/* =====================================================================
   Confeti 3D: papelitos, serpentinas, astillas y caramelos con física, cada
   tipo en un solo InstancedMesh (una llamada de dibujo, aunque haya cientos).

   crearConfeti({ padre, max, tipo | geometria, … }) devuelve:
     emitir(posicion, velocidad, opciones)  lanza una pieza
     paso(dt, suelo, viento)                avanza la física
     vivos                                  cuántas quedan
   Vuelo del papel: el aire frena mucho a una hoja que cae de plano y casi
   nada a la que va de canto. Con eso solo ya planea, se ladea y da vueltas
   como un papel de verdad, sin vaivenes inventados.
   Suelo: nada se desvanece en el aire. El papel se posa y se queda; los
   caramelos y las astillas botan, ruedan y se paran. «vida» es el tiempo
   que aguantan en el suelo antes de irse.
   ===================================================================== */
import * as THREE from 'three';

const az = (a, b) => a + Math.random() * (b - a);

/* ---------- Formas ---------- */
// Lámina de papel: rizada a lo largo y con arrugas; «alabeo» la dobla en las dos direcciones
function arruga(geo, riza, alabeo, an) {
  const p = geo.attributes.position, f = az(0, 9);
  for (let i = 0; i < p.count; i++) { const x = p.getX(i) / an, y = p.getY(i) / an; p.setZ(i, an * (riza * x * x + alabeo * x * y + 0.05 * Math.sin(x * 9 + y * 5 + f) + 0.04 * Math.sin(y * 13 - x * 4 + f))); }
  geo.computeVertexNormals();
  return geo;
}
const FORMAS = {
  papel: () => arruga(new THREE.PlaneGeometry(0.088, 0.058, 6, 3), 0.75, 0.35, 0.088),
  disco: () => arruga(new THREE.CircleGeometry(0.036, 14), 0.45, 0.5, 0.072),
  retal() { // trozo arrancado a mano: contorno irregular
    const g = new THREE.RingGeometry(0.002, 0.052, 13, 2), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const a = Math.atan2(p.getY(i), p.getX(i)), k = 0.82 + 0.2 * Math.sin(a * 3 + 1) + 0.13 * Math.sin(a * 7 + 2) + 0.08 * Math.sin(a * 11); p.setXY(i, p.getX(i) * k * 1.25, p.getY(i) * k * 0.85); }
    return arruga(g, 0.9, -0.7, 0.1);
  },
  serpentina() { // cinta en espiral
    const g = new THREE.PlaneGeometry(1, 1, 1, 46), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const t = p.getY(i) + 0.5, a = t * 15, r = 0.034 + 0.02 * t; p.setXYZ(i, Math.cos(a) * r, (t - 0.5) * 0.36 + p.getX(i) * 0.024, Math.sin(a) * r); }
    g.computeVertexNormals(); return g;
  },
  fleco() { // tira de papel de seda: se riza, se tuerce y acaba rasgada
    const g = new THREE.PlaneGeometry(0.036, 0.27, 2, 9), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const t = p.getY(i) / 0.27 + 0.5, x = p.getX(i) * (1 - 0.3 * t), g_ = 1.5 * t * t, z = 0.05 * Math.cos(t * 4.2) + 0.008 * Math.sin(t * 17); p.setXYZ(i, x * Math.cos(g_), p.getY(i) + (t > 0.95 ? 0.03 * Math.sin(x * 160) : 0), z + x * Math.sin(g_)); }
    g.computeVertexNormals(); return g;
  },
  astilla() { // esquirla de cartón, con su canto ondulado (textura carton.webp: 2 = kraft, 3 = canto)
    const g = new THREE.BoxGeometry(0.13, 0.082, 0.017, 4, 3, 1).toNonIndexed(), p = g.attributes.position, uv = g.attributes.uv, n = g.attributes.normal;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), a = Math.atan2(y, x), k = 0.74 + 0.3 * Math.sin(a * 2 + 0.6) + 0.17 * Math.sin(a * 5), cara = Math.abs(n.getZ(i)) > 0.5;
      uv.setXY(i, cara ? 0.2 + x * 1.6 : (x + y) * 1.1, cara ? (n.getZ(i) > 0 ? 0.62 : 0.37) + y * 1.0 : 0.77 + 0.21 * (p.getZ(i) > 0 ? 1 : 0));
      p.setXYZ(i, x * k, y * k, p.getZ(i) + 0.9 * x * x - 0.5 * x * y);
    }
    g.computeVertexNormals(); return g;
  },
};

// Papel crepé: canalé fino, fibras y dos dobleces. Se multiplica por el color
let crepe = null;
function texturaCrepe() {
  if (crepe) return crepe;
  const T = 128, c = document.createElement('canvas'); c.width = c.height = T;
  const x = c.getContext('2d'); x.fillStyle = '#f1efec'; x.fillRect(0, 0, T, T);
  for (let i = 0; i < T; i += 3) { x.fillStyle = `rgba(20, 22, 50, ${az(0.03, 0.22)})`; x.fillRect(i + az(-0.6, 0.6), 0, az(0.8, 1.8), T); }
  for (let i = 0; i < 420; i++) { x.strokeStyle = Math.random() < 0.5 ? `rgba(255, 255, 255, ${az(0.1, 0.5)})` : `rgba(24, 20, 44, ${az(0.03, 0.16)})`; x.lineWidth = az(0.4, 1); const a = az(0, T), b = az(0, T); x.beginPath(); x.moveTo(a, b); x.quadraticCurveTo(a + az(-4, 4), b + az(3, 9), a + az(-6, 6), b + az(6, 18)); x.stroke(); }
  for (const [a, b, d, e] of [[0, 40, T, 52], [84, 0, 76, T]]) { x.lineWidth = 2; x.strokeStyle = 'rgba(20, 20, 50, .28)'; x.beginPath(); x.moveTo(a, b); x.lineTo(d, e); x.stroke(); x.lineWidth = 1.4; x.strokeStyle = 'rgba(255, 255, 255, .8)'; x.beginPath(); x.moveTo(a + 1, b + 2); x.lineTo(d + 1, e + 2); x.stroke(); }
  crepe = new THREE.CanvasTexture(c); crepe.colorSpace = THREE.SRGBColorSpace; crepe.wrapS = crepe.wrapT = THREE.RepeatWrapping;
  return crepe;
}

/* Cómo vuela cada cosa: roce de plano, roce de canto, cuánto la endereza el aire, bote y altura a la que se apoya */
const VUELO = {
  papel: { plano: 3.4, canto: 0.32, gira: 7, frena: 1.5, bote: 0 },
  serpentina: { plano: 2.0, canto: 1.3, gira: 1.5, frena: 1.1, bote: 0 },
  astilla: { plano: 0.7, canto: 0.16, gira: 2.5, frena: 0.6, bote: 0.28 },
  duro: { plano: 0.03, canto: 0.03, gira: 0, frena: 0.35, bote: 0.4 },
};

export function crearConfeti({ padre, max, tipo = 'papel', geometria, escala = 1, colores, textura, metal = 0, sombra, apoyo = 0.012 }) {
  const vuelo = VUELO[geometria ? 'duro' : tipo] || VUELO.papel, geo = geometria ? geometria.clone() : FORMAS[tipo]();
  const alfa = new THREE.InstancedBufferAttribute(new Float32Array(max), 1).setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('aAlfa', alfa);
  const mapa = geometria ? null : textura || texturaCrepe();
  const mat = new THREE.MeshStandardMaterial({ // caramelos: celofán que brilla · papel: mate, o metalizado con «metal»
    side: THREE.DoubleSide, forceSinglePass: true, transparent: true, map: mapa, ...(tipo === 'astilla' && { bumpMap: mapa, bumpScale: 1.6 }), vertexColors: !!geometria,
    roughness: geometria ? 0.2 : metal ? 0.26 : 0.62, metalness: metal, envMapIntensity: metal ? 1.7 : 1.15,
  });
  mat.onBeforeCompile = s => { // opacidad distinta para cada pieza
    s.vertexShader = 'attribute float aAlfa;\nvarying float vAlfa;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvAlfa = aAlfa;');
    s.fragmentShader = 'varying float vAlfa;\n' + s.fragmentShader.replace('#include <opaque_fragment>', '#include <opaque_fragment>\ngl_FragColor.a *= vAlfa;');
  };
  const malla = new THREE.InstancedMesh(geo, mat, max);
  malla.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  malla.frustumCulled = false; malla.receiveShadow = false; // en el aire apenas se ve y son cientos: la gráfica del móvil lo agradece
  if (sombra) { malla.castShadow = true; malla.customDepthMaterial = sombra; }
  const color = new THREE.Color(1, 1, 1), cols = colores?.map(c => new THREE.Color(c));
  for (let i = 0; i < max; i++) malla.setColorAt(i, color); // el color por copia existe desde el principio: no se recompila al primer golpe
  malla.count = 0;
  padre.add(malla);

  // Cada pieza tiene su casilla fija: las que ya están posadas no vuelven a calcularse
  const piezas = Array.from({ length: max }, () => ({ viva: false, p: new THREE.Vector3(), v: new THREE.Vector3(), w: new THREE.Vector3(), q: new THREE.Quaternion(), meta: new THREE.Quaternion() }));
  const n = new THREE.Vector3(), eje = new THREE.Vector3(), dq = new THREE.Quaternion(), M = new THREE.Matrix4(), S = new THREE.Vector3(), euler = new THREE.Euler();
  let vivos = 0, orden = 0, tope = 0;
  const pon = (i, o, k = 1) => { malla.setMatrixAt(i, M.compose(o.p, o.q, S.setScalar(o.tam * k))); };

  return {
    malla,
    get vivos() { return vivos; },
    limpiar() { piezas.forEach(o => { o.viva = false; }); vivos = tope = malla.count = 0; },
    emitir(pos, vel, { vida = 5, tam = 1, gravedad = 6.5, brio = 11, empuje = 0.42 } = {}) {
      let i = piezas.findIndex(o => !o.viva);
      if (i < 0) { // lleno: se recicla la más antigua de las posadas o, si no hay, la más antigua
        let viejo = Infinity;
        for (let k = 0; k < max; k++) { const e = piezas[k].orden + (piezas[k].quieta ? 0 : 1e9); if (e < viejo) { viejo = e; i = k; } }
      } else vivos++;
      const o = piezas[i];
      o.viva = true; o.quieta = false; o.t = 0; o.posada = 0; o.orden = orden++; o.vida = vida; o.tam = tam * escala; o.g = gravedad; o.empuje = empuje;
      o.p.copy(pos); o.v.copy(vel); o.w.set(az(-brio, brio), az(-brio, brio), az(-brio, brio) * 0.6);
      o.q.setFromEuler(euler.set(az(0, 6.3), az(0, 6.3), az(0, 6.3)));
      o.k = az(0.75, 1.3); o.lado = az(0, 6.3); o.monte = Math.random() ** 2;
      malla.setColorAt(i, cols ? color.copy(cols[Math.floor(Math.random() * cols.length)]).multiplyScalar(az(0.84, 1.06)) : color.setScalar(1));
      malla.instanceColor.needsUpdate = true; tope = Math.max(tope, i + 1);
    },
    paso(dt, suelo = -99, viento = 0) {
      if (!vivos || dt <= 0) return;
      let ultima = 0;
      for (let i = 0; i < tope; i++) {
        const o = piezas[i];
        if (!o.viva) continue;
        ultima = i + 1; o.t += dt;
        if (o.quieta) { // posada: primero se acomoda y luego ya no se toca
          o.posada += dt;
          if (o.posada < 0.35) { o.q.slerp(o.meta, 1 - Math.exp(-14 * dt)); pon(i, o); }
          const queda = o.vida - o.posada;
          if (queda < 0.5) { alfa.array[i] = Math.max(0, queda * 2); alfa.needsUpdate = true; }
          if (queda <= 0) { o.viva = false; vivos--; pon(i, o, 0); }
          continue;
        }
        const pasos = dt > 0.012 ? 2 : 1, h = dt / pasos;
        for (let s = 0; s < pasos; s++) {
          n.set(0, 0, 1).applyQuaternion(o.q);
          // El aire del golpe va con el papel: al principio casi no lo frena
          const libre = o.empuje ? Math.min(1, (o.t / o.empuje) ** 1.5) : 1, r = vuelo.plano * o.k * (0.12 + 0.88 * libre), c = vuelo.canto * (0.4 + 0.6 * libre);
          const vx = o.v.x - viento * Math.sin(o.p.y * 1.3 + o.t * 0.7 + o.lado * 0.3), vy = o.v.y, vz = o.v.z, vel = Math.hypot(vx, vy, vz), vn = vx * n.x + vy * n.y + vz * n.z;
          const a = 1 / (1 + r * vel * h), b = 1 / (1 + c * vel * h), dn = vn * (a - b); // frenado por separado, estable con cualquier paso
          o.v.x += vx * (b - 1) + n.x * dn; o.v.y += vy * (b - 1) + n.y * dn - o.g * h; o.v.z += vz * (b - 1) + n.z * dn;
          if (vuelo.gira) { // el aire intenta ponerlo de plano; pasa de largo y vuelve: de ahí el balanceo
            const f = vuelo.gira * vn * h * libre;
            o.w.x += (n.y * vz - n.z * vy) * f; o.w.y += (n.z * vx - n.x * vz) * f; o.w.z += (n.x * vy - n.y * vx) * f;
          }
          o.w.multiplyScalar(Math.exp(-vuelo.frena * h));
          const giro = o.w.length();
          if (giro > 1e-3) o.q.premultiply(dq.setFromAxisAngle(eje.copy(o.w).divideScalar(giro), giro * h));
          o.p.addScaledVector(o.v, h);
          const base = suelo + (apoyo + (vuelo.bote ? 0.02 : 0.10) * o.monte) * escala;
          if (o.p.y > base || o.v.y > 0) continue;
          o.p.y = base;
          if (vuelo.bote && o.v.y < -0.9) { // bota, pierde fuerza y rueda hacia donde iba
            o.v.y *= -vuelo.bote * az(0.7, 1.1); o.v.x *= 0.72; o.v.z *= 0.6;
            o.w.set(-o.v.z * 7 + az(-3, 3), az(-4, 4), -o.v.x * 9);
          } else if (vuelo.bote && Math.abs(o.v.x) > 0.12 && o.t < 12) { // rueda hasta pararse
            o.v.y = 0; o.v.x *= Math.exp(-2.2 * h); o.v.z *= Math.exp(-4 * h); o.w.set(0, 0, -o.v.x * 11);
          } else { // posada; el papel queda casi tumbado, apoyado en los de debajo
            o.quieta = true; o.posada = 0;
            if (vuelo.bote && tipo !== 'astilla') o.meta.copy(o.q); else o.meta.setFromUnitVectors(eje.set(0, 0, 1), n.set(az(-0.55, 0.55), 1, az(0.15, 1.15)).normalize()).multiply(dq.setFromAxisAngle(eje, o.lado));
          }
          break;
        }
        alfa.array[i] = 1; alfa.needsUpdate = true;
        pon(i, o);
      }
      tope = ultima; malla.count = tope;
      malla.instanceMatrix.needsUpdate = true;
    },
  };
}

/* Montoncito de papelitos quietos, para rellenar las bocas: una sola malla con color por vértice */
export function montoncito(total, radio, alto, colores) {
  const pos = [], nor = [], col = [], ind = [], base = [FORMAS.papel(), FORMAS.disco(), FORMAS.retal()], m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), c = new THREE.Color();
  for (let i = 0; i < total; i++) {
    const g = base[i % 5 < 3 ? 0 : i % 5 - 2], a = i * 2.4 + az(-0.5, 0.5), r = radio * Math.sqrt((i + 0.5) / total), n0 = pos.length / 3, k = az(0.75, 1.15), hondo = 0.5 * (0.45 + 0.55 * i / total) + 0.5 * (1 - (r / radio) ** 2 * 0.75);
    m.compose(new THREE.Vector3(Math.cos(a) * r, Math.sin(a) * r, alto * (Math.random() * 0.9 - (r / radio) ** 2 * 0.4)), q.setFromEuler(e.set(az(-0.9, 0.9), az(-0.9, 0.9), az(0, 6.3))), new THREE.Vector3(k, k, k));
    c.set(colores[i % colores.length]).multiplyScalar(az(0.8, 1.05) * hondo);
    for (let j = 0; j < g.attributes.position.count; j++) { v.fromBufferAttribute(g.attributes.position, j).applyMatrix4(m); pos.push(v.x, v.y, v.z); v.fromBufferAttribute(g.attributes.normal, j).transformDirection(m); nor.push(v.x, v.y, v.z); col.push(c.r, c.g, c.b); }
    for (const j of g.index.array) ind.push(n0 + j);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(ind);
  return g;
}

/* Piruleta: palito y disco en espiral, con color por vértice (como el caramelo) */
export function piruleta(tono) {
  const pos = [], nor = [], col = [], ind = [], a = new THREE.Color(tono), b = new THREE.Color('#FFF4E2');
  const suma = (g, f) => { const n0 = pos.length / 3, P = g.attributes.position, N = g.attributes.normal; for (let i = 0; i < P.count; i++) { pos.push(P.getX(i), P.getY(i), P.getZ(i)); nor.push(N.getX(i), N.getY(i), N.getZ(i)); const c = f(P.getX(i), P.getY(i)); col.push(c.r, c.g, c.b); } for (const j of g.index.array) ind.push(n0 + j); };
  const disco = new THREE.SphereGeometry(0.066, 40, 14), p = disco.attributes.position;
  for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i), p.getY(i) + 0.05, p.getZ(i) * (0.34 + 0.05 * Math.cos(Math.hypot(p.getX(i), p.getY(i)) * 190)));
  disco.computeVertexNormals();
  suma(disco, (x, y) => (Math.sin(Math.atan2(y - 0.05, x) * 2 + Math.hypot(x, y - 0.05) * 95) > 0 ? a : b));
  suma(new THREE.CylinderGeometry(0.0065, 0.0065, 0.15, 8).translate(0, -0.085, 0), () => b);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(ind);
  return g;
}
