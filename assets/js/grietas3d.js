/* =====================================================================
   Grietas 3D de la piñata: huecos de verdad, no dibujos.

   Cada golpe tiene un trazado (centro roto, cinco ramas y sus ramitas).
   Del MISMO trazado salen las dos mitades, así que siempre encajan:
     - la forma (pintarForma): una textura con la distancia a la grieta. El
       sombreador del papel la lee y recorta el hueco (GLSL_GRIETA).
     - la malla (crearRaja): labios de cartón rasgado que se levantan,
       paredes que bajan y un fondo con el relleno.
   Todo se calcula aquí, en JavaScript. Antes lo repetía cada gráfica con
   senos de números enormes, que en los móviles dan resultados distintos.

   Coordenadas: u y v sobre la superficie, con el golpe en (0, 0); «mira»
   apunta hacia dentro. L es cuánto ha crecido la grieta (0 a L_MAX).
   ===================================================================== */
import * as THREE from 'three';

export const ALCANCE = 1.25, LADO = 256, L_MAX = 1.12;
const LAT = 0.25, GMAX = 1.6, WMAX = 0.13; // topes con los que se guarda cada canal

const semilla = a => () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const grosor = L => 0.35 + 0.65 * Math.min(L, 1.2) / 1.2;
const radio = L => 0.14 * Math.min(L, 1.1);

/* Trazado. sup(u, v) da la hondura de la superficie en ese punto, o null si
   ahí no hay piñata: la rama se acaba antes de llegar al borde o a un salto. */
export function trazar(k, sup = () => 0) {
  const az = semilla(911 + k * 77), ramas = [], fase = az() * 6.28;
  const dientes = Array.from({ length: 22 }, () => az() * 2 - 1);
  const centro = a => { const x = ((a / 6.28318 % 1) + 1) % 1 * 22, i = Math.floor(x); return 1 + 0.3 * (dientes[i % 22] * (1 - x + i) + dientes[(i + 1) % 22] * (x - i)); };
  const tirar = (u, v, rumbo, largo, s0, ancho) => {
    const p = [{ u, v, s: s0, w: ancho }];
    let s = 0, lado = az() < 0.5 ? 1 : -1, h = sup(u, v) ?? 0;
    while (s < largo) {
      const paso = 0.06 + az() * 0.09, a = rumbo + lado * (0.18 + az() * 0.5);
      lado = -lado; s += paso; u += Math.cos(a) * paso; v += Math.sin(a) * paso;
      const n = sup(u, v), m = sup(u + Math.cos(rumbo) * 0.07, v + Math.sin(rumbo) * 0.07);
      if (n === null || m === null || Math.abs(n - h) > 0.13 || Math.hypot(u, v) > ALCANCE - 0.1) break;
      h = n;
      p.push({ u, v, s: s0 + s, w: ancho * (1 - 0.4 * s / largo) * (0.7 + 0.6 * az()) });
    }
    return p;
  };
  for (let j = 0; j < 5; j++) {
    const rumbo = fase + (j + 0.55 * (az() - 0.5)) * 1.2566, z = 0.55 + 0.45 * az(), p = tirar(0, 0, rumbo, z * L_MAX, 0, 0.098);
    if (p.length < 3) continue;
    const fin = p[p.length - 1].s, zz = Math.min(z, fin / L_MAX); // cortada antes de tiempo: se afina antes
    p.forEach(q => { q.G = q.s / zz; });
    ramas.push(p);
    for (const i of [2, 5]) { // ramitas
      if (i >= p.length - 1 || az() < 0.2) continue;
      const q = p[i], r = tirar(q.u, q.v, rumbo + (az() < 0.5 ? -1 : 1) * (0.7 + az() * 0.4), 0.2 + az() * 0.16, 0, 0.044);
      if (r.length < 3) continue;
      const largo = r[r.length - 1].s, G0 = q.G;
      r.forEach(x => { x.G = G0 + (L_MAX - G0) * Math.min(1, x.s / largo); });
      ramas.push(r);
    }
  }
  return { ramas, centro };
}

/* Forma en la textura: distancia al eje, en qué momento se abre, centro y
   anchura. El fondo (basta con el centro roto) no depende de dónde se dé:
   se deja hecho al cargar, y en el golpe solo se pintan las ramas. */
const paso = 2 * ALCANCE / LADO, aU = i => (i + 0.5) * paso - ALCANCE, byte = x => Math.max(0, Math.min(255, Math.round(x * 255)));
export function formaVacia(k) {
  const { centro } = trazar(k), b = new Uint8Array(LADO * LADO * 4);
  for (let j = 0; j < LADO; j++) for (let i = 0; i < LADO; i++) {
    const u = aU(i), v = aU(j), m = Math.hypot(u, v), c = (j * LADO + i) * 4;
    b[c] = b[c + 1] = 255; b[c + 2] = m > 0.4 ? 255 : byte(m / centro(Math.atan2(v, u)) / LAT);
  }
  return b;
}
export function pintarForma(datos, casillas, k, { ramas }, vacia) {
  const T = LADO, mejor = new Float32Array(T * T).fill(9);
  for (let j = 0; j < T; j++) datos.set(vacia.subarray(j * T * 4, (j + 1) * T * 4), (j * T * casillas + k * T) * 4);
  for (const p of ramas) for (let q = 1; q < p.length; q++) {
    const a = p[q - 1], b = p[q], du = b.u - a.u, dv = b.v - a.v, l2 = du * du + dv * dv, m = 0.16;
    const lim = x => Math.max(0, Math.min(T - 1, Math.floor((x + ALCANCE) / paso)));
    for (let j = lim(Math.min(a.v, b.v) - m); j <= lim(Math.max(a.v, b.v) + m); j++) for (let i = lim(Math.min(a.u, b.u) - m); i <= lim(Math.max(a.u, b.u) + m); i++) {
      const u = aU(i), v = aU(j), t = Math.max(0, Math.min(1, ((u - a.u) * du + (v - a.v) * dv) / l2));
      const lat = Math.hypot(u - a.u - du * t, v - a.v - dv * t), w = a.w + (b.w - a.w) * t;
      if (lat - w >= mejor[j * T + i]) continue;
      mejor[j * T + i] = lat - w;
      const c = (j * T * casillas + k * T + i) * 4;
      datos[c] = byte(lat / LAT); datos[c + 1] = byte((a.G + (b.G - a.G) * t) / GMAX); datos[c + 3] = byte(w / WMAX);
    }
  }
}

export const glslGrieta = n => `
  varying vec3 vReposo;
  uniform vec3 uGolpe[${n}], uEjeU[${n}], uEjeV[${n}];
  uniform float uLargo[${n}], uRota;
  uniform sampler2D uForma;
  float grieta(vec3 p) { // distancia al borde del hueco más cercano; negativa = dentro
    float d = 1.0;
    for (int k = 0; k < ${n}; k++) {
      float L = uLargo[k];
      if (L < 0.01) continue;
      vec3 q = p - uGolpe[k];
      if (abs(dot(q, cross(uEjeU[k], uEjeV[k]))) > 0.5) continue; // no atraviesa al otro lado
      vec2 c = vec2(dot(q, uEjeU[k]), dot(q, uEjeV[k])) / ${ALCANCE.toFixed(3)};
      if (max(abs(c.x), abs(c.y)) > 0.97) continue;
      vec4 f = textureLod(uForma, vec2((float(k) + c.x * 0.5 + 0.5) / ${n}.0, c.y * 0.5 + 0.5), 0.0);
      d = min(d, f.b * ${LAT.toFixed(3)} - 0.14 * min(L, 1.1));
      float queda = 1.0 - f.g * ${GMAX.toFixed(3)} / L;
      if (queda > 0.0 && f.r < 0.9) d = min(d, f.r * ${LAT.toFixed(3)} - f.a * ${WMAX.toFixed(3)} * (0.35 + 0.65 * min(L, 1.2) / 1.2) * sqrt(queda));
    }
    return d;
  }`;

/* Malla del hueco. rehacer(L) la vuelve a levantar con ese tamaño. */
const TOPE_V = 6400, TOPE_I = 30000;
export function crearRaja() {
  const crea = () => {
    const g = new THREE.BufferGeometry(), pon = (n, k) => g.setAttribute(n, new THREE.BufferAttribute(new Float32Array(TOPE_V * k), k).setUsage(THREE.DynamicDrawUsage));
    pon('position', 3); pon('normal', 3); pon('color', 3); pon('skinIndex', 4); pon('skinWeight', 4);
    for (let i = 0; i < TOPE_V; i++) g.attributes.skinWeight.array[i * 4] = 1;
    g.setIndex(new THREE.BufferAttribute(new Uint16Array(TOPE_I), 1).setUsage(THREE.DynamicDrawUsage));
    g.setDrawRange(0, 3);
    return g;
  };
  const carton = crea(), fondo = crea();
  let trazo = null, marco = null, azares = [];
  const cuenta = { c: [0, 0], f: [0, 0] };

  function vertice(g, n, u, v, sube, luz) { // sube: hacia fuera (+) o hacia dentro (−)
    if (n[0] >= TOPE_V) return TOPE_V - 1;
    const { golpe, U, V, mira, sup, hueso } = marco, i = n[0]++, h = (sup(u, v) ?? marco.ultimo) - sube, a = g.attributes;
    marco.ultimo = h + sube;
    a.position.array.set([golpe.x + U.x * u + V.x * v + mira.x * h, golpe.y + U.y * u + V.y * v + mira.y * h, golpe.z + U.z * u + V.z * v + mira.z * h], i * 3);
    a.color.array.set(g === fondo ? [luz, luz, luz] : [0.50 * luz, 0.30 * luz, 0.15 * luz], i * 3);
    a.skinIndex.array[i * 4] = hueso(u, v);
    return i;
  }
  const cara = (g, n, a, b, c, d) => { if (n[1] + 6 > TOPE_I) return; g.index.array.set([a, b, c, a, c, d], n[1]); n[1] += 6; };

  // Sección de un borde: labio por fuera, cresta rasgada, canto y pared. «n» es la normal del borde hacia fuera del hueco
  function borde(u, v, nu, nv, k, hondo, r) {
    const p = (fuera, sube, luz) => vertice(carton, cuenta.c, u + nu * fuera, v + nv * fuera, sube, luz);
    const saca = r > 0.86 ? 0.012 : 0; // de vez en cuando, una astilla
    return [p((0.006 + saca) * k, (saca ? 0.01 : -0.06) * k, 0.4 + 0.25 * r), p((0.001 + 0.002 * r) * k, (0.002 + 0.006 * r) * k, 1.1 + 0.4 * r), p(-0.004 * k, -0.006 * k, 0.45), p(-0.006 * k, -hondo * 0.35, 0.16), p(-0.008 * k, -hondo, 0.05)];
  }
  const cose = (a, b) => { for (let i = 1; i < a.length; i++) cara(carton, cuenta.c, a[i - 1], a[i], b[i], b[i - 1]); };

  function rama(p, L, rc, ia) {
    let previo = null, k = 0;
    for (let i = 1; i < p.length; i++) {
      const a = p[i - 1], b = p[i], largo = Math.hypot(b.u - a.u, b.v - a.v), n = Math.max(2, Math.round(largo / 0.024));
      const sig = p[i + 1], ant = p[i - 2], dir = (x, y) => { const l = Math.hypot(y.u - x.u, y.v - x.v) || 1; return [(y.u - x.u) / l, (y.v - x.v) / l]; };
      const d = dir(a, b), d0 = ant ? dir(ant, a) : d, d1 = sig ? dir(b, sig) : d;
      for (let j = i === 1 ? 0 : 1; j <= n; j++) {
        const t = j / n, u = a.u + (b.u - a.u) * t, v = a.v + (b.v - a.v) * t, G = a.G + (b.G - a.G) * t;
        if (Math.hypot(u, v) < rc * 0.8) continue;
        const queda = 1 - G / L, w = (a.w + (b.w - a.w) * t) * grosor(L) * Math.sqrt(Math.max(0, queda));
        // En las esquinas la normal se reparte entre los dos tramos
        let nx = d[0], ny = d[1];
        if (t < 0.5) { nx += d0[0] * (1 - 2 * t); ny += d0[1] * (1 - 2 * t); } else { nx += d1[0] * (2 * t - 1); ny += d1[1] * (2 * t - 1); }
        const l = Math.hypot(nx, ny) || 1; nx /= l; ny /= l;
        const e = Math.min(1, w / 0.014), hondo = Math.min(0.075, 0.018 + w * 0.8) * e, r1 = azares[(ia + k * 2) % 997], r2 = azares[(ia + k * 2 + 1) % 997]; k++;
        const izq = borde(u - ny * w, v + nx * w, -ny, nx, e, hondo, r1), der = borde(u + ny * w, v - nx * w, ny, -nx, e, hondo, r2);
        // El relleno abulta en medio, a saltos, y se pierde en sombra junto a las paredes
        const f = [1.05, 0.45 - 0.5 * r1, -0.45 - 0.5 * r2, -1.05].map((q, c) => vertice(fondo, cuenta.f, u - ny * w * q, v + nx * w * q, c % 3 ? -hondo * (0.35 + 0.6 * (c === 1 ? r2 : r1)) : -hondo, c % 3 ? 0.55 + 0.6 * (c === 1 ? r1 : r2) : 0.1));
        if (previo) { cose(previo.izq, izq); cose(der, previo.der); for (let q = 0; q < 3; q++) cara(fondo, cuenta.f, previo.f[q], previo.f[q + 1], f[q + 1], f[q]); }
        if (queda <= 0) return;
        previo = { izq, der, f };
      }
    }
  }

  function boca(L, rc) { // el centro roto: anillo, pétalos de cartón que se abren y fondo hondo
    const N = 44, hondo = 0.13 * Math.min(1, rc / 0.1), eje = vertice(fondo, cuenta.f, 0, 0, -hondo * 0.7, 1.1);
    let previo = null, primero = null;
    const enRama = a => trazo.ramas.some(p => p[0].s === 0 && p[0].u === 0 && p.some(q => { const m = Math.hypot(q.u, q.v); return m > rc * 0.7 && m < rc * 1.9 && Math.abs(Math.atan2(Math.sin(Math.atan2(q.v, q.u) - a), Math.cos(Math.atan2(q.v, q.u) - a))) < 0.32; }));
    for (let i = 0; i <= N; i++) {
      const a = i % N / N * Math.PI * 2, r = rc * trazo.centro(a), c = Math.cos(a), s = Math.sin(a);
      const b = i === N ? primero : { b: borde(c * r, s * r, c, s, 1, hondo, azares[i]), f: vertice(fondo, cuenta.f, c * r * 1.02, s * r * 1.02, -hondo * 0.9, 0.12), a };
      if (previo) { cose(b.b, previo.b); cara(fondo, cuenta.f, eje, previo.f, b.f, b.f); }
      primero ??= b; previo = b;
    }
    for (let i = 0; i < 9; i++) {
      const a = (i + 0.6 * azares[60 + i]) / 9 * Math.PI * 2;
      if (enRama(a)) continue;
      const ancho = 0.15 + 0.12 * azares[70 + i], largo = rc * (0.25 + 0.4 * azares[80 + i]), alto = 0.03 + 0.04 * azares[90 + i];
      let ant = null;
      for (let j = 0; j <= 4; j++) { // se levanta y se riza hacia atrás
        const t = j / 4, sube = 0.01 + alto * Math.sin(t * 2.3), an = ancho * (1 - t * 0.93), luz = 0.72 + 0.35 * t + 0.25 * azares[100 + i];
        const fila = [-1, 0, 1].map(q => { const x = a + q * an + 0.12 * t * (azares[110 + i] - 0.5), r = rc * trazo.centro(x) + 0.004 + largo * t; return vertice(carton, cuenta.c, Math.cos(x) * r, Math.sin(x) * r, sube * (q ? 1 : 1.12), luz * (q ? 1 : 0.88)); });
        if (ant) for (let q = 0; q < 2; q++) cara(carton, cuenta.c, ant[q], fila[q], fila[q + 1], ant[q + 1]);
        ant = fila;
      }
    }
  }

  return {
    carton, fondo,
    preparar(k, nuevoTrazo, nuevoMarco) {
      trazo = nuevoTrazo; marco = { ultimo: 0, ...nuevoMarco };
      const az = semilla(37 + k * 13); azares = Array.from({ length: 997 }, az);
    },
    rehacer(L) {
      if (!trazo) return;
      cuenta.c.fill(0); cuenta.f.fill(0);
      const rc = radio(L);
      if (L > 0.02) { boca(L, rc); trazo.ramas.forEach((p, i) => { if (p[0].G < L) rama(p, L, rc, 131 * i); }); }
      for (const [g, n] of [[carton, cuenta.c], [fondo, cuenta.f]]) {
        g.setDrawRange(0, n[1]);
        // Normales suaves, solo de lo que se usa
        const P = g.attributes.position.array, M = g.attributes.normal.array, I = g.index.array;
        M.fill(0, 0, n[0] * 3);
        for (let i = 0; i < n[1]; i += 3) {
          const a = I[i] * 3, b = I[i + 1] * 3, c = I[i + 2] * 3;
          const x1 = P[b] - P[a], y1 = P[b + 1] - P[a + 1], z1 = P[b + 2] - P[a + 2], x2 = P[c] - P[a], y2 = P[c + 1] - P[a + 1], z2 = P[c + 2] - P[a + 2];
          const x = y1 * z2 - z1 * y2, y = z1 * x2 - x1 * z2, z = x1 * y2 - y1 * x2;
          for (const o of [a, b, c]) { M[o] += x; M[o + 1] += y; M[o + 2] += z; }
        }
        for (let i = 0; i < n[0] * 3; i += 3) { const l = Math.hypot(M[i], M[i + 1], M[i + 2]) || 1; M[i] /= l; M[i + 1] /= l; M[i + 2] /= l; }
        for (const x of ['position', 'normal', 'color', 'skinIndex']) g.attributes[x].needsUpdate = true;
        g.index.needsUpdate = true;
      }
    },
  };
}

/* Relieve de la piñata visto desde el golpe: hondura y hueso en cada casilla.
   Con él, la grieta se apoya en la superficie en vez de cortarla a ciegas. */
export function relieve(dianas, golpe, U, V, mira) {
  const N = 72, paso = 2 * ALCANCE / N, H = new Float32Array(N * N).fill(9), B = new Uint8Array(N * N);
  const q = new Float32Array(9), mete = (i, j, h, b) => { if (i < 0 || j < 0 || i >= N || j >= N) return; const c = j * N + i; if (h < H[c]) { H[c] = h; B[c] = b; } };
  for (const [hueso, { tri, esfera }] of dianas) {
    if (esfera.center.distanceTo(golpe) > ALCANCE * 1.5 + esfera.radius) continue;
    for (let i = 0; i < tri.length; i += 9) {
      for (let k = 0; k < 3; k++) {
        const x = tri[i + k * 3] - golpe.x, y = tri[i + k * 3 + 1] - golpe.y, z = tri[i + k * 3 + 2] - golpe.z;
        q[k * 3] = (x * U.x + y * U.y + z * U.z + ALCANCE) / paso; q[k * 3 + 1] = (x * V.x + y * V.y + z * V.z + ALCANCE) / paso; q[k * 3 + 2] = x * mira.x + y * mira.y + z * mira.z;
      }
      if (Math.abs(q[2]) > 0.5) continue;
      for (let k = 0; k < 9; k += 3) mete(Math.floor(q[k]), Math.floor(q[k + 1]), q[k + 2], hueso);
      const u0 = Math.min(q[0], q[3], q[6]), u1 = Math.max(q[0], q[3], q[6]), v0 = Math.min(q[1], q[4], q[7]), v1 = Math.max(q[1], q[4], q[7]);
      if (u1 - u0 < 1 && v1 - v0 < 1) continue; // más pequeño que una casilla
      const det = (q[4] - q[7]) * (q[0] - q[6]) + (q[6] - q[3]) * (q[1] - q[7]);
      if (Math.abs(det) < 1e-6) continue;
      for (let j = Math.max(0, Math.floor(v0)); j <= Math.min(N - 1, v1); j++) for (let c = Math.max(0, Math.floor(u0)); c <= Math.min(N - 1, u1); c++) {
        const a = ((q[4] - q[7]) * (c + 0.5 - q[6]) + (q[6] - q[3]) * (j + 0.5 - q[7])) / det, b = ((q[7] - q[1]) * (c + 0.5 - q[6]) + (q[0] - q[6]) * (j + 0.5 - q[7])) / det;
        if (a >= 0 && b >= 0 && a + b <= 1) mete(c, j, a * q[2] + b * q[5] + (1 - a - b) * q[8], hueso);
      }
    }
  }
  // Tapa huecos sueltos y alisa los flecos
  for (let vuelta = 0; vuelta < 8; vuelta++) {
    const A = H.slice(), C = B.slice();
    for (let j = 1; j < N - 1; j++) for (let i = 1; i < N - 1; i++) {
      const c = j * N + i; let s = 0, n = 0, b = B[c];
      for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) { const e = c + y * N + x; if (A[e] < 9 && (A[c] > 8 || Math.abs(A[e] - A[c]) < 0.18)) { s += A[e]; n++; b = A[c] > 8 ? C[e] : b; } }
      if (A[c] > 8 ? n >= 5 : vuelta > 2) { H[c] = s / n; B[c] = b; }
    }
  }
  const casilla = x => Math.max(0, Math.min(N - 1, Math.floor((x + ALCANCE) / paso)));
  return {
    sup(u, v) {
      const x = Math.max(0, Math.min(N - 1.001, (u + ALCANCE) / paso - 0.5)), y = Math.max(0, Math.min(N - 1.001, (v + ALCANCE) / paso - 0.5)), i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j, c = j * N + i;
      const h = [H[c], H[c + 1], H[c + N], H[c + N + 1]];
      if (Math.max(...h) > 8) return null;
      return (h[0] * (1 - a) + h[1] * a) * (1 - b) + (h[2] * (1 - a) + h[3] * a) * b;
    },
    hueso: (u, v) => B[casilla(v) * N + casilla(u)],
  };
}
