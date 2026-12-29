import { api } from '@/src/lib/api';

/** Categorias dos dois tipos, no formato guardado em `cacheKeys.categories`. */
export async function fetchCategories() {
  const [income, expense] = await Promise.all([
    api.categories.getAll('income'),
    api.categories.getAll('expense'),
  ]);
  return { income, expense };
}
