// O "mundinho": um mapa estilizado (não é geografia real) com o Brasil à esquerda,
// o oceano no meio e as origens dos fornecedores à direita e ao norte.
// Aqui ficam o terreno, as instalações, as rotas e as vagas onde as cargas param.

import * as THREE from 'three';
import { CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';
import { aleatorio, dentroDoPoligono } from './util.js';
import * as P from './procedural.js';
import { FORNECEDORES } from './dados-exemplo.js';
import { mesclar } from './otimizar.js';
import { anelDeCosta, materialCosta } from './agua.js';
import { criarVida } from './vida.js';

export const TOPO = 3; // altura do chão das áreas de terra

// Origens: posição do porto, direção do mar (u) e raios da ilha [ao longo de u, perpendicular].
export const ORIGENS = {
  US: { nome: 'Estados Unidos', porto: [-70, -395], mar: [0, 1], raio: [62, 100], vegetacao: 'cidade', semente: 11 },
  EU: { nome: 'Europa', porto: [190, -360], mar: [0, 1], raio: [62, 105], vegetacao: 'arvores', semente: 23 },
  JP: { nome: 'Japão', porto: [505, -150], mar: [-1, 0], raio: [85, 115], vegetacao: 'japao', semente: 37 },
  TH: { nome: 'Tailândia', porto: [515, 140], mar: [-1, 0], raio: [80, 82], vegetacao: 'palmeiras', semente: 41 },
  IN: { nome: 'Índia', porto: [255, 315], mar: [-0.62, -0.78], raio: [85, 92], vegetacao: 'palmeiras', semente: 53 },
};

const ROTAS_MAR = {
  US: [[-70, -365], [-95, -260], [-160, -130], [-195, -20], [-205, 30]],
  EU: [[190, -330], [130, -220], [20, -90], [-120, 10], [-205, 38]],
  JP: [[475, -150], [330, -115], [130, -45], [-90, 25], [-205, 45]],
  TH: [[485, 140], [320, 118], [110, 80], [-100, 55], [-205, 50]],
  IN: [[236, 292], [140, 215], [10, 130], [-110, 72], [-205, 55]],
};

const BRASIL = [
  [-1600, -330], [-440, -330], [-340, -300], [-290, -250], [-272, -190], [-262, -120], [-250, -60], [-241, 0],
  [-241, 60], [-250, 110], [-268, 160], [-300, 230], [-350, 300], [-420, 370], [-520, 420], [-1600, 430],
];

const ESTRADAS = {
  porto: [[-312, 44], [-345, 58], [-385, 52], [-410, 40], [-455, -5], [-485, -60], [-500, -108]],
  sp: [[-308, 150], [-345, 118], [-375, 80], [-410, 40], [-455, -5], [-485, -60], [-500, -108]],
  aeroporto: [[-400, -145], [-430, -128], [-465, -112], [-500, -108]],
};

const PISTA_BR = { centro: [-395, -215], comprimento: 170 };
const HPE = { centro: [-580, -110] };

const v3 = (x, z, y = 0) => new THREE.Vector3(x, y, z);
const xz = (p) => [p.x, p.z];

export function construirMundo(cena, modelos, { leve = false } = {}) {
  const mundo = new THREE.Group();
  mundo.name = 'mundo';
  cena.add(mundo);
  const rotulos = [];
  const clicaveis = [];
  const animados = [];
  const rnd = aleatorio(7);

  const rotulo = (html, pos, chave, classe = '') => {
    const el = document.createElement('div');
    el.className = `rotulo-local ${classe}`;
    el.innerHTML = html;
    el.dataset.local = chave;
    const o = new CSS2DObject(el);
    o.position.copy(pos);
    mundo.add(o);
    rotulos.push(o);
    return o;
  };

  const colocar = (nome, x, z, { y = TOPO, rot = rnd() * Math.PI * 2, escala = 1 } = {}) => {
    const m = modelos.clonar(nome);
    m.position.set(x, y, z);
    m.rotation.y = rot;
    m.scale.multiplyScalar(escala);
    mundo.add(m);
    return m;
  };
  // vegetação: no modo leve há menos árvores e elas não projetam sombra (a sombra desenha tudo de novo)
  const DENSIDADE = leve ? 0.42 : 1;
  const plantar = (nome, x, z, opcoes) => {
    const m = colocar(nome, x, z, opcoes);
    if (leve) m.traverse((o) => { o.castShadow = false; });
    return m;
  };

  // piso de concreto/asfalto no ponto (x, z), mantendo a altura que o P.piso define
  const pisoEm = (l, c, cor, x, z, { y = TOPO + 0.02, rotY = 0 } = {}) => {
    const m = P.piso(l, c, cor, y);
    m.position.x = x;
    m.position.z = z;
    m.rotation.y = rotY;
    mundo.add(m);
    return m;
  };

  // ---------- Terra ----------
  mundo.add(terra(suavizarContorno(BRASIL, 6, false)));

  const ilhas = {};
  for (const [k, o] of Object.entries(ORIGENS)) {
    const u = new THREE.Vector2(...o.mar).normalize();
    const v = new THREE.Vector2(-u.y, u.x);
    const [ru, rv] = o.raio;
    const centro = new THREE.Vector2(...o.porto).addScaledVector(u, -(ru - 8));
    const r2 = aleatorio(o.semente);
    const fases = [r2() * 6, r2() * 6];
    const pontos = [];
    for (let i = 0; i < 36; i++) {
      const a = (i / 36) * Math.PI * 2;
      const peso = 0.25 + 0.75 * (1 - Math.cos(a)) / 2; // perto do porto o contorno fica mais regular
      const n = 1 + peso * (0.13 * Math.sin(3 * a + fases[0]) + 0.07 * Math.sin(5 * a + fases[1]));
      const p = centro.clone().addScaledVector(u, Math.cos(a) * ru * n).addScaledVector(v, Math.sin(a) * rv * n);
      pontos.push([p.x, p.y]);
    }
    mundo.add(terra(pontos));
    // L(a, b): ponto da ilha em coordenadas locais (a = rumo ao mar a partir do porto, b = ao longo do cais)
    const L = (a, b, y = TOPO) => v3(o.porto[0] + u.x * a + v.x * b, o.porto[1] + u.y * a + v.y * b, y);
    const rotY = Math.atan2(-u.y, u.x); // gira o +X local para o lado do mar
    ilhas[k] = { u, v, L, rotY, pontos, centro };
  }

  // ---------- Origens: porto, guindastes, pátio, fábrica, pista ----------
  for (const [k, o] of Object.entries(ORIGENS)) {
    const { L, rotY, pontos, centro, u, v } = ilhas[k];
    const caisO = P.cais(26, 46);
    caisO.position.copy(L(1, 0, 0));
    caisO.rotation.y = rotY;
    mundo.add(caisO);
    for (const b of [-11, 11]) {
      const g = P.guindastePortico(k === 'JP' || k === 'TH' ? '#1f618d' : '#c0392b');
      g.position.copy(L(4, b));
      g.rotation.y = rotY;
      mundo.add(g);
      animados.push({ tipo: 'guindaste', obj: g, fase: rnd() * 6 });
    }
    const patio = P.patioDeConteineres({ x: 0, y: TOPO, z: 0 }, { linhas: 6, colunas: 2, semente: o.semente });
    patio.position.copy(L(-44, -27, 0));
    patio.rotation.y = rotY;
    mundo.add(patio);
    pisoEm(40, 36, '#a9a59c', ...xz(L(-28, 11)), { rotY });
    pisoEm(28, 14, '#b4b0a8', ...xz(L(-70, -29)), { rotY });
    const fab = colocar('fabrica', 0, 0, { rot: rotY + Math.PI / 2 });
    fab.position.copy(L(-82, 12));
    const pistaO = P.pista(60, 9);
    pistaO.position.copy(L(-60, -45, TOPO + 0.05));
    pistaO.rotation.y = rotY;
    mundo.add(pistaO);

    const exclui = (x, z) => {
      const d = new THREE.Vector2(x - o.porto[0], z - o.porto[1]);
      const a = d.dot(u), b = d.dot(v);
      return a > -108 && a < 20 && b > -56 && b < 38;
    };
    espalhar(pontos, Math.round(26 * DENSIDADE), exclui, o.semente, (x, z, r) => {
      if (o.vegetacao === 'palmeiras') plantar(r < 0.5 ? 'palmeira-1' : 'palmeira-2', x, z, { escala: 0.8 + r * 0.5 });
      else if (o.vegetacao === 'cidade' && r < 0.3) colocar(['predio-1', 'predio-2', 'predio-3'][Math.floor(r * 30) % 3], x, z, { rot: Math.round(r * 4) * Math.PI / 2 });
      else plantar('arvore-2', x, z, { escala: 0.8 + r * 0.6 });
    });
    if (k === 'JP') mundo.add(monte(L(-125, 58, TOPO - 1), 34, 42));
    else {
      const lado = centro.clone().addScaledVector(v, 0.45 * o.raio[1]).addScaledVector(u, -0.35 * o.raio[0]);
      mundo.add(morro(v3(lado.x, lado.y, TOPO - 0.5), 20, o.semente));
    }

    const nomes = Object.values(FORNECEDORES).filter((f) => f.origem === k).map((f) => f.curto).join(' · ');
    rotulo(`<b>${o.nome}</b><small>${nomes}</small>`, v3(centro.x, centro.y, 48), `origem:${k}`, 'grande');
    clicaveis.push({ objeto: fab, local: `origem:${k}` });
  }

  // ---------- Porto de Santos ----------
  const caisS = P.cais(36, 122);
  caisS.position.set(-244, 0, 45);
  mundo.add(caisS);
  for (const z of [6, 45, 84]) {
    const g = P.guindastePortico('#c0392b');
    g.position.set(-232, TOPO, z);
    mundo.add(g);
    animados.push({ tipo: 'guindaste', obj: g, fase: rnd() * 6 });
  }
  mundo.add(P.patioDeConteineres({ x: -259, y: TOPO, z: -10 }, { linhas: 34, colunas: 2, alturaMax: 3, semente: 5 }));
  pisoEm(48, 98, '#b5b0a6', -288, 44);
  cerca(mundo, -312, -264, -5, 93);
  const alf = P.predioSimples(24, 8, 12, { cor: '#f2f3f4' });
  alf.position.set(-290, TOPO, -17);
  mundo.add(alf);
  const placaAlf = P.letreiro('ALFÂNDEGA · RECINTO', { largura: 18, altura: 2.6, fundo: '#145a32' });
  placaAlf.position.set(-290, TOPO + 6.3, -10.9);
  mundo.add(placaAlf);
  // quebra-mar e farol
  const quebraMar = new THREE.Mesh(new THREE.BoxGeometry(46, 3.2, 5), new THREE.MeshStandardMaterial({ color: '#8d8a83', roughness: 1 }));
  quebraMar.position.set(-222, 0.8, -34);
  quebraMar.castShadow = quebraMar.receiveShadow = true;
  mundo.add(quebraMar);
  colocar('farol', -199, -34, { y: 2.4, rot: 0 });
  colocar('rochas', -206, -28, { y: 0.2 });
  for (let i = 0; i < 2; i++) {
    const reb = colocar('rebocador', -185, 70, { y: -0.6 });
    animados.push({ tipo: 'rebocador', obj: reb, centro: v3(-182 + i * 26, 62 + i * 34, -0.6), raio: 13 + i * 6, fase: i * 2.5, velocidade: 0.16 + i * 0.05 });
  }
  rotulo('<b>Porto de Santos</b><small>chegada marítima · alfândega</small>', v3(-250, 60, 50), 'porto', 'grande');
  clicaveis.push({ objeto: alf, local: 'porto' });

  // ---------- Aeroporto (Viracopos) ----------
  const [px, pz] = PISTA_BR.centro;
  const pistaB = P.pista(PISTA_BR.comprimento, 14);
  pistaB.position.set(px, TOPO + 0.05, pz);
  mundo.add(pistaB);
  pisoEm(150, 6, '#4a4e54', px, pz + 15, { y: TOPO + 0.04 });
  pisoEm(126, 30, '#b9bcbf', -393, -181, { y: TOPO + 0.03 });
  pisoEm(26, 22, '#b9bcbf', -364, -156, { y: TOPO + 0.06 });
  const terminalCarga = P.galpaoCarga(44, 12, 18);
  terminalCarga.position.set(-400, TOPO, -157);
  terminalCarga.rotation.y = Math.PI;
  mundo.add(terminalCarga);
  const terminalPass = P.predioSimples(34, 10, 16, { cor: '#f8f9f9', vidro: '#76d7ea', faixas: 2 });
  terminalPass.position.set(-318, TOPO, -158);
  mundo.add(terminalPass);
  const torre = P.torreDeControle();
  torre.position.set(-468, TOPO, -186);
  mundo.add(torre);
  const radar = colocar('radar', -482, -166, { rot: 0 });
  rotulo('<b>Aeroporto de Viracopos</b><small>chegada aérea · alfândega</small>', v3(-395, -160, 38), 'aeroporto', 'grande');
  clicaveis.push({ objeto: terminalCarga, local: 'aeroporto' });

  // ---------- São Paulo: fornecedores nacionais ----------
  const predios = [[-400, 160, 'predio-1'], [-385, 196, 'predio-3'], [-420, 198, 'predio-2'], [-438, 165, 'predio-4'], [-408, 232, 'predio-2'], [-444, 212, 'predio-3'], [-372, 228, 'predio-1'], [-458, 244, 'predio-4']];
  for (const [x, z, n] of predios) colocar(n, x, z, { rot: Math.round(rnd() * 4) * Math.PI / 2 });
  const fabSP = colocar('fabrica', -333, 184, { rot: Math.PI });
  pisoEm(26, 22, '#aaa69e', -292, 148);
  rotulo('<b>São Paulo</b><small>fornecedores nacionais</small>', v3(-360, 185, 46), 'sp', 'grande');
  clicaveis.push({ objeto: fabSP, local: 'sp' });

  // ---------- CD da HPE em Catalão ----------
  const arm = P.armazem({ largura: 100, profundidade: 56, altura: 16, docas: 9 });
  arm.position.set(HPE.centro[0], TOPO, HPE.centro[1]);
  mundo.add(arm);
  const placa = P.letreiro('HPE AUTOMOTORES · CD CATALÃO', { largura: 48, altura: 4.4, fundo: '#1f3a5f' });
  placa.position.set(HPE.centro[0] + 28.45, TOPO + 11.4, HPE.centro[1]);
  placa.rotation.y = Math.PI / 2;
  mundo.add(placa);
  pisoEm(52, 108, '#a7a39a', -526, -110);
  colocar('empilhadeira', -560, -168, { rot: 2 });
  // estas duas ficam indo e voltando entre o pátio e as docas
  const empilhadeiras = [
    { obj: colocar('empilhadeira', -536, -150, { rot: 0 }), de: v3(-536, -150, TOPO), ate: v3(-536, -82, TOPO) },
    { obj: colocar('empilhadeira', -530, -78, { rot: Math.PI }), de: v3(-530, -78, TOPO), ate: v3(-530, -142, TOPO) },
  ];
  for (let i = 0; i < 10; i++) {
    const x = -545 + (i % 5) * 2.2, z = -64 + Math.floor(i / 5) * 2.2;
    colocar('palete', x, z, { rot: 0 });
    colocar('caixas', x, z, { y: TOPO + modelos.medidas('palete').y, rot: 0 });
  }
  for (const [x, z] of [[-502, -160], [-502, -60], [-540, -48], [-620, -48]]) colocar('poste', x, z, { rot: 0 });
  for (const x of [-514, -507, -500]) colocar('carreta', x, -70, { rot: Math.PI }); // carretas estacionadas
  for (const [x, z] of [[-622, -150], [-622, -142], [-622, -134]]) {
    const c = modelos.clonar(['conteiner-vermelho', 'conteiner-azul', 'conteiner-verde'][Math.abs(z) % 3]);
    c.position.set(x, TOPO, z);
    c.rotation.y = Math.PI / 2;
    mundo.add(c);
  }
  rotulo('<b>HPE · CD Catalão</b><small>estoque de peças</small>', v3(-580, -110, 42), 'hpe', 'grande destaque');
  clicaveis.push({ objeto: arm, local: 'hpe' });

  // ---------- Estradas ----------
  const rotasEstrada = {};
  for (const [k, pts] of Object.entries(ESTRADAS)) {
    rotasEstrada[k] = new THREE.CatmullRomCurve3(pts.map(([x, z]) => v3(x, z, TOPO + 0.12)), false, 'catmullrom', 0.3);
  }
  mundo.add(P.estrada(rotasEstrada.porto.getSpacedPoints(160)));
  mundo.add(P.estrada(rotasEstrada.aeroporto.getSpacedPoints(60)));
  const spPts = rotasEstrada.sp.getSpacedPoints(160);
  const corte = spPts.findIndex((p) => Math.hypot(p.x + 410, p.z - 40) < 4);
  mundo.add(P.estrada(spPts.slice(0, corte + 2)));

  // ---------- Vegetação e relevo do Brasil ----------
  const amostrasEstrada = Object.values(rotasEstrada).flatMap((c) => c.getSpacedPoints(80));
  const zonas = [[-330, -190, -50, 112], [-490, -280, -240, -135], [-668, -470, -178, -40], [-470, -280, 125, 262]];
  const excluiBR = (x, z) => {
    if (x > -262) return true;
    if (zonas.some(([x0, x1, z0, z1]) => x > x0 && x < x1 && z > z0 && z < z1)) return true;
    return amostrasEstrada.some((p) => Math.abs(p.x - x) < 12 && Math.abs(p.z - z) < 12);
  };
  espalhar(BRASIL.map(([x, z]) => [Math.max(x, -780), z]), Math.round(170 * DENSIDADE), excluiBR, 99, (x, z, r) => {
    const perto = x > -300;
    plantar(perto ? (r < 0.5 ? 'palmeira-1' : 'palmeira-2') : 'arvore-2', x, z, { escala: 0.8 + r * 0.6 });
  });
  for (const [x, z, s] of [[-640, 40, 30], [-700, -240, 40], [-530, 270, 26], [-620, 180, 34], [-390, -282, 20], [-720, 330, 36]]) {
    mundo.add(morro(v3(x, z, TOPO - 0.5), s, x));
  }
  for (const [x, z] of [[-20, 240], [260, -170], [60, -300], [400, 20]]) colocar('rocha-grande', x, z, { y: -1.5, escala: 1.4 });

  // ---------- Rotas ----------
  const rotasMar = {};
  for (const [k, pts] of Object.entries(ROTAS_MAR)) {
    rotasMar[k] = new THREE.CatmullRomCurve3(pts.map(([x, z]) => v3(x, z, 0)), false, 'centripetal');
  }
  const pouso = v3(-312, -215, TOPO + 0.6);
  const rotasAr = {};
  for (const k of Object.keys(ORIGENS)) {
    const decolagem = ilhas[k].L(-60, -45, TOPO + 0.6);
    const meio = decolagem.clone().lerp(pouso, 0.5);
    meio.y = 170;
    rotasAr[k] = new THREE.QuadraticBezierCurve3(decolagem, meio, pouso.clone());
  }
  desenharRotas(mundo, rotasMar, rotasAr, leve);

  // ---------- Vagas (onde cada carga para em cada etapa) ----------
  const docas = arm.userData.docas.map((z) => HPE.centro[1] + z);
  const vaga = (tipo, i, origem) => {
    switch (tipo) {
      case 'patioOrigem': {
        const { L, rotY } = ilhas[origem];
        return { pos: L(-14 - (i % 4) * 8, -2 + Math.floor(i / 4) * 6.5), rotY };
      }
      case 'cargaOrigem': {
        const { L, rotY } = ilhas[origem];
        return { pos: L(-60 - (i % 4) * 5.5, -33 + Math.floor(i / 4) * 5), rotY };
      }
      case 'berco':
        if (i < 3) return { pos: v3(-221, 6 + i * 39, 0), rotY: Math.PI };
        return { pos: v3(-165 + ((i - 3) % 3) * 30, 125 + Math.floor((i - 3) / 3) * 46, 0), rotY: 2.5 };
      case 'alfandega': return { pos: v3(-305 + (i % 4) * 10, 3 + Math.floor(i / 4) * 7.6, TOPO), rotY: 0 };
      case 'aviao':
        if (i < 3) return { pos: v3(-425 + i * 32, -186, TOPO), rotY: 0 };
        return { pos: v3(-440 + (i - 3) * 34, -200, TOPO), rotY: Math.PI / 2 };
      case 'cargaAerea': return { pos: v3(-373 + (i % 4) * 5, -163 + Math.floor(i / 4) * 5, TOPO), rotY: 0 };
      case 'doca':
        if (i < docas.length) return { pos: v3(-546, docas[i], TOPO), rotY: Math.PI / 2 };
        return { pos: v3(-522 + Math.floor((i - docas.length) / 6) * 13, -154 + ((i - docas.length) % 6) * 4.5, TOPO), rotY: Math.PI / 2 };
      case 'fornecedorSP': return { pos: v3(-300 + (i % 4) * 5, 141 + Math.floor(i / 4) * 5, TOPO), rotY: 0 };
      default: return { pos: v3(0, 0, 0), rotY: 0 };
    }
  };

  const nuvens = [];
  for (let i = 0; i < 16; i++) {
    const n = P.nuvem(i * 31 + 7);
    n.position.set(-760 + rnd() * 1500, 110 + rnd() * 50, -520 + rnd() * 980);
    n.scale.setScalar(1 + rnd() * 1.2);
    mundo.add(n);
    nuvens.push(n);
  }

  const locais = {
    porto: v3(-262, 45), aeroporto: v3(-395, -185), hpe: v3(-560, -110), sp: v3(-360, 170),
  };
  for (const k of Object.keys(ORIGENS)) locais[`origem:${k}`] = v3(ilhas[k].centro.x, ilhas[k].centro.y);

  // ---------- Vida: carros, avião decolando, empilhadeiras, radar, gaivotas ----------
  const vida = criarVida(mundo, {
    estradas: rotasEstrada,
    pista: { x0: PISTA_BR.centro[0] - PISTA_BR.comprimento / 2, x1: PISTA_BR.centro[0] + PISTA_BR.comprimento / 2, z: PISTA_BR.centro[1], y: TOPO + 0.15 },
    modelos, radar, empilhadeiras, porto: v3(-205, 40),
  });

  // ---------- Otimização ----------
  // clique nas instalações: caixas invisíveis no lugar dos objetos (que serão juntados abaixo)
  mundo.updateMatrixWorld(true);
  const matInvisivel = new THREE.MeshBasicMaterial({ visible: false });
  const alvos = clicaveis.map(({ objeto, local }) => {
    const caixa = new THREE.Box3().setFromObject(objeto);
    const t = caixa.getSize(new THREE.Vector3());
    const m = new THREE.Mesh(new THREE.BoxGeometry(t.x, t.y, t.z), matInvisivel);
    caixa.getCenter(m.position);
    m.userData.local = local;
    mundo.add(m);
    return { objeto: m, local };
  });
  // peças paradas de cada guindaste viram poucas malhas; carrinho, cabo e spreader continuam animados
  const pular = new Set([...nuvens, ...vida.objetos]);
  for (const a of animados) {
    if (a.tipo === 'guindaste') {
      // a estrutura do guindaste não se mexe: entra na junção geral; só carrinho, cabo e spreader ficam soltos
      a.partes = Object.fromEntries(['carrinho', 'cabo', 'spreader'].map((n) => [n, a.obj.getObjectByName(n)]));
      for (const p of Object.values(a.partes)) pular.add(p);
    } else pular.add(a.obj);
  }
  for (const n of nuvens) mesclar(n);
  // em quadrados de 260: o que está fora da tela continua sendo pulado pela placa de vídeo
  const juntou = mesclar(mundo, pular, { celula: 260 });
  console.info(`Mundo otimizado: ${juntou.antes} malhas paradas viraram ${juntou.depois}.`);

  return {
    grupo: mundo,
    rotulos,
    clicaveis: alvos,
    locais,
    vaga,
    rotas: { mar: rotasMar, ar: rotasAr, estrada: rotasEstrada },
    animar(t, dt) {
      for (const a of animados) {
        if (a.tipo === 'guindaste') {
          const s = (Math.sin(t * 0.35 + a.fase) + 1) / 2;
          const x = -4 + s * 26;
          const { carrinho, cabo, spreader } = a.partes;
          carrinho.position.x = cabo.position.x = spreader.position.x = x;
          const desce = (Math.sin(t * 0.7 + a.fase * 2) + 1) / 2;
          spreader.position.y = 19.7 - desce * 10;
          cabo.scale.y = 0.4 + desce;
          cabo.position.y = 22 - desce * 5;
        } else if (a.tipo === 'rebocador') {
          const ang = t * a.velocidade + a.fase;
          a.obj.position.set(a.centro.x + Math.cos(ang) * a.raio, a.centro.y + Math.sin(t * 1.3 + a.fase) * 0.15, a.centro.z + Math.sin(ang) * a.raio);
          a.obj.rotation.y = -ang;
        }
      }
      vida.animar(t, dt);
      for (const n of nuvens) {
        n.position.x += dt * 4;
        if (n.position.x > 780) n.position.x = -780;
      }
    },
  };
}

// ---------- Auxiliares de terreno ----------

function suavizarContorno(pontos, porSegmento, fechar = true) {
  const curva = new THREE.CatmullRomCurve3(pontos.map(([x, z]) => new THREE.Vector3(x, 0, z)), fechar, 'centripetal');
  return curva.getPoints(pontos.length * porSegmento).map((p) => [p.x, p.z]);
}

/** Desloca o contorno para dentro (d > 0) ou para fora (d < 0). */
function deslocar(pontos, d) {
  let area = 0;
  for (let i = 0; i < pontos.length; i++) {
    const [x1, z1] = pontos[i], [x2, z2] = pontos[(i + 1) % pontos.length];
    area += x1 * z2 - x2 * z1;
  }
  const sinal = area > 0 ? 1 : -1;
  return pontos.map((p, i) => {
    const a = pontos[(i - 1 + pontos.length) % pontos.length], b = pontos[(i + 1) % pontos.length];
    let dx = b[0] - a[0], dz = b[1] - a[1];
    const len = Math.hypot(dx, dz) || 1;
    dx /= len; dz /= len;
    return [p[0] - dz * d * sinal, p[1] + dx * d * sinal];
  });
}

let texturas;
function texturasTerreno() {
  if (texturas) return texturas;
  const fazer = (base, manchas) => {
    const c = document.createElement('canvas');
    c.width = c.height = 256;
    const g = c.getContext('2d');
    g.fillStyle = base; g.fillRect(0, 0, 256, 256);
    const r = aleatorio(9);
    for (let i = 0; i < 260; i++) {
      g.fillStyle = manchas[Math.floor(r() * manchas.length)];
      g.globalAlpha = 0.25 + r() * 0.35;
      g.beginPath(); g.arc(r() * 256, r() * 256, 4 + r() * 18, 0, Math.PI * 2); g.fill();
    }
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(1 / 60, 1 / 60);
    t.anisotropy = 8;
    return t;
  };
  texturas = {
    grama: fazer('#7db54a', ['#6aa63c', '#8fc458', '#a3c95f', '#5e9a37']),
    areia: fazer('#e9d6a4', ['#ddc68e', '#f2e2b8', '#d9bf85']),
  };
  return texturas;
}

function terra(pontos) {
  const g = new THREE.Group();
  const tex = texturasTerreno();
  const forma = (pts) => new THREE.Shape(pts.map(([x, z]) => new THREE.Vector2(x, -z)));
  const extrudar = (pts, profundidade, bisel, material) => {
    const geo = new THREE.ExtrudeGeometry(forma(pts), { depth: profundidade, bevelEnabled: true, bevelThickness: bisel[0], bevelSize: bisel[1], bevelSegments: 2, curveSegments: 1 });
    geo.rotateX(-Math.PI / 2);
    const m = new THREE.Mesh(geo, material);
    m.receiveShadow = true;
    return m;
  };
  const areia = extrudar(deslocar(pontos, 1), 1.4, [0.5, 2.5], new THREE.MeshStandardMaterial({ map: tex.areia, roughness: 1 }));
  areia.position.y = -0.4;
  g.add(areia);
  g.add(extrudar(deslocar(pontos, 7), 2.4, [0.6, 1.6], new THREE.MeshStandardMaterial({ map: tex.grama, roughness: 1 })));
  // água rasa e ondas chegando na praia (animadas em agua.js)
  const costa = new THREE.Mesh(anelDeCosta(pontos, 34, deslocar), materialCosta());
  costa.name = 'costa';
  costa.position.y = 0.16;
  costa.renderOrder = 1;
  costa.userData.naoMesclar = true;
  g.add(costa);
  return g;
}

function espalhar(poligono, quantidade, exclui, semente, criar) {
  const r = aleatorio(semente);
  const xs = poligono.map((p) => p[0]), zs = poligono.map((p) => p[1]);
  const [x0, x1, z0, z1] = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)];
  const interno = deslocar(poligono, 14);
  let feitos = 0, tentativas = 0;
  while (feitos < quantidade && tentativas++ < quantidade * 40) {
    const x = x0 + r() * (x1 - x0), z = z0 + r() * (z1 - z0);
    if (!dentroDoPoligono(x, z, interno) || exclui(x, z)) continue;
    criar(x, z, r());
    feitos++;
  }
}

function morro(pos, tamanho, semente) {
  const geo = new THREE.IcosahedronGeometry(tamanho, 1);
  const r = aleatorio(Math.abs(Math.round(semente)) + 1);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) * (0.9 + r() * 0.2), p.getY(i) * (0.9 + r() * 0.2), p.getZ(i) * (0.9 + r() * 0.2));
  geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: '#6e9f45', flatShading: true, roughness: 1 }));
  m.scale.set(1.3, 0.38, 1);
  m.position.copy(pos);
  m.castShadow = m.receiveShadow = true;
  return m;
}

function monte(pos, raio, altura) {
  const g = new THREE.Group();
  const corpo = new THREE.Mesh(new THREE.ConeGeometry(raio, altura, 9, 2), new THREE.MeshStandardMaterial({ color: '#7d8f69', flatShading: true, roughness: 1 }));
  corpo.position.y = altura / 2;
  const neve = new THREE.Mesh(new THREE.ConeGeometry(raio * 0.36, altura * 0.36, 9), new THREE.MeshStandardMaterial({ color: '#ffffff', flatShading: true, roughness: 0.8 }));
  neve.position.y = altura * 0.82 + 0.3;
  corpo.castShadow = neve.castShadow = true;
  corpo.receiveShadow = true;
  g.add(corpo, neve);
  g.position.copy(pos);
  return g;
}

function cerca(grupo, x0, x1, z0, z1) {
  const mat = new THREE.MeshStandardMaterial({ color: '#95a5a6', metalness: 0.5, roughness: 0.4, transparent: true, opacity: 0.75 });
  const lado = (l, p, x, z) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(l, 2.2, p), mat);
    m.position.set(x, TOPO + 1.1, z);
    grupo.add(m);
  };
  lado(x1 - x0, 0.15, (x0 + x1) / 2, z0);
  lado(x1 - x0, 0.15, (x0 + x1) / 2, z1);
  lado(0.15, z1 - z0, x0, (z0 + z1) / 2);
}

function desenharRotas(grupo, mar, ar, leve) {
  // no modo leve a água é mais clara: a linha precisa de mais contraste
  const linhaMar = new THREE.LineDashedMaterial({ color: leve ? '#ffffff' : '#e8f8ff', dashSize: 6, gapSize: 5, transparent: true, opacity: leve ? 0.7 : 0.5 });
  for (const c of Object.values(mar)) {
    const pts = c.getSpacedPoints(160).map((p) => p.clone().setY(1.4));
    const l = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), linhaMar);
    l.computeLineDistances();
    grupo.add(l);
  }
  const linhaAr = new THREE.LineDashedMaterial({ color: '#fff7d6', dashSize: 3, gapSize: 6, transparent: true, opacity: leve ? 0.5 : 0.35 });
  for (const c of Object.values(ar)) {
    const l = new THREE.Line(new THREE.BufferGeometry().setFromPoints(c.getPoints(100)), linhaAr);
    l.computeLineDistances();
    grupo.add(l);
  }
}
