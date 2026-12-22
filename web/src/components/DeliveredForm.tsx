import { useState } from 'react';

/** A operação registra pelo motorista sem a assinatura, porque quem recebeu não está ali. */
export function DeliveredForm({ busy, onConfirm }: { busy: boolean; onConfirm: (receivedBy: string) => void }) {
  const [receivedBy, setReceivedBy] = useState('');
  const [open, setOpen] = useState(false);

  if (!open) return <button type="button" className="primary" disabled={busy} onClick={() => setOpen(true)}>Entregue</button>;
  return (
    <form className="inline-form" onSubmit={(event) => { event.preventDefault(); onConfirm(receivedBy); }}>
      <input aria-label="Quem recebeu" placeholder="Quem recebeu" required pattern=".*\S.*" maxLength={120} autoFocus autoComplete="off"
             value={receivedBy} onChange={(event) => setReceivedBy(event.target.value)} />
      <button className="primary" type="submit" disabled={busy}>Confirmar</button>
      <button type="button" onClick={() => setOpen(false)}>Voltar</button>
    </form>
  );
}
