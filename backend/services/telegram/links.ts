import { createHash, randomBytes } from 'node:crypto';
import prisma from '../../prisma/client';

const CODE_TTL_MS = 10 * 60 * 1000;

/**
 * O bot usa a assinatura pessoal do Claude de quem hospeda o app, e ela só pode atender o próprio dono.
 * Sem `TELEGRAM_OWNER_USER_ID`, ninguém conecta.
 */
export function isBotOwner(userId: string): boolean {
  const owner = process.env.TELEGRAM_OWNER_USER_ID?.trim();
  return Boolean(owner) && owner === userId;
}

function hashCode(code: string): string {
  return createHash('sha256').update(code).digest('hex');
}

/** Gera um código novo; o anterior do mesmo usuário deixa de valer. */
export async function createLinkCode(userId: string): Promise<{ code: string; expiresAt: Date }> {
  const code = randomBytes(24).toString('base64url');
  const data = { codeHash: hashCode(code), expiresAt: new Date(Date.now() + CODE_TTL_MS) };
  await prisma.telegramLinkCode.upsert({
    where: { userId },
    create: { userId, ...data },
    update: data,
  });
  return { code, expiresAt: data.expiresAt };
}

/** Consome o código e conecta o chat. `false` = código inválido, vencido ou já usado. */
export async function linkChat(code: string, chatId: string): Promise<boolean> {
  const codeHash = hashCode(code);
  const found = await prisma.telegramLinkCode.findUnique({ where: { codeHash } });
  if (!found || !isBotOwner(found.userId)) return false;

  const consumed = await prisma.telegramLinkCode.deleteMany({
    where: { codeHash, expiresAt: { gt: new Date() } },
  });
  if (consumed.count !== 1) return false;

  await prisma.$transaction([
    prisma.telegramLink.deleteMany({ where: { OR: [{ chatId }, { userId: found.userId }] } }),
    prisma.telegramLink.create({ data: { userId: found.userId, chatId } }),
  ]);
  return true;
}

export async function findLinkByChat(chatId: string) {
  const link = await prisma.telegramLink.findUnique({ where: { chatId } });
  return link && isBotOwner(link.userId) ? link : null;
}
