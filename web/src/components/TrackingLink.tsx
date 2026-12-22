import { useState } from 'react';
import { api } from '../api/resources';
import { ErrorMessage, useAction } from './common';

/** O sistema não guarda o contato do destinatário, então quem opera copia o link e envia. */
export function TrackingLink({ deliveryId }: { deliveryId: string }) {
  const [link, setLink] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const { error, busy, run } = useAction();

  async function copy(text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
    } catch {
      // Alguns navegadores só deixam copiar logo após o toque; o link fica à vista para copiar de novo ou à mão.
      setCopied(false);
    }
  }

  return (
    <div className="block tracking-link">
      <div>
        <h3>Rastreio para o destinatário</h3>
        <p className="muted small" role="status">
          {link === null ? 'Mostra a situação e o horário, sem login e sem o endereço.'
            : copied ? 'Link copiado. Envie para quem vai receber.' : 'O navegador não deixou copiar. Copie o link abaixo.'}
        </p>
      </div>
      <button type="button" disabled={busy} onClick={() => void (link ? copy(link) : run(async () => {
        const created = `${location.origin}/rastreio/${(await api.trackingLink(deliveryId)).code}`;
        await copy(created);
        setLink(created);
      }))}>Copiar link</button>
      {link && <a href={link} target="_blank" rel="noreferrer">{link}</a>}
      <ErrorMessage message={error} />
    </div>
  );
}
