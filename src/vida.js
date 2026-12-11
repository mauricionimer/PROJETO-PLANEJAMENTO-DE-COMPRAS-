// Vida no mapa: carros nas estradas, avião decolando em Viracopos, empilhadeiras no CD,
// radar girando e gaivotas no porto. É só ambientação: nada disso representa pedidos.
// Tudo é barato para a placa de vídeo (carros e gaivotas são desenhados de uma vez cada).

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { aleatorio } from './util.js';

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _s = new THREE.Vector3();
const _p = new THREE.Vector3();
const _t = new THREE.Vector3();
const _e = new THREE.Euler();
const CIMA = new THREE.Vector3(0, 1, 0);

/**
 * estradas: curvas das estradas; pista: { x0, x1, z, y } da pista de Viracopos;
 * radar, empilhadeiras: objetos já colocados no mapa que passam a se mexer.
 * Devolve os objetos animados (não podem ser juntados com o resto) e animar(t, dt).
 */
export function criarVida(mundo, { estradas, pista, modelos, radar, empilhadeiras, porto }) {
  const animadores = [];
  const objetos = [];
  const juntar = (obj, animar) => { objetos.push(obj); animadores.push(animar); };

  juntar(...carros(mundo, estradas));
  juntar(...decolagem(mundo, modelos, pista));
  juntar(...gaivotas(mundo, porto));
  if (radar) juntar(radar, (t, dt) => { radar.rotation.y += dt * 0.9; });
  empilhadeiras.forEach((e, i) => juntar(e.obj, vaiEVem(e.obj, e.de, e.ate, 16 + i * 5, i * 0.37)));

  return {
    objetos,
    animar(t, dt) {
      // no primeiro quadro o relógio pode vir um instante abaixo de zero: começa sempre de 0
      const tempo = Math.max(0, t || 0);
      const passo = Math.max(0, dt || 0);
      for (let i = animadores.length - 1; i >= 0; i--) {
        try {
          animadores[i](tempo, passo);
        } catch (erro) {
          // é só enfeite: se der problema, ele para e o resto do mundo segue funcionando
          console.warn('Ambientação desligada por erro:', erro);
          animadores.splice(i, 1);
        }
      }
    },
  };
}

// ---------- Carros nas estradas (ida e volta, mão direita) ----------
function carros(mundo, estradas) {
  const pintar = (g, c) => {
    const n = g.attributes.position.count;
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3).fill(c), 3));
    return g;
  };
  const geo = mergeGeometries([
    pintar(new THREE.BoxGeometry(1.9, 1.0, 4.2).translate(0, 0.72, 0), 1),
    pintar(new THREE.BoxGeometry(1.62, 0.72, 2.0).translate(0, 1.56, -0.35), 0.22),
  ]);
  const r = aleatorio(808);
  const cores = ['#e74c3c', '#ecf0f1', '#2c3e50', '#3498db', '#f4d03f', '#95a5a6', '#1e8449', '#ecf0f1', '#7f8c8d', '#c0392b'];
  const lista = [];
  for (const [nome, quantos] of [['porto', 12], ['sp', 10], ['aeroporto', 4]]) {
    const curva = estradas[nome];
    const comprimento = curva.getLength();
    for (let i = 0; i < quantos; i++) {
      lista.push({
        curva,
        sentido: i % 2 ? -1 : 1,
        inicio: i / quantos + r() * 0.05,
        passo: (9 + r() * 6) / comprimento, // 9 a 15 unidades por segundo
      });
    }
  }
  const malha = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45, metalness: 0.15 }), lista.length);
  malha.name = 'carros';
  malha.frustumCulled = false;
  malha.receiveShadow = true;
  lista.forEach((c, i) => malha.setColorAt(i, new THREE.Color(cores[i % cores.length])));
  mundo.add(malha);

  return [malha, (t) => {
    lista.forEach((c, i) => {
      const u = (((c.inicio + t * c.passo) % 1) + 1) % 1; // sempre entre 0 e 1
      const p = Math.min(1, Math.max(0, c.sentido > 0 ? u : 1 - u));
      c.curva.getPointAt(p, _p);
      c.curva.getTangentAt(p, _t).multiplyScalar(c.sentido);
      _p.x += -_t.z * 1.6; // mão direita
      _p.z += _t.x * 1.6;
      _q.setFromAxisAngle(CIMA, Math.atan2(_t.x, _t.z));
      // some suavemente nas pontas da estrada em vez de "pular" de um lado para o outro
      const k = Math.min(1, u / 0.02, (1 - u) / 0.02);
      _s.setScalar(Math.max(0.001, k));
      malha.setMatrixAt(i, _m.compose(_p, _q, _s));
    });
    malha.instanceMatrix.needsUpdate = true;
  }];
}

// ---------- Avião decolando em Viracopos, de tempos em tempos ----------
function decolagem(mundo, modelos, { x0, x1, z, y }) {
  const grupo = new THREE.Group();
  grupo.name = 'decolagem';
  grupo.rotation.y = Math.PI / 2; // de oeste para leste, rumo ao mar
  const av = modelos.clonar('aviao');
  grupo.add(av);
  grupo.visible = false;
  mundo.add(grupo);
  const CICLO = 55, PARADO = 3, CORRIDA = 13, SUBIDA = 18;
  const distCorrida = (x1 - x0) * 0.62;
  const vel = (2 * distCorrida) / CORRIDA; // velocidade ao tirar a roda do chão
  return [grupo, (t) => {
    const c = t % CICLO;
    if (c > PARADO + CORRIDA + SUBIDA) { grupo.visible = false; return; }
    grupo.visible = true;
    let x = x0 + 12, alt = y, pitch = 0;
    if (c > PARADO && c <= PARADO + CORRIDA) {
      const s = (c - PARADO) / CORRIDA;
      x += distCorrida * s * s;
    } else if (c > PARADO + CORRIDA) {
      const s = (c - PARADO - CORRIDA) / SUBIDA;
      const dt = s * SUBIDA;
      x += distCorrida + vel * dt + 1.2 * dt * dt;
      alt = y + 155 * Math.pow(s, 1.5);
      pitch = -0.2 * Math.min(1, s * 5);
    }
    grupo.position.set(x, alt, z);
    av.rotation.x = pitch;
  }];
}

// ---------- Empilhadeira indo e voltando entre dois pontos ----------
function vaiEVem(obj, de, ate, periodo, fase) {
  const dir = ate.clone().sub(de);
  const ida = Math.atan2(dir.x, dir.z);
  return (t, dt) => {
    const f = (t / periodo + fase) % 1;
    const indo = f < 0.5;
    const l = indo ? f * 2 : (1 - f) * 2;
    const e = l * l * (3 - 2 * l);
    obj.position.lerpVectors(de, ate, e);
    const alvo = indo ? ida : ida + Math.PI;
    let d = (alvo - obj.rotation.y) % (Math.PI * 2);
    if (d > Math.PI) d -= Math.PI * 2;
    if (d < -Math.PI) d += Math.PI * 2;
    obj.rotation.y += d * Math.min(1, dt * 3);
  };
}

// ---------- Gaivotas voando em círculos sobre o porto ----------
function gaivotas(mundo, centro) {
  // asas em "V": achatar no eixo Y faz a asa bater
  const asas = new THREE.BufferGeometry();
  asas.setAttribute('position', new THREE.Float32BufferAttribute([
    0, 0, 0.5, -1.7, 0.55, -0.1, 0, 0, -0.4,
    0, 0, 0.5, 0, 0, -0.4, 1.7, 0.55, -0.1,
  ], 3));
  asas.computeVertexNormals();
  const N = 14;
  const malha = new THREE.InstancedMesh(asas, new THREE.MeshLambertMaterial({ color: '#f7f9f9', side: THREE.DoubleSide }), N);
  malha.name = 'gaivotas';
  malha.frustumCulled = false;
  mundo.add(malha);
  const r = aleatorio(4242);
  const aves = Array.from({ length: N }, (_, i) => ({
    raio: 18 + r() * 40,
    altura: 24 + r() * 26,
    vel: (0.18 + r() * 0.16) * (i % 3 ? 1 : -1),
    fase: r() * Math.PI * 2,
    bate: 5 + r() * 3,
    cx: centro.x + (r() - 0.5) * 60,
    cz: centro.z + (r() - 0.5) * 80,
  }));
  return [malha, (t) => {
    aves.forEach((a, i) => {
      const ang = t * a.vel + a.fase;
      _p.set(a.cx + Math.cos(ang) * a.raio, a.altura + Math.sin(t * 0.5 + a.fase) * 3, a.cz + Math.sin(ang) * a.raio);
      // voa na tangente do círculo, inclinada para dentro da curva
      const rumo = Math.atan2(-Math.sin(ang) * Math.sign(a.vel), Math.cos(ang) * Math.sign(a.vel));
      _q.setFromEuler(_e.set(0, rumo, -0.35 * Math.sign(a.vel), 'YXZ'));
      _s.set(1, Math.sin(t * a.bate + a.fase) * 1.1, 1);
      malha.setMatrixAt(i, _m.compose(_p, _q, _s));
    });
    malha.instanceMatrix.needsUpdate = true;
  }];
}
