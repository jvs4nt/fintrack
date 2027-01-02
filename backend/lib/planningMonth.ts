export interface YearMonth {
  year: number;
  month: number;
}

/** Data de hoje (YYYY-MM-DD) no Brasil: o servidor roda em UTC e vira o dia às 21h. */
export function todayInBrazil(now = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
}

export function isIsoDate(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value);
}

/** Mesma regra de `computePlanningMonth` nos clientes: passou do payday → mês seguinte. */
export function planningMonthOf(payday: number, isoDate: string): YearMonth {
  const [year, month, day] = isoDate.split('-').map(Number);
  if (day <= payday) return { year, month };
  return month === 12 ? { year: year + 1, month: 1 } : { year, month: month + 1 };
}
