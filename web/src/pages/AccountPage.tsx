import { useState, type FormEvent } from 'react';
import { api } from '../api/resources';
import { ErrorMessage, Field, PageHeader, useAction } from '../components/common';

export function AccountPage() {
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [changed, setChanged] = useState(false);
  const { error, busy, run } = useAction();

  async function submit(event: FormEvent) {
    event.preventDefault();
    setChanged(false);
    if (await run(() => api.changeOwnPassword(currentPassword, newPassword))) {
      setCurrentPassword('');
      setNewPassword('');
      setChanged(true);
    }
  }

  return (
    <>
      <PageHeader title="Minha conta" />
      <form className="panel form-grid" onSubmit={(event) => void submit(event)}>
        <h2>Alterar senha</h2>
        <Field label="Senha atual">
          <input type="password" required autoComplete="current-password" value={currentPassword}
                 onChange={(event) => setCurrentPassword(event.target.value)} />
        </Field>
        <Field label="Nova senha (mínimo de 12 caracteres)">
          <input type="password" required minLength={12} autoComplete="new-password" value={newPassword}
                 onChange={(event) => setNewPassword(event.target.value)} />
        </Field>
        <ErrorMessage message={error} />
        <div className="form-actions"><button className="primary" type="submit" disabled={busy}>Alterar</button></div>
        {changed && <p className="success" role="status">Senha alterada.</p>}
      </form>
    </>
  );
}
