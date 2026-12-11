// Ponto de entrada: monta a cena (céu, mar, luz), carrega os modelos,
// constrói o mundo e os atores, liga a interface e roda o laço de animação.
// Os gráficos são pensados para placas integradas (Intel Iris/UHD, notebooks): pouca resolução extra,
// sombra redesenhada de 3 em 3 quadros e 30 quadros por segundo quando ninguém mexe no mapa.

import * as THREE from 'three';
import { MapControls } from 'three/addons/controls/MapControls.js';
import { CSS2DRenderer } from 'three/addons/renderers/CSS2DRenderer.js';
import { Sky } from 'three/addons/objects/Sky.js';

import { carregarModelos } from './modelos.js';
import { construirMundo } from './mundo.js';
import { criarAtores } from './atores.js';
import { criarMar, retratoDoCeu, tempoAgua } from './agua.js';
import { criarInterface } from './interface.js';
import { gerarEmbarques } from './dados-exemplo.js';
import { hojeEmDias, limitar, suavizar } from './util.js';

const LIMITES = { x: [-800, 720], z: [-560, 480] };
const CAMERAS = {
  geral: { nome: 'Visão geral', alvo: [-150, 0, -40], pos: [-150, 1000, 790] },
  brasil: { nome: 'Brasil', alvo: [-420, 0, -40], pos: [-290, 270, 240] },
  porto: { nome: 'Porto', alvo: [-255, 0, 40], pos: [-120, 150, 185] },
  aeroporto: { nome: 'Aeroporto', alvo: [-395, 0, -185], pos: [-285, 150, -40] },
  hpe: { nome: 'CD HPE', alvo: [-555, 0, -110], pos: [-425, 150, 30] },
  origens: { nome: 'Origens', alvo: [330, 0, -30], pos: [260, 480, 520] },
};

const telaCarga = document.getElementById('carregando');
const barra = document.getElementById('barra-carga');
const textoCarga = document.getElementById('texto-carga');

function mostrarErro(msg) {
  const el = document.getElementById('erro');
  el.hidden = false;
  el.querySelector('p').textContent = msg;
  telaCarga.classList.add('saindo');
}
window.addEventListener('error', (e) => mostrarErro(e.message || String(e.error)));
window.addEventListener('unhandledrejection', (e) => mostrarErro(e.reason?.message || String(e.reason)));

if (location.protocol === 'file:') {
  mostrarErro('Abra pelo servidor local: dê dois cliques em iniciar.cmd (ou rode "python -m http.server 8765" nesta pasta) e acesse http://localhost:8765. Aberto direto do arquivo, o navegador bloqueia os modelos 3D.');
} else {
  iniciar().catch((e) => {
    console.error(e);
    mostrarErro(e.message || String(e));
  });
}

async function carregarNormaisDaAgua() {
  const loader = new THREE.TextureLoader();
  for (let tentativa = 0; tentativa < 3; tentativa++) {
    try {
      const t = await loader.loadAsync('vendor/three/waternormals.jpg');
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      return t;
    } catch {
      await new Promise((r) => setTimeout(r, 300));
    }
  }
  // reserva: superfície lisa (normal apontando para cima)
  const plano = new THREE.DataTexture(new Uint8Array([128, 128, 255, 255]), 1, 1);
  plano.wrapS = plano.wrapT = THREE.RepeatWrapping;
  plano.needsUpdate = true;
  return plano;
}

async function iniciar() {
  const palco = document.getElementById('palco');
  const largura = () => palco.clientWidth;
  const altura = () => palco.clientHeight;

  // ---------- Renderizador ----------
  let renderer;
  try {
    // antisserrilhado da própria tela (MSAA do navegador), o mais barato que existe
    renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  } catch {
    throw new Error('Este navegador ou computador não liberou o WebGL (gráficos 3D). Tente o Chrome ou o Edge atualizados.');
  }
  // telas de alta densidade desenham na resolução comum: metade (ou menos) do trabalho da placa
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1));
  renderer.setSize(largura(), altura());
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.82;
  palco.appendChild(renderer.domElement);

  const rotulos = new CSS2DRenderer();
  rotulos.setSize(largura(), altura());
  rotulos.domElement.className = 'camada-rotulos';
  palco.appendChild(rotulos.domElement);

  const cena = new THREE.Scene();
  cena.fog = new THREE.FogExp2(0xc9dfec, 0.00036);
  // near = 6: a câmera nunca chega tão perto (mínimo 22) e a profundidade fica mais precisa longe dela
  const camera = new THREE.PerspectiveCamera(42, largura() / altura(), 6, 9000);
  camera.position.set(...CAMERAS.geral.pos);

  // ---------- Céu, luz ambiente e sol ----------
  const ceu = new Sky();
  ceu.scale.setScalar(4200);
  const u = ceu.material.uniforms;
  u.turbidity.value = 4.5;
  u.rayleigh.value = 1.4;
  u.mieCoefficient.value = 0.004;
  u.mieDirectionalG.value = 0.82;
  u.cloudCoverage.value = 0.32;
  u.cloudDensity.value = 0.35;
  const dirSol = new THREE.Vector3().setFromSphericalCoords(1, THREE.MathUtils.degToRad(90 - 36), THREE.MathUtils.degToRad(135));
  u.sunPosition.value.copy(dirSol);

  const pmrem = new THREE.PMREMGenerator(renderer);
  const cenaCeu = new THREE.Scene();
  cenaCeu.add(ceu);
  cena.environment = pmrem.fromScene(cenaCeu).texture;
  cena.environmentIntensity = 0.55;
  cena.add(ceu);

  cena.add(new THREE.HemisphereLight(0xdcefff, 0x55704a, 1.0));
  const sol = new THREE.DirectionalLight(0xfff0d8, 2.7);
  sol.castShadow = true;
  sol.shadow.mapSize.setScalar(2048);
  sol.shadow.bias = -0.0005;
  sol.shadow.normalBias = 0.5;
  sol.shadow.radius = 2;
  sol.shadow.camera.near = 10;
  sol.shadow.camera.far = 2000;
  cena.add(sol, sol.target);

  // ---------- Mar ----------
  // sem a textura de ondas a água vira um espelho perfeito; por isso ela é carregada antes (com nova tentativa)
  const normais = await carregarNormaisDaAgua();
  // o reflexo é um retrato do céu tirado uma vez só (a cena aqui ainda só tem o céu e as luzes),
  // em vez de redesenhar o mundo inteiro num espelho a cada quadro; as ondas andam com tempoAgua
  normais.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const agua = criarMar({ normais, dirSol, ceu: retratoDoCeu(renderer, cena) });
  agua.receiveShadow = true;
  agua.rotation.x = -Math.PI / 2;
  cena.add(agua);

  // ---------- Controles ----------
  const controles = new MapControls(camera, renderer.domElement);
  controles.target.set(...CAMERAS.geral.alvo);
  controles.enableDamping = true;
  controles.dampingFactor = 0.08;
  controles.screenSpacePanning = false;
  controles.minDistance = 22;
  controles.maxDistance = 1400;
  controles.maxPolarAngle = THREE.MathUtils.degToRad(78);
  controles.zoomToCursor = true;
  controles.update();

  // ---------- Modelos, mundo e atores ----------
  const modelos = await carregarModelos((p, nome) => {
    barra.style.width = `${Math.round(p * 90)}%`;
    textoCarga.textContent = `Carregando modelos 3D… ${nome}`;
  });
  textoCarga.textContent = 'Montando o mundo…';
  await new Promise((r) => setTimeout(r, 30));

  const mundo = construirMundo(cena, modelos);
  const hoje = hojeEmDias();
  const embarques = gerarEmbarques(hoje);
  const inicio = hoje - 45, fim = hoje + 90;

  const estado = { t: hoje, tocando: false, velocidade: 2 / 24, selecionado: null, seguindo: false }; // velocidade em dias por segundo

  const atores = criarAtores(cena, mundo, modelos, embarques, { aoClicar: (a) => selecionar(a) });
  atores.atualizar(estado.t);

  const ui = criarInterface({
    hoje, inicio, fim, atores, cameras: CAMERAS,
    acoes: {
      selecionar: (a) => selecionar(a),
      focar: (a) => focar(a),
      seguir: (s) => { estado.seguindo = s; if (s && estado.selecionado) focar(estado.selecionado); },
      camera: (k) => irCamera(k),
      local: (k) => abrirLocal(k),
      tempo: (t, voltarHoje) => { estado.t = limitar(t, inicio, fim); if (voltarHoje) pausar(); atualizarTempo(true); },
      tocar: () => { estado.tocando ? pausar() : tocar(); },
      velocidade: (v) => { estado.velocidade = v; },
      filtrar: (passa) => atores.filtrar(passa),
    },
  });

  for (const r of mundo.rotulos) {
    r.element.addEventListener('click', (ev) => { ev.stopPropagation(); abrirLocal(r.element.dataset.local); });
  }

  // ---------- Seleção, foco e voo de câmera ----------
  let voo = null;
  const relogio = new THREE.Timer();

  function voarPara(alvo, pos, duracao = 1.4) {
    voo = { inicio: relogio.getElapsed(), duracao, deAlvo: controles.target.clone(), dePos: camera.position.clone(), alvo: alvo.clone(), pos: pos.clone() };
  }

  function irCamera(k) {
    const c = CAMERAS[k];
    estado.seguindo = false;
    ui.pararDeSeguir();
    voarPara(new THREE.Vector3(...c.alvo), new THREE.Vector3(...c.pos), 1.8);
  }

  const DIST_FOCO = { navio: 95, aviao: 80, carreta: 42, carga: 38 };
  function focar(a) {
    if (!a?.modo || !a.raiz.visible) {
      if (a?.est?.etapa === 'armazenado') abrirLocalCamera('hpe');
      return;
    }
    const alvo = a.alvo.pos.clone();
    const dir = camera.position.clone().sub(controles.target).normalize();
    dir.y = Math.max(dir.y, 0.55);
    dir.normalize();
    voarPara(alvo, alvo.clone().addScaledVector(dir, DIST_FOCO[a.modo]));
  }

  function selecionar(a) {
    if (estado.selecionado && estado.selecionado !== a) atores.marcar(estado.selecionado, 'selecionado', false);
    estado.selecionado = a || null;
    if (!a) {
      estado.seguindo = false;
      ui.fechar();
      return;
    }
    atores.marcar(a, 'selecionado', true);
    ui.mostrarDetalhe(a);
    focar(a);
  }

  function abrirLocalCamera(k) {
    const p = mundo.locais[k];
    if (!p) return;
    const dir = camera.position.clone().sub(controles.target).normalize();
    dir.y = Math.max(dir.y, 0.6);
    dir.normalize();
    voarPara(p, p.clone().addScaledVector(dir, k.startsWith('origem:') ? 230 : 170));
  }

  function abrirLocal(k) {
    if (estado.selecionado) atores.marcar(estado.selecionado, 'selecionado', false);
    estado.selecionado = null;
    estado.seguindo = false;
    ui.mostrarLocal(k);
    abrirLocalCamera(k);
  }

  // ---------- Tempo ----------
  let ultimaUI = 0;
  function atualizarTempo(forcarUI = false) {
    atores.atualizar(estado.t);
    const agora = performance.now();
    if (forcarUI || agora - ultimaUI > 450) {
      ultimaUI = agora;
      ui.atualizar(estado.t);
    }
  }
  function tocar() {
    if (estado.t >= fim - 0.01) estado.t = inicio;
    estado.tocando = true;
    ui.definirTocando(true);
  }
  function pausar() {
    estado.tocando = false;
    ui.definirTocando(false);
  }
  atualizarTempo(true);

  // ---------- Mouse: passar por cima e clicar ----------
  const raio = new THREE.Raycaster();
  const ponteiro = new THREE.Vector2();
  let precisaHover = false;
  let inicioClique = null;
  const tela = renderer.domElement;

  // momento da última mexida do usuário: com o mapa parado, desenham-se menos quadros por segundo
  let ultimaInteracao = performance.now();
  const mexeu = () => { ultimaInteracao = performance.now(); };
  window.addEventListener('pointerdown', mexeu);
  window.addEventListener('keydown', mexeu);
  window.addEventListener('wheel', mexeu, { passive: true });

  tela.addEventListener('pointermove', (ev) => {
    const r = tela.getBoundingClientRect();
    ponteiro.set(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1);
    precisaHover = true;
    if (ev.buttons) mexeu();
  });
  tela.addEventListener('pointerdown', (ev) => {
    inicioClique = { x: ev.clientX, y: ev.clientY, botao: ev.button };
    voo = null;
  });
  tela.addEventListener('wheel', () => { voo = null; }, { passive: true });
  tela.addEventListener('pointerup', (ev) => {
    if (!inicioClique || inicioClique.botao !== 0) return;
    const movimento = Math.hypot(ev.clientX - inicioClique.x, ev.clientY - inicioClique.y);
    inicioClique = null;
    if (movimento > 5) {
      if (estado.seguindo) { estado.seguindo = false; ui.pararDeSeguir(); }
      return;
    }
    const alvo = escolher();
    if (alvo?.ator) selecionar(alvo.ator);
    else if (alvo?.local) abrirLocal(alvo.local);
  });

  const clicaveisMundo = mundo.clicaveis.map((c) => { c.objeto.userData.local = c.local; return c.objeto; });
  function escolher() {
    raio.setFromCamera(ponteiro, camera);
    const a = raio.intersectObjects(atores.alvosClique(), false)[0];
    const m = raio.intersectObjects(clicaveisMundo, true)[0];
    if (a && (!m || a.distance <= m.distance + 30)) return { ator: a.object.userData.ator };
    if (m) {
      let o = m.object;
      while (o && !o.userData.local) o = o.parent;
      return o ? { local: o.userData.local, objeto: o } : null;
    }
    return null;
  }

  // ---------- Teclado: WASD / setas ----------
  const teclas = new Set();
  window.addEventListener('keydown', (ev) => {
    if (ev.target.closest('input, textarea, select')) return;
    const k = ev.key.toLowerCase();
    if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'q', 'e'].includes(k)) {
      teclas.add(k);
      voo = null;
      ev.preventDefault();
    }
    if (k === ' ') { ev.preventDefault(); estado.tocando ? pausar() : tocar(); }
    if (k === 'escape') selecionar(null);
  });
  window.addEventListener('keyup', (ev) => teclas.delete(ev.key.toLowerCase()));
  window.addEventListener('blur', () => teclas.clear());

  const _frente = new THREE.Vector3(), _lado = new THREE.Vector3(), _delta = new THREE.Vector3();
  function moverPorTeclado(dt) {
    if (!teclas.size) return;
    camera.getWorldDirection(_frente).setY(0).normalize();
    _lado.crossVectors(_frente, camera.up).normalize();
    _delta.set(0, 0, 0);
    const dist = camera.position.distanceTo(controles.target);
    const v = dist * 0.9 * dt;
    if (teclas.has('w') || teclas.has('arrowup')) _delta.addScaledVector(_frente, v);
    if (teclas.has('s') || teclas.has('arrowdown')) _delta.addScaledVector(_frente, -v);
    if (teclas.has('d') || teclas.has('arrowright')) _delta.addScaledVector(_lado, v);
    if (teclas.has('a') || teclas.has('arrowleft')) _delta.addScaledVector(_lado, -v);
    camera.position.add(_delta);
    controles.target.add(_delta);
    if (teclas.has('q') || teclas.has('e')) {
      const ang = (teclas.has('q') ? 1 : -1) * dt * 1.2;
      const rel = camera.position.clone().sub(controles.target).applyAxisAngle(camera.up, ang);
      camera.position.copy(controles.target).add(rel);
    }
    if (estado.seguindo) { estado.seguindo = false; ui.pararDeSeguir(); }
  }

  function limitarCamera() {
    const t = controles.target;
    const x = limitar(t.x, ...LIMITES.x), z = limitar(t.z, ...LIMITES.z);
    if (x !== t.x || z !== t.z || t.y !== 0) {
      _delta.set(x - t.x, -t.y, z - t.z);
      t.add(_delta);
      camera.position.add(_delta);
    }
    if (camera.position.y < 8) camera.position.y = 8;
  }

  function seguirSombra() {
    const dist = camera.position.distanceTo(controles.target);
    const meia = limitar(dist * 0.6, 70, 420);
    const sc = sol.shadow.camera;
    if (Math.abs(sc.right - meia) > meia * 0.08) {
      sc.left = -meia; sc.right = meia; sc.top = meia; sc.bottom = -meia;
      sc.updateProjectionMatrix();
    }
    // alinha ao texel do mapa de sombra para a sombra não "tremer" ao mover a câmera
    const texel = (meia * 2) / sol.shadow.mapSize.x;
    const alvo = controles.target;
    sol.target.position.set(Math.round(alvo.x / texel) * texel, 0, Math.round(alvo.z / texel) * texel);
    sol.position.copy(sol.target.position).addScaledVector(dirSol, 900);
  }

  // ---------- Redimensionamento ----------
  function redimensionar() {
    const w = largura(), h = altura();
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
    rotulos.setSize(w, h);
  }
  window.addEventListener('resize', redimensionar);

  // ---------- Laço ----------
  telaCarga.classList.add('saindo');
  setTimeout(() => telaCarga.remove(), 900);
  document.body.classList.add('pronto');

  const _seg = new THREE.Vector3();
  let ultimoQuadro = 0;
  let quadros = 0;
  renderer.shadowMap.autoUpdate = false;
  let hoverAtor = null;
  let relatou = false;
  renderer.setAnimationLoop((ms) => {
    // com o mapa parado, 30 quadros por segundo bastam (metade do trabalho da placa)
    const parado = !voo && !teclas.size && performance.now() - ultimaInteracao > 1500;
    if (parado && ms - ultimoQuadro < 1000 / 30 - 2) return;
    ultimoQuadro = ms;
    // a sombra é redesenhada em 1 de cada 3 quadros (o que está parado nem percebe)
    renderer.shadowMap.needsUpdate = quadros++ % 3 === 0;
    relogio.update(ms);
    // o primeiro quadro do navegador pode ter horário anterior à criação do relógio: nada de tempo negativo
    const dt = limitar(relogio.getDelta(), 0, 0.1);
    const tempo = Math.max(0, relogio.getElapsed());

    if (estado.tocando) {
      estado.t += dt * estado.velocidade;
      if (estado.t >= fim) { estado.t = fim; pausar(); }
      atualizarTempo();
    }

    moverPorTeclado(dt);
    if (voo) {
      const k = suavizar(limitar((tempo - voo.inicio) / voo.duracao, 0, 1));
      controles.target.lerpVectors(voo.deAlvo, voo.alvo, k);
      camera.position.lerpVectors(voo.dePos, voo.pos, k);
      if (k >= 1) voo = null;
    } else if (estado.seguindo && estado.selecionado?.raiz.visible) {
      _seg.copy(estado.selecionado.raiz.position).sub(controles.target);
      _seg.y = 0;
      _seg.multiplyScalar(1 - Math.exp(-dt * 4));
      controles.target.add(_seg);
      camera.position.add(_seg);
    }
    controles.update(dt);
    limitarCamera();
    seguirSombra();

    mundo.animar(tempo, dt);
    atores.animar(dt, tempo, camera);
    tempoAgua.value = tempo;
    u.time.value = tempo;

    if (precisaHover) {
      precisaHover = false;
      const alvo = escolher();
      tela.style.cursor = alvo ? 'pointer' : '';
      // o item sob o mouse acende a etiqueta dele
      const ator = alvo?.ator ?? null;
      if (ator !== hoverAtor) {
        atores.marcar(hoverAtor, 'realce', false);
        atores.marcar(ator, 'realce', true);
        hoverAtor = ator;
      }
    }

    renderer.render(cena, camera);
    rotulos.render(cena, camera);
    if (!relatou && relogio.getElapsed() > 0) {
      relatou = true;
      const i = renderer.info;
      console.info(`Gráficos: ${i.render.calls} chamadas de desenho, ${Math.round(i.render.triangles / 1000)} mil triângulos, ${i.memory.geometries} geometrias.`);
    }
  });

  // Endereço com parâmetros abre direto num ponto: ?camera=porto&dia=5&pedido=US501
  const params = new URLSearchParams(location.search);
  if (params.has('dia')) {
    estado.t = limitar(hoje + (Number(params.get('dia')) || 0), inicio, fim);
    atualizarTempo(true);
    atores.posicionarJa();
  }
  const cam = CAMERAS[params.get('camera')];
  if (cam) {
    controles.target.set(...cam.alvo);
    camera.position.set(...cam.pos);
  }
  const pedido = params.get('pedido');
  if (pedido) {
    const a = atores.lista.find((x) => x.e.codigo === pedido || x.id === pedido);
    if (a) {
      selecionar(a);
      voo = null;
      atores.animar(1, 0, camera);
      focar(a);
      if (voo) { controles.target.copy(voo.alvo); camera.position.copy(voo.pos); voo = null; }
    }
  }
  if (params.has('local')) abrirLocal(params.get('local'));
  if (params.has('tocar')) {
    // modo apresentação: ?tocar=6 já abre andando a 6 horas por segundo
    const horas = Number(params.get('tocar'));
    if (horas > 0) ui.definirVelocidade(horas);
    tocar();
  }

  // para depuração no console do navegador
  window.mundo3d = { cena, camera, controles, atores, mundo, estado, irCamera, selecionar, renderer };
}
