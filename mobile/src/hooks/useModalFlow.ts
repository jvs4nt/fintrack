import { useCallback, useMemo, useRef, useState } from 'react';

export type ModalSuccess = { label: string; detail?: string };

type ModalState = {
  visible: boolean;
  saving: boolean;
  error: string | null;
  success: ModalSuccess | null;
};

/** O que `AppModal` e `FormModal` precisam para refletir o fluxo. */
export type ModalFlowProps = ModalState & {
  onClose: () => void;
  onClosed: () => void;
};

const CLOSED: ModalState = { visible: false, saving: false, error: null, success: null };

/**
 * Ciclo de vida padrão de um modal: aberto → salvando → "Salvo" (ou erro no próprio modal) → fechado.
 *
 * `submit` recebe a gravação. O que ela lançar vira a mensagem de erro, com o formulário intacto; o que
 * ela devolver vira o texto do sucesso. A promise só resolve depois que o modal saiu da tela, então é
 * seguro abrir outro em seguida (o iOS não apresenta dois ao mesmo tempo).
 */
export function useModalFlow() {
  const [state, setState] = useState<ModalState>(CLOSED);
  const runId = useRef(0);
  const busy = useRef(false);
  const resolveClosed = useRef<(() => void) | null>(null);

  const onClosed = useCallback(() => {
    resolveClosed.current?.();
    resolveClosed.current = null;
  }, []);

  const start = useCallback(
    (next: Partial<ModalState>) => {
      runId.current += 1;
      busy.current = false;
      onClosed();
      setState({ ...CLOSED, ...next, visible: true });
    },
    [onClosed]
  );

  const open = useCallback(() => start({}), [start]);
  const openSuccess = useCallback((success: ModalSuccess) => start({ success }), [start]);

  /* Fechar é permitido durante a gravação (que não tem timeout); o modal reaparece com o resultado. */
  const onClose = useCallback(() => setState((s) => ({ ...s, visible: false })), []);

  const submit = useCallback(async (action: () => Promise<ModalSuccess | string>): Promise<boolean> => {
    if (busy.current) return false;
    const id = runId.current;
    busy.current = true;
    setState((s) => ({ ...s, saving: true, error: null }));
    try {
      const result = await action();
      if (id !== runId.current) return false;
      const closed = new Promise<void>((resolve) => {
        resolveClosed.current = resolve;
      });
      setState({
        visible: true,
        saving: false,
        error: null,
        success: typeof result === 'string' ? { label: result } : result,
      });
      await closed;
      return true;
    } catch (e) {
      const message = (e instanceof Error && e.message) || 'Não foi possível salvar. Tente de novo.';
      if (id === runId.current) {
        setState({ visible: true, saving: false, error: message, success: null });
      } else {
        setState((s) => ({ ...s, error: `O envio anterior falhou: ${message}` }));
      }
      return false;
    } finally {
      if (id === runId.current) busy.current = false;
    }
  }, []);

  const props: ModalFlowProps = useMemo(() => ({ ...state, onClose, onClosed }), [state, onClose, onClosed]);

  return { props, open, openSuccess, close: onClose, submit };
}
