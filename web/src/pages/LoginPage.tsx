import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../api/resources';
import { useAuth } from '../auth/AuthContext';
import { ErrorMessage, Field, useAction } from '../components/common';
import { RowText } from '../components/Card';
import { Icon, Logo } from '../components/Icon';
import { VehicleImage } from '../components/VehicleImage';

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
  const navigate = useNavigate();
  const { error, busy, run } = useAction();

  return (
    <section className="card" aria-labelledby="demo-title">
      <div className="block login-intro">
        <VehicleImage model="" />
        <Logo />
        <h1 id="demo-title">Um dia de entregas em Belo Horizonte</h1>
        <p className="muted">Escolha por onde começar. Não é preciso criar conta.</p>
      </div>
      <button className="row" type="button" disabled={busy} onClick={() => void run(() => loginToDemo('OPERATOR'))}>
        <RowText icon="routes" title="Entrar como operador">Planeje rotas e acompanhe o dia no mapa</RowText><Icon name="next" />
      </button>
      <button className="row" type="button" disabled={busy} onClick={() => void run(() => loginToDemo('DRIVER'))}>
        <RowText icon="vehicles" title="Entrar como motorista">Faça as entregas da rota, uma por vez</RowText><Icon name="next" />
      </button>
      <button className="row" type="button" disabled={busy}
              onClick={() => void run(async () => navigate(`/rastreio/${(await api.demoTracking()).code}`))}>
        <RowText icon="deliveries" title="Acompanhar uma entrega">Veja o que o destinatário vê, sem login</RowText><Icon name="next" />
      </button>
      <ErrorMessage message={error} />
      <p className="muted small">
        Dados fictícios, refeitos todo dia e compartilhados: outros visitantes veem o que você escrever.
      </p>
    </section>
  );
}

function PasswordLogin() {
  const { login } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [visible, setVisible] = useState(false);
  const { error, busy, run } = useAction();

  function submit(event: FormEvent) {
    event.preventDefault();
    // O navegador guardaria a senha visível como um texto comum do formulário.
    setVisible(false);
    void run(() => login(email, password));
  }

  return (
    <form className="card" onSubmit={submit}>
      <div className="block login-intro">
        <VehicleImage model="" />
        <h1><Logo /></h1>
        <p className="muted">Entre para gerenciar entregas e rotas.</p>
      </div>
      <div className="block login-fields">
        <Field label="E-mail">
          <input type="email" autoComplete="username" required autoFocus value={email}
                 onChange={(event) => setEmail(event.target.value)} />
        </Field>
        <div className="password-field">
          <Field label="Senha">
            <input type={visible ? 'text' : 'password'} autoComplete="current-password" autoCapitalize="none" spellCheck={false} required
                   value={password} onChange={(event) => setPassword(event.target.value)} />
          </Field>
          <button type="button" className="link small" onClick={() => setVisible(!visible)}>{visible ? 'Ocultar senha' : 'Mostrar senha'}</button>
        </div>
      </div>
      <ErrorMessage message={error} />
      <button className="primary large" type="submit" disabled={busy}>{busy ? 'Entrando…' : 'Entrar'}</button>
    </form>
  );
}
