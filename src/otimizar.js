// Junta malhas paradas que usam o mesmo material numa malha só.
// Centenas de árvores, prédios e peças de guindaste viram poucas "chamadas de desenho",
// que é o que mais pesa em placas de vídeo integradas (Intel Iris/UHD).

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const ATRIBUTOS = ['position', 'normal', 'uv', 'color'];
const LEITORES = ['getX', 'getY', 'getZ', 'getW'];
const assinaturas = new WeakMap();

function assinatura(m) {
  let s = assinaturas.get(m);
  if (s) return s;
  s = [
    m.type, m.color?.getHexString(), m.emissive?.getHexString(), m.emissiveIntensity, m.roughness, m.metalness,
    m.map?.uuid, m.normalMap?.uuid, m.emissiveMap?.uuid, m.roughnessMap?.uuid, m.metalnessMap?.uuid, m.alphaMap?.uuid,
    m.transparent, m.opacity, m.side, m.flatShading, m.vertexColors, m.alphaTest, m.depthWrite, m.depthTest,
    m.polygonOffset, m.polygonOffsetFactor, m.polygonOffsetUnits, m.fog, m.toneMapped, m.blending, m.wireframe,
  ].join('|');
  assinaturas.set(m, s);
  return s;
}

function paraFloat32(a) {
  const n = a.count, k = a.itemSize;
  if (k > 4) return null;
  const arr = new Float32Array(n * k);
  for (let i = 0; i < n; i++) for (let c = 0; c < k; c++) arr[i * k + c] = a[LEITORES[c]](i);
  return new THREE.Float32BufferAttribute(arr, k);
}

function podeMesclar(o) {
  if (!o.isMesh || o.isInstancedMesh || o.isSkinnedMesh) return false;
  const m = o.material;
  if (!m || Array.isArray(m) || m.visible === false || m.aoMap || m.lightMap) return false;
  if (o.morphTargetInfluences || o.userData.naoMesclar) return false;
  const g = o.geometry;
  return !!g?.attributes.position && g.drawRange.count === Infinity && g.drawRange.start === 0;
}

function prepararGeometria(o, matriz) {
  if (matriz.determinant() <= 0) return null; // espelhado: inverteria as faces
  const src = o.geometry;
  const g = new THREE.BufferGeometry();
  for (const nome of ATRIBUTOS) {
    const a = src.attributes[nome];
    if (!a) continue;
    const f = paraFloat32(a);
    if (!f) return null;
    g.setAttribute(nome, f);
  }
  const n = g.attributes.position.count;
  g.setIndex(src.index ? Array.from(src.index.array) : Array.from({ length: n }, (_, i) => i));
  if (!g.attributes.normal) g.computeVertexNormals();
  g.applyMatrix4(matriz);
  return g;
}

/**
 * Junta as malhas dentro de `raiz` (no sistema de coordenadas da própria raiz).
 * `pular`: objetos (e tudo abaixo deles) que devem ficar como estão, por exemplo peças animadas.
 * `celula`: se informado, só junta o que está no mesmo quadrado de `celula` x `celula`,
 * para que a placa de vídeo continue pulando o que está fora da tela.
 */
export function mesclar(raiz, pular = new Set(), { celula = 0 } = {}) {
  raiz.updateMatrixWorld(true);
  const inversa = raiz.matrixWorld.clone().invert();
  const grupos = new Map();

  const visitar = (o) => {
    if (o !== raiz && pular.has(o)) return;
    if (podeMesclar(o)) {
      const matriz = new THREE.Matrix4().multiplyMatrices(inversa, o.matrixWorld);
      const g = prepararGeometria(o, matriz);
      if (g) {
        const attrs = Object.keys(g.attributes).sort().map((k) => `${k}${g.attributes[k].itemSize}`).join(',');
        let lugar = '';
        if (celula) {
          g.computeBoundingSphere();
          const c = g.boundingSphere.center;
          lugar = `${Math.floor(c.x / celula)},${Math.floor(c.z / celula)}`;
        }
        const chave = `${assinatura(o.material)}#${attrs}#${o.castShadow}${o.receiveShadow}#${o.renderOrder}#${lugar}`;
        if (!grupos.has(chave)) grupos.set(chave, { modelo: o, geos: [], malhas: [] });
        const grupo = grupos.get(chave);
        grupo.geos.push(g);
        grupo.malhas.push(o);
      }
    }
    for (const filho of o.children) visitar(filho);
  };
  visitar(raiz);

  let antes = 0, depois = 0;
  for (const { modelo, geos, malhas } of grupos.values()) {
    if (geos.length < 2) { geos.forEach((g) => g.dispose()); continue; }
    const geo = mergeGeometries(geos, false);
    geos.forEach((g) => g.dispose());
    if (!geo) continue;
    const malha = new THREE.Mesh(geo, modelo.material);
    malha.castShadow = modelo.castShadow;
    malha.receiveShadow = modelo.receiveShadow;
    malha.renderOrder = modelo.renderOrder;
    malha.name = 'mesclado';
    raiz.add(malha);
    for (const o of malhas) retirar(o);
    antes += malhas.length;
    depois++;
  }
  podar(raiz);
  return { antes, depois };
}

// tira a malha da cena sem perder filhos que não foram juntados
function retirar(o) {
  const pai = o.parent;
  if (!pai) return;
  if (o.children.length) {
    const sub = new THREE.Object3D();
    sub.name = o.name;
    sub.position.copy(o.position);
    sub.quaternion.copy(o.quaternion);
    sub.scale.copy(o.scale);
    while (o.children.length) sub.add(o.children[0]);
    pai.add(sub);
  }
  pai.remove(o);
}

// remove grupos vazios que sobraram
function podar(o) {
  for (const filho of [...o.children]) {
    podar(filho);
    const vazio = !filho.children.length && !filho.isMesh && !filho.isLine && !filho.isPoints && !filho.isSprite && !filho.isCSS2DObject && !filho.isLight && !filho.isCamera;
    if (vazio && filho.type !== 'Scene') o.remove(filho);
  }
}
