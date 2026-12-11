// DADOS DE EXEMPLO.
// Fornecedores, PNs e formatos de OC/invoice vêm dos documentos do MRP (Mapeamento do MRP Atual),
// mas as datas, quantidades e combinações são inventadas e recalculadas a partir de hoje,
// para o mundo sempre ter navios no mar, cargas na alfândega e caminhões na estrada.
// Quando os dados reais chegarem (OCs, invoices e marcos do PeopleSoft), este arquivo é trocado
// por um leitor que devolve a mesma estrutura de "embarques".

import { aleatorio } from './util.js';

export const MARCOS_IMPORTACAO = [
  ['EMB', 'Embarque'],
  ['TRANS', 'Transporte'],
  ['RETCN', 'Retenção de conhecimento'],
  ['DTA', 'D.T.A.'],
  ['DAP', 'D.A.P.'],
  ['PGIMP', 'Pagamento de impostos'],
  ['REGDI', 'Registro da DI'],
  ['DESEM', 'Desembaraço'],
  ['CHEGA', 'Chegada na HPE'],
  ['ENTRA', 'Armazenagem'],
];

export const MARCOS_NACIONAL = [
  ['OC', 'Emissão da OC'],
  ['NF', 'Faturamento e saída (NF)'],
  ['CHEGA', 'Chegada na HPE'],
  ['ENTRA', 'Armazenagem'],
];

// Dias entre um marco e o seguinte, depois do trânsito internacional (TRANS).
// Marítimo segue o exemplo da invoice 7ABN1SP48-17; aéreo segue os LTs da Kona Trading.
const APOS_TRANS = {
  SEA: [5, 3, 1, 11, 6, 3, 2, 6],
  AIR: [2, 1, 1, 4, 2, 1, 1, 3],
};

// Dias de trânsito (EMB até TRANS) por origem e modal.
export const TRANSITO = {
  JP: { SEA: 38, AIR: 3 },
  TH: { SEA: 34, AIR: 3 },
  IN: { SEA: 30, AIR: 3 },
  EU: { SEA: 22, AIR: 2 },
  US: { SEA: 19, AIR: 3 },
};

export const FORNECEDORES = {
  MMCJ: {
    codigo: '022692', nome: 'Mitsubishi Motors Corporation', curto: 'MMC Japão', origem: 'JP',
    oc: (n) => `4MBP${660 + n}V`, invoice: (n) => `US${520 + n}`,
    itens: [['1505A602', 'TUBO, ADMISSÃO AR'], ['MZ691140', 'FILTRO, ÓLEO LUBRIFICANTE MOTOR'], ['1000D103', 'MOTOR CJ, PARCIAL - 4N15'],
      ['MN101317HA', 'AIR BAG CJ'], ['1770A338', 'FILTRO, COMBUSTÍVEL'], ['8638A494'], ['8310A059'], ['6400L126'], ['2920A519'],
      ['26060WB10P'], ['1370B777'], ['MB485328'], ['6400J532']],
  },
  SZJ: {
    codigo: '009119', nome: 'Suzuki Motor Corporation', curto: 'Suzuki Japão', origem: 'JP',
    oc: (n) => `J9400${8460 + n}S`, invoice: (n) => `SJ${2610 + n}`,
    itens: [['12100-54880-000'], ['18213-76J01-000'], ['15100-78R13-000'], ['48810-78R10-000'], ['00243-BPA00-000', 'MÓDULO, REBATIMENTO INCLINAÇÃO']],
  },
  MMTH: {
    codigo: '', nome: 'Mitsubishi Motors Thailand', curto: 'MMTH Tailândia', origem: 'TH',
    oc: (n) => `4MB${2860 + n}V`, invoice: (n) => `TH${7100 + n}`,
    itens: [['1005D192', 'CABEÇOTE CJ, MOTOR'], ['82301A030P', 'VIDRO, PORTA TRAS, LE'], ['MZ331556'], ['38300A090P'], ['92480A040P'],
      ['62500A050P'], ['26120W090P'], ['41011A020P'], ['8639A284']],
  },
  SZI: {
    codigo: '', nome: 'Suzuki Índia', curto: 'Suzuki Índia', origem: 'IN',
    oc: (n) => `M93000${30 + n}S`, invoice: (n) => `IN${4400 + n}`,
    itens: [['37990M58U10-000'], ['36751M58UA0-000']],
  },
  SZE: {
    codigo: '', nome: 'Suzuki Europa', curto: 'Suzuki Europa', origem: 'EU',
    oc: (n) => `E9400${7720 + n}S`, invoice: (n) => `EU${3300 + n}`,
    itens: [['41602-54PA0-000'], ['15100-61ME0-000']],
  },
  KONA: {
    codigo: '017237', nome: 'Kona Trading Inc.', curto: 'Kona Trading', origem: 'US',
    oc: (n) => `REV00${23140 + n}`, invoice: (n) => `KT${880 + n}`,
    itens: [['CD150291', 'ELEMENTO, FILTRANTE FILTRO COMBUSTÍVEL'], ['MD031805', 'FILTRO, ÓLEO (família MZ691140)'], ['MD352627', 'FILTRO, ÓLEO (família MZ691140)']],
  },
  MMCI: {
    codigo: '000003', nome: 'MMC Inc.', curto: 'MMC Inc.', origem: 'US',
    oc: (n) => `MZR0${40 + n}/26`, invoice: (n) => `MI${150 + n}`,
    itens: [['MD360935', 'FILTRO, ÓLEO (família MZ691140)'], ['CDPA0467', 'FILTRO, ÓLEO (família MZ691140)'], ['MZ690115']],
  },
  DALGAS: {
    codigo: '000148R', nome: 'Dalgas Ind. e Com. de Eq. Automotivos', curto: 'Dalgas (SP)', origem: 'SP',
    oc: (n) => `REV00${22575 + n}`,
    itens: [['CA542247', 'SENSOR, ESTACIONAMENTO'], ['CAPA3114', 'FILTRO, COMBUSTÍVEL MOTOR - 4N'], ['CAPA1497', 'PAINEL, DIANTEIRO - C/ECOAT']],
  },
  NACB: {
    codigo: '', nome: 'Fornecedor nacional B (exemplo)', curto: 'Fornecedor B (SP)', origem: 'SP',
    oc: (n) => `REV00${22610 + n}`,
    itens: [['CA422135', 'PAINEL, DIANT'], ['CDPA0516', 'FILTRO, ÓLEO (família MZ691140)']],
  },
};

// [fornecedor, modal, dias até o embarque (negativo = já embarcou), linhas, atraso opcional]
const PLANO_IMPORTADOS = [
  ['MMCJ', 'SEA', -92, 5],
  ['MMCJ', 'SEA', -70, 6, { op: 'CHEGA', dias: 2 }],
  ['MMCJ', 'SEA', -52, 7, { op: 'PGIMP', dias: 9 }],
  ['MMCJ', 'SEA', -40, 5],
  ['MMCJ', 'SEA', -28, 8],
  ['MMCJ', 'SEA', -15, 6, { op: 'TRANS', dias: 4 }, 'US501'],
  ['MMCJ', 'SEA', -4, 5],
  ['MMCJ', 'SEA', 6, 4],
  ['MMCJ', 'AIR', -1, 2],
  ['MMCJ', 'AIR', -9, 3, { op: 'PGIMP', dias: 3 }],
  ['SZJ', 'SEA', -33, 4],
  ['SZJ', 'SEA', -10, 3],
  ['SZJ', 'SEA', 9, 3],
  ['SZJ', 'AIR', -5, 2],
  ['MMTH', 'SEA', -45, 5, { op: 'REGDI', dias: 4 }],
  ['MMTH', 'SEA', -20, 4],
  ['MMTH', 'SEA', -6, 6],
  ['MMTH', 'AIR', -2, 2],
  ['SZI', 'SEA', -24, 3],
  ['SZI', 'SEA', 3, 2],
  ['SZE', 'SEA', -30, 3],
  ['SZE', 'SEA', -11, 3, { op: 'TRANS', dias: 6 }],
  ['SZE', 'AIR', -2, 2],
  ['KONA', 'SEA', -26, 3],
  ['KONA', 'SEA', -8, 4],
  ['KONA', 'AIR', -4, 2, { op: 'DESEM', dias: 2 }],
  ['MMCI', 'SEA', -15, 3],
];

// [fornecedor, dias até a chegada na HPE, linhas, atraso opcional]
const PLANO_NACIONAIS = [
  ['DALGAS', -6, 2], ['DALGAS', -1, 3], ['DALGAS', 1, 2], ['DALGAS', 3, 4], ['DALGAS', 12, 2],
  ['NACB', 0, 3], ['NACB', 2, 2], ['NACB', -3, 2, { op: 'CHEGA', dias: 2 }],
];

/**
 * Gera os embarques de exemplo a partir de "hoje" (em dias).
 * Cada embarque é uma invoice (importado), uma OC (nacional) ou um grupo de OCs ainda sem invoice.
 */
export function gerarEmbarques(hoje) {
  const rnd = aleatorio(4779);
  const sorteia = (lista) => lista[Math.floor(rnd() * lista.length)];
  const contador = {};
  const proximo = (chave) => (contador[chave] = (contador[chave] || 0) + 1);
  const embarques = [];

  const linhasDe = (fk, n, base) => {
    const f = FORNECEDORES[fk];
    const ocs = [f.oc(proximo('oc' + fk)), ...(n > 3 ? [f.oc(proximo('oc' + fk))] : [])];
    return Array.from({ length: n }, (_, i) => {
      const [item, desc] = sorteia(f.itens);
      return { oc: ocs[i % ocs.length], linha: base + i * 3 + Math.floor(rnd() * 3), prog: 1, item, desc: desc || '', qtd: 1 + Math.floor(rnd() * (rnd() < 0.3 ? 120 : 24)) };
    });
  };

  for (const [fk, modal, emb, nLinhas, atraso, codigoFixo] of PLANO_IMPORTADOS) {
    const f = FORNECEDORES[fk];
    const transito = TRANSITO[f.origem][modal];
    const datas = [hoje + emb, hoje + emb + transito];
    for (const d of APOS_TRANS[modal]) datas.push(datas[datas.length - 1] + d);
    const marcos = MARCOS_IMPORTACAO.map(([op, desc], i) => ({ op, desc, inicial: datas[i], atual: datas[i] }));
    aplicarAtraso(marcos, atraso);
    const linhas = codigoFixo === 'US501'
      ? [41, 41, 41, 41].map((linha, i) => ({ oc: '4MBP601V', linha, prog: 4 + i, item: '1000D103', desc: 'MOTOR CJ, PARCIAL - 4N15', qtd: [5, 5, 4, 5][i] }))
        .concat(linhasDe(fk, 2, 10))
      : linhasDe(fk, nLinhas, 1 + Math.floor(rnd() * 60));
    embarques.push({
      id: `${fk}-${modal}-${emb}`,
      tipo: 'invoice',
      codigo: codigoFixo || f.invoice(proximo('inv' + fk)),
      modal,
      tipoPedido: modal === 'SEA' ? 'ACO' : 'AEO',
      fornecedor: fk,
      origem: f.origem,
      marcos,
      linhas,
    });
  }

  for (const [fk, chegada, nLinhas, atraso] of PLANO_NACIONAIS) {
    const f = FORNECEDORES[fk];
    const datas = [hoje + chegada - 15, hoje + chegada - 2, hoje + chegada, hoje + chegada + 1];
    const marcos = MARCOS_NACIONAL.map(([op, desc], i) => ({ op, desc, inicial: datas[i], atual: datas[i] }));
    aplicarAtraso(marcos, atraso);
    const linhas = linhasDe(fk, nLinhas, 1).map((l, i) => ({ ...l, linha: i + 1 }));
    embarques.push({
      id: `${fk}-RODO-${chegada}`,
      tipo: 'oc',
      codigo: linhas[0].oc,
      modal: 'RODO',
      tipoPedido: 'NAC',
      fornecedor: fk,
      origem: 'SP',
      marcos,
      linhas,
    });
  }

  // OCs sem invoice: a data é só a previsão que o MRP calcula (entrega da OC + LT).
  const semInvoice = {
    MMCJ: [['4MBP614V', 102, 4, 32], ['4MBP621V', 47, 8, 83], ['4MBP650V', 1, 15, 83], ['4MBP640V', 13, 23, 83], ['4MBP630V', 79, 22, 83]],
    MMTH: [['4MB2899V', 12, 6, 61], ['4MB2899V', 15, 10, 61]],
    SZJ: [['J94008499S', 3, 4, 70]],
    KONA: [['REV0023199', 2, 30, 40]],
  };
  for (const [fk, lista] of Object.entries(semInvoice)) {
    const f = FORNECEDORES[fk];
    const linhas = lista.map(([oc, linha, qtd, dias], i) => {
      const [item, desc] = fk === 'MMCJ' ? ['1000D103', 'MOTOR CJ, PARCIAL - 4N15'] : f.itens[i % f.itens.length];
      return { oc, linha, prog: 1, item, desc: desc || '', qtd, previsao: hoje + dias };
    });
    const ultima = Math.max(...linhas.map((l) => l.previsao));
    embarques.push({
      id: `${fk}-SEM-INVOICE`,
      tipo: 'estimado',
      codigo: `${linhas.length} OC${linhas.length > 1 ? 's' : ''} sem invoice`,
      modal: 'SEA',
      tipoPedido: 'ACO',
      fornecedor: fk,
      origem: f.origem,
      marcos: [{ op: 'ENTRA', desc: 'Armazenagem (previsão calculada pelo MRP)', inicial: ultima, atual: ultima }],
      linhas,
    });
  }

  return embarques;
}

function aplicarAtraso(marcos, atraso) {
  if (!atraso) return;
  const i = marcos.findIndex((m) => m.op === atraso.op);
  for (let k = i; k < marcos.length; k++) marcos[k].atual += atraso.dias;
}
