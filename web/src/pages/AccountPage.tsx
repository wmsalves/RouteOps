import { useState, type FormEvent } from 'react';
import { api } from '../api/resources';
import { ErrorMessage, Field, useAction } from '../components/common';
import { Icon } from '../components/Icon';

export function AccountPage() {
  return (
    <div className="account">
      <PasswordCard />
      <OtherDevicesCard />
    </div>
  );
}

function OtherDevicesCard() {
  const [ended, setEnded] = useState(false);
  const { error, busy, run } = useAction();

  async function end() {
    setEnded(false);
    if (await run(() => api.logoutOthers())) setEnded(true);
  }

  return (
    <section className="card" aria-labelledby="devices-title">
      <header><span className="tile"><Icon name="logout" /></span><h2 id="devices-title">Outros aparelhos</h2></header>
      <div className="block">
        <p>Entrou em um celular ou computador que não usa mais? Saia de todos, menos deste.</p>
        <p className="muted small">Quem estiver com o sistema aberto perde o acesso em cerca de 10 minutos.</p>
      </div>
      <ErrorMessage message={error} />
      {ended && <p className="notice" role="status">Os outros aparelhos foram desconectados.</p>}
      <button className="large" type="button" disabled={busy} onClick={() => void end()}>Sair dos outros aparelhos</button>
    </section>
  );
}

function PasswordCard() {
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
    <form className="card" aria-labelledby="account-title" onSubmit={(event) => void submit(event)}>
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
      {changed && <p className="notice" role="status">Senha alterada. Os outros aparelhos foram desconectados.</p>}
      <button className="primary large" type="submit" disabled={busy}>Alterar senha</button>
    </form>
  );
}
