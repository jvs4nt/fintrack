import AsyncStorage from '@react-native-async-storage/async-storage';

/**
 * Últimas respostas da API, por usuário. Fica em memória (leitura síncrona na abertura das telas)
 * e espelhada no AsyncStorage. É só cópia de exibição: a fonte de verdade continua sendo a API.
 * Mudou o formato de algum valor salvo? Suba a versão do prefixo.
 */
const PREFIX = 'fintrack-cache:v1:';

const memory = new Map<string, unknown>();
/** Quando cada chave veio da API nesta execução; o que veio do disco não conta como recente. */
const fetchedAt = new Map<string, number>();
let owner: string | null = null;

export function cacheOwner(): string | null {
  return owner;
}

/** Define o dono do cache; trocar de usuário descarta o que estava em memória. */
export function bindCache(userId: string): void {
  if (owner === userId) return;
  memory.clear();
  fetchedAt.clear();
  owner = userId;
}

/** Carrega o cache do disco. Chamar antes de montar as telas do grupo (app). */
export async function hydrateCache(userId: string): Promise<void> {
  bindCache(userId);
  const prefix = `${PREFIX}${userId}:`;
  try {
    const keys = (await AsyncStorage.getAllKeys()).filter((k) => k.startsWith(prefix));
    const pairs = await AsyncStorage.multiGet(keys);
    if (owner !== userId) return;
    for (const [storageKey, raw] of pairs) {
      const key = storageKey.slice(prefix.length);
      if (raw === null || memory.has(key)) continue;
      try {
        memory.set(key, JSON.parse(raw));
      } catch {
        /* entrada corrompida: será regravada na próxima resposta */
      }
    }
  } catch {
    /* sem cache o app funciona normalmente, só espera a rede */
  }
}

export function getCached<T>(key: string): T | null {
  return (memory.get(key) as T | undefined) ?? null;
}

/** A última resposta da API para `key` tem menos de `maxAgeMs`? */
export function isFresh(key: string, maxAgeMs: number): boolean {
  const at = fetchedAt.get(key);
  return at !== undefined && Date.now() - at < maxAgeMs;
}

export function setCached<T>(key: string, value: T): void {
  if (!owner) return;
  memory.set(key, value);
  fetchedAt.set(key, Date.now());
  void AsyncStorage.setItem(`${PREFIX}${owner}:${key}`, JSON.stringify(value)).catch(() => {});
}

/** Apaga os dados financeiros do aparelho (logout). */
export async function clearCache(): Promise<void> {
  memory.clear();
  fetchedAt.clear();
  owner = null;
  try {
    const keys = (await AsyncStorage.getAllKeys()).filter((k) => k.startsWith(PREFIX));
    await AsyncStorage.multiRemove(keys);
  } catch {
    /* ignore */
  }
}

export const cacheKeys = {
  payday: 'payday',
  categories: 'categories',
  fixed: 'fixed',
  dashboard: (year: number, month: number) => `dashboard:${year}-${month}`,
  month: (year: number, month: number) => `month:${year}-${month}`,
};
