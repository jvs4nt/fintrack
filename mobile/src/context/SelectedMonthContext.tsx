import { createContext, ReactNode, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api } from '@/src/lib/api';
import { cacheKeys, getCached, setCached } from '@/src/lib/localCache';
import { YearMonth, clampToNavigable, computePlanningMonth } from '@/src/lib/yearMonth';

interface SelectedMonthValue {
  /** Mês exibido no Dashboard e em Meses (compartilhado entre as abas). */
  selected: YearMonth;
  setSelected: (next: YearMonth) => void;
  /** Mês de planejamento (payday); `null` até carregar as configurações. */
  planning: YearMonth | null;
  /** `true` com o payday salvo no aparelho ou depois de tentar carregá-lo — evita buscar o mês errado. */
  ready: boolean;
  /** Recalcula o mês de planejamento após alterar o payday e navega até ele. */
  applyPayday: (payday: number) => void;
}

const SelectedMonthContext = createContext<SelectedMonthValue | null>(null);

export function SelectedMonthProvider({ children }: { children: ReactNode }) {
  const [savedPlanning] = useState<YearMonth | null>(() => {
    const payday = getCached<number>(cacheKeys.payday);
    return payday === null ? null : clampToNavigable(computePlanningMonth(payday));
  });
  const [selected, setSelectedState] = useState<YearMonth>(() => {
    if (savedPlanning) return savedPlanning;
    const today = new Date();
    return clampToNavigable({ year: today.getFullYear(), month: today.getMonth() + 1 });
  });
  const [planning, setPlanning] = useState<YearMonth | null>(savedPlanning);
  const [ready, setReady] = useState(savedPlanning !== null);

  const applyPayday = useCallback((payday: number) => {
    setCached(cacheKeys.payday, payday);
    const next = clampToNavigable(computePlanningMonth(payday));
    setPlanning(next);
    setSelectedState(next);
  }, []);

  const setSelected = useCallback((next: YearMonth) => {
    setSelectedState(clampToNavigable(next));
  }, []);

  useEffect(() => {
    let active = true;
    api.settings
      .get()
      .then((settings) => {
        /* Payday igual ao salvo: não mexe no mês, o usuário pode já ter navegado. */
        if (active && settings.payday !== getCached<number>(cacheKeys.payday)) {
          applyPayday(settings.payday);
        }
      })
      .catch(() => {
        /* mantém o mês corrente */
      })
      .finally(() => {
        if (active) setReady(true);
      });
    return () => {
      active = false;
    };
  }, [applyPayday]);

  const value = useMemo(
    () => ({ selected, setSelected, planning, ready, applyPayday }),
    [selected, setSelected, planning, ready, applyPayday]
  );

  return <SelectedMonthContext.Provider value={value}>{children}</SelectedMonthContext.Provider>;
}

export function useSelectedMonth(): SelectedMonthValue {
  const ctx = useContext(SelectedMonthContext);
  if (!ctx) {
    throw new Error('useSelectedMonth must be used within SelectedMonthProvider');
  }
  return ctx;
}
