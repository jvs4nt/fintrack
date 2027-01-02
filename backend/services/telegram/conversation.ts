/** Últimas trocas de cada chat, só em memória: um reinício apaga, e a pessoa apenas perde o "e em dezembro?". */

const MAX_TURNS = 16;
const MAX_TURN_LENGTH = 1_500;
const IDLE_MS = 2 * 60 * 60 * 1000;

interface Conversation {
  turns: string[];
  lastAt: number;
}

const conversations = new Map<string, Conversation>();

export function remember(chatId: string, author: 'Pessoa' | 'Bot', text: string): void {
  const current = conversations.get(chatId);
  const turns = current && Date.now() - current.lastAt < IDLE_MS ? current.turns : [];
  turns.push(`${author}: ${text.slice(0, MAX_TURN_LENGTH)}`);
  conversations.set(chatId, { turns: turns.slice(-MAX_TURNS), lastAt: Date.now() });
}

export function recall(chatId: string): string {
  const current = conversations.get(chatId);
  return current && Date.now() - current.lastAt < IDLE_MS ? current.turns.join('\n') : '';
}

export function forget(chatId: string): void {
  conversations.delete(chatId);
}
