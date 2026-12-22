import { useState, type FormEvent } from 'react';
import { api } from '../api/resources';
import { ErrorMessage, Field, useAction } from '../components/common';
import { Icon } from '../components/Icon';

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
    <form className="card account" aria-labelledby="account-title" onSubmit={(event) => void submit(event)}>
      <header><span className="tile"><Icon name="account" /></span><h1 id="account-title">Alterar senha</h1></header>
      <div className="block">
        <Field label="Senha atual">
          <input type="password" required autoComplete="current-password" value={currentPassword}
                 onChange={(event) => setCurrentPassword(event.target.value)} />
        </Field>
        <Field label="Nova senha (mínimo de 12 caracteres)">
          <input type="password" required minLength={12} autoComplete="new-password" value={newPassword}
                 onChange={(event) => setNewPassword(event.target.value)} />
        </Field>
      </div>
      <ErrorMessage message={error} />
      {changed && <p className="notice" role="status">Senha alterada.</p>}
      <button className="primary large" type="submit" disabled={busy}>Alterar senha</button>
    </form>
  );
}
