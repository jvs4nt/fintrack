import type { MonthEntry, TelegramLink } from '@prisma/client';
import prisma from '../../prisma/client';
import { isIsoDate, planningMonthOf, todayInBrazil, type YearMonth } from '../../lib/planningMonth';
import { deleteEntry, getMonthSummary, resolveCategory, type EntryType } from '../entries';
import {
  botToken,
  callTelegram,
  editMessage,
  escapeHtml,
  sendMessage,
  TelegramError,
  type Keyboard,
  type TelegramMessage,
  type TelegramUpdate,
} from './client';
import { forget, recall, remember } from './conversation';
import {
  answerQuestion,
  interpretChanges,
  interpretMessage,
  parseSimpleExpense,
  type EntryChanges,
  type EntryDraft,
  type AccountContext,
  type Interpretation,
  type InterpreterContext,
} from './interpreter';
import { findLinkByChat, linkChat } from './links';
import { buildSnapshot } from './snapshot';

const MAX_TEXT_LENGTH = 1_000;
const MAX_TELEGRAM_LENGTH = 4_000;
const MAX_TARGETS = 5;
const MAX_ENTRIES_PER_MESSAGE = 10;
const MAX_AMOUNT = 1_000_000_000;
const EDIT_WINDOW_MS = 10 * 60 * 1000;
const POLL_SECONDS = 50;

const HELP = [
  'Pode falar comigo normalmente.',
  '',
  '<b>Registrar</b>',
  '• <i>mercado 87,50 ontem</i>',
  '• <i>uber 23 e almoço 42</i>',
  '<b>Perguntar</b>',
  '• <i>onde gastei mais este mês?</i>',
  '• <i>compare novembro com dezembro</i>',
  '<b>Corrigir</b>',
  '• <i>o uber de ontem foi 30</i>',
  '• <i>apaga o almoço</i>',
  '',
  'Atalho: /resumo',
].join('\n');

const CLAUDE_DOWN = 'O Claude não respondeu agora (pode ser o limite do seu plano).';

const NOT_LINKED = 'Este chat não está conectado. No FinTrack, abra <b>Ajustes → Telegram → Conectar</b>.';

let username: string | null = null;

/** `null` enquanto o bot não estiver configurado e respondendo. */
export function getBotUsername(): string | null {
  return username;
}

/* ---------- textos ---------- */

const brl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });

function formatMonth({ year, month }: YearMonth): string {
  const name = new Date(Date.UTC(year, month - 1)).toLocaleDateString('pt-BR', {
    month: 'long',
    timeZone: 'UTC',
  });
  return `${name}/${year}`;
}

function describe(entry: MonthEntry): string {
  const [year, month, day] = entry.date.split('-');
  return [
    `<b>${escapeHtml(entry.description)}</b> · ${entry.type === 'income' ? '+' : ''}${brl.format(entry.amount)}`,
    `${escapeHtml(entry.category)} · ${day}/${month}/${year} · mês de ${formatMonth(entry)}`,
  ].join('\n');
}

function entryButtons(id: number): Keyboard {
  return [
    [
      { text: '✏️ Editar', callback_data: `edit:${id}` },
      { text: '🗑 Apagar', callback_data: `del:${id}` },
    ],
  ];
}

const confirmDeleteText = (entry: MonthEntry) => `Apagar este lançamento?\n\n${describe(entry)}`;

function confirmDeleteButtons(id: number): Keyboard {
  return [
    [
      { text: 'Sim, apagar', callback_data: `delok:${id}` },
      { text: 'Manter', callback_data: `keep:${id}` },
    ],
  ];
}

const withoutTags = (html: string) =>
  html.replace(/<[^>]+>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');

/** Responde e guarda na conversa, para a pessoa poder dizer "esse aí" na mensagem seguinte. */
async function reply(chatId: string, html: string, keyboard?: Keyboard): Promise<void> {
  await sendMessage(chatId, html, keyboard);
  remember(chatId, 'Bot', withoutTags(html));
}

const sendReceipt = (chatId: string, entry: MonthEntry, previous?: MonthEntry) =>
  reply(
    chatId,
    previous
      ? `✏️ Alterado\n${describe(entry)}\n\n<i>Antes:</i>\n${describe(previous)}`
      : `✅ ${describe(entry)}`,
    entryButtons(entry.id)
  );

/** O "digitando…" do Telegram dura 5 s; renova até a resposta ficar pronta. */
async function whileTyping<T>(chatId: string, work: Promise<T>): Promise<T> {
  const ping = () =>
    void callTelegram('sendChatAction', { chat_id: chatId, action: 'typing' }).catch(() => {});
  ping();
  const timer = setInterval(ping, 4_000);
  try {
    return await work;
  } finally {
    clearInterval(timer);
  }
}

/* ---------- lançamentos ---------- */

function isValidAmount(amount: unknown): amount is number {
  return typeof amount === 'number' && Number.isFinite(amount) && amount > 0 && amount <= MAX_AMOUNT;
}

const roundCents = (amount: number) => Math.round(amount * 100) / 100;
const cleanDescription = (text: string | undefined) => text?.trim().slice(0, 120) || undefined;

function isValidMonth(target: { year?: number; month?: number }): target is YearMonth {
  const { year, month } = target;
  return (
    Number.isInteger(year) && Number.isInteger(month) &&
    year! >= 2000 && year! <= 2100 && month! >= 1 && month! <= 12
  );
}

async function getPayday(userId: string): Promise<number> {
  const settings = await prisma.settings.findUnique({ where: { userId } });
  return settings?.payday ?? 1;
}

async function buildContext(userId: string): Promise<InterpreterContext> {
  const categories = await prisma.category.findMany({ where: { userId }, orderBy: { name: 'asc' } });
  const namesOf = (type: EntryType) =>
    categories.filter((category) => category.type === type).map((category) => category.name);
  return {
    today: todayInBrazil(),
    expenseCategories: namesOf('expense'),
    incomeCategories: namesOf('income'),
  };
}

async function createFromDraft(userId: string, draft: EntryDraft, payday: number) {
  const type: EntryType = draft.type === 'income' ? 'income' : 'expense';
  const date = isIsoDate(draft.date) ? draft.date : todayInBrazil();
  return prisma.monthEntry.create({
    data: {
      userId,
      ...planningMonthOf(payday, date),
      type,
      description: cleanDescription(draft.description) ?? (type === 'income' ? 'Receita' : 'Gasto'),
      amount: roundCents(draft.amount!),
      date,
      category: await resolveCategory(userId, type, draft.category),
      isFixed: false,
    },
  });
}

async function createEntries(link: TelegramLink, drafts: EntryDraft[]): Promise<void> {
  const payday = await getPayday(link.userId);
  for (const draft of drafts.slice(0, MAX_ENTRIES_PER_MESSAGE)) {
    if (!isValidAmount(draft.amount)) {
      const name = escapeHtml(cleanDescription(draft.description) ?? 'esse lançamento');
      await reply(
        link.chatId,
        `Qual foi o valor de <b>${name}</b>?`
      );
      continue;
    }
    await sendReceipt(link.chatId, await createFromDraft(link.userId, draft, payday));
  }
  if (drafts.length > MAX_ENTRIES_PER_MESSAGE) {
    await reply(
      link.chatId,
      `Registrei só os ${MAX_ENTRIES_PER_MESSAGE} primeiros. Mande o resto em outra mensagem.`
    );
  }
}

async function sendSummary(link: TelegramLink, requested: { year?: number; month?: number } = {}) {
  const target = isValidMonth(requested)
    ? { year: requested.year, month: requested.month }
    : planningMonthOf(await getPayday(link.userId), todayInBrazil());
  const summary = await getMonthSummary(link.userId, target.year, target.month);

  const lines = [
    `📊 <b>Resumo de ${formatMonth(target)}</b>`,
    '',
    `Receitas: ${brl.format(summary.totalIncome)}`,
    `Gastos: ${brl.format(summary.totalExpense)}`,
    `<b>Saldo: ${brl.format(summary.balance)}</b>`,
  ];
  if (summary.expensesByCategory.length > 0) {
    lines.push('', '<b>Maiores gastos</b>');
    for (const { category, total } of summary.expensesByCategory.slice(0, 5)) {
      lines.push(`• ${escapeHtml(category)}: ${brl.format(total)}`);
    }
  }
  await reply(link.chatId, lines.join('\n'));
}

/* ---------- edição ---------- */

const stopEditing = (link: TelegramLink) =>
  prisma.telegramLink.updateMany({
    where: { userId: link.userId },
    data: { editingEntryId: null, editingUntil: null },
  });

/** Valida e grava as mudanças. `null` = nada mudou. */
async function applyChanges(
  userId: string,
  entry: MonthEntry,
  changes: EntryChanges
): Promise<MonthEntry | null> {
  const type = changes.type ?? (entry.type as EntryType);
  const date = isIsoDate(changes.date) ? changes.date : undefined;
  const data = {
    type: changes.type,
    description: cleanDescription(changes.description),
    amount: isValidAmount(changes.amount) ? roundCents(changes.amount) : undefined,
    date,
    category:
      changes.category || type !== entry.type
        ? await resolveCategory(userId, type, changes.category ?? entry.category)
        : undefined,
    ...(isValidMonth(changes)
      ? { year: changes.year, month: changes.month }
      : date && date !== entry.date
        ? planningMonthOf(await getPayday(userId), date)
        : {}),
  };
  const changed = Object.entries(data).some(
    ([key, value]) => value !== undefined && value !== entry[key as keyof MonthEntry]
  );
  return changed ? prisma.monthEntry.update({ where: { id: entry.id }, data }) : null;
}

/** Edição iniciada pelo botão: a mensagem diz o que muda num lançamento já escolhido. */
async function editChosenEntry(link: TelegramLink, entryId: number, text: string): Promise<void> {
  const entry = await prisma.monthEntry.findFirst({ where: { id: entryId, userId: link.userId } });
  if (!entry) {
    await stopEditing(link);
    await reply(link.chatId, 'Esse lançamento não existe mais.');
    return;
  }

  let changes: EntryChanges;
  try {
    const request = interpretChanges(
      text,
      {
        type: entry.type as EntryType,
        description: entry.description,
        amount: entry.amount,
        date: entry.date,
        category: entry.category,
        year: entry.year,
        month: entry.month,
      },
      await buildContext(link.userId)
    );
    changes = (await whileTyping(link.chatId, request)) ?? {};
  } catch (error) {
    console.error('[telegram] edição:', error);
    await reply(
      link.chatId,
      `${CLAUDE_DOWN} Nada mudou; tente de novo daqui a pouco ou edite pelo app.`
    );
    return;
  }

  const updated = await applyChanges(link.userId, entry, changes);
  if (!updated) {
    await reply(
      link.chatId,
      'Não entendi o que mudar. Exemplos: <i>valor 30</i>, <i>foi ontem</i>, <i>categoria Transporte</i>. Para desistir: /cancelar'
    );
    return;
  }
  await stopEditing(link);
  await sendReceipt(link.chatId, updated, entry);
}

/** Edição ou exclusão pedida em texto: o Claude indica os ids, e só valem os que são desta conta. */
async function changeMentionedEntries(link: TelegramLink, result: Interpretation): Promise<void> {
  const ids = [...new Set(result.entryIds ?? [])].filter(Number.isSafeInteger).slice(0, MAX_TARGETS);
  const entries = await prisma.monthEntry.findMany({
    where: { userId: link.userId, id: { in: ids } },
    orderBy: { id: 'asc' },
  });
  if (entries.length === 0) {
    await reply(link.chatId, 'Não achei esse lançamento. Me diga o nome, o valor ou a data dele.');
    return;
  }

  for (const entry of entries) {
    if (result.action === 'delete') {
      await reply(link.chatId, confirmDeleteText(entry), confirmDeleteButtons(entry.id));
      continue;
    }
    const updated = await applyChanges(link.userId, entry, result.changes ?? {});
    if (updated) await sendReceipt(link.chatId, updated, entry);
    else await reply(link.chatId, `Esse já está assim, nada mudou:\n${describe(entry)}`);
  }
  if (new Set(result.entryIds).size > MAX_TARGETS) {
    await reply(link.chatId, `Faço até ${MAX_TARGETS} por vez. Peça de novo para continuar.`);
  }
}

/* ---------- conversa ---------- */

/** O Claude escreve com **negrito**; o Telegram espera HTML. */
function answerToHtml(answer: string): string {
  return escapeHtml(answer.trim().slice(0, MAX_TELEGRAM_LENGTH)).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');
}

async function chat(link: TelegramLink, text: string, account: AccountContext): Promise<void> {
  let answer: string;
  try {
    answer = await whileTyping(link.chatId, answerQuestion(text, account));
  } catch (error) {
    console.error('[telegram] conversa:', error);
    await reply(link.chatId, `${CLAUDE_DOWN} Tente de novo daqui a pouco; /resumo continua funcionando.`);
    return;
  }
  await reply(link.chatId, answerToHtml(answer));
}

/* ---------- entrada ---------- */

async function handleMessage(message: TelegramMessage): Promise<void> {
  const chatId = String(message.chat.id);
  const text = message.text?.trim() ?? '';
  const [command, argument] = text.startsWith('/') ? text.split(/\s+/) : [''];

  if (command === '/start' && argument) {
    const linked = await linkChat(argument, chatId);
    await sendMessage(
      chatId,
      linked
        ? `🎉 <b>Conectado ao FinTrack.</b>\n\n${HELP}`
        : 'Esse link venceu ou já foi usado. Gere outro no FinTrack, em <b>Ajustes → Telegram</b>.'
    );
    return;
  }

  const link = await findLinkByChat(chatId);
  if (!link) {
    await sendMessage(chatId, NOT_LINKED);
    return;
  }

  if (command) {
    await stopEditing(link);
    if (command === '/resumo') return sendSummary(link);
    if (command === '/start') forget(chatId);
    await sendMessage(chatId, command === '/cancelar' ? 'Ok, nada mudou.' : HELP);
    return;
  }
  if (!text) {
    await sendMessage(chatId, 'Por enquanto só entendo mensagens de texto.');
    return;
  }
  if (text.length > MAX_TEXT_LENGTH) {
    await sendMessage(chatId, `Mensagem longa demais: o máximo é ${MAX_TEXT_LENGTH} caracteres.`);
    return;
  }

  const history = recall(chatId);
  remember(chatId, 'Pessoa', text);

  if (link.editingEntryId != null && link.editingUntil && link.editingUntil > new Date()) {
    return editChosenEntry(link, link.editingEntryId, text);
  }

  const account: AccountContext = { snapshot: await buildSnapshot(link.userId), history };
  let result: Interpretation;
  try {
    const context = await buildContext(link.userId);
    result = await whileTyping(chatId, interpretMessage(text, context, account));
  } catch (error) {
    console.error('[telegram] interpretação:', error);
    const draft = parseSimpleExpense(text, todayInBrazil());
    if (draft && isValidAmount(draft.amount)) {
      await reply(chatId, 'O Claude não respondeu agora. Registrei do jeito simples; confira a categoria.');
      return createEntries(link, [draft]);
    }
    await reply(
      chatId,
      `${CLAUDE_DOWN} Nada foi registrado. Enquanto isso, só entendo <i>mercado 87,50</i> e /resumo.`
    );
    return;
  }

  if (result.action === 'summary') return sendSummary(link, result);
  if (result.action === 'create' && result.entries?.length) {
    await createEntries(link, result.entries);
  } else if (result.action === 'edit' || result.action === 'delete') {
    await changeMentionedEntries(link, result);
  } else {
    return chat(link, text, account);
  }

  /* "paguei 45 no almoço, quanto já gastei?": responde com a conta já atualizada. */
  if (result.question?.trim()) {
    await chat(link, result.question, {
      snapshot: await buildSnapshot(link.userId),
      history: recall(chatId),
    });
  }
}

async function handleButton(query: NonNullable<TelegramUpdate['callback_query']>): Promise<void> {
  /* Responder logo tira o "carregando" do botão; falhar aqui não impede a ação. */
  void callTelegram('answerCallbackQuery', { callback_query_id: query.id }).catch(() => {});

  const message = query.message;
  const match = query.data?.match(/^(edit|del|delok|keep):(\d{1,9})$/);
  if (!message || message.chat.type !== 'private' || !match) return;

  const chatId = String(message.chat.id);
  const link = await findLinkByChat(chatId);
  if (!link) {
    await sendMessage(chatId, NOT_LINKED);
    return;
  }

  const action = match[1];
  const id = Number(match[2]);
  const entry =
    action === 'delok'
      ? await deleteEntry(link.userId, id)
      : await prisma.monthEntry.findFirst({ where: { id, userId: link.userId } });
  if (!entry) {
    await editMessage(chatId, message.message_id, 'Esse lançamento não existe mais.');
    return;
  }

  switch (action) {
    case 'edit':
      await prisma.telegramLink.update({
        where: { userId: link.userId },
        data: { editingEntryId: id, editingUntil: new Date(Date.now() + EDIT_WINDOW_MS) },
      });
      await reply(
        chatId,
        `O que muda em <b>${escapeHtml(entry.description)}</b>?\nExemplos: <i>valor 30</i>, <i>foi ontem</i>, <i>categoria Transporte</i>. Para desistir: /cancelar`
      );
      return;
    case 'del':
      await editMessage(chatId, message.message_id, confirmDeleteText(entry), confirmDeleteButtons(id));
      return;
    case 'keep':
      await editMessage(chatId, message.message_id, `✅ ${describe(entry)}`, entryButtons(id));
      return;
    case 'delok':
      await editMessage(chatId, message.message_id, `🗑 Apagado\n<s>${describe(entry)}</s>`);
      remember(chatId, 'Bot', `Apagado: ${withoutTags(describe(entry))}`);
  }
}

async function handleUpdate(update: TelegramUpdate): Promise<void> {
  const chatId = update.message?.chat.id ?? update.callback_query?.message?.chat.id;
  try {
    if (update.callback_query) await handleButton(update.callback_query);
    else if (update.message?.chat.type === 'private') await handleMessage(update.message);
  } catch (error) {
    console.error('[telegram] erro ao tratar mensagem:', error);
    if (chatId !== undefined) {
      await sendMessage(
        String(chatId),
        'Algo deu errado aqui. Confira no app se o lançamento entrou antes de mandar de novo.'
      ).catch(() => {});
    }
  }
}

/* ---------- ciclo de vida ---------- */

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Busca mensagens por long polling: não abre rota pública e funciona igual em dev e produção.
 * Só um processo pode usar o mesmo token por vez, então dev e produção precisam de bots diferentes.
 */
export function startTelegramBot(): void {
  if (!botToken()) {
    console.log('[telegram] TELEGRAM_BOT_TOKEN ausente: bot desligado');
    return;
  }

  const stop = new AbortController();
  let queue: Promise<void> = Promise.resolve();

  async function connect(): Promise<void> {
    const me = await callTelegram<{ username: string }>('getMe');
    await callTelegram('deleteWebhook');
    await callTelegram('setMyCommands', {
      commands: [
        { command: 'resumo', description: 'Resumo do mês' },
        { command: 'cancelar', description: 'Desistir de uma edição' },
        { command: 'ajuda', description: 'O que eu sei fazer' },
      ],
    });
    username = me.username;
    console.log(`[telegram] bot @${username} no ar`);
  }

  async function poll(): Promise<void> {
    let offset: number | undefined;
    while (!stop.signal.aborted) {
      try {
        if (!username) await connect();
        const updates = await callTelegram<TelegramUpdate[]>(
          'getUpdates',
          { offset, timeout: POLL_SECONDS, allowed_updates: ['message', 'callback_query'] },
          { signal: stop.signal, timeoutMs: (POLL_SECONDS + 10) * 1000 }
        );
        /* A próxima busca confirma estas mensagens antes do fim do processamento: um reinício pode
           perder uma mensagem (a pessoa nota a falta do recibo), mas nunca gravar um gasto em dobro. */
        for (const update of updates) {
          offset = update.update_id + 1;
          queue = queue.then(() => handleUpdate(update));
        }
      } catch (error) {
        if (stop.signal.aborted) return;
        /* 409: outro processo com o mesmo token, normal por alguns segundos durante um deploy. */
        const conflict = error instanceof TelegramError && error.status === 409;
        console.warn('[telegram]', conflict ? 'outro processo está usando este bot' : error);
        await sleep(5_000);
      }
    }
  }

  void poll();

  /* No deploy, termina o que já recebeu antes de sair. */
  process.once('SIGTERM', () => {
    stop.abort();
    void Promise.race([queue, sleep(8_000)]).then(() => process.exit(0));
  });
}
