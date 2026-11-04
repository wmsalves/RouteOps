import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api/resources';
import type { Role, User } from '../api/types';
import { ErrorMessage, Field, PageHeader, useAction } from '../components/common';
import { roleLabels } from '../labels';

export function UsersPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<Role>('OPERATOR');
  const [created, setCreated] = useState<User | null>(null);
  const { error, busy, run } = useAction();

  async function submit(event: FormEvent) {
    event.preventDefault();
    setCreated(null);
    await run(async () => {
      setCreated(await api.createUser({ email, password, role }));
      setEmail('');
      setPassword('');
    });
  }

  return (
    <>
      <PageHeader title="Usuários" />
      <form className="panel form-grid" onSubmit={(event) => void submit(event)}>
        <h2>Novo usuário</h2>
        <Field label="E-mail">
          <input type="email" required autoComplete="off" value={email} onChange={(event) => setEmail(event.target.value)} />
        </Field>
        <Field label="Senha (mínimo de 12 caracteres)">
          <input type="password" required minLength={12} autoComplete="new-password" value={password}
                 onChange={(event) => setPassword(event.target.value)} />
        </Field>
        <Field label="Perfil">
          <select value={role} onChange={(event) => setRole(event.target.value as Role)}>
            {Object.entries(roleLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </Field>
        <ErrorMessage message={error} />
        <div className="form-actions"><button className="primary" type="submit" disabled={busy}>Criar</button></div>
      </form>

      {created && (
        <p className="success" role="status">
          Usuário {created.email} criado.{' '}
          {created.role === 'DRIVER' && (
            <Link to={`/motoristas?userId=${created.id}`}>Cadastrar como motorista</Link>
          )}
        </p>
      )}
    </>
  );
}
