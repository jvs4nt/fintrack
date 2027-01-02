import React, { useEffect, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { useApi } from '../hooks/useApi';
import type { TelegramStatus } from '../types';
import { useToast } from './ToastProvider';

/** Conexão com o bot do Telegram. Não aparece se o bot estiver desligado ou não for para esta conta. */
function TelegramCard() {
  const api = useApi();
  const toast = useToast();
  const [status, setStatus] = useState<TelegramStatus | null>(null);
  const [linkUrl, setLinkUrl] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const refresh = async () => {
      try {
        const next = await api.telegram.getStatus();
        setStatus(next);
        if (next.connected) setLinkUrl(null);
      } catch {
        /* Sem resposta, mantém o que já estava na tela. */
      }
    };
    void refresh();
    /* A conexão termina no Telegram: ao voltar para cá, confere de novo. */
    window.addEventListener('focus', refresh);
    return () => window.removeEventListener('focus', refresh);
  }, []);

  if (!status?.available) return null;

  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    try {
      await action();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao falar com o Telegram');
    } finally {
      setBusy(false);
    }
  };

  const connect = () => run(async () => setLinkUrl((await api.telegram.createLink()).url));

  const disconnect = () =>
    run(async () => {
      await api.telegram.disconnect();
      setStatus({ available: true, connected: false });
      toast.success('Telegram desconectado.');
    });

  return (
    <div className="card" style={{ maxWidth: '400px', marginTop: 'var(--spacing-lg)' }}>
      <h2 style={{ fontSize: '1rem', marginBottom: 'var(--spacing-xs)' }}>Telegram</h2>
      <p style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', marginBottom: 'var(--spacing-md)' }}>
        {status.connected
          ? 'Conectado. Mande “mercado 87,50” para o bot e o gasto aparece aqui.'
          : linkUrl
            ? 'Aponte a câmera do celular para o código e, no Telegram, toque em Iniciar. Vale por 10 minutos.'
            : 'Registre gastos e converse sobre as suas contas por mensagem.'}
      </p>
      {status.connected ? (
        <button type="button" className="btn btn-secondary" disabled={busy} onClick={disconnect}>
          Desconectar
        </button>
      ) : linkUrl ? (
        <>
          {/* Fundo branco também no tema escuro: a câmera precisa do contraste. */}
          <div style={{ width: 'fit-content', padding: 12, borderRadius: 12, background: '#fff', lineHeight: 0 }}>
            <QRCodeSVG value={linkUrl} size={176} title="QR code para conectar o Telegram" />
          </div>
          <p style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', marginTop: 'var(--spacing-md)' }}>
            Tem o Telegram neste aparelho?{' '}
            <a href={linkUrl} target="_blank" rel="noreferrer" style={{ color: 'var(--accent-primary)' }}>
              Abrir aqui
            </a>
          </p>
        </>
      ) : (
        <button type="button" className="btn btn-primary" disabled={busy} onClick={connect}>
          {busy ? 'Gerando link…' : 'Conectar'}
        </button>
      )}
    </div>
  );
}

export default TelegramCard;
