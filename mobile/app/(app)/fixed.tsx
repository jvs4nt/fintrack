import React, { memo, useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CategoryPicker } from '@/components/CategoryPicker';
import { LoadError } from '@/components/LoadError';
import { FormModal } from '@/components/modal/FormModal';
import { TabScreenTransition } from '@/components/TabScreenTransition';
import { createThemedStyles, useTheme } from '@/src/theme/ThemeContext';
import { FontFamily } from '@/constants/Typography';
import { FEATURE_PAYMENTS } from '@/src/config/features';
import { useSelectedMonth } from '@/src/context/SelectedMonthContext';
import { useCachedQuery } from '@/src/hooks/useCachedQuery';
import { useModalFlow } from '@/src/hooks/useModalFlow';
import { formatAmountInput, parseAmountInput } from '@/src/lib/amount';
import { api } from '@/src/lib/api';
import { CATEGORIES_STALE_MS, fetchCategories } from '@/src/lib/categories';
import { ensureCategoryExists } from '@/src/lib/ensureCategory';
import { formatBrl } from '@/src/lib/format';
import { cacheKeys } from '@/src/lib/localCache';
import { chooseAction, confirmDelete, showError } from '@/src/utils/alerts';
import type { FixedExpense, FixedIncome } from '@/src/types';

const PAYMENT_METHODS = ['PIX', 'Débito', 'Crédito', 'Dinheiro', 'Boleto', 'Transferência'];

async function fetchFixed() {
  const [incomes, expenses] = await Promise.all([api.fixedIncomes.getAll(), api.fixedExpenses.getAll()]);
  return { incomes, expenses };
}

type FixedType = 'income' | 'expense';
type FixedItem = FixedIncome | FixedExpense;

export default function FixedScreen() {
  const theme = useTheme();
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const { selected, planning } = useSelectedMonth();
  const { year: planYear, month: planMonth } = planning ?? selected;
  const fixedQuery = useCachedQuery(cacheKeys.fixed, fetchFixed);
  const categoriesQuery = useCachedQuery(cacheKeys.categories, fetchCategories, {
    staleMs: CATEGORIES_STALE_MS,
  });
  const load = fixedQuery.reload;
  const fixedIncomes = fixedQuery.data?.incomes ?? [];
  const fixedExpenses = fixedQuery.data?.expenses ?? [];
  const modalCategories = (type: 'income' | 'expense') => categoriesQuery.data?.[type] ?? [];
  const formModal = useModalFlow();
  const openFormModal = formModal.open;
  const [modalType, setModalType] = useState<'income' | 'expense'>('income');
  const [editingItem, setEditingItem] = useState<FixedIncome | FixedExpense | null>(null);
  const [form, setForm] = useState({
    name: '',
    amount: '',
    dayOfMonth: '',
    category: '',
    paymentMethod: 'PIX',
    active: true,
  });

  const monthLabel = new Date(planYear, planMonth - 1).toLocaleDateString('pt-BR', {
    month: 'long',
    year: 'numeric',
  });

  function askPropagate(kind: 'income' | 'expense', id: number) {
    const propagate = (scope: 'from-month' | 'future-only') => async () => {
      const payload = { fromYear: planYear, fromMonth: planMonth, scope };
      const { updated } =
        kind === 'income'
          ? await api.fixedIncomes.propagate(id, payload)
          : await api.fixedExpenses.propagate(id, payload);
      return {
        label: 'Propagado',
        detail: updated === 1 ? '1 lançamento atualizado.' : `${updated} lançamentos atualizados.`,
      };
    };

    chooseAction('Propagar alterações?', 'Atualizar também os lançamentos mensais já criados por este fixo?', [
      { label: 'Não propagar' },
      { label: `A partir de ${monthLabel}`, action: propagate('from-month') },
      { label: 'Só meses futuros', action: propagate('future-only') },
    ]);
  }

  async function saveFixed() {
    const type = modalType;
    const editing = editingItem;

    const saved = await formModal.submit(async () => {
      const name = form.name.trim();
      const amount = parseAmountInput(form.amount);
      const dayOfMonth = parseInt(form.dayOfMonth.trim(), 10);

      if (!name) throw new Error('Informe o nome');
      if (Number.isNaN(amount) || amount <= 0) throw new Error('Informe um valor válido maior que zero');
      if (Number.isNaN(dayOfMonth) || dayOfMonth < 1 || dayOfMonth > 31) {
        throw new Error('Dia do mês deve ser entre 1 e 31');
      }

      const category = await ensureCategoryExists(api, form.category, type, modalCategories(type));
      if (!modalCategories(type).some((c) => c.name === category)) void categoriesQuery.reload();

      const data = { name, amount, dayOfMonth, category, active: form.active };
      if (type === 'income') {
        if (editing) await api.fixedIncomes.update(editing.id, data);
        else await api.fixedIncomes.create(data);
      } else {
        const expense = { ...data, paymentMethod: form.paymentMethod };
        if (editing) await api.fixedExpenses.update(editing.id, expense);
        else await api.fixedExpenses.create(expense);
      }
      void load();
      return 'Salvo';
    });

    if (saved && editing) askPropagate(type, editing.id);
  }

  const toggleActive = useCallback(
    async (type: FixedType, item: FixedItem) => {
      try {
        if (type === 'income') await api.fixedIncomes.update(item.id, { active: !item.active });
        else await api.fixedExpenses.update(item.id, { active: !item.active });
        void load();
      } catch (e) {
        showError('Não foi possível atualizar', e);
      }
    },
    [load]
  );

  const deleteFixed = useCallback(
    (type: FixedType, item: FixedItem) => {
      confirmDelete('Excluir item fixo?', item.name, async () => {
        if (type === 'income') await api.fixedIncomes.delete(item.id);
        else await api.fixedExpenses.delete(item.id);
        void load();
      });
    },
    [load]
  );

  function openNew(type: 'income' | 'expense') {
    setModalType(type);
    setEditingItem(null);
    setForm({
      name: '',
      amount: '',
      dayOfMonth: '',
      category: '',
      paymentMethod: FEATURE_PAYMENTS && type === 'expense' ? 'PIX' : '',
      active: true,
    });
    formModal.open();
  }

  const openEdit = useCallback((type: FixedType, item: FixedItem) => {
    setModalType(type);
    setEditingItem(item);
    setForm({
      name: item.name,
      amount: formatAmountInput(item.amount),
      dayOfMonth: item.dayOfMonth.toString(),
      category: item.category,
      paymentMethod: (item as FixedExpense).paymentMethod || (FEATURE_PAYMENTS ? 'PIX' : ''),
      active: item.active,
    });
    openFormModal();
  }, [openFormModal]);

  const totalIn = fixedIncomes.reduce((s, i) => s + i.amount, 0);
  const totalEx = fixedExpenses.reduce((s, e) => s + e.amount, 0);

  return (
    <TabScreenTransition>
    <View style={[styles.root, { paddingTop: insets.top + theme.spacingMd }]}>
      <Text style={styles.pageTitle}>Fixos</Text>
      <Text style={styles.pageSubtitle}>Ganhos e gastos recorrentes</Text>
      <View style={styles.warnBox}>
        <Text style={styles.warnText}>
          Alterações aqui afetam apenas novos meses. Meses já gerados não são alterados automaticamente.
        </Text>
      </View>

      {fixedQuery.error ? (
        <LoadError
          message={fixedQuery.error}
          showingSaved={fixedQuery.data !== null}
          onRetry={() => void load()}
        />
      ) : null}
      {!fixedQuery.data ? (
        fixedQuery.error ? null : (
          <ActivityIndicator color={theme.accentPrimary} style={{ marginTop: 24 }} />
        )
      ) : (
        <ScrollView contentContainerStyle={{ paddingBottom: 120 }}>
          <View style={styles.sectionRow}>
            <Text style={styles.h2}>Ganhos fixos ({formatBrl(totalIn)})</Text>
            <Pressable style={styles.btnSm} onPress={() => openNew('income')}>
              <Text style={styles.btnSmText}>+ Novo</Text>
            </Pressable>
          </View>
          {fixedIncomes.map((inc) => (
            <FixedRow
              key={inc.id}
              type="income"
              item={inc}
              onToggle={toggleActive}
              onEdit={openEdit}
              onDelete={deleteFixed}
            />
          ))}
          {!fixedIncomes.length ? <Text style={styles.empty}>Nenhum ganho fixo</Text> : null}

          <View style={[styles.sectionRow, { marginTop: theme.spacingLg }]}>
            <Text style={styles.h2}>Gastos fixos ({formatBrl(totalEx)})</Text>
            <Pressable style={styles.btnSm} onPress={() => openNew('expense')}>
              <Text style={styles.btnSmText}>+ Novo</Text>
            </Pressable>
          </View>
          {fixedExpenses.map((ex) => (
            <FixedRow
              key={ex.id}
              type="expense"
              item={ex}
              onToggle={toggleActive}
              onEdit={openEdit}
              onDelete={deleteFixed}
            />
          ))}
          {!fixedExpenses.length ? <Text style={styles.empty}>Nenhum gasto fixo</Text> : null}

          <View style={[styles.card, { marginTop: theme.spacingLg }]}>
            <Text style={styles.h2}>Resumo mensal</Text>
            <Text style={styles.meta}>Ganhos: {formatBrl(totalIn)}</Text>
            <Text style={styles.meta}>Gastos: {formatBrl(totalEx)}</Text>
            <Text style={[styles.meta, { color: theme.accentPrimary, marginTop: 8 }]}>
              Líquido fixo: {formatBrl(totalIn - totalEx)}
            </Text>
          </View>
        </ScrollView>
      )}

      <FormModal
        {...formModal.props}
        title={editingItem ? 'Editar fixo' : modalType === 'income' ? 'Novo ganho fixo' : 'Novo gasto fixo'}
        onSubmit={() => void saveFixed()}>
        <Text style={styles.label}>Nome</Text>
        <TextInput style={styles.input} value={form.name} onChangeText={(t) => setForm({ ...form, name: t })} />
        <Text style={styles.label}>Valor</Text>
        <TextInput style={styles.input} keyboardType="decimal-pad" value={form.amount} onChangeText={(t) => setForm({ ...form, amount: t })} />
        <Text style={styles.label}>Dia do mês (1–31)</Text>
        <TextInput
          style={styles.input}
          keyboardType="number-pad"
          value={form.dayOfMonth}
          onChangeText={(t) => setForm({ ...form, dayOfMonth: t })}
        />
        <Text style={styles.label}>Categoria</Text>
        <CategoryPicker
          key={modalType}
          type={modalType}
          value={form.category}
          onChange={(category) => setForm({ ...form, category })}
          categories={modalCategories(modalType)}
        />
        {FEATURE_PAYMENTS && modalType === 'expense' ? (
          <>
            <Text style={[styles.label, { marginTop: 8 }]}>Pagamento</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled">
              {PAYMENT_METHODS.map((pm) => (
                <Pressable
                  key={pm}
                  style={[styles.pmChip, form.paymentMethod === pm && styles.pmChipActive]}
                  onPress={() => setForm({ ...form, paymentMethod: pm })}>
                  <Text style={[styles.pmText, form.paymentMethod === pm && styles.pmTextActive]}>{pm}</Text>
                </Pressable>
              ))}
            </ScrollView>
          </>
        ) : null}
        <View style={styles.switchRow}>
          <Text style={styles.label}>Ativo</Text>
          <Switch value={form.active} onValueChange={(v) => setForm({ ...form, active: v })} />
        </View>
      </FormModal>
    </View>
    </TabScreenTransition>
  );
}

/* memo: o formulário vive nesta tela, e cada tecla redesenharia a lista inteira. */
const FixedRow = memo(function FixedRow({
  type,
  item,
  onToggle,
  onEdit,
  onDelete,
}: {
  type: FixedType;
  item: FixedItem;
  onToggle: (type: FixedType, item: FixedItem) => void;
  onEdit: (type: FixedType, item: FixedItem) => void;
  onDelete: (type: FixedType, item: FixedItem) => void;
}) {
  const { name, amount, active } = item;
  const paymentMethod = FEATURE_PAYMENTS && 'paymentMethod' in item ? item.paymentMethod : null;
  const meta = `Dia ${item.dayOfMonth} · ${item.category}${paymentMethod ? ` · ${paymentMethod}` : ''}`;
  const theme = useTheme();
  const styles = useStyles();
  const border = type === 'income' ? theme.accentPrimary : theme.accentDanger;
  const color = type === 'income' ? theme.accentPrimary : theme.accentDanger;
  return (
    <View style={[styles.card, { opacity: active ? 1 : 0.55, borderLeftWidth: 4, borderLeftColor: border }]}>
      <Text style={styles.entryName}>
        {name}
        {!active ? <Text style={styles.inactive}> (Inativo)</Text> : null}
      </Text>
      <Text style={styles.meta}>{meta}</Text>
      <Text style={[styles.amount, { color }]}>{type === 'income' ? '+' : '-'} {formatBrl(amount)}</Text>
      <View style={styles.rowActions}>
        <View style={styles.switchRow}>
          <Text style={styles.small}>Ativo</Text>
          <Switch value={active} onValueChange={() => onToggle(type, item)} />
        </View>
        <Pressable onPress={() => onEdit(type, item)}>
          <Text style={styles.link}>Editar</Text>
        </Pressable>
        <Pressable onPress={() => onDelete(type, item)}>
          <Text style={[styles.link, { color: theme.accentDanger }]}>Excluir</Text>
        </Pressable>
      </View>
    </View>
  );
});

const useStyles = createThemedStyles((theme) =>
  StyleSheet.create({
    root: { flex: 1, backgroundColor: theme.bgPrimary, paddingHorizontal: theme.spacingLg },
    pageTitle: { fontFamily: FontFamily.uiSemiBold, fontSize: 26, color: theme.textPrimary },
    pageSubtitle: { fontFamily: FontFamily.ui, fontSize: 14, color: theme.textSecondary, marginTop: 4 },
    warnBox: {
      backgroundColor: theme.bgTertiary,
      padding: theme.spacingMd,
      borderRadius: theme.radiusMd,
      marginTop: theme.spacingMd,
      marginBottom: theme.spacingMd,
    },
    warnText: { fontFamily: FontFamily.ui, fontSize: 13, color: theme.textSecondary },
    sectionRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: theme.spacingSm },
    h2: { fontFamily: FontFamily.uiSemiBold, fontSize: 16, color: theme.textPrimary, flex: 1 },
    btnSm: { backgroundColor: theme.accentPrimary, paddingHorizontal: theme.spacingMd, paddingVertical: theme.spacingSm, borderRadius: theme.radiusMd },
    btnSmText: { fontFamily: FontFamily.uiSemiBold, fontSize: 13, color: theme.onAccent },
    card: {
      backgroundColor: theme.bgSecondary,
      borderRadius: theme.radiusLg,
      borderWidth: 1,
      borderColor: theme.border,
      padding: theme.spacingMd,
      marginBottom: theme.spacingSm,
    },
    entryName: { fontFamily: FontFamily.uiSemiBold, fontSize: 15, color: theme.textPrimary },
    inactive: { fontFamily: FontFamily.ui, fontSize: 12, color: theme.textMuted },
    meta: { fontFamily: FontFamily.ui, fontSize: 12, color: theme.textMuted, marginTop: 4 },
    amount: { fontFamily: FontFamily.displayBold, fontSize: 16, marginTop: 6 },
    rowActions: { flexDirection: 'row', alignItems: 'center', gap: theme.spacingMd, marginTop: theme.spacingSm, flexWrap: 'wrap' },
    switchRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    small: { fontFamily: FontFamily.ui, fontSize: 12, color: theme.textSecondary },
    link: { fontFamily: FontFamily.ui, fontSize: 14, color: theme.accentPrimary },
    empty: { fontFamily: FontFamily.ui, color: theme.textMuted, marginBottom: theme.spacingMd },
    label: { fontFamily: FontFamily.uiMedium, fontSize: 13, color: theme.textSecondary, marginBottom: 4 },
    input: {
      fontFamily: FontFamily.ui,
      fontSize: 16,
      color: theme.textPrimary,
      backgroundColor: theme.bgTertiary,
      borderWidth: 1,
      borderColor: theme.border,
      borderRadius: theme.radiusMd,
      padding: theme.spacingMd,
      marginBottom: theme.spacingSm,
    },
    catListBox: {
      borderWidth: 1,
      borderColor: theme.border,
      borderRadius: theme.radiusMd,
      backgroundColor: theme.bgTertiary,
      marginBottom: theme.spacingSm,
      overflow: 'hidden',
    },
    catRow: { paddingVertical: theme.spacingSm, paddingHorizontal: theme.spacingSm, borderBottomWidth: 1, borderBottomColor: theme.border },
    catRowActive: { backgroundColor: theme.bgSecondary },
    catText: { fontFamily: FontFamily.ui, color: theme.textPrimary },
    catEmptyBox: {
      borderWidth: 1,
      borderColor: theme.border,
      borderRadius: theme.radiusMd,
      padding: theme.spacingMd,
      marginBottom: theme.spacingSm,
      backgroundColor: theme.bgTertiary,
    },
    catEmptyText: { fontFamily: FontFamily.ui, fontSize: 13, color: theme.textSecondary, marginBottom: theme.spacingSm },
    btnAddCat: {
      marginTop: theme.spacingSm,
      alignSelf: 'flex-start',
      backgroundColor: theme.accentPrimary,
      paddingHorizontal: theme.spacingMd,
      paddingVertical: theme.spacingSm,
      borderRadius: theme.radiusMd,
    },
    btnAddCatText: { fontFamily: FontFamily.uiSemiBold, fontSize: 13, color: theme.onAccent },
    pmChip: {
      paddingHorizontal: theme.spacingMd,
      paddingVertical: theme.spacingSm,
      marginRight: theme.spacingSm,
      borderRadius: theme.radiusMd,
      borderWidth: 1,
      borderColor: theme.border,
    },
    pmChipActive: { borderColor: theme.accentPrimary },
    pmText: { fontFamily: FontFamily.ui, fontSize: 13, color: theme.textSecondary },
    pmTextActive: { color: theme.accentPrimary },
  })
);
