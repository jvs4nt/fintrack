import type { MonthEntry } from '@prisma/client';
import { planningMonthOf, todayInBrazil } from '../../lib/planningMonth';
import prisma from '../../prisma/client';
import { syncFixedForMonth } from '../syncFixed';

const MONTHS_BACK = 12;
const MAX_LISTED_ENTRIES = 600;

const money = (value: number) => value.toFixed(2);
const monthKey = ({ year, month }: { year: number; month: number }) =>
  `${year}-${String(month).padStart(2, '0')}`;
/** Uma linha por registro: quebras e barras no texto do usuário embaralhariam as colunas. */
const clean = (text: string) => text.replace(/[\r\n|]+/g, ' ').trim().slice(0, 80);

function totalsByCategory(entries: MonthEntry[]): string {
  const totals = new Map<string, number>();
  for (const entry of entries) {
    totals.set(entry.category, (totals.get(entry.category) ?? 0) + entry.amount);
  }
  return [...totals]
    .sort((a, b) => b[1] - a[1])
    .map(([category, total]) => `${clean(category)} ${money(total)}`)
    .join('; ');
}

const sum = (entries: MonthEntry[]) => entries.reduce((total, entry) => total + entry.amount, 0);

/**
 * Retrato da conta em texto, para o Claude responder perguntas. Os totais vão prontos porque o modelo
 * erra somas longas. Cartões e reservas ficam de fora: estão desligados nos apps.
 */
export async function buildSnapshot(userId: string): Promise<string> {
  const today = todayInBrazil();
  const settings = await prisma.settings.findUnique({ where: { userId } });
  const payday = settings?.payday ?? 1;
  const current = planningMonthOf(payday, today);
  await syncFixedForMonth(userId, current.year, current.month, { mode: 'create-only' });

  const first = new Date(Date.UTC(current.year, current.month - 1 - MONTHS_BACK));
  const firstYear = first.getUTCFullYear();
  const [entries, budgets, fixedIncomes, fixedExpenses] = await Promise.all([
    prisma.monthEntry.findMany({
      where: {
        userId,
        OR: [
          { year: firstYear, month: { gte: first.getUTCMonth() + 1 } },
          { year: { gt: firstYear } },
        ],
      },
      orderBy: [{ year: 'desc' }, { month: 'desc' }, { date: 'desc' }, { id: 'desc' }],
    }),
    prisma.monthlyBudget.findMany({ where: { userId, ...current } }),
    prisma.fixedIncome.findMany({ where: { userId, active: true } }),
    prisma.fixedExpense.findMany({ where: { userId, active: true } }),
  ]);

  const byMonth = new Map<string, MonthEntry[]>();
  for (const entry of entries) {
    const key = monthKey(entry);
    byMonth.set(key, [...(byMonth.get(key) ?? []), entry]);
  }

  const currentKey = monthKey(current);
  const monthLines = [...byMonth].map(([key, list]) => {
    const incomes = list.filter((entry) => entry.type === 'income');
    const expenses = list.filter((entry) => entry.type === 'expense');
    const situation = key > currentKey ? ' (futuro, incompleto)' : key === currentKey ? ' (atual)' : '';
    return [
      `${key}${situation}`,
      `receitas ${money(sum(incomes))}`,
      `gastos ${money(sum(expenses))}`,
      `saldo ${money(sum(incomes) - sum(expenses))}`,
      `gastos fixos ${money(sum(expenses.filter((entry) => entry.isFixed)))}`,
      `por categoria: ${totalsByCategory(expenses) || 'nenhum'}`,
    ].join(' | ');
  });

  const spentNow = (byMonth.get(currentKey) ?? []).filter((entry) => entry.type === 'expense');
  const budgetLines = budgets.map((budget) => {
    const spent = sum(spentNow.filter((entry) => entry.category === budget.category));
    return `${clean(budget.category)}: limite ${money(budget.limitAmount)}, gasto ${money(spent)}`;
  });

  const fixedLines = [
    ...fixedIncomes.map((fixed) => ({ kind: 'receita', fixed })),
    ...fixedExpenses.map((fixed) => ({ kind: 'gasto', fixed })),
  ].map(
    ({ kind, fixed }) =>
      `${kind} | ${clean(fixed.name)} | ${money(fixed.amount)} | dia ${fixed.dayOfMonth} | ${clean(fixed.category)}`
  );

  const listed = entries.slice(0, MAX_LISTED_ENTRIES);
  const entryLines = listed.map((entry) =>
    [
      entry.id,
      monthKey(entry),
      entry.date,
      entry.type === 'income' ? 'receita' : 'gasto',
      money(entry.amount),
      clean(entry.category),
      clean(entry.description),
      entry.isFixed ? 'fixo' : 'avulso',
    ].join(' | ')
  );

  return [
    `Hoje: ${today}. Dia de recebimento: ${payday}. Mês atual do orçamento: ${currentKey}.`,
    'O mês do orçamento não é o mês da data: depois do dia de recebimento, o gasto conta no mês seguinte.',
    '',
    '## Totais por mês do orçamento (valores em reais)',
    ...(monthLines.length > 0 ? monthLines : ['nenhum lançamento']),
    '',
    `## Metas de ${currentKey}`,
    ...(budgetLines.length > 0 ? budgetLines : ['nenhuma meta definida']),
    '',
    '## Fixos ativos (tipo | nome | valor | dia | categoria)',
    ...(fixedLines.length > 0 ? fixedLines : ['nenhum']),
    '',
    '## Lançamentos (id | mês do orçamento | data | tipo | valor | categoria | descrição | origem)',
    ...entryLines,
    ...(listed.length < entries.length
      ? [`(lista cortada: ${entries.length - listed.length} mais antigos só aparecem nos totais)`]
      : []),
  ].join('\n');
}
