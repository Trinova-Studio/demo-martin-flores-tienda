/* =====================================================================
   Confeti 3D: papelitos con física sencilla en un solo InstancedMesh
   (una única llamada de dibujo, aunque haya cientos).

   crearConfeti({ padre, max, geometria?, escala?, colores? }) devuelve:
     emitir(posicion, velocidad, opciones)  lanza un papelito
     paso(dt)                               avanza la física
     vivos                                  cuántos quedan en el aire
   Cada papelito: velocidad inicial, gravedad, freno del aire, vaivén al
   caer, giro propio y desvanecimiento al final de su vida.
   ===================================================================== */
import * as THREE from 'three';

// Textura de papel: fibras y dos dobleces, muy suave (se multiplica por el color)
function texturaPapel() {
  const T = 64, c = document.createElement('canvas');
  c.width = c.height = T;
  const x = c.getContext('2d');
  x.fillStyle = '#fff'; x.fillRect(0, 0, T, T);
  for (let i = 0; i < 260; i++) {
    x.fillStyle = `rgba(20, 26, 74, ${Math.random() * 0.07})`;
    x.fillRect(Math.random() * T, Math.random() * T, 1 + Math.random() * 7, 1);
  }
  x.fillStyle = 'rgba(20, 26, 74, .10)'; x.fillRect(0, 21, T, 2);
  x.fillStyle = 'rgba(20, 26, 74, .07)'; x.fillRect(41, 0, 2, T);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function crearConfeti({ padre, max, geometria, escala = 1, colores }) {
  let geo = geometria;
  if (!geo) { // papelito algo curvado: así coge luz distinta al girar
    geo = new THREE.PlaneGeometry(0.078, 0.052, 2, 1);
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) p.setZ(i, Math.abs(p.getX(i)) * 0.35);
    geo.computeVertexNormals();
  } else geo = geo.clone();

  const alfa = new THREE.InstancedBufferAttribute(new Float32Array(max), 1);
  alfa.setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('aAlfa', alfa);

  // Con color propio (caramelos): celofán que brilla. Con «colores»: papel satinado, que destella al girar
  const mat = new THREE.MeshStandardMaterial({
    side: THREE.DoubleSide, forceSinglePass: true, transparent: true, map: geometria ? null : texturaPapel(), vertexColors: !!geometria && !colores,
    roughness: colores ? 0.42 : 0.2, metalness: colores ? 0.3 : 0, envMapIntensity: 1.2,
  });
  mat.onBeforeCompile = s => { // opacidad distinta para cada papelito
    s.vertexShader = 'attribute float aAlfa;\nvarying float vAlfa;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvAlfa = aAlfa;');
    s.fragmentShader = 'varying float vAlfa;\n' + s.fragmentShader.replace('#include <opaque_fragment>', '#include <opaque_fragment>\ngl_FragColor.a *= vAlfa;');
  };

  const malla = new THREE.InstancedMesh(geo, mat, max);
  malla.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  malla.frustumCulled = false;
  malla.setColorAt(0, new THREE.Color(1, 1, 1)); // el color por copia existe desde el principio: no se recompila al primer golpe
  malla.count = 0;
  padre.add(malla);

  const lista = [];
  const tmp = new THREE.Object3D();
  const cols = colores && colores.map(c => new THREE.Color(c));
  const blanco = new THREE.Color(1, 1, 1);
  const az = (a, b) => a + Math.random() * (b - a);

  return {
    malla,
    get vivos() { return lista.length; },
    emitir(pos, vel, { vida = 2, tam = 1, gravedad = 7.5, freno = 1.5 } = {}) {
      if (lista.length >= max) lista.shift(); // lleno: se recicla el más antiguo
      lista.push({
        p: pos.clone(), v: vel.clone(), vida, t: 0, tam: tam * escala, gravedad, freno,
        r: new THREE.Vector3(az(0, 6.3), az(0, 6.3), az(0, 6.3)), w: new THREE.Vector3(az(-11, 11), az(-11, 11), az(-7, 7)),
        fase: az(0, 6.3), color: cols ? cols[Math.floor(Math.random() * cols.length)] : blanco,
      });
    },
    paso(dt) {
      for (let i = lista.length - 1; i >= 0; i--) if ((lista[i].t += dt) > lista[i].vida) lista.splice(i, 1);
      lista.forEach((q, i) => {
        const aire = Math.exp(-q.freno * dt);
        q.v.x *= aire; q.v.z *= aire;
        q.v.y = q.v.y * aire - q.gravedad * dt;
        q.p.addScaledVector(q.v, dt);
        q.p.x += Math.sin(q.t * 7 + q.fase) * 0.35 * dt * Math.min(1, q.t * 2); // vaivén
        q.r.addScaledVector(q.w, dt);
        tmp.position.copy(q.p);
        tmp.rotation.set(q.r.x, q.r.y, q.r.z);
        tmp.scale.setScalar(q.tam);
        tmp.updateMatrix();
        malla.setMatrixAt(i, tmp.matrix);
        malla.setColorAt(i, q.color);
        alfa.array[i] = Math.min(1, (q.vida - q.t) / (q.vida * 0.35));
      });
      malla.count = lista.length;
      malla.instanceMatrix.needsUpdate = true;
      if (malla.instanceColor) malla.instanceColor.needsUpdate = true;
      alfa.needsUpdate = true;
    },
  };
}
