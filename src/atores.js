// Atores: um por embarque (invoice, OC nacional ou grupo de OCs sem invoice).
// Conforme a data de referência, cada ator vira navio, avião, carreta ou pilha de carga
// e vai para o lugar certo do mundo: pátio de origem, mar, porto, alfândega, estrada, doca do CD.

import * as THREE from 'three';
import { CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';
import * as P from './procedural.js';
import { estadoDe, statusDe, STATUS, dataEstoque } from './logistica.js';
import { FORNECEDORES } from './dados-exemplo.js';
import { iconeDoEmbarque } from './icones.js';
import { limitar } from './util.js';
import { rastroDeNavio } from './agua.js';

const AFUNDAR = 0.22; // parte da altura do navio que fica abaixo da linha d'água
const HALO = { navio: 26, aviao: 21, carreta: 8.5, carga: 7 };

/** Em que lugar do mundo o embarque está (para contagens e painéis das instalações). */
export function localDe(e, est) {
  switch (est.etapa) {
    case 'aguardando': return `origem:${e.origem}`;
    case 'preparacao': return 'sp';
    case 'transito': return e.modal === 'SEA' ? 'mar' : 'ar';
    case 'atracado':
    case 'alfandega': return e.modal === 'SEA' ? 'porto' : 'aeroporto';
    case 'rodoviario': return 'estrada';
    default: return 'hpe';
  }
}

export function criarAtores(cena, mundo, modelos, embarques, { aoClicar } = {}) {
  const grupo = new THREE.Group();
  grupo.name = 'atores';
  cena.add(grupo);

  const med = {
    navio: modelos.medidas('navio-container'),
    aviao: modelos.medidas('aviao'),
    carreta: modelos.medidas('carreta'),
    palete: modelos.medidas('palete'),
    caixas: modelos.medidas('caixas'),
  };

  const geoConteiner = P.geometriaConteiner();
  const matConteiner = {};
  for (const [k, s] of Object.entries(STATUS)) {
    const cor = new THREE.Color(s.cor).lerp(new THREE.Color('#1c2833'), 0.25);
    matConteiner[k] = new THREE.MeshStandardMaterial({
      color: cor, map: P.texturaDeConteiner(), roughness: 0.6, metalness: 0.15,
      ...(k === 'estimado' ? { transparent: true, opacity: 0.62 } : {}),
    });
  }
  const geoAlvo = new THREE.BoxGeometry(1, 1, 1);
  const matAlvo = new THREE.MeshBasicMaterial({ visible: false });

  const lista = embarques.map((e, n) => criar(e, n));
  const porId = new Map(lista.map((a) => [a.id, a]));

  function criar(e, n) {
    const status = statusDe(e);
    const raiz = new THREE.Group();
    raiz.visible = false;
    raiz.name = `ator:${e.id}`;
    grupo.add(raiz);

    // pilha de carga: contêineres (marítimo) ou paletes com caixas (aéreo e nacional)
    const carga = new THREE.Group();
    const nCarga = Math.min(4, Math.max(1, Math.ceil(e.linhas.length / 2)));
    if (e.modal === 'SEA') {
      for (let i = 0; i < nCarga; i++) {
        const c = new THREE.Mesh(geoConteiner, matConteiner[status]);
        c.position.set(0, P.CONTEINER.a * (0.5 + Math.floor(i / 2)), i % 2 ? 1.38 : -1.38);
        c.castShadow = c.receiveShadow = true;
        carga.add(c);
      }
      const h = P.CONTEINER.a * Math.ceil(nCarga / 2);
      carga.userData = { altura: h, tamanho: [6.6, h, nCarga > 1 ? 5.6 : 2.8] };
    } else {
      const grade = [[-1.05, -1.05], [1.05, 1.05], [1.05, -1.05], [-1.05, 1.05]];
      for (let i = 0; i < nCarga; i++) {
        const p = modelos.clonar('palete');
        p.position.set(grade[i][0], 0, grade[i][1]);
        const c = modelos.clonar('caixas');
        c.position.set(grade[i][0], med.palete.y, grade[i][1]);
        carga.add(p, c);
      }
      carga.scale.setScalar(1.5);
      const h = (med.palete.y + med.caixas.y) * 1.5;
      carga.userData = { altura: h, tamanho: [6.5, h, 6.5] };
    }
    raiz.add(carga);

    const halo = P.halo(1);
    halo.material.color.set(STATUS[status].cor);
    halo.position.y = 0.25;
    raiz.add(halo);

    const alvo3d = new THREE.Mesh(geoAlvo, matAlvo);
    raiz.add(alvo3d);

    const el = document.createElement('div');
    el.className = `pin st-${status}`;
    const rotuloPin = e.tipo === 'estimado' ? `${e.fornecedor} · sem invoice` : e.codigo;
    el.innerHTML = `<i>${iconeDoEmbarque(e)}</i><b>${rotuloPin}</b><em></em>`;
    el.title = `${FORNECEDORES[e.fornecedor].curto} · ${rotuloPin}`;
    const pin = new CSS2DObject(el);
    pin.center.set(0.5, 1);
    raiz.add(pin);

    const a = {
      id: e.id, e, status, raiz, carga, halo, alvo3d, el, pin,
      veiculos: {}, modo: null, est: null, vaga: 0, indice: n,
      alvo: { pos: new THREE.Vector3(), rotY: 0, pitch: 0 },
      fase: n * 1.7, snap: true, filtrado: false, compacto: null, textoDias: '',
    };
    alvo3d.userData.ator = a;
    el.addEventListener('click', (ev) => { ev.stopPropagation(); aoClicar?.(a); });
    return a;
  }

  function veiculo(a, modo) {
    if (a.veiculos[modo]) return a.veiculos[modo];
    const nome = { navio: 'navio-container', aviao: 'aviao', carreta: 'carreta' }[modo];
    const v = modelos.clonar(nome);
    if (modo === 'navio') {
      v.position.y = -AFUNDAR * med.navio.y;
      a.rastro = rastroDeNavio(med.navio.z); // espuma atrás do navio enquanto ele navega
      a.raiz.add(a.rastro);
    }
    a.raiz.add(v);
    a.veiculos[modo] = v;
    return v;
  }

  function trocarModo(a, modo) {
    a.modo = modo;
    a.snap = true;
    for (const [k, v] of Object.entries(a.veiculos)) v.visible = k === modo;
    if (modo && modo !== 'carga') veiculo(a, modo).visible = true;
    a.carga.visible = modo === 'carga';
    if (!modo) return;
    const m = modo === 'carga' ? null : med[modo];
    const [sx, sy, sz] = m ? [m.x, m.y, m.z] : a.carga.userData.tamanho;
    const base = modo === 'navio' ? -AFUNDAR * sy : 0;
    a.alvo3d.scale.set(sx * 1.25, sy * 1.2, sz * 1.25);
    a.alvo3d.position.y = base + sy / 2;
    a.halo.scale.setScalar(HALO[modo]);
    const topo = modo === 'carga' ? a.carga.userData.altura : sy * (modo === 'navio' ? 1 - AFUNDAR : 1);
    a.pin.position.y = topo + 2.5;
  }

  const _t = new THREE.Vector3();

  function posicionar(a) {
    const { e, est } = a;
    const vagaDe = (tipo) => mundo.vaga(tipo, a.vaga, e.origem);
    let modo = null, pos = null, rotY = 0, pitch = 0;
    switch (est.etapa) {
      case 'aguardando':
        ({ pos, rotY } = vagaDe(e.modal === 'AIR' ? 'cargaOrigem' : 'patioOrigem'));
        modo = 'carga';
        break;
      case 'preparacao':
        ({ pos, rotY } = vagaDe('fornecedorSP'));
        modo = 'carga';
        break;
      case 'transito': {
        const p = limitar(est.progresso, 0, 1);
        if (e.modal === 'SEA') {
          const c = mundo.rotas.mar[e.origem];
          pos = c.getPointAt(p);
          c.getTangentAt(p, _t);
          const lado = ((a.vaga % 3) - 1) * 8 * Math.sin(Math.PI * p); // navios na mesma rota não se sobrepõem
          pos.x += -_t.z * lado;
          pos.z += _t.x * lado;
          modo = 'navio';
        } else {
          const c = mundo.rotas.ar[e.origem];
          pos = c.getPointAt(p);
          c.getTangentAt(p, _t);
          pitch = -Math.atan2(_t.y, Math.hypot(_t.x, _t.z)) * 0.6;
          modo = 'aviao';
        }
        rotY = Math.atan2(_t.x, _t.z);
        break;
      }
      case 'atracado':
        ({ pos, rotY } = vagaDe(e.modal === 'SEA' ? 'berco' : 'aviao'));
        modo = e.modal === 'SEA' ? 'navio' : 'aviao';
        break;
      case 'alfandega':
        ({ pos, rotY } = vagaDe(e.modal === 'SEA' ? 'alfandega' : 'cargaAerea'));
        modo = 'carga';
        break;
      case 'rodoviario': {
        const c = mundo.rotas.estrada[e.modal === 'RODO' ? 'sp' : e.modal === 'SEA' ? 'porto' : 'aeroporto'];
        const p = limitar(est.progresso, 0, 1);
        pos = c.getPointAt(p);
        c.getTangentAt(p, _t);
        pos.x += -_t.z * 1.8; // mão direita
        pos.z += _t.x * 1.8;
        rotY = Math.atan2(_t.x, _t.z);
        modo = 'carreta';
        break;
      }
      case 'recebimento':
        ({ pos, rotY } = vagaDe('doca'));
        modo = 'carreta';
        break;
      default:
        modo = null;
    }
    if (modo !== a.modo) trocarModo(a, modo);
    if (a.rastro) a.rastro.visible = modo === 'navio' && est.etapa === 'transito';
    if (modo === 'carga') {
      // pilhas vizinhas no mesmo pátio: etiquetas em alturas diferentes para não se cobrirem
      a.pin.position.y = a.carga.userData.altura + 2.5 + (a.vaga % 3) * 3.2;
    }
    if (pos) a.alvo.pos.copy(pos);
    a.alvo.rotY = rotY;
    a.alvo.pitch = pitch;
    a.raiz.visible = !!modo && !a.filtrado;

    let dias;
    if (e.tipo === 'estimado') dias = `~${Math.max(0, Math.round(est.diasEstoque))}d`;
    else if (est.etapa === 'armazenado') dias = '✓';
    else dias = `${Math.max(0, Math.ceil(est.diasEstoque - 0.05))}d`;
    if (dias !== a.textoDias) {
      a.el.querySelector('em').textContent = dias;
      a.textoDias = dias;
    }
  }

  function chaveVaga(a) {
    const { e, est } = a;
    switch (est.etapa) {
      case 'aguardando': return `${e.modal === 'AIR' ? 'cargaOrigem' : 'patioOrigem'}:${e.origem}`;
      case 'preparacao': return 'fornecedorSP';
      case 'transito': return `${e.modal}:${e.origem}`;
      case 'atracado': return e.modal === 'SEA' ? 'berco' : 'aviao';
      case 'alfandega': return e.modal === 'SEA' ? 'alfandega' : 'cargaAerea';
      case 'recebimento': return 'doca';
      default: return null;
    }
  }

  // ordem estável para distribuir as vagas: quem entra antes no estoque fica na frente
  const ordenados = [...lista].sort((x, y) => dataEstoque(x.e) - dataEstoque(y.e) || x.id.localeCompare(y.id));

  return {
    lista,
    porId,
    grupo,

    /** Recalcula onde cada embarque está na data t (em dias). */
    atualizar(t) {
      for (const a of lista) a.est = estadoDe(a.e, t);
      const filas = {};
      for (const a of ordenados) {
        const k = chaveVaga(a);
        a.vaga = k ? (filas[k] = (filas[k] ?? -1) + 1) : 0;
      }
      for (const a of lista) posicionar(a);
    },

    animar(dt, tempo, camera) {
      const k = 1 - Math.exp(-dt * 5);
      for (const a of lista) {
        if (!a.raiz.visible) continue;
        const r = a.raiz;
        if (a.snap || r.position.distanceToSquared(a.alvo.pos) > 260 * 260) {
          r.position.copy(a.alvo.pos);
          r.rotation.y = a.alvo.rotY;
          a.snap = false;
        } else {
          r.position.lerp(a.alvo.pos, k);
          r.rotation.y = anguloLerp(r.rotation.y, a.alvo.rotY, k);
        }
        if (a.modo === 'navio') {
          const n = a.veiculos.navio;
          n.position.y = -AFUNDAR * med.navio.y + Math.sin(tempo * 1.2 + a.fase) * 0.2;
          n.rotation.z = Math.sin(tempo * 0.9 + a.fase) * 0.014;
        } else if (a.modo === 'aviao') {
          const av = a.veiculos.aviao;
          av.rotation.x += (a.alvo.pitch - av.rotation.x) * k;
          // em voo, o avião balança de leve (mesmo com o tempo parado)
          const voando = a.est.etapa === 'transito';
          av.position.y = voando ? Math.sin(tempo * 0.8 + a.fase) * 0.7 : 0;
          av.rotation.z = voando ? Math.sin(tempo * 0.55 + a.fase) * 0.05 : 0;
        }
        if (a.status === 'atrasado') a.halo.material.opacity = 0.55 + 0.35 * Math.sin(tempo * 4 + a.fase);
        const compacto = camera.position.distanceTo(r.position) > 520;
        if (compacto !== a.compacto) {
          a.el.classList.toggle('compacto', compacto);
          a.compacto = compacto;
        }
      }
    },

    /** Mostra só os embarques que passam no filtro. */
    filtrar(passa) {
      for (const a of lista) {
        a.filtrado = !passa(a);
        a.raiz.visible = !!a.modo && !a.filtrado;
        if (a.raiz.visible && a.snap) a.raiz.position.copy(a.alvo.pos);
      }
    },

    /** Alvos de clique dos atores visíveis (caixas invisíveis, mais leves que os modelos). */
    alvosClique() {
      return lista.filter((a) => a.raiz.visible).map((a) => a.alvo3d);
    },

    objetoVisivel(a) {
      if (!a?.modo) return null;
      return a.modo === 'carga' ? a.carga : a.veiculos[a.modo];
    },

    marcar(a, classe, ligado) {
      a?.el.classList.toggle(classe, ligado);
    },

    /** Leva todos direto para o lugar (sem deslizar), por exemplo ao abrir numa data escolhida. */
    posicionarJa() {
      for (const a of lista) a.snap = true;
    },
  };
}

function anguloLerp(a, b, k) {
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return a + d * k;
}
