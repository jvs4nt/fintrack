import React, { useEffect, useRef, useState } from 'react';
import type { ModalFlowProps, ModalSuccess } from '../hooks/useModalFlow';

/** Igual à duração de `modalCardOut` em App.css. */
const EXIT_MS = 160;
const SUCCESS_MS = 1500;
const SUCCESS_WITH_DETAIL_MS = 2600;

interface ModalProps {
  visible: boolean;
  /** Nome do diálogo para leitores de tela. */
  title: string;
  /** Preenchido, troca o conteúdo pelo check verde e fecha sozinho. */
  success?: ModalSuccess | null;
  size?: 'dialog' | 'form';
  onClose: () => void;
  /** Depois da animação de saída. */
  onClosed?: () => void;
  children?: React.ReactNode;
}

/**
 * Base de todos os modais: cartão central arredondado, com entrada, saída e estado de sucesso.
 * O `<dialog>` nativo cuida de Esc, foco preso no modal e conteúdo de trás inerte.
 */
export function Modal({ visible, title, success = null, size = 'dialog', onClose, onClosed, children }: ModalProps) {
  const [mounted, setMounted] = useState(visible);
  const [shownSuccess, setShownSuccess] = useState<ModalSuccess | null>(success);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const onClosedRef = useRef(onClosed);

  if (visible && !mounted) {
    setMounted(true);
    setShownSuccess(success);
  }

  useEffect(() => {
    onClosedRef.current = onClosed;
  });

  useEffect(() => {
    if (!mounted) return;
    const dialog = dialogRef.current;
    const previousFocus = document.activeElement as HTMLElement | null;
    if (dialog && !dialog.open) dialog.showModal();
    /* No toque, focar um campo abriria o teclado sem a pessoa pedir. */
    const field = window.matchMedia('(hover: hover)').matches
      ? cardRef.current?.querySelector<HTMLElement>('.modal-body :is(input, select, textarea)')
      : null;
    (field ?? cardRef.current)?.focus();
    return () => previousFocus?.focus?.();
  }, [mounted]);

  useEffect(() => {
    if (visible || !mounted) return;
    const timer = window.setTimeout(() => {
      setMounted(false);
      onClosedRef.current?.();
    }, EXIT_MS);
    return () => window.clearTimeout(timer);
  }, [visible, mounted]);

  const swapping = visible && success !== shownSuccess;
  useEffect(() => {
    if (!swapping) return;
    const timer = window.setTimeout(() => setShownSuccess(success), success ? EXIT_MS : 0);
    return () => window.clearTimeout(timer);
  }, [swapping, success]);

  if (!mounted) return null;

  return (
    <dialog
      ref={dialogRef}
      className={`modal-overlay ${visible ? '' : 'is-closing'}`}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        key={shownSuccess ? 'success' : 'content'}
        ref={cardRef}
        tabIndex={-1}
        className={`modal-container ${size === 'form' && !shownSuccess ? 'modal-form' : ''} ${
          !visible || swapping ? 'is-leaving' : ''
        }`}
      >
        {shownSuccess ? <SuccessPanel {...shownSuccess} onDone={onClose} /> : children}
      </div>
    </dialog>
  );
}

function SuccessPanel({ label, detail, onDone }: ModalSuccess & { onDone: () => void }) {
  const onDoneRef = useRef(onDone);
  useEffect(() => {
    onDoneRef.current = onDone;
  });

  useEffect(() => {
    const timer = window.setTimeout(
      () => onDoneRef.current(),
      detail ? SUCCESS_WITH_DETAIL_MS : SUCCESS_MS
    );
    return () => window.clearTimeout(timer);
  }, [detail]);

  return (
    <div className="modal-success" role="status" onClick={onDone}>
      <div className="modal-success-badge" aria-hidden="true">
        <svg viewBox="0 0 84 84">
          <path d="M26 43 L38 55 L59 32" pathLength={1} />
        </svg>
      </div>
      <div className="modal-success-text">
        <strong>{label}</strong>
        {detail && <p>{detail}</p>}
      </div>
    </div>
  );
}

export function ModalHeader({ title, onClose }: { title: string; onClose: () => void }) {
  return (
    <div className="modal-header">
      <h3 className="modal-title">{title}</h3>
      <button type="button" className="modal-close" onClick={onClose} aria-label="Fechar">
        ×
      </button>
    </div>
  );
}

export function ModalError({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <p className="modal-error" role="alert">
      {message}
    </p>
  );
}

interface FormModalProps extends ModalFlowProps {
  title: string;
  onSubmit: () => void;
  submitLabel?: string;
  children: React.ReactNode;
}

/** Formulário em modal. Use com `useModalFlow()`: `<FormModal {...flow.props} title=… onSubmit=…>`. */
export function FormModal({
  visible,
  saving,
  error,
  success,
  onClose,
  onClosed,
  title,
  onSubmit,
  submitLabel = 'Salvar',
  children,
}: FormModalProps) {
  return (
    <Modal visible={visible} title={title} success={success} size="form" onClose={onClose} onClosed={onClosed}>
      <ModalHeader title={title} onClose={onClose} />
      <form
        className="modal-form-content"
        onSubmit={(e) => {
          e.preventDefault();
          onSubmit();
        }}
      >
        <div className="modal-body">{children}</div>
        <ModalError message={error} />
        <div className="modal-footer">
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            Cancelar
          </button>
          <button type="submit" className="btn btn-primary" disabled={saving}>
            {saving ? 'Salvando…' : submitLabel}
          </button>
        </div>
      </form>
    </Modal>
  );
}
