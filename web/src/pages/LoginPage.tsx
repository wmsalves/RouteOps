import { useState, type FormEvent } from 'react';
import { useAuth } from '../auth/AuthContext';
import { ErrorMessage, Field, useAction } from '../components/common';
import { Logo } from '../components/Icon';

export function LoginPage() {
  const { login } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const { error, busy, run } = useAction();

  function submit(event: FormEvent) {
    event.preventDefault();
    void run(() => login(email, password));
  }

  return (
    <main className="login">
      <form className="panel" onSubmit={submit}>
        <h1><Logo /></h1>
        <p className="muted">Entre para gerenciar entregas e rotas.</p>
        <Field label="E-mail">
          <input type="email" autoComplete="username" required autoFocus value={email}
                 onChange={(event) => setEmail(event.target.value)} />
        </Field>
        <Field label="Senha">
          <input type="password" autoComplete="current-password" required value={password}
                 onChange={(event) => setPassword(event.target.value)} />
        </Field>
        <ErrorMessage message={error} />
        <button className="primary" type="submit" disabled={busy}>{busy ? 'Entrando…' : 'Entrar'}</button>
      </form>
    </main>
  );
}
