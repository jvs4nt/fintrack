/** Cliente mínimo da Bot API do Telegram. */

export interface TelegramChat {
  id: number;
  type: string;
}

export interface TelegramMessage {
  message_id: number;
  chat: TelegramChat;
  text?: string;
}

export interface TelegramUpdate {
  update_id: number;
  message?: TelegramMessage;
  callback_query?: { id: string; data?: string; message?: TelegramMessage };
}

export type Keyboard = Array<Array<{ text: string; callback_data: string }>>;

export class TelegramError extends Error {
  constructor(
    method: string,
    readonly status: number,
    description: string
  ) {
    super(`Telegram ${method}: ${status} ${description}`);
  }
}

export function botToken(): string | undefined {
  return process.env.TELEGRAM_BOT_TOKEN?.trim() || undefined;
}

const API_ROOT = () => process.env.TELEGRAM_API_ROOT?.trim() || 'https://api.telegram.org';

export async function callTelegram<T = unknown>(
  method: string,
  params: Record<string, unknown> = {},
  options: { signal?: AbortSignal; timeoutMs?: number } = {}
): Promise<T> {
  const timeout = AbortSignal.timeout(options.timeoutMs ?? 15_000);
  const response = await fetch(`${API_ROOT()}/bot${botToken()}/${method}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
    signal: options.signal ? AbortSignal.any([options.signal, timeout]) : timeout,
  });
  const body = (await response.json().catch(() => null)) as
    | { ok: boolean; result: T; description?: string }
    | null;
  if (!body?.ok) throw new TelegramError(method, response.status, body?.description ?? '');
  return body.result;
}

/** O texto é HTML: passe o que vier do usuário por `escapeHtml`. */
export function sendMessage(chatId: string, html: string, keyboard?: Keyboard) {
  return callTelegram('sendMessage', {
    chat_id: chatId,
    text: html,
    parse_mode: 'HTML',
    reply_markup: keyboard && { inline_keyboard: keyboard },
  });
}

export function editMessage(chatId: string, messageId: number, html: string, keyboard?: Keyboard) {
  return callTelegram('editMessageText', {
    chat_id: chatId,
    message_id: messageId,
    text: html,
    parse_mode: 'HTML',
    reply_markup: keyboard && { inline_keyboard: keyboard },
  });
}

export function escapeHtml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}
