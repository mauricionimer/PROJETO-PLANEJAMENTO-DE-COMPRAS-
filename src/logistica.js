// Regras de "onde está o pedido": a partir dos marcos da invoice (ou da OC nacional)
// e da data de referência, diz em que etapa a carga está e quanto falta para chegar ao estoque.

export const ETAPAS = {
  aguardando: { nome: 'Aguardando embarque', curto: 'Aguardando', ordem: 0 },
  preparacao: { nome: 'Em preparação no fornecedor', curto: 'No fornecedor', ordem: 0 },
  transito: { nome: 'Em trânsito internacional', curto: 'Em trânsito', ordem: 1 },
  atracado: { nome: 'Descarregando no Brasil', curto: 'Descarregando', ordem: 2 },
  alfandega: { nome: 'Desembaraço aduaneiro', curto: 'Alfândega', ordem: 3 },
  rodoviario: { nome: 'Na estrada para Catalão', curto: 'Na estrada', ordem: 4 },
  recebimento: { nome: 'Recebimento no CD', curto: 'Recebimento', ordem: 5 },
  armazenado: { nome: 'Armazenado no estoque', curto: 'Armazenado', ordem: 6 },
};

export const STATUS = {
  ok: { nome: 'No prazo', cor: '#2ecc71' },
  atencao: { nome: 'Atenção', cor: '#f5b041' },
  atrasado: { nome: 'Atrasado', cor: '#ff5a4e' },
  estimado: { nome: 'Data estimada', cor: '#7fb3ff' },
};

export const MODAIS = {
  SEA: { nome: 'Marítimo', tipo: 'ACO' },
  AIR: { nome: 'Aéreo', tipo: 'AEO' },
  RODO: { nome: 'Rodoviário', tipo: 'Nacional' },
};

export const marco = (e, op) => e.marcos.find((m) => m.op === op);

/** Data em que a carga entra no estoque (marco ENTRA, previsão atual). */
export const dataEstoque = (e) => marco(e, 'ENTRA').atual;

/** Dias de atraso: previsão atual da armazenagem menos a previsão inicial. */
export const atrasoDias = (e) => {
  const m = marco(e, 'ENTRA');
  return Math.round(m.atual - m.inicial);
};

export function statusDe(e) {
  if (e.tipo === 'estimado') return 'estimado';
  const a = atrasoDias(e);
  if (a > 7) return 'atrasado';
  if (a > 0) return 'atencao';
  return 'ok';
}

/** Faixa de chegada igual à da tela Programação (QO por prazo). */
export function faixaQO(dias) {
  if (dias <= 0) return 'chegou';
  if (dias <= 15) return 'até 15 dias';
  if (dias <= 30) return '16 a 30 dias';
  return 'acima de 30 dias';
}

/**
 * Estado do embarque na data t (em dias).
 * etapa: chave de ETAPAS; progresso: 0..1 dentro da etapa (trânsito e estrada);
 * proximo: o próximo marco ainda não cumprido.
 */
export function estadoDe(e, t) {
  const m = (op) => marco(e, op)?.atual;
  const proximo = e.marcos.find((x) => x.atual > t) || null;
  const diasEstoque = dataEstoque(e) - t;
  const base = { t, proximo, diasEstoque, faixa: faixaQO(diasEstoque), progresso: 0 };

  if (e.tipo === 'estimado') return { ...base, etapa: 'aguardando', proximo: null };

  if (e.modal === 'RODO') {
    if (t < m('NF')) return { ...base, etapa: 'preparacao' };
    if (t < m('CHEGA')) return { ...base, etapa: 'rodoviario', progresso: (t - m('NF')) / Math.max(0.5, m('CHEGA') - m('NF')) };
    if (t < m('ENTRA')) return { ...base, etapa: 'recebimento' };
    return { ...base, etapa: 'armazenado' };
  }

  const emb = m('EMB'), trans = m('TRANS'), desem = m('DESEM'), chega = m('CHEGA'), entra = m('ENTRA');
  if (t < emb) return { ...base, etapa: 'aguardando' };
  if (t < trans) return { ...base, etapa: 'transito', progresso: (t - emb) / (trans - emb) };
  const descarga = e.modal === 'SEA' ? 1.5 : 0.8;
  if (t < Math.min(trans + descarga, desem)) return { ...base, etapa: 'atracado' };
  if (t < desem) return { ...base, etapa: 'alfandega' };
  if (t < chega) return { ...base, etapa: 'rodoviario', progresso: (t - desem) / Math.max(0.5, chega - desem) };
  if (t < entra) return { ...base, etapa: 'recebimento' };
  return { ...base, etapa: 'armazenado' };
}

/** Texto curto do que está acontecendo agora, para o painel e as etiquetas. */
export function descricaoAgora(e, est) {
  const modal = e.modal;
  switch (est.etapa) {
    case 'aguardando':
      if (e.tipo === 'estimado') return 'OCs sem invoice: a data é a previsão calculada pelo MRP';
      return `Carga no ${modal === 'AIR' ? 'aeroporto' : 'porto'} de origem, embarca em ${Math.max(1, Math.ceil(marco(e, 'EMB').atual - est.t))} dias`;
    case 'preparacao': return 'Fornecedor separando e faturando a carga';
    case 'transito': return `${modal === 'SEA' ? 'Navegando' : 'Voando'}: ${Math.round(est.progresso * 100)}% do trajeto`;
    case 'atracado': return modal === 'SEA' ? 'Navio atracado, contêineres descendo' : 'Avião em solo, carga indo ao terminal';
    case 'alfandega': return `Aguardando: ${est.proximo?.desc ?? 'liberação'}`;
    case 'rodoviario': return `Carreta a ${Math.round(est.progresso * 100)}% do caminho até Catalão`;
    case 'recebimento': return 'Na doca do CD: conferência e armazenagem';
    case 'armazenado': return 'Já está no estoque';
    default: return '';
  }
}
