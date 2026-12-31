import type { ModalSuccess } from '@/src/hooks/useModalFlow';

/**
 * Diálogos do app, chamáveis de qualquer lugar; quem desenha é o `DialogProvider`.
 * Não chame com um `FormModal` aberto: dentro do formulário, lance o erro no `submit` do `useModalFlow`.
 */

type Action = () => Promise<ModalSuccess | string>;

export type DialogOption = {
  label: string;
  /** Sem ação, a opção só fecha o diálogo. */
  action?: Action;
};

export type DialogRequest =
  | { kind: 'confirm'; title: string; message: string; confirmLabel: string; action: Action }
  | { kind: 'choice'; title: string; message: string; options: DialogOption[] }
  | { kind: 'error'; title: string; message?: string }
  | ({ kind: 'success' } & ModalSuccess);

type Presenter = (request: DialogRequest) => void;

let presenter: Presenter | null = null;

export function registerDialogPresenter(fn: Presenter | null) {
  presenter = fn;
}

function present(request: DialogRequest) {
  if (!presenter) console.warn('[FinTrack] DialogProvider não montado:', request.kind);
  presenter?.(request);
}

/** Pergunta, executa a exclusão no próprio diálogo e termina em "Excluído" (ou mostra o erro ali). */
export function confirmDelete(title: string, itemName: string, action: () => Promise<unknown>) {
  present({
    kind: 'confirm',
    title,
    message: `“${itemName}” será excluído. Essa ação não pode ser desfeita.`,
    confirmLabel: 'Excluir',
    action: async () => {
      await action();
      return 'Excluído';
    },
  });
}

export function chooseAction(title: string, message: string, options: DialogOption[]) {
  present({ kind: 'choice', title, message, options });
}

/** Check verde que fecha sozinho. */
export function showSuccess(label: string, detail?: string) {
  present({ kind: 'success', label, detail });
}

export function showError(title: string, error?: unknown) {
  const message = error instanceof Error ? error.message : typeof error === 'string' ? error : undefined;
  present({ kind: 'error', title, message });
}
