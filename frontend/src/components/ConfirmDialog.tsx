import React, { createContext, useCallback, useContext, useMemo, useState } from 'react';
import { useModalFlow, type ModalSuccess } from '../hooks/useModalFlow';
import { Modal, ModalError, ModalHeader } from './Modal';

type Action = () => Promise<ModalSuccess | string>;

export interface DialogOption {
  label: string;
  /** Sem ação, a opção só fecha o diálogo. */
  action?: Action;
}

type DialogRequest =
  | { kind: 'confirm'; title: string; message: string; confirmLabel: string; action: Action }
  | { kind: 'choice'; title: string; message: string; options: DialogOption[] };

interface ConfirmContextValue {
  /** Pergunta, executa a exclusão no próprio diálogo e termina em "Excluído" (ou mostra o erro ali). */
  confirmDelete: (title: string, itemName: string, action: () => Promise<unknown>) => void;
  chooseAction: (title: string, message: string, options: DialogOption[]) => void;
}

const ConfirmContext = createContext<ConfirmContextValue | null>(null);

export function ConfirmProvider({ children }: { children: React.ReactNode }) {
  const { props, open, close, submit } = useModalFlow();
  const [request, setRequest] = useState<DialogRequest | null>(null);

  const present = useCallback(
    (next: DialogRequest) => {
      setRequest(next);
      open();
    },
    [open]
  );

  const value = useMemo<ConfirmContextValue>(
    () => ({
      confirmDelete: (title, itemName, action) =>
        present({
          kind: 'confirm',
          title,
          message: `“${itemName}” será excluído. Essa ação não pode ser desfeita.`,
          confirmLabel: 'Excluir',
          action: async () => {
            await action();
            return 'Excluído';
          },
        }),
      chooseAction: (title, message, options) => present({ kind: 'choice', title, message, options }),
    }),
    [present]
  );

  return (
    <ConfirmContext.Provider value={value}>
      {children}
      <Modal
        visible={props.visible}
        title={request?.title ?? ''}
        success={props.success}
        onClose={props.onClose}
        onClosed={props.onClosed}
      >
        {request && (
          <>
            <ModalHeader title={request.title} onClose={close} />
            <div className="modal-body">
              <p className="confirm-message">{request.message}</p>
              {request.kind === 'choice' && (
                <div className="confirm-choices">
                  {request.options.map(({ label, action }) => (
                    <button
                      key={label}
                      type="button"
                      className="btn btn-secondary confirm-choice-btn"
                      disabled={props.saving}
                      onClick={() => (action ? void submit(action) : close())}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              )}
            </div>
            <ModalError message={props.error} />
            <div className="modal-footer">
              <button type="button" className="btn btn-secondary" onClick={close}>
                Cancelar
              </button>
              {request.kind === 'confirm' && (
                <button
                  type="button"
                  className="btn btn-danger"
                  disabled={props.saving}
                  onClick={() => void submit(request.action)}
                >
                  {props.saving ? 'Excluindo…' : request.confirmLabel}
                </button>
              )}
            </div>
          </>
        )}
      </Modal>
    </ConfirmContext.Provider>
  );
}

export function useConfirm(): ConfirmContextValue {
  const ctx = useContext(ConfirmContext);
  if (!ctx) {
    throw new Error('useConfirm must be used within ConfirmProvider');
  }
  return ctx;
}
