// Carrega os modelos 3D (assets/modelos) e deixa cada um pronto para clonar:
// centralizado, com a base em y = 0, no tamanho do mundo e com sombras ligadas.

import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mesclar } from './otimizar.js';

// tamanho: maior medida na horizontal (ou a altura, quando medida = 'altura').
// Navio, avião e carreta têm a frente no eixo +Z.
const CONFIG = {
  'navio-container': { tamanho: 38 },
  aviao: { tamanho: 30 },
  carreta: { tamanho: 10 },
  empilhadeira: { tamanho: 2.6 },
  'conteiner-vermelho': { tamanho: 6 },
  'conteiner-verde': { tamanho: 6 },
  'conteiner-azul': { tamanho: 6 },
  palete: { tamanho: 1.6 },
  caixas: { tamanho: 1.5 },
  fabrica: { tamanho: 46 },
  farol: { tamanho: 20, medida: 'altura' },
  rebocador: { tamanho: 11 },
  'palmeira-1': { tamanho: 10, medida: 'altura' },
  'palmeira-2': { tamanho: 9, medida: 'altura' },
  'arvore-2': { tamanho: 9, medida: 'altura' },
  rochas: { tamanho: 9 },
  'rocha-grande': { tamanho: 12 },
  poste: { tamanho: 7, medida: 'altura' },
  'predio-1': { tamanho: 26 },
  'predio-2': { tamanho: 28 },
  'predio-3': { tamanho: 34, medida: 'altura' },
  'predio-4': { tamanho: 16 },
  radar: { tamanho: 7, medida: 'altura' },
};

export async function carregarModelos(aoProgredir) {
  const loader = new GLTFLoader();
  const nomes = Object.keys(CONFIG);
  const prontos = {};
  let feitos = 0;
  const carregar = async (nome, tentativa = 1) => {
    try {
      return await loader.loadAsync(`assets/modelos/${nome}.glb`);
    } catch (e) {
      if (tentativa < 3) return carregar(nome, tentativa + 1);
      throw new Error(`Não consegui carregar o modelo "${nome}.glb" (${e.message || e}).`);
    }
  };
  // de 4 em 4, para não afogar servidores simples (python -m http.server)
  const fila = [...nomes];
  const trabalhador = async () => {
    while (fila.length) {
      const nome = fila.shift();
      const gltf = await carregar(nome);
      prontos[nome] = normalizar(gltf.scene, CONFIG[nome]);
      aoProgredir?.(++feitos / nomes.length, nome);
    }
  };
  await Promise.all([trabalhador(), trabalhador(), trabalhador(), trabalhador()]);
  return {
    /** Cópia do modelo (geometria e materiais compartilhados). */
    clonar(nome) {
      const c = prontos[nome].clone(true);
      c.userData.modelo = nome;
      return c;
    },
    medidas(nome) { return prontos[nome].userData.medidas; },
  };
}

function normalizar(cena, { tamanho, medida }) {
  cena.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = true;
      o.receiveShadow = true;
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      for (const m of mats) {
        if (m.map) m.map.anisotropy = 4;
        m.metalness = Math.min(m.metalness ?? 0, 0.2);
        m.roughness = Math.max(m.roughness ?? 1, 0.55);
      }
    }
  });
  const caixa = new THREE.Box3().setFromObject(cena);
  const t = caixa.getSize(new THREE.Vector3());
  const c = caixa.getCenter(new THREE.Vector3());
  const escala = tamanho / (medida === 'altura' ? t.y : Math.max(t.x, t.z));
  cena.position.set(-c.x, -caixa.min.y, -c.z);
  const raiz = new THREE.Group();
  raiz.add(cena);
  raiz.scale.setScalar(escala);
  raiz.userData.medidas = { x: t.x * escala, y: t.y * escala, z: t.z * escala };
  assarCores(raiz);
  mesclar(raiz); // cada modelo vira poucas malhas (em geral uma só): as cópias ficam bem mais leves
  return raiz;
}

// Materiais de cor lisa viram cor gravada nos vértices de um material único.
// Assim um navio de 9 cores é desenhado de uma vez, e todas as árvores do mapa também.
const MAT_CORES = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72, metalness: 0.05 });
const MAT_CORES_DUPLO = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72, metalness: 0.05, side: THREE.DoubleSide });

function assarCores(raiz) {
  raiz.traverse((o) => {
    if (!o.isMesh || Array.isArray(o.material)) return;
    const m = o.material;
    if (!(m.isMeshStandardMaterial || m.isMeshPhongMaterial || m.isMeshLambertMaterial)) return;
    if (m.map || m.normalMap || m.emissiveMap || m.alphaMap || m.transparent || m.alphaTest > 0) return;
    if (m.emissive && (m.emissive.r + m.emissive.g + m.emissive.b) * (m.emissiveIntensity ?? 1) > 0.05) return;
    const g = o.geometry.clone();
    const n = g.attributes.position.count;
    const existente = m.vertexColors ? g.attributes.color : null;
    const cor = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      cor[i * 3] = m.color.r * (existente ? existente.getX(i) : 1);
      cor[i * 3 + 1] = m.color.g * (existente ? existente.getY(i) : 1);
      cor[i * 3 + 2] = m.color.b * (existente ? existente.getZ(i) : 1);
    }
    g.setAttribute('color', new THREE.BufferAttribute(cor, 3));
    g.deleteAttribute('uv');
    o.geometry = g;
    o.material = m.side === THREE.DoubleSide ? MAT_CORES_DUPLO : MAT_CORES;
  });
}
