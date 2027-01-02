import type { MonthEntry } from '@prisma/client';
import prisma from '../prisma/client';
import { recordFixedMonthSkip, syncFixedForMonth } from './syncFixed';

export type EntryType = 'income' | 'expense';

const FALLBACK_CATEGORY = 'Outros';

function normalizeName(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase();
}

/** Remove o lançamento; se veio de um fixo, registra o skip para o sync não recriá-lo. `null` = não existe. */
export async function deleteEntry(userId: string, id: number): Promise<MonthEntry | null> {
  const entry = await prisma.monthEntry.findFirst({ where: { id, userId } });
  if (!entry) return null;

  if (entry.isFixed && entry.fixedRefId != null) {
    await recordFixedMonthSkip(userId, entry.year, entry.month, entry.type, entry.fixedRefId);
  }
  await prisma.monthEntry.deleteMany({ where: { id: entry.id, userId } });
  return entry;
}

/** Nome da categoria do usuário que corresponde a `name`; sem correspondência, "Outros" (criada se faltar). */
export async function resolveCategory(
  userId: string,
  type: EntryType,
  name: string | undefined
): Promise<string> {
  const categories = await prisma.category.findMany({ where: { userId, type } });
  const find = (wanted: string) =>
    categories.find((category) => normalizeName(category.name) === normalizeName(wanted));

  const known = (name && find(name)) || find(FALLBACK_CATEGORY);
  if (known) return known.name;

  await prisma.category.upsert({
    where: { userId_name_type: { userId, name: FALLBACK_CATEGORY, type } },
    create: { userId, name: FALLBACK_CATEGORY, type },
    update: {},
  });
  return FALLBACK_CATEGORY;
}

export interface MonthSummary {
  totalIncome: number;
  totalExpense: number;
  balance: number;
  /** Gastos por categoria, do maior para o menor. */
  expensesByCategory: Array<{ category: string; total: number }>;
}

export async function getMonthSummary(
  userId: string,
  year: number,
  month: number
): Promise<MonthSummary> {
  await syncFixedForMonth(userId, year, month, { mode: 'create-only' });
  const entries = await prisma.monthEntry.findMany({ where: { userId, year, month } });

  let totalIncome = 0;
  let totalExpense = 0;
  const byCategory = new Map<string, number>();
  for (const entry of entries) {
    if (entry.type === 'income') {
      totalIncome += entry.amount;
      continue;
    }
    totalExpense += entry.amount;
    byCategory.set(entry.category, (byCategory.get(entry.category) ?? 0) + entry.amount);
  }

  return {
    totalIncome,
    totalExpense,
    balance: totalIncome - totalExpense,
    expensesByCategory: [...byCategory]
      .map(([category, total]) => ({ category, total }))
      .sort((a, b) => b.total - a.total),
  };
}
