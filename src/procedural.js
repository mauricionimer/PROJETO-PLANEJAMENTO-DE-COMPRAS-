// Peças modeladas no código, para o que não existe pronto e gratuito com boa qualidade:
// guindaste de porto (pórtico), armazém da HPE, torre de controle, pista, estradas,
// cais, contêineres que mudam de cor conforme o status, letreiros e nuvens.

import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

const mat = (cor, extra = {}) => new THREE.MeshStandardMaterial({ color: cor, roughness: 0.75, metalness: 0.05, ...extra });

function caixa(l, a, p, material, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(l, a, p), material);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

function canvasTextura(largura, altura, desenhar, { repetir = false, srgb = true } = {}) {
  const c = document.createElement('canvas');
  c.width = largura; c.height = altura;
  desenhar(c.getContext('2d'), largura, altura);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  if (repetir) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

// ---------- Contêineres ----------

let texturaConteiner;
export function texturaDeConteiner() {
  if (texturaConteiner) return texturaConteiner;
  texturaConteiner = canvasTextura(256, 128, (g, w, h) => {
    g.fillStyle = '#ffffff'; g.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x += 8) {
      g.fillStyle = '#d4d4d4'; g.fillRect(x, 0, 3, h);
      g.fillStyle = '#ededed'; g.fillRect(x + 3, 0, 1, h);
    }
    g.strokeStyle = '#9a9a9a'; g.lineWidth = 8; g.strokeRect(0, 0, w, h);
  });
  return texturaConteiner;
}

export const CONTEINER = { l: 6.1, a: 2.6, p: 2.45 };

export function geometriaConteiner() {
  return new THREE.BoxGeometry(CONTEINER.l, CONTEINER.a, CONTEINER.p);
}

/** Pátio de contêineres decorativos (InstancedMesh: centenas de caixas com custo baixo). */
export function patioDeConteineres(area, { linhas, colunas, alturaMax = 3, semente = 1, girar = 0 }) {
  const cores = ['#b03a2e', '#1f618d', '#1e8449', '#b9770e', '#7b7d7d', '#6c3483', '#a04000', '#117a65', '#d0d3d4', '#2e4053'];
  let s = semente;
  const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const posicoes = [];
  for (let i = 0; i < linhas; i++) {
    for (let j = 0; j < colunas; j++) {
      const altura = 1 + Math.floor(r() * alturaMax);
      if (r() < 0.12) continue;
      for (let k = 0; k < altura; k++) posicoes.push([i, j, k]);
    }
  }
  const malha = new THREE.InstancedMesh(geometriaConteiner(), mat('#ffffff', { map: texturaDeConteiner() }), posicoes.length);
  const m4 = new THREE.Matrix4();
  const cor = new THREE.Color();
  posicoes.forEach(([i, j, k], n) => {
    m4.makeTranslation(
      area.x + j * (CONTEINER.l + 0.6),
      area.y + CONTEINER.a / 2 + k * CONTEINER.a,
      area.z + i * (CONTEINER.p + 0.5),
    );
    malha.setMatrixAt(n, m4);
    malha.setColorAt(n, cor.set(cores[Math.floor(r() * cores.length)]));
  });
  malha.castShadow = true;
  malha.receiveShadow = true;
  const grupo = new THREE.Group();
  grupo.add(malha);
  grupo.rotation.y = girar;
  return grupo;
}

// ---------- Porto ----------

/** Guindaste de pórtico (ship-to-shore). +X aponta para o mar (onde fica a lança). */
export function guindastePortico(cor = '#c0392b') {
  const g = new THREE.Group();
  const estrutura = mat(cor, { metalness: 0.3, roughness: 0.55 });
  const branco = mat('#eceff1', { metalness: 0.3, roughness: 0.5 });
  const escuro = mat('#37474f');
  const vao = 12, largura = 14, altura = 24;
  for (const x of [-vao / 2, vao / 2]) {
    for (const z of [-largura / 2, largura / 2]) g.add(caixa(1.2, altura, 1.2, estrutura, x, altura / 2, z));
    g.add(caixa(1, 1, largura, branco, x, altura * 0.45, 0));
    g.add(caixa(1.1, 1.2, largura + 1.2, estrutura, x, altura, 0));
  }
  for (const z of [-largura / 2, largura / 2]) {
    g.add(caixa(vao, 1, 1, branco, 0, altura * 0.45, z));
    g.add(caixa(vao + 1.2, 1.2, 1.1, estrutura, 0, altura, z));
    // trilhos e truques nas pernas
    for (const x of [-vao / 2, vao / 2]) g.add(caixa(2.4, 1, 2, escuro, x, 0.5, z));
  }
  // lança sobre o mar e contralança
  const lanca = caixa(44, 1.6, 3.2, estrutura, 9, altura + 3.2, 0);
  g.add(lanca);
  g.add(caixa(3, 6, 3, estrutura, -3, altura + 5, 0));
  // tirantes
  const tirante = (x1, y1, x2, y2) => {
    const comp = Math.hypot(x2 - x1, y2 - y1);
    const t = caixa(comp, 0.35, 0.35, branco, (x1 + x2) / 2, (y1 + y2) / 2, 0);
    t.rotation.z = Math.atan2(y2 - y1, x2 - x1);
    g.add(t);
  };
  tirante(-3, altura + 8, 28, altura + 3.6);
  tirante(-3, altura + 8, -12, altura + 3.6);
  // casa de máquinas e cabine
  g.add(caixa(7, 3.2, 5, branco, -8, altura + 5.2, 0));
  const carrinho = caixa(3, 1.6, 4, escuro, 14, altura + 1.8, 0);
  carrinho.name = 'carrinho';
  g.add(carrinho);
  const cabo = caixa(0.15, 10, 0.15, escuro, 14, altura - 4, 0);
  cabo.name = 'cabo';
  g.add(cabo);
  const spreader = caixa(6, 0.6, 2.4, mat('#f1c40f'), 14, altura - 9.2, 0);
  spreader.name = 'spreader';
  g.add(spreader);
  return g;
}

/** Cais de concreto. Comprimento no eixo Z, largura no eixo X. */
export function cais(largura, comprimento, alturaTopo = 3) {
  const g = new THREE.Group();
  const concreto = mat('#b8b2a7', { roughness: 0.95 });
  const corpo = caixa(largura, alturaTopo + 4, comprimento, concreto, 0, (alturaTopo - 4) / 2, 0);
  g.add(corpo);
  const faixa = caixa(0.6, 0.12, comprimento, mat('#f4d03f'), largura / 2 - 0.8, alturaTopo + 0.06, 0);
  faixa.castShadow = false;
  g.add(faixa);
  for (let z = -comprimento / 2 + 4; z < comprimento / 2; z += 9) {
    g.add(caixa(0.8, 0.8, 0.8, mat('#2c3e50'), largura / 2 - 0.6, alturaTopo + 0.4, z));
  }
  // trilhos dos guindastes
  for (const x of [largura / 2 - 3, largura / 2 - 15]) {
    const trilho = caixa(0.4, 0.1, comprimento, mat('#5d6d7e', { metalness: 0.6 }), x, alturaTopo + 0.05, 0);
    trilho.castShadow = false;
    g.add(trilho);
  }
  return g;
}

export function piso(largura, comprimento, cor, y = 3.02) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(largura, 0.1, comprimento), mat(cor, { roughness: 0.95 }));
  m.position.y = y;
  m.receiveShadow = true;
  return m;
}

/** Edifício simples (escritório, alfândega, terminal), com janelas em faixas. */
export function predioSimples(l, a, p, { cor = '#dfe6e9', vidro = '#5dade2', faixas = 2 } = {}) {
  const g = new THREE.Group();
  g.add(caixa(l, a, p, mat(cor), 0, a / 2, 0));
  const v = mat(vidro, { metalness: 0.5, roughness: 0.2, emissive: '#0b2a40', emissiveIntensity: 0.3 });
  for (let i = 0; i < faixas; i++) {
    const y = (a / (faixas + 1)) * (i + 1);
    const f1 = caixa(l + 0.1, 1.1, p * 0.8, v, 0, y, 0);
    f1.castShadow = false;
    g.add(f1);
    const f2 = caixa(l * 0.85, 1.1, p + 0.1, v, 0, y, 0);
    f2.castShadow = false;
    g.add(f2);
  }
  g.add(caixa(l + 0.4, 0.5, p + 0.4, mat('#95a5a6'), 0, a + 0.25, 0));
  return g;
}

// ---------- Armazém da HPE ----------

/** Centro de distribuição. As docas ficam na face +X. */
export function armazem({ largura = 100, profundidade = 56, altura = 16, docas = 9 } = {}) {
  const g = new THREE.Group();
  const parede = mat('#e9edf0');
  const azul = mat('#1f3a5f');
  g.add(caixa(profundidade, altura, largura, parede, 0, altura / 2, 0));
  g.add(caixa(profundidade + 0.2, 2.2, largura + 0.2, azul, 0, 1.1, 0));
  g.add(caixa(profundidade + 0.3, 0.9, largura + 0.3, azul, 0, altura - 1.2, 0));
  // telhado em duas águas
  const telhado = mat('#9aa7b1', { metalness: 0.4, roughness: 0.5 });
  const meia = profundidade / 2 + 1;
  const inclinacao = 0.12;
  for (const lado of [-1, 1]) {
    const t = caixa(meia / Math.cos(inclinacao), 0.6, largura + 2, telhado, (lado * meia) / 2, altura + Math.tan(inclinacao) * meia / 2 + 0.3, 0);
    t.rotation.z = -lado * inclinacao;
    g.add(t);
  }
  // claraboias
  for (let z = -largura / 2 + 10; z < largura / 2 - 5; z += 12) {
    for (const lado of [-1, 1]) {
      const c = caixa(4, 0.25, 6, mat('#d6eaf8', { emissive: '#aed6f1', emissiveIntensity: 0.2 }), lado * 9, altura + 1.75, z);
      c.rotation.z = -lado * inclinacao;
      c.castShadow = false;
      g.add(c);
    }
  }
  // docas na face +X
  const porta = mat('#566573', { metalness: 0.4 });
  const amarelo = mat('#f4d03f');
  const espaco = 5.4;
  const posicoesDocas = [];
  for (let i = 0; i < docas; i++) {
    const z = (i - (docas - 1) / 2) * espaco;
    g.add(caixa(0.4, 4.2, 3.6, porta, profundidade / 2 + 0.1, 2.3 + 1.2, z));
    g.add(caixa(0.6, 0.5, 4.2, amarelo, profundidade / 2 + 0.3, 1.3, z));
    const cobertura = caixa(3, 0.3, 4.6, mat('#7f8c8d'), profundidade / 2 + 1.5, 6.4, z);
    g.add(cobertura);
    posicoesDocas.push(z);
  }
  // escritório anexo
  const esc = predioSimples(16, 9, 20, { cor: '#f4f6f7' });
  esc.position.set(-profundidade / 2 - 8, 0, largura / 2 - 14);
  g.add(esc);
  g.userData.docas = posicoesDocas;
  g.userData.faceDocas = profundidade / 2;
  return g;
}

/** Letreiro com texto (canvas), para paredes e placas. */
export function letreiro(texto, { largura = 40, altura = 5, fundo = '#1f3a5f', cor = '#ffffff', fonte = 'bold 64px "Segoe UI", system-ui, sans-serif' } = {}) {
  const proporcao = largura / altura;
  const tex = canvasTextura(1024, Math.round(1024 / proporcao), (g, w, h) => {
    g.fillStyle = fundo; g.fillRect(0, 0, w, h);
    g.fillStyle = cor; g.font = fonte; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(texto, w / 2, h / 2 + 4);
  });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(largura, altura), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.6 }));
  return m;
}

// ---------- Aeroporto ----------

export function pista(comprimento, largura) {
  const tex = canvasTextura(2048, 128, (g, w, h) => {
    g.fillStyle = '#3b3f45'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 4000; i++) { g.fillStyle = `rgba(255,255,255,${Math.random() * 0.04})`; g.fillRect(Math.random() * w, Math.random() * h, 2, 2); }
    g.fillStyle = '#f5f5f5';
    for (let x = 140; x < w - 140; x += 60) g.fillRect(x, h / 2 - 3, 32, 6);
    for (const x0 of [20, w - 110]) for (let y = 14; y < h - 14; y += 14) g.fillRect(x0, y, 90, 7);
    g.fillRect(0, 4, w, 3); g.fillRect(0, h - 7, w, 3);
  });
  const m = new THREE.Mesh(new THREE.BoxGeometry(comprimento, 0.2, largura), [
    mat('#3b3f45'), mat('#3b3f45'), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9 }), mat('#3b3f45'), mat('#3b3f45'), mat('#3b3f45'),
  ]);
  m.receiveShadow = true;
  return m;
}

export function torreDeControle() {
  const g = new THREE.Group();
  const concreto = mat('#ecf0f1');
  const fuste = new THREE.Mesh(new THREE.CylinderGeometry(1.8, 2.6, 24, 16), concreto);
  fuste.position.y = 12; fuste.castShadow = true; g.add(fuste);
  const base = new THREE.Mesh(new THREE.CylinderGeometry(4, 4.4, 1.2, 8), concreto);
  base.position.y = 24.6; base.castShadow = true; g.add(base);
  const cabine = new THREE.Mesh(new THREE.CylinderGeometry(4.6, 3.8, 4, 8), mat('#1b4f72', { metalness: 0.6, roughness: 0.15, emissive: '#0e2f44', emissiveIntensity: 0.6 }));
  cabine.position.y = 27.2; cabine.castShadow = true; g.add(cabine);
  const topo = new THREE.Mesh(new THREE.CylinderGeometry(4.9, 4.9, 0.8, 8), concreto);
  topo.position.y = 29.6; g.add(topo);
  const antena = caixa(0.2, 5, 0.2, mat('#c0392b'), 0, 32.5, 0);
  g.add(antena);
  return g;
}

/** Galpão de carga com telhado em arco. Frente na face +Z. */
export function galpaoCarga(l = 44, a = 12, p = 18) {
  const g = new THREE.Group();
  g.add(caixa(l, a, p, mat('#d5dbdb'), 0, a / 2, 0));
  const arco = new THREE.Mesh(new THREE.CylinderGeometry(p / 2, p / 2, l, 24, 1, false, 0, Math.PI), mat('#5d8aa8', { metalness: 0.4, roughness: 0.4 }));
  arco.rotation.z = Math.PI / 2;
  arco.scale.set(0.35, 1, 1);
  arco.position.y = a;
  arco.castShadow = true;
  g.add(arco);
  for (let i = -2; i <= 2; i++) g.add(caixa(6, 7, 0.3, mat('#7f8c8d'), i * 8, 3.5, p / 2 + 0.1));
  return g;
}

// ---------- Estradas ----------

let texturaEstrada;
function texEstrada() {
  if (texturaEstrada) return texturaEstrada;
  texturaEstrada = canvasTextura(128, 256, (g, w, h) => {
    g.fillStyle = '#3d4248'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 600; i++) { g.fillStyle = `rgba(255,255,255,${Math.random() * 0.05})`; g.fillRect(Math.random() * w, Math.random() * h, 2, 2); }
    g.fillStyle = '#e8e8e8'; g.fillRect(6, 0, 4, h); g.fillRect(w - 10, 0, 4, h);
    g.fillStyle = '#f4d03f'; g.fillRect(w / 2 - 3, 0, 6, h * 0.55);
  }, { repetir: true });
  return texturaEstrada;
}

/** Faixa de estrada ao longo de pontos (Vector3), com acostamento claro. */
export function estrada(pontos, largura = 7, y = 3.06) {
  const g = new THREE.Group();
  const fazer = (lar, alt, material) => {
    const pos = [], uv = [], idx = [];
    let dist = 0;
    for (let i = 0; i < pontos.length; i++) {
      const p = pontos[i];
      const a = pontos[Math.max(0, i - 1)], b = pontos[Math.min(pontos.length - 1, i + 1)];
      const d = new THREE.Vector3().subVectors(b, a).setY(0).normalize();
      const n = new THREE.Vector3(-d.z, 0, d.x);
      if (i > 0) dist += p.distanceTo(pontos[i - 1]);
      pos.push(p.x + n.x * lar / 2, alt, p.z + n.z * lar / 2, p.x - n.x * lar / 2, alt, p.z - n.z * lar / 2);
      uv.push(0, dist / 14, 1, dist / 14);
      if (i > 0) { const k = i * 2; idx.push(k - 2, k, k - 1, k - 1, k, k + 1); } // face para cima
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, material);
    m.receiveShadow = true;
    return m;
  };
  g.add(fazer(largura + 3, y - 0.02, new THREE.MeshStandardMaterial({ color: '#cfc6b0', roughness: 1, polygonOffset: true, polygonOffsetFactor: -1 })));
  g.add(fazer(largura, y, new THREE.MeshStandardMaterial({ map: texEstrada(), roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -2 })));
  return g;
}

// ---------- Céu e efeitos ----------

let materialNuvem = null, materialNuvemFundo = null;
/**
 * Nuvem fofa: várias bolhas irregulares (grandes no meio, pequenas em volta), base reta,
 * sombreado suave e degradê de branco (topo) para cinza-azulado (base) gravado nos vértices.
 * Tudo vira uma malha só e um material único para todas as nuvens: continua uma chamada de desenho por nuvem.
 */
export function nuvem(semente = 1) {
  let s = semente;
  const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  // translúcida: um passo só de profundidade (casca de fora) e depois a cor com transparência,
  // para não aparecerem as bolhas de dentro umas através das outras
  materialNuvem ??= new THREE.MeshLambertMaterial({
    vertexColors: true, emissive: '#e8f0f8', emissiveIntensity: 0.3, transparent: true, opacity: 0.66, depthWrite: false,
  });
  materialNuvemFundo ??= new THREE.MeshBasicMaterial({ colorWrite: false, transparent: true });
  const base = new THREE.Color('#a9bccf');
  const topo = new THREE.Color('#ffffff');
  const cor = new THREE.Color();
  const comprimento = 26 + r() * 20;
  const bolhas = [];
  for (let i = 0; i < 3; i++) {
    bolhas.push({ raio: 8 + r() * 5, x: (i - 1) * comprimento * 0.3 + (r() - 0.5) * 4, y: 2 + r() * 3, z: (r() - 0.5) * 6, detalhe: 3 });
  }
  const pequenas = 6 + Math.floor(r() * 5);
  for (let i = 0; i < pequenas; i++) {
    bolhas.push({ raio: 3.5 + r() * 4, x: (r() - 0.5) * comprimento * 1.1, y: r() * 4, z: (r() - 0.5) * 16, detalhe: 2 });
  }
  // bolhas no alto: o topo "couve-flor" das nuvens de verdade
  for (let i = 0; i < 3 + Math.floor(r() * 3); i++) {
    bolhas.push({ raio: 4 + r() * 3, x: (r() - 0.5) * comprimento * 0.6, y: 7 + r() * 3, z: (r() - 0.5) * 7, detalhe: 2 });
  }
  const fase = r() * 10;
  const partes = bolhas.map((b) => {
    const g = new THREE.IcosahedronGeometry(b.raio, b.detalhe);
    const pos = g.attributes.position;
    const cores = new Float32Array(pos.count * 3);
    const v = new THREE.Vector3();
    for (let k = 0; k < pos.count; k++) {
      v.fromBufferAttribute(pos, k);
      // superfície irregular (calombos), igual nos vértices repetidos porque depende só da posição
      const calombo = 1 + 0.13 * Math.sin(v.x * 0.9 + fase) * Math.sin(v.y * 1.1 + fase * 0.7) * Math.sin(v.z * 0.8 + fase * 1.3)
        + 0.05 * Math.sin(v.x * 2.3 - v.z * 1.9 + fase);
      v.multiplyScalar(calombo);
      v.y *= 0.78;
      v.add(new THREE.Vector3(b.x, b.y, b.z));
      if (v.y < 0) v.y *= 0.28; // base reta, como cúmulo de verdade
      pos.setXYZ(k, v.x, v.y, v.z);
      cor.copy(base).lerp(topo, THREE.MathUtils.smoothstep(v.y, -2, 9));
      cores.set([cor.r, cor.g, cor.b], k * 3);
    }
    g.setAttribute('color', new THREE.BufferAttribute(cores, 3));
    g.deleteAttribute('uv');
    g.deleteAttribute('normal');
    // junta os vértices repetidos e recalcula as normais: sombreado suave, sem facetas
    const lisa = mergeVertices(g);
    lisa.computeVertexNormals();
    g.dispose();
    return lisa;
  });
  const geo = mergeGeometries(partes);
  partes.forEach((g) => g.dispose());
  const fundo = new THREE.Mesh(geo, materialNuvemFundo);
  fundo.renderOrder = 8;
  const malha = new THREE.Mesh(geo, materialNuvem);
  malha.renderOrder = 9;
  malha.castShadow = false;
  malha.receiveShadow = false;
  const grupo = new THREE.Group();
  grupo.add(fundo, malha);
  return grupo;
}

let texturaHalo;
/** Disco luminoso no chão/água sob cada veículo, na cor do status. */
export function halo(raio) {
  if (!texturaHalo) {
    texturaHalo = canvasTextura(128, 128, (g, w) => {
      const grad = g.createRadialGradient(w / 2, w / 2, w * 0.18, w / 2, w / 2, w / 2);
      grad.addColorStop(0, 'rgba(255,255,255,0)');
      grad.addColorStop(0.55, 'rgba(255,255,255,0.55)');
      grad.addColorStop(0.7, 'rgba(255,255,255,0.9)');
      grad.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = grad; g.fillRect(0, 0, w, w);
    });
  }
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(raio * 2, raio * 2),
    new THREE.MeshBasicMaterial({ map: texturaHalo, transparent: true, depthWrite: false, toneMapped: false, opacity: 0.85 }),
  );
  m.rotation.x = -Math.PI / 2;
  m.renderOrder = 2;
  return m;
}
