import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api/resources';
import type { Role, User } from '../api/types';
import { useSession } from '../auth/AuthContext';
import { Card, RowText } from '../components/Card';
import { EmptyList, ErrorMessage, Field, LoadError, PageHeader, Pagination, StatusBadge, useAction } from '../components/common';
import { Icon, type IconName } from '../components/Icon';
import { roleLabels } from '../labels';
import { useAsync } from '../useAsync';

const PAGE_SIZE = 20;

const roleIcons: Record<Role, IconName> = { ADMIN: 'users', OPERATOR: 'dashboard', DRIVER: 'drivers' };

const roleDescriptions: Record<Role, string> = {
  ADMIN: 'Faz tudo o que o operador faz e cuida dos usuários.',
  OPERATOR: 'Cadastra entregas, planeja as rotas e acompanha o dia.',
  DRIVER: 'Vê apenas as próprias rotas e registra cada parada.',
};

/** Lista de usuários de um lado e o escolhido, ou o cadastro, do outro. */
export function UsersPage() {
  const { userId } = useSession();
  const [page, setPage] = useState(0);
  const [role, setRole] = useState<Role | ''>('');
  const [chosenId, setChosenId] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const users = useAsync(() => api.listUsers({ page, size: PAGE_SIZE, role: role || undefined }), [page, role]);

  const list = users.data?.content ?? [];
  const chosen = list.find((user) => user.id === chosenId);
  const shown = chosen ?? list[0];

  function open(id: string | null, form = false) {
    setChosenId(id);
    setAdding(form);
    setNotice(null);
    window.scrollTo({ top: 0 });
  }

  function filter(next: Role | '') {
    setRole(next);
    setPage(0);
    open(null);
  }

  async function changed(id: string, message: string) {
    open(id);
    setNotice(message);
    await users.reload();
  }

  return (
    <>
      <PageHeader title="Usuários" action={(
        <button type="button" className="primary" onClick={() => open(null, true)}><Icon name="add" />Novo usuário</button>
      )} />
      <div className="chips" role="group" aria-label="Filtrar usuários">
        <button type="button" aria-pressed={role === ''} onClick={() => filter('')}>Todos</button>
        {(Object.entries(roleLabels) as [Role, string][]).map(([value, label]) => (
          <button key={value} type="button" aria-pressed={role === value} onClick={() => filter(value)}>{label}</button>
        ))}
      </div>
      <LoadError loads={[users]} />
      {notice && <p className="notice" role="status">{notice}</p>}
      {!users.data && users.loading && <div className="card skeleton" aria-label="Carregando os usuários" role="status" />}

      {users.data && (
        <div className={`split${chosen || adding ? ' split-open' : ''}`}>
          <div className="split-list">
            <Card icon="users" title={role === '' ? 'Todos os usuários' : roleLabels[role]}
                  aside={<span className="pill">{users.data.totalElements}</span>}>
              {/* A lista só fica vazia com filtro: sem ele, quem está usando a tela sempre aparece. */}
              {list.length === 0 && !users.loading && !users.error
                && <EmptyList message="Nenhum usuário com este perfil." action="Limpar filtro" onAction={() => filter('')} />}
              {list.map((user) => (
                <button key={user.id} type="button" className="row" aria-current={(!adding && user === shown) || undefined} onClick={() => open(user.id)}>
                  <RowText icon={roleIcons[user.role]} title={user.email}>
                    {roleLabels[user.role]}{user.id === userId && ', você'}{!user.active && ', inativo'}
                  </RowText>
                  <Icon name="next" />
                </button>
              ))}
            </Card>
            <Pagination page={users.data} onChange={(next) => { open(null); setPage(next); }} />
          </div>
          {adding ? (
            <NewUserForm onClose={() => open(null)} onCreated={async (user) => {
              // O novo usuário pode não caber no filtro atual, e quem cadastrou precisa vê-lo na lista.
              filter('');
              await changed(user.id, `Usuário ${user.email} criado.`);
            }} />
          ) : shown && (
            <UserDetails key={shown.id} user={shown} own={shown.id === userId} onBack={() => open(null)}
                         onChanged={(message) => changed(shown.id, message)} />
          )}
        </div>
      )}
    </>
  );
}

function UserDetails({ user, own, onBack, onChanged }: {
  user: User; own: boolean; onBack: () => void; onChanged: (message: string) => Promise<void>;
}) {
  const [asking, setAsking] = useState<'password' | 'deactivate' | null>(null);
  const [password, setPassword] = useState('');
  const { error, busy, run } = useAction();

  async function act(operation: () => Promise<unknown>, message: string) {
    if (!await run(operation)) return;
    setAsking(null);
    setPassword('');
    await onChanged(message);
  }

  return (
    <section className="card split-detail" aria-labelledby="user-details-title">
      <button type="button" className="split-back" onClick={onBack}><Icon name="previous" />Todos os usuários</button>
      <header>
        <span className="tile"><Icon name={roleIcons[user.role]} /></span>
        <h2 id="user-details-title" className="break">{user.email}</h2>
        <StatusBadge status={user.active ? 'delivered' : 'cancelled'} label={user.active ? 'Ativo' : 'Inativo'} />
      </header>
      <div className="block">
        <h3>{roleLabels[user.role]}</h3>
        <p className="muted">{roleDescriptions[user.role]}</p>
        {user.role === 'DRIVER' && (
          <p>Para receber rotas, também precisa de nome e CNH. <Link to={`/motoristas?userId=${user.id}`}>Cadastrar motorista</Link></p>
        )}
      </div>
      <ErrorMessage message={error} />
      {asking === 'password' && (
        <form className="user-password" onSubmit={(event) => {
          event.preventDefault();
          void act(() => api.resetUserPassword(user.id, password), `Senha de ${user.email} redefinida.`);
        }}>
          <div className="block">
            <Field label="Nova senha (mínimo de 12 caracteres)">
              <input type="password" required minLength={12} autoComplete="new-password" autoFocus value={password}
                     onChange={(event) => setPassword(event.target.value)} />
            </Field>
          </div>
          <footer>
            <button type="button" disabled={busy} onClick={() => setAsking(null)}>Voltar</button>
            <button type="submit" className="primary" disabled={busy}>Salvar senha</button>
          </footer>
        </form>
      )}
      {asking === 'deactivate' && (
        <footer role="group" aria-label="Confirmar desativação">
          <p>Desativar este usuário? O acesso já aberto continua até expirar.</p>
          <button type="button" className="danger" autoFocus disabled={busy}
                  onClick={() => void act(() => api.setUserActive(user.id, false), `${user.email} não pode mais entrar.`)}>Sim, desativar</button>
          <button type="button" disabled={busy} onClick={() => setAsking(null)}>Voltar</button>
        </footer>
      )}
      {asking === null && (
        <footer>
          {!own && user.active && <button type="button" onClick={() => setAsking('deactivate')}>Desativar</button>}
          {!own && !user.active && (
            <button type="button" disabled={busy}
                    onClick={() => void act(() => api.setUserActive(user.id, true), `${user.email} pode entrar de novo.`)}>Reativar</button>
          )}
          <button type="button" onClick={() => setAsking('password')}>Redefinir senha</button>
        </footer>
      )}
    </section>
  );
}

function NewUserForm({ onClose, onCreated }: { onClose: () => void; onCreated: (user: User) => Promise<void> }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<Role>('OPERATOR');
  const { error, busy, run } = useAction();

  async function submit(event: FormEvent) {
    event.preventDefault();
    await run(async () => onCreated(await api.createUser({ email, password, role })));
  }

  return (
    <form className="card split-detail" aria-labelledby="user-form-title" onSubmit={(event) => void submit(event)}>
      <header><span className="tile"><Icon name="account" /></span><h2 id="user-form-title">Novo usuário</h2></header>
      <div className="block form-grid">
        <Field label="E-mail">
          <input type="email" required autoFocus autoComplete="off" value={email} onChange={(event) => setEmail(event.target.value)} />
        </Field>
        <Field label="Senha (mínimo de 12 caracteres)">
          <input type="password" required minLength={12} autoComplete="new-password" value={password}
                 onChange={(event) => setPassword(event.target.value)} />
        </Field>
      </div>
      <fieldset className="roles">
        <legend>O que esta pessoa vai fazer?</legend>
        {(Object.entries(roleLabels) as [Role, string][]).map(([value, label]) => (
          <label key={value} className="row choice">
            <input type="radio" name="role" checked={role === value} onChange={() => setRole(value)} />
            <span className="row-text"><strong>{label}</strong><span className="muted small">{roleDescriptions[value]}</span></span>
          </label>
        ))}
      </fieldset>
      <ErrorMessage message={error} />
      <footer>
        <button type="button" disabled={busy} onClick={onClose}>Voltar</button>
        <button className="primary" type="submit" disabled={busy}>Criar usuário</button>
      </footer>
    </form>
  );
}
