/* Uma instância só: criar um Intl.NumberFormat é caro no Android e isto roda a cada linha das listas. */
const brl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });

export function formatBrl(value: number): string {
  return brl.format(value);
}

/** `2026-12-10` → `10/12/2026`, sem passar por `Date` (nem por fuso horário). */
export function formatEntryDate(date: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(date);
  return match ? `${match[3]}/${match[2]}/${match[1]}` : date;
}
