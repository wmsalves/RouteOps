import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api/resources';
import type { Role, User } from '../api/types';
import { useSession } from '../auth/AuthContext';
import { ErrorMessage, Field, PageHeader, Pagination, StatusBadge, useAction } from '../components/common';
import { roleLabels } from '../labels';
import { useAsync } from '../useAsync';

const PAGE_SIZE = 20;

export function UsersPage() {
  const { userId } = useSession();
  const [page, setPage] = useState(0);
  const [role, setRole] = useState<Role | ''>('');
  const [resetting, setResetting] = useState<User | null>(null);
  const users = useAsync(() => api.listUsers({ page, size: PAGE_SIZE, role: role || undefined }), [page, role]);
  const action = useAction();

  async function toggleActive(user: User) {
    if (user.active && !window.confirm(`Desativar ${user.email}? O acesso já aberto continua até o token expirar.`)) return;
    await action.run(() => api.setUserActive(user.id, !user.active));
    await users.reload();
  }

  return (
    <>
      <PageHeader title="Usuários" />
      <NewUserForm onCreated={() => void users.reload()} />

      {resetting && (
        <ResetPasswordForm key={resetting.id} user={resetting} onClose={() => setResetting(null)} />
      )}

      <div className="filters">
        <Field label="Perfil">
          <select value={role} onChange={(event) => { setRole(event.target.value as Role | ''); setPage(0); }}>
            <option value="">Todos</option>
            {Object.entries(roleLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </Field>
      </div>

      <ErrorMessage message={users.error ?? action.error} />

      {users.data && users.data.content.length === 0 && !users.loading && (
        <p className="empty">Nenhum usuário encontrado.</p>
      )}

      {users.data && users.data.content.length > 0 && (
        <div className="table-wrapper">
          <table>
            <thead><tr><th>E-mail</th><th>Perfil</th><th>Situação</th><th>Ações</th></tr></thead>
            <tbody>
              {users.data.content.map((user) => (
                <tr key={user.id}>
                  <td>{user.email}{user.id === userId && <span className="muted"> (você)</span>}</td>
                  <td>{roleLabels[user.role]}</td>
                  <td>
                    <StatusBadge status={user.active ? 'delivered' : 'cancelled'} label={user.active ? 'Ativo' : 'Inativo'} />
                  </td>
                  <td>
                    <div className="actions">
                      <button type="button" onClick={() => setResetting(user)}>Redefinir senha</button>
                      {user.id !== userId && (
                        <button type="button" disabled={action.busy} className={user.active ? 'danger' : undefined}
                                onClick={() => void toggleActive(user)}>
                          {user.active ? 'Desativar' : 'Reativar'}
                        </button>
                      )}
                      {user.role === 'DRIVER' && <Link to={`/motoristas?userId=${user.id}`}>Cadastrar motorista</Link>}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {users.data && <Pagination page={users.data} onChange={setPage} />}
    </>
  );
}

function NewUserForm({ onCreated }: { onCreated: () => void }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<Role>('OPERATOR');
  const { error, busy, run } = useAction();

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (await run(() => api.createUser({ email, password, role }))) {
      setEmail('');
      setPassword('');
      onCreated();
    }
  }

  return (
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
  );
}

function ResetPasswordForm({ user, onClose }: { user: User; onClose: () => void }) {
  const [password, setPassword] = useState('');
  const { error, busy, run } = useAction();

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (await run(() => api.resetUserPassword(user.id, password))) onClose();
  }

  return (
    <form className="panel form-grid" onSubmit={(event) => void submit(event)}>
      <h2>Redefinir senha de {user.email}</h2>
      <Field label="Nova senha (mínimo de 12 caracteres)">
        <input type="password" required minLength={12} autoComplete="new-password" autoFocus value={password}
               onChange={(event) => setPassword(event.target.value)} />
      </Field>
      <ErrorMessage message={error} />
      <div className="form-actions">
        <button className="primary" type="submit" disabled={busy}>Salvar</button>
        <button type="button" onClick={onClose}>Voltar</button>
      </div>
    </form>
  );
}
