import { useState } from 'react';
import type { FailureReason } from '../api/types';
import { failureReasonLabels } from '../labels';

/** Pede o motivo no próprio lugar, porque um insucesso sem motivo não ajuda quem vai reagendar. */
export function FailureForm({ busy, onConfirm }: { busy: boolean; onConfirm: (reason: FailureReason) => void }) {
  const [reason, setReason] = useState<FailureReason | ''>('');
  const [open, setOpen] = useState(false);

  if (!open) return <button type="button" disabled={busy} onClick={() => setOpen(true)}>Não entregue</button>;
  return (
    <span className="inline-form">
      <select aria-label="Motivo do insucesso" autoFocus value={reason}
              onChange={(event) => setReason(event.target.value as FailureReason | '')}>
        <option value="">Escolha o motivo</option>
        {Object.entries(failureReasonLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
      </select>
      <button className="danger" type="button" disabled={busy || !reason} onClick={() => reason && onConfirm(reason)}>Confirmar</button>
      <button type="button" onClick={() => setOpen(false)}>Voltar</button>
    </span>
  );
}
