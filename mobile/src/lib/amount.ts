/**
 * Lê um valor digitado em pt-BR: vírgula decimal e ponto de milhar opcional.
 * Ponto só é decimal quando não forma grupos de milhar: `45.9` → 45,9; `1.234` → 1234.
 * Retorna `NaN` se o texto não for um número.
 */
export function parseAmountInput(input: string): number {
  const s = input.replace(/R\$|\s/g, '');
  let normalized: string;
  if (s.includes(',')) {
    normalized =
      s.lastIndexOf(',') > s.lastIndexOf('.')
        ? s.replace(/\./g, '').replace(',', '.')
        : s.replace(/,/g, '');
  } else if (/^\d{1,3}(\.\d{3})+$/.test(s)) {
    normalized = s.replace(/\./g, '');
  } else {
    normalized = s;
  }
  return /^(\d+\.?\d*|\.\d+)$/.test(normalized) ? Number(normalized) : NaN;
}

/** Preenche o campo ao editar, no formato que `parseAmountInput` lê de volta sem ambiguidade. */
export function formatAmountInput(value: number): string {
  return String(value).replace('.', ',');
}
