import { useState, type FormEvent } from 'react';
import { useAuth } from '../auth/AuthContext';
import { ErrorMessage, Field, useAction } from '../components/common';
import { Logo } from '../components/Icon';
import { Scene } from '../components/Scene';

export function LoginPage() {
  const { demo } = useAuth();

  return (
    <main className="login">
      {demo === true && <DemoLogin />}
      {demo === false && <PasswordLogin />}
    </main>
  );
}

function DemoLogin() {
  const { loginToDemo } = useAuth();
  const { error, busy, run } = useAction();

  return (
    <section className="panel" aria-labelledby="demo-title">
      <Scene />
      <Logo />
      <h1 id="demo-title">Demonstração</h1>
      <p className="muted">Acompanhe um dia de entregas em Belo Horizonte. Não é preciso criar conta.</p>
      <button className="primary" type="button" disabled={busy} onClick={() => void run(() => loginToDemo('OPERATOR'))}>
        Entrar como operador
      </button>
      <button type="button" disabled={busy} onClick={() => void run(() => loginToDemo('DRIVER'))}>
        Entrar como motorista
      </button>
      <ErrorMessage message={error} />
      <p className="muted">
        O operador planeja as rotas e acompanha o dia; o motorista registra cada parada. Os dados são fictícios, refeitos
        todo dia e compartilhados: outros visitantes veem o que você escrever.
      </p>
    </section>
  );
}

function PasswordLogin() {
  const { login } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const { error, busy, run } = useAction();

  function submit(event: FormEvent) {
    event.preventDefault();
    void run(() => login(email, password));
  }

  return (
    <form className="panel" onSubmit={submit}>
      <Scene />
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
  );
}
