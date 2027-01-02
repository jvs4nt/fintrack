import { api } from '@/src/lib/api';

/** Categorias mudam pouco: ao voltar a uma aba, só busca de novo depois deste tempo. */
export const CATEGORIES_STALE_MS = 5 * 60 * 1000;

/** Categorias dos dois tipos, no formato guardado em `cacheKeys.categories`. */
export async function fetchCategories() {
  const all = await api.categories.getAll();
  return {
    income: all.filter((c) => c.type === 'income'),
    expense: all.filter((c) => c.type === 'expense'),
  };
}
