// Interface (HUD): indicadores, busca, filtros, lista de pedidos por etapa, painel de detalhes,
// painel das instalações, linha do tempo e atalhos de câmera.

import { ETAPAS, STATUS, MODAIS, marco, atrasoDias, descricaoAgora } from './logistica.js';
import { FORNECEDORES } from './dados-exemplo.js';
import { ORIGENS } from './mundo.js';
import { localDe } from './atores.js';
import { ICONES, iconeDoEmbarque } from './icones.js';
import { DIA_MS, fmtData, fmtDataCurta, plural } from './util.js';

const $ = (s, raiz = document) => raiz.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const normalizar = (s) => String(s ?? '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

const NOME_ORIGEM = { ...Object.fromEntries(Object.entries(ORIGENS).map(([k, o]) => [k, o.nome])), SP: 'Brasil (SP)' };

const LOCAIS = {
  porto: { nome: 'Porto de Santos', sub: 'Chegada marítima, descarga e desembaraço', icone: ICONES.ancora },
  aeroporto: { nome: 'Aeroporto de Viracopos', sub: 'Chegada aérea, terminal de carga e desembaraço', icone: ICONES.AIR },
  hpe: { nome: 'HPE · CD Catalão', sub: 'Recebimento e armazenagem das peças', icone: ICONES.estoque },
  sp: { nome: 'São Paulo', sub: 'Fornecedores nacionais', icone: ICONES.RODO },
};
const nomeLocal = (k) => LOCAIS[k]?.nome ?? (k.startsWith('origem:') ? NOME_ORIGEM[k.slice(7)] : k);

const GRUPOS = [
  { etapas: ['aguardando', 'preparacao'], nome: 'Aguardando embarque / no fornecedor' },
  { etapas: ['transito'], nome: 'Em trânsito internacional' },
  { etapas: ['atracado'], nome: 'Descarregando no Brasil' },
  { etapas: ['alfandega'], nome: 'Desembaraço aduaneiro' },
  { etapas: ['rodoviario'], nome: 'Na estrada para Catalão' },
  { etapas: ['recebimento'], nome: 'Recebimento no CD' },
  { etapas: ['armazenado'], nome: 'Armazenados nos últimos 30 dias' },
];

const ativo = (a) => a.est.etapa !== 'armazenado';
const RAPIDOS = {
  mar: { nome: 'No mar', icone: ICONES.SEA, teste: (a) => a.est.etapa === 'transito' && a.e.modal === 'SEA' },
  ar: { nome: 'No ar', icone: ICONES.AIR, teste: (a) => a.est.etapa === 'transito' && a.e.modal === 'AIR' },
  alfandega: { nome: 'Na alfândega', icone: ICONES.alfandega, teste: (a) => a.est.etapa === 'atracado' || a.est.etapa === 'alfandega' },
  estrada: { nome: 'Na estrada', icone: ICONES.RODO, teste: (a) => a.est.etapa === 'rodoviario' },
  semana: { nome: 'Entram em 7 dias', icone: ICONES.relogio, teste: (a) => a.e.tipo !== 'estimado' && ativo(a) && a.est.diasEstoque <= 7 },
  atrasados: { nome: 'Atrasados', icone: ICONES.alerta, teste: (a) => a.status === 'atrasado' && ativo(a), alerta: true },
};

const SEQUENCIA = {
  importado: ['aguardando', 'transito', 'atracado', 'alfandega', 'rodoviario', 'recebimento', 'armazenado'],
  nacional: ['preparacao', 'rodoviario', 'recebimento', 'armazenado'],
};

export function criarInterface({ hoje, inicio, fim, atores, cameras, acoes }) {
  const filtros = { busca: '', modal: new Set(), status: new Set(), origem: new Set(), rapido: null };
  const ui = { t: hoje, selecionado: null, local: null, seguindo: false, assinaturaLista: '' };

  // texto de busca de cada embarque (código, fornecedor, OCs, PNs e descrições)
  for (const a of atores.lista) {
    const f = FORNECEDORES[a.e.fornecedor];
    a.textoBusca = normalizar([
      a.e.codigo, a.e.fornecedor, f.nome, f.curto, f.codigo, NOME_ORIGEM[a.e.origem], MODAIS[a.e.modal].nome, a.e.tipoPedido,
      ...a.e.linhas.flatMap((l) => [l.oc, l.item, l.desc]),
    ].join(' '));
  }

  const passa = (a) => {
    if (filtros.modal.size && !filtros.modal.has(a.e.modal)) return false;
    if (filtros.status.size && !filtros.status.has(a.status)) return false;
    if (filtros.origem.size && !filtros.origem.has(a.e.origem)) return false;
    if (filtros.rapido && !RAPIDOS[filtros.rapido].teste(a)) return false;
    if (filtros.busca && !filtros.busca.split(/\s+/).every((p) => a.textoBusca.includes(p))) return false;
    return true;
  };

  // ---------- Indicadores ----------
  const kpis = $('#kpis');
  kpis.innerHTML = Object.entries(RAPIDOS).map(([k, r]) => `
    <button class="kpi ${r.alerta ? 'alerta' : ''}" data-rapido="${k}" title="Filtrar: ${esc(r.nome)}">
      <span class="kpi-ico">${r.icone}</span><b data-n>0</b><small>${esc(r.nome)}</small>
    </button>`).join('');
  kpis.addEventListener('click', (ev) => {
    const b = ev.target.closest('[data-rapido]');
    if (!b) return;
    filtros.rapido = filtros.rapido === b.dataset.rapido ? null : b.dataset.rapido;
    aplicarFiltros();
  });

  // ---------- Filtros ----------
  const chips = (grupo, itens) => itens.map(([v, nome, extra = '']) =>
    `<button class="chip" data-grupo="${grupo}" data-valor="${v}">${extra}${esc(nome)}</button>`).join('');
  $('#filtros').innerHTML = `
    <div class="linha-chips">${chips('modal', Object.entries(MODAIS).map(([k, m]) => [k, m.nome, ICONES[k]]))}</div>
    <div class="linha-chips">${chips('status', Object.entries(STATUS).map(([k, s]) => [k, s.nome, `<span class="bolinha" style="background:${s.cor}"></span>`]))}</div>
    <div class="linha-chips">${chips('origem', Object.entries(NOME_ORIGEM).map(([k, n]) => [k, n]))}</div>`;
  $('#filtros').addEventListener('click', (ev) => {
    const b = ev.target.closest('.chip');
    if (!b) return;
    const s = filtros[b.dataset.grupo];
    s.has(b.dataset.valor) ? s.delete(b.dataset.valor) : s.add(b.dataset.valor);
    aplicarFiltros();
  });
  const busca = $('#busca');
  busca.addEventListener('input', () => {
    filtros.busca = normalizar(busca.value.trim());
    aplicarFiltros();
  });
  $('#limpar-filtros').addEventListener('click', () => {
    filtros.modal.clear(); filtros.status.clear(); filtros.origem.clear();
    filtros.rapido = null; filtros.busca = ''; busca.value = '';
    aplicarFiltros();
  });

  function aplicarFiltros() {
    for (const b of document.querySelectorAll('#filtros .chip')) b.classList.toggle('ativo', filtros[b.dataset.grupo].has(b.dataset.valor));
    for (const b of kpis.querySelectorAll('.kpi')) b.classList.toggle('ativo', filtros.rapido === b.dataset.rapido);
    const algum = filtros.modal.size || filtros.status.size || filtros.origem.size || filtros.rapido || filtros.busca;
    $('#limpar-filtros').hidden = !algum;
    acoes.filtrar(passa);
    ui.assinaturaLista = '';
    atualizar(ui.t);
  }

  // ---------- Lista ----------
  const lista = $('#lista');
  lista.addEventListener('click', (ev) => {
    const b = ev.target.closest('[data-id]');
    if (b) acoes.selecionar(atores.porId.get(b.dataset.id));
  });

  function diasTexto(a) {
    const d = a.est.diasEstoque;
    if (a.e.tipo === 'estimado') return [`~${Math.max(0, Math.round(d))}`, 'dias (MRP)'];
    if (a.est.etapa === 'armazenado') return ['✓', 'no estoque'];
    const n = Math.max(0, Math.ceil(d - 0.05));
    return n === 0 ? ['hoje', 'entra'] : [String(n), n === 1 ? 'dia' : 'dias'];
  }

  function itemHTML(a) {
    const f = FORNECEDORES[a.e.fornecedor];
    const [n, u] = diasTexto(a);
    const titulo = a.e.tipo === 'estimado' ? 'OCs sem invoice' : a.e.codigo;
    const sel = ui.selecionado === a ? 'selecionado' : '';
    return `<button class="item st-${a.status} ${sel}" data-id="${esc(a.id)}">
      <span class="item-ico">${iconeDoEmbarque(a.e)}</span>
      <span class="item-txt">
        <span class="item-titulo"><b>${esc(titulo)}</b><span class="tag">${esc(a.e.tipoPedido)}</span></span>
        <small>${esc(f.curto)} · ${plural(a.e.linhas.length, 'linha', 'linhas')}</small>
        <em>${esc(descricaoAgora(a.e, a.est))}</em>
      </span>
      <span class="item-dias"><b>${n}</b><small>${u}</small></span>
    </button>`;
  }

  function renderizarLista(visiveis) {
    const assinatura = visiveis.map((a) => `${a.id}:${a.est.etapa}:${diasTexto(a)[0]}:${Math.round(a.est.progresso * 20)}`).join('|') + (ui.selecionado?.id ?? '');
    if (assinatura === ui.assinaturaLista) return;
    ui.assinaturaLista = assinatura;
    const html = GRUPOS.map((g) => {
      const itens = visiveis
        .filter((a) => g.etapas.includes(a.est.etapa))
        .filter((a) => a.est.etapa !== 'armazenado' || ui.t - marco(a.e, 'ENTRA').atual <= 30)
        .sort((x, y) => (g.etapas[0] === 'armazenado' ? y.est.diasEstoque - x.est.diasEstoque : x.est.diasEstoque - y.est.diasEstoque));
      if (!itens.length) return '';
      return `<section class="grupo"><h4>${esc(g.nome)}<span>${itens.length}</span></h4>${itens.map(itemHTML).join('')}</section>`;
    }).join('');
    lista.innerHTML = html || '<p class="vazio">Nenhum pedido com esses filtros.</p>';
  }

  // ---------- Painel de detalhes ----------
  const painel = $('#detalhe');
  painel.addEventListener('click', (ev) => {
    const b = ev.target.closest('[data-acao], [data-id]');
    if (!b) return;
    if (b.dataset.id) return acoes.selecionar(atores.porId.get(b.dataset.id));
    const acao = b.dataset.acao;
    if (acao === 'fechar') { acoes.selecionar(null); fecharPainel(); }
    if (acao === 'focar' && ui.selecionado) acoes.focar(ui.selecionado);
    if (acao === 'seguir') { ui.seguindo = !ui.seguindo; acoes.seguir(ui.seguindo); renderizarPainel(); }
    if (acao === 'ir-local') acoes.local(b.dataset.local);
  });

  function fecharPainel() {
    ui.selecionado = null;
    ui.local = null;
    ui.seguindo = false;
    acoes.seguir(false);
    painel.hidden = true;
    document.body.classList.remove('com-detalhe');
    ui.assinaturaLista = '';
    renderizarLista(atores.lista.filter((a) => !a.filtrado));
  }

  function etapasHTML(a) {
    if (a.e.tipo === 'estimado') {
      return '<p class="nota">Estas OCs ainda não têm invoice. A data é a previsão do MRP (entrega da OC + lead time) e vira um embarque quando o fornecedor faturar.</p>';
    }
    const seq = a.e.modal === 'RODO' ? SEQUENCIA.nacional : SEQUENCIA.importado;
    const atual = seq.indexOf(a.est.etapa);
    return `<ol class="etapas">${seq.map((k, i) => `<li class="${i < atual ? 'feita' : i === atual ? 'atual' : ''}"><span></span><small>${esc(ETAPAS[k].curto)}</small></li>`).join('')}</ol>`;
  }

  function marcosHTML(a) {
    const t = ui.t;
    const proximo = a.est.proximo?.op;
    return `<table class="tabela marcos">
      <thead><tr><th>Marco</th><th>Prev. inicial</th><th>Prev. atual</th><th></th></tr></thead>
      <tbody>${a.e.marcos.map((m) => {
        const delta = Math.round(m.atual - m.inicial);
        const feito = a.e.tipo !== 'estimado' && m.atual <= t;
        return `<tr class="${feito ? 'feito' : ''} ${m.op === proximo ? 'proximo' : ''}">
          <td><span class="check">${feito ? '✓' : ''}</span>${esc(m.desc)}</td>
          <td>${fmtDataCurta(m.inicial)}</td>
          <td>${fmtDataCurta(m.atual)}</td>
          <td>${delta > 0 ? `<span class="delta">+${delta}d</span>` : ''}</td>
        </tr>`;
      }).join('')}</tbody></table>`;
  }

  function linhasHTML(a) {
    const termos = filtros.busca ? filtros.busca.split(/\s+/) : [];
    const estimado = a.e.tipo === 'estimado';
    return `<table class="tabela linhas">
      <thead><tr><th>OC</th><th>Ln</th><th>Item</th><th>Descrição</th><th>Qtd</th>${estimado ? '<th>Prev.</th>' : ''}</tr></thead>
      <tbody>${a.e.linhas.map((l) => {
        const casa = termos.length && termos.every((p) => normalizar(`${l.oc} ${l.item} ${l.desc}`).includes(p));
        return `<tr class="${casa ? 'casa' : ''}"><td>${esc(l.oc)}</td><td>${l.linha}${l.prog > 1 ? `/${l.prog}` : ''}</td><td class="pn">${esc(l.item)}</td>
          <td>${esc(l.desc || '—')}</td><td class="num">${l.qtd}</td>${estimado ? `<td>${fmtDataCurta(l.previsao)}</td>` : ''}</tr>`;
      }).join('')}</tbody></table>`;
  }

  function detalheHTML(a) {
    const e = a.e;
    const f = FORNECEDORES[e.fornecedor];
    const atraso = atrasoDias(e);
    const entra = marco(e, 'ENTRA').atual;
    const tipo = e.tipo === 'invoice' ? 'Invoice' : e.tipo === 'oc' ? 'OC nacional' : 'Previsão do MRP';
    const d = a.est.diasEstoque;
    const rel = a.est.etapa === 'armazenado' ? `entrou há ${plural(Math.max(0, Math.floor(-d)), 'dia', 'dias')}`
      : d < 1 ? 'entra hoje' : `daqui a ${plural(Math.ceil(d - 0.05), 'dia', 'dias')}`;
    const faixa = a.est.etapa === 'armazenado' ? '' : `<span class="faixa">QO ${esc(a.est.faixa)}</span>`;
    return `
      <div class="det-topo">
        <div class="det-ico st-${a.status}">${iconeDoEmbarque(e)}</div>
        <div class="det-titulo">
          <small>${tipo} · ${esc(MODAIS[e.modal].nome)} (${esc(e.tipoPedido)})</small>
          <h2>${esc(e.tipo === 'estimado' ? `${e.linhas.length} OCs sem invoice` : e.codigo)}</h2>
          <p>${esc(f.nome)}${f.codigo ? ` · ${esc(f.codigo)}` : ''} · ${esc(NOME_ORIGEM[e.origem])}</p>
        </div>
        <button class="btn-icone" data-acao="fechar" title="Fechar">${ICONES.fechar}</button>
      </div>
      <div class="det-status">
        <span class="pill st-${a.status}">${esc(STATUS[a.status].nome)}${atraso > 0 ? ` · +${atraso} dias` : ''}</span>
        ${faixa}
      </div>
      <div class="det-chegada">
        <div><small>${e.tipo === 'estimado' ? 'Previsão de chegada ao estoque' : 'Entrada no estoque'}</small><b>${fmtData(entra)}</b></div>
        <span>${rel}</span>
      </div>
      <div class="det-agora">
        <small>Onde está agora</small>
        <p><b>${esc(ETAPAS[a.est.etapa].nome)}</b> · ${esc(descricaoAgora(e, a.est))}</p>
      </div>
      ${etapasHTML(a)}
      <div class="det-acoes">
        <button class="btn" data-acao="focar">${ICONES.busca}Mostrar no mapa</button>
        <button class="btn ${ui.seguindo ? 'ativo' : ''}" data-acao="seguir" ${a.est.etapa === 'armazenado' ? 'disabled' : ''}>${ICONES.seguir}${ui.seguindo ? 'Seguindo' : 'Seguir'}</button>
      </div>
      <h3>Marcos</h3>
      ${marcosHTML(a)}
      <h3>Linhas (${e.linhas.length})</h3>
      ${linhasHTML(a)}`;
  }

  function localHTML(chave) {
    const info = LOCAIS[chave] ?? { nome: nomeLocal(chave), sub: 'Origem dos fornecedores', icone: ICONES.SEA };
    const todos = atores.lista;
    const aqui = todos.filter((a) => localDe(a.e, a.est) === chave);
    let secoes = [];
    if (chave === 'hpe') {
      secoes = [
        ['Na doca agora', aqui.filter((a) => a.est.etapa === 'recebimento')],
        ['Chegam nos próximos 7 dias', todos.filter((a) => a.e.tipo !== 'estimado' && ativo(a) && a.est.etapa !== 'recebimento' && a.est.diasEstoque <= 7)],
        ['Armazenados nos últimos 30 dias', aqui.filter((a) => a.est.etapa === 'armazenado' && ui.t - marco(a.e, 'ENTRA').atual <= 30)],
      ];
    } else if (chave === 'porto' || chave === 'aeroporto') {
      const modal = chave === 'porto' ? 'SEA' : 'AIR';
      secoes = [
        [modal === 'SEA' ? 'Navios atracados' : 'Aviões em solo', aqui.filter((a) => a.est.etapa === 'atracado')],
        ['No desembaraço', aqui.filter((a) => a.est.etapa === 'alfandega')],
        ['Chegando', todos.filter((a) => a.e.modal === modal && a.est.etapa === 'transito').sort((x, y) => y.est.progresso - x.est.progresso)],
      ];
    } else if (chave === 'sp') {
      secoes = [
        ['No fornecedor', aqui],
        ['Na estrada', todos.filter((a) => a.e.modal === 'RODO' && a.est.etapa === 'rodoviario')],
      ];
    } else {
      const origem = chave.slice(7);
      secoes = [
        ['Aguardando embarque', aqui.filter((a) => a.e.tipo !== 'estimado')],
        ['OCs sem invoice (previsão do MRP)', aqui.filter((a) => a.e.tipo === 'estimado')],
        ['Em trânsito vindo daqui', todos.filter((a) => a.e.origem === origem && a.est.etapa === 'transito')],
      ];
    }
    const fornecedores = chave.startsWith('origem:')
      ? Object.entries(FORNECEDORES).filter(([, f]) => f.origem === chave.slice(7)).map(([, f]) => `<span class="tag">${esc(f.curto)}</span>`).join(' ')
      : '';
    return `
      <div class="det-topo">
        <div class="det-ico">${info.icone}</div>
        <div class="det-titulo"><small>Instalação</small><h2>${esc(info.nome)}</h2><p>${esc(info.sub)}</p></div>
        <button class="btn-icone" data-acao="fechar" title="Fechar">${ICONES.fechar}</button>
      </div>
      ${fornecedores ? `<div class="det-fornecedores">${fornecedores}</div>` : ''}
      <div class="resumo-local">${secoes.map(([n, l]) => `<div><b>${l.length}</b><small>${esc(n)}</small></div>`).join('')}</div>
      ${secoes.map(([n, l]) => l.length ? `<section class="grupo"><h4>${esc(n)}<span>${l.length}</span></h4>${l.map(itemHTML).join('')}</section>` : '').join('')}
      ${secoes.every(([, l]) => !l.length) ? '<p class="vazio">Nenhum pedido aqui nesta data.</p>' : ''}`;
  }

  let assinaturaPainel = '';
  function renderizarPainel(forcar = true) {
    let html = '';
    if (ui.selecionado) {
      const a = ui.selecionado;
      const ass = `${a.id}:${a.est.etapa}:${Math.round(a.est.progresso * 100)}:${Math.floor(ui.t)}:${ui.seguindo}:${filtros.busca}`;
      if (!forcar && ass === assinaturaPainel) return;
      assinaturaPainel = ass;
      html = detalheHTML(a);
    } else if (ui.local) {
      const ass = `L:${ui.local}:${Math.floor(ui.t * 4)}`;
      if (!forcar && ass === assinaturaPainel) return;
      assinaturaPainel = ass;
      html = localHTML(ui.local);
    } else return;
    const rolagem = painel.scrollTop;
    painel.innerHTML = html;
    painel.scrollTop = rolagem;
  }

  // ---------- Linha do tempo ----------
  const slider = $('#slider');
  slider.min = inicio;
  slider.max = fim;
  slider.step = 0.05;
  slider.addEventListener('input', () => acoes.tempo(Number(slider.value)));
  $('#btn-play').addEventListener('click', () => acoes.tocar());
  $('#btn-hoje').addEventListener('click', () => acoes.tempo(hoje, true));
  // velocidade do play em horas por segundo (os botões guardam o número em data-h)
  function definirVelocidade(horas) {
    for (const x of document.querySelectorAll('#velocidades [data-h]')) x.classList.toggle('ativo', Number(x.dataset.h) === horas);
    acoes.velocidade(horas / 24);
  }
  $('#velocidades').addEventListener('click', (ev) => {
    const b = ev.target.closest('[data-h]');
    if (b) definirVelocidade(Number(b.dataset.h));
  });
  const marcas = [-30, -15, 0, 15, 30, 60, 90].filter((d) => hoje + d >= inicio && hoje + d <= fim);
  $('#marcas').innerHTML = marcas.map((d) => {
    const pos = ((hoje + d - inicio) / (fim - inicio)) * 100;
    return `<span style="left:${pos}%" class="${d === 0 ? 'hoje' : ''}">${d === 0 ? 'hoje' : `${d > 0 ? '+' : ''}${d}d`}</span>`;
  }).join('');

  // ---------- Câmeras ----------
  $('#cameras').innerHTML = Object.entries(cameras).map(([k, c]) => `<button data-camera="${k}">${esc(c.nome)}</button>`).join('');
  $('#cameras').addEventListener('click', (ev) => {
    const b = ev.target.closest('[data-camera]');
    if (b) acoes.camera(b.dataset.camera);
  });

  // ---------- Atualização ----------
  function atualizar(t) {
    ui.t = t;
    const contagem = {};
    for (const [k, r] of Object.entries(RAPIDOS)) contagem[k] = atores.lista.filter(r.teste).length;
    for (const b of kpis.querySelectorAll('.kpi')) b.querySelector('[data-n]').textContent = contagem[b.dataset.rapido];
    if (filtros.rapido) acoes.filtrar(passa);
    const visiveis = atores.lista.filter((a) => !a.filtrado);
    $('#contagem').textContent = `${visiveis.filter(ativo).length} de ${atores.lista.filter(ativo).length} em andamento`;
    renderizarLista(visiveis);
    renderizarPainel(false);
    definirTempo(t);
  }

  function definirTempo(t) {
    if (document.activeElement !== slider) slider.value = t;
    const d = new Date(t * DIA_MS);
    $('#data-ref').textContent = d.toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: 'short', year: 'numeric' });
    const rel = Math.round(t - hoje);
    const quando = rel === 0 ? 'hoje' : rel > 0 ? `daqui a ${plural(rel, 'dia', 'dias')}` : `há ${plural(-rel, 'dia', 'dias')}`;
    $('#data-rel').textContent = `${quando} · ${String(d.getHours()).padStart(2, '0')}h`;
    $('#data-rel').classList.toggle('fora', rel !== 0);
    const pct = ((t - inicio) / (fim - inicio)) * 100;
    slider.style.setProperty('--pct', `${pct}%`);
  }

  aplicarFiltros();

  return {
    atualizar,
    definirVelocidade,
    mostrarDetalhe(a) {
      if (ui.selecionado !== a) ui.seguindo = false;
      ui.selecionado = a;
      ui.local = null;
      painel.hidden = false;
      document.body.classList.add('com-detalhe');
      painel.scrollTop = 0;
      renderizarPainel(true);
      ui.assinaturaLista = '';
      renderizarLista(atores.lista.filter((x) => !x.filtrado));
      lista.querySelector('.item.selecionado')?.scrollIntoView({ block: 'nearest' });
    },
    mostrarLocal(chave) {
      ui.selecionado = null;
      ui.seguindo = false;
      ui.local = chave;
      painel.hidden = false;
      document.body.classList.add('com-detalhe');
      painel.scrollTop = 0;
      renderizarPainel(true);
      ui.assinaturaLista = '';
      renderizarLista(atores.lista.filter((x) => !x.filtrado));
    },
    fechar: fecharPainel,
    definirTocando(tocando) {
      $('#btn-play').innerHTML = tocando ? ICONES.pause : ICONES.play;
      $('#btn-play').classList.toggle('ativo', tocando);
      $('#btn-play').title = tocando ? 'Pausar' : 'Reproduzir';
    },
    pararDeSeguir() {
      if (!ui.seguindo) return;
      ui.seguindo = false;
      renderizarPainel(true);
    },
  };
}
