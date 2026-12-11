// Utilidades gerais: datas em "dias", números aleatórios previsíveis e formatação.

export const DIA_MS = 86400000;

/** Hoje ao meio-dia, em dias desde 1970 (número com casas decimais). */
export function hojeEmDias() {
  const d = new Date();
  d.setHours(12, 0, 0, 0);
  return d.getTime() / DIA_MS;
}

export function fmtData(dias) {
  return new Date(dias * DIA_MS).toLocaleDateString('pt-BR');
}

export function fmtDataCurta(dias) {
  return new Date(dias * DIA_MS).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' }).replace('.', '');
}

/** Gerador pseudoaleatório com semente: os dados de exemplo saem sempre iguais. */
export function aleatorio(semente) {
  let a = semente >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const limitar = (v, a, b) => Math.max(a, Math.min(b, v));
export const suavizar = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

export function plural(n, um, varios) {
  return `${n} ${n === 1 ? um : varios}`;
}

/** Verifica se o ponto (x, z) está dentro do polígono [[x, z], ...]. */
export function dentroDoPoligono(x, z, poligono) {
  let dentro = false;
  for (let i = 0, j = poligono.length - 1; i < poligono.length; j = i++) {
    const [xi, zi] = poligono[i];
    const [xj, zj] = poligono[j];
    if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) dentro = !dentro;
  }
  return dentro;
}
