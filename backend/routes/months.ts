import express, { Request, Response } from 'express';
import prisma from '../prisma/client';
import { parseYearMonth, shouldSyncFixed } from '../lib/monthRouteQuery';
import {
  syncFixedForMonth,
  SyncMode,
  recordFixedMonthSkip,
} from '../services/syncFixed';
import { getUserId, routeParamInt } from '../types/auth';

const router = express.Router();

router.get('/:year/:month', async (req: Request, res: Response) => {
  try {
    const userId = getUserId(req);
    const { year, month } = req.params;

    const parsed = parseYearMonth(year, month);
    if (!parsed.ok) {
      return res.status(400).json({ error: parsed.error });
    }

    const { yearInt, monthInt } = parsed;

    if (shouldSyncFixed(req)) {
      await syncFixedForMonth(userId, yearInt, monthInt, { mode: 'create-only' });
    }

    const entries = await prisma.monthEntry.findMany({
      where: {
        userId,
        year: yearInt,
        month: monthInt,
      },
      orderBy: { date: 'asc' },
    });

    res.json(entries);
  } catch (error) {
    console.error('GET months:', error);
    res.status(500).json({ error: 'Erro ao buscar lançamentos do mês' });
  }
});

router.post('/:year/:month/sync-fixed', async (req: Request, res: Response) => {
  try {
    const userId = getUserId(req);
    const { year, month } = req.params;
    const mode = (req.body?.mode as SyncMode) ?? 'create-only';

    const parsed = parseYearMonth(year, month);
    if (!parsed.ok) {
      return res.status(400).json({ error: parsed.error });
    }
    const { yearInt, monthInt } = parsed;

    const { created, updated } = await syncFixedForMonth(userId, yearInt, monthInt, { mode });

    res.json({
      message: 'Sync concluído',
      created,
      updated,
    });
  } catch (error) {
    console.error('sync-fixed:', error);
    const details = error instanceof Error ? error.message : String(error);
    res.status(500).json({
      error: 'Erro ao sincronizar lançamentos fixos',
      ...(process.env.NODE_ENV !== 'production' ? { details } : {}),
    });
  }
});

router.post('/entry', async (req: Request, res: Response) => {
  try {
    const userId = getUserId(req);
    const { year, month, type, description, amount, date, category, paymentMethod, note, isFixed } =
      req.body;

    const entry = await prisma.monthEntry.create({
      data: {
        userId,
        year: routeParamInt(year),
        month: routeParamInt(month),
        type,
        description,
        amount: parseFloat(amount),
        date,
        category,
        paymentMethod,
        note,
        isFixed: isFixed || false,
      },
    });

    res.status(201).json(entry);
  } catch (error) {
    res.status(500).json({ error: 'Erro ao criar lançamento' });
  }
});

router.put('/entry/:id', async (req: Request, res: Response) => {
  try {
    const userId = getUserId(req);
    const { id } = req.params;
    const { type, description, amount, date, category, paymentMethod, note, year, month } = req.body;
    const amountValue = amount === undefined ? undefined : parseFloat(amount);
    if (amountValue !== undefined && !Number.isFinite(amountValue)) {
      return res.status(400).json({ error: 'Valor inválido' });
    }

    const existing = await prisma.monthEntry.findFirst({
      where: { id: routeParamInt(id), userId },
    });
    if (!existing) {
      return res.status(404).json({ error: 'Lançamento não encontrado' });
    }

    const entry = await prisma.monthEntry.update({
      where: { id: existing.id },
      data: {
        type,
        description,
        date,
        category,
        paymentMethod,
        note,
        year: year ? parseInt(year) : undefined,
        month: month ? parseInt(month) : undefined,
        amount: amountValue,
      },
    });

    res.json(entry);
  } catch (error) {
    res.status(500).json({ error: 'Erro ao editar lançamento' });
  }
});

router.delete('/entry/:id', async (req: Request, res: Response) => {
  try {
    const userId = getUserId(req);
    const { id } = req.params;

    const entry = await prisma.monthEntry.findFirst({
      where: { id: routeParamInt(id), userId },
    });
    if (!entry) {
      return res.status(404).json({ error: 'Lançamento não encontrado' });
    }

    if (entry.isFixed && entry.fixedRefId != null) {
      await recordFixedMonthSkip(
        userId,
        entry.year,
        entry.month,
        entry.type,
        entry.fixedRefId
      );
    }

    await prisma.monthEntry.delete({ where: { id: entry.id } });
    res.status(204).send();
  } catch (error) {
    res.status(500).json({ error: 'Erro ao remover lançamento' });
  }
});

export default router;
