import express, { Request, Response } from 'express';
import prisma from '../prisma/client';
import { getBotUsername } from '../services/telegram/bot';
import { createLinkCode, isBotOwner } from '../services/telegram/links';
import { getUserId } from '../types/auth';

const router = express.Router();

router.get('/', async (req: Request, res: Response) => {
  try {
    const userId = getUserId(req);
    const available = getBotUsername() !== null && isBotOwner(userId);
    const link = available ? await prisma.telegramLink.findUnique({ where: { userId } }) : null;
    res.json({ available, connected: link !== null });
  } catch (error) {
    console.error('GET telegram:', error);
    res.status(500).json({ error: 'Erro ao consultar o Telegram' });
  }
});

router.post('/link', async (req: Request, res: Response) => {
  try {
    const userId = getUserId(req);
    const username = getBotUsername();
    if (!username || !isBotOwner(userId)) {
      return res.status(403).json({ error: 'O bot do Telegram não está disponível para esta conta' });
    }

    const { code, expiresAt } = await createLinkCode(userId);
    res.status(201).json({ url: `https://t.me/${username}?start=${code}`, expiresAt });
  } catch (error) {
    console.error('POST telegram/link:', error);
    res.status(500).json({ error: 'Erro ao gerar o link do Telegram' });
  }
});

router.delete('/', async (req: Request, res: Response) => {
  try {
    const userId = getUserId(req);
    await prisma.$transaction([
      prisma.telegramLink.deleteMany({ where: { userId } }),
      prisma.telegramLinkCode.deleteMany({ where: { userId } }),
    ]);
    res.status(204).send();
  } catch (error) {
    console.error('DELETE telegram:', error);
    res.status(500).json({ error: 'Erro ao desconectar o Telegram' });
  }
});

export default router;
