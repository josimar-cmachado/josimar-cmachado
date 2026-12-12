const brl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });

export function formatMoney(cents: number): string {
  return brl.format(Math.round(cents) / 100);
}

/** Valor por km com 2 casas, ex.: "R$ 1,35/km". */
export function formatPerKm(centsPerKm: number | null): string {
  if (centsPerKm === null || !Number.isFinite(centsPerKm)) return '—';
  return `${formatMoney(centsPerKm)}/km`;
}

export function formatNumber(n: number, digits = 1): string {
  return n.toLocaleString('pt-BR', { minimumFractionDigits: digits, maximumFractionDigits: digits });
}

export function formatKm(km: number): string {
  return `${Math.round(km).toLocaleString('pt-BR')} km`;
}

export function formatDuration(ms: number): string {
  const totalMin = Math.max(0, Math.floor(ms / 60000));
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  return `${h}h${String(m).padStart(2, '0')}`;
}

/**
 * Converte texto digitado em número. Aceita "1.234,56", "12,5", "12.50" e "1234".
 * Retorna null se não for um número válido.
 */
export function parseDecimal(input: string): number | null {
  let s = input.trim().replace(/\s|R\$/g, '');
  if (!s) return null;
  const hasComma = s.includes(',');
  const hasDot = s.includes('.');
  if (hasComma && hasDot) {
    // O separador que aparece por último é o decimal.
    if (s.lastIndexOf(',') > s.lastIndexOf('.')) s = s.replace(/\./g, '').replace(',', '.');
    else s = s.replace(/,/g, '');
  } else if (hasComma) {
    s = s.replace(',', '.');
  } else if (hasDot && /^\d{1,3}(\.\d{3})+$/.test(s)) {
    // "1.234" é milhar no padrão brasileiro.
    s = s.replace(/\./g, '');
  }
  if (!/^-?\d+(\.\d+)?$/.test(s)) return null;
  return Number(s);
}

export function parseMoneyToCents(input: string): number | null {
  const n = parseDecimal(input);
  return n === null ? null : Math.round(n * 100);
}

export function centsToInput(cents: number): string {
  return (cents / 100).toFixed(2).replace('.', ',');
}
