// Ícones em SVG (traço), usados nas etiquetas do mapa e na lista.

const svg = (corpo, cheio = false) =>
  `<svg viewBox="0 0 24 24" aria-hidden="true" class="${cheio ? 'cheio' : ''}">${corpo}</svg>`;

export const ICONES = {
  SEA: svg('<path d="M2.5 15h19l-2.6 5H5.1z"/><path d="M5 15V10h6v5M11 15V7h7v8"/><path d="M14 7V4"/>'),
  AIR: svg('<path d="M21 15.5v-2l-8-5V3.8a1.3 1.3 0 0 0-2.6 0v4.7l-8 5v2l8-2.4v4.4l-2 1.5V21l3.3-.9 3.3.9v-2l-2-1.5v-4.4z"/>', true),
  RODO: svg('<path d="M1.5 6h12.5v10H1.5zM14 9.5h4.2l3.3 3.4V16H14z"/><circle cx="5.5" cy="17.5" r="1.7"/><circle cx="17.5" cy="17.5" r="1.7"/>'),
  caixa: svg('<path d="M3 7.5 12 3.5l9 4v9l-9 4-9-4z"/><path d="M3 7.5l9 4 9-4M12 11.5v9"/>'),
  estoque: svg('<path d="M3 10 12 4l9 6v10H3z"/><path d="M7 20v-6h10v6M7 17h10"/>'),
  alfandega: svg('<path d="M12 3 4 6v5c0 5 3.4 8.6 8 10 4.6-1.4 8-5 8-10V6z"/><path d="m8.5 12 2.5 2.5 4.5-5"/>'),
  ancora: svg('<circle cx="12" cy="5" r="2"/><path d="M12 7v14M5 13a7 7 0 0 0 14 0M8 10h8"/>'),
  relogio: svg('<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>'),
  alerta: svg('<path d="M12 3.5 2.5 20h19z"/><path d="M12 10v4.5M12 17.3v.2"/>'),
  play: svg('<path d="M7 4.5v15l12-7.5z"/>', true),
  pause: svg('<path d="M6.5 4.5h4v15h-4zM13.5 4.5h4v15h-4z"/>', true),
  fechar: svg('<path d="M6 6l12 12M18 6 6 18"/>'),
  seguir: svg('<circle cx="12" cy="12" r="3"/><path d="M12 2.5v4M12 17.5v4M2.5 12h4M17.5 12h4"/>'),
  busca: svg('<circle cx="10.5" cy="10.5" r="6.5"/><path d="m15.5 15.5 5 5"/>'),
  info: svg('<circle cx="12" cy="12" r="8.5"/><path d="M12 11v6M12 7.6v.2"/>'),
};

export const iconeDoEmbarque = (e) => (e.tipo === 'estimado' ? ICONES.caixa : ICONES[e.modal]);
