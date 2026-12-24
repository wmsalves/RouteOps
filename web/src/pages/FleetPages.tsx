import { useState, type FormEvent, type ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api } from '../api/resources';
import type { Page, RouteOverview } from '../api/types';
import { useAuth, useSession } from '../auth/AuthContext';
import { EmptyList, ErrorMessage, Field, LoadError, PageHeader, Pagination, useAction } from '../components/common';
import { Icon, type IconName } from '../components/Icon';
import { VehicleImage } from '../components/VehicleImage';
import { formatKg, initials } from '../labels';
import { openRoute, pendingCount } from '../overview';
import { useAsync } from '../useAsync';

const PAGE_SIZE = 20;

export function DriversPage() {
  const { role } = useSession();
  const { demo } = useAuth();
  const [searchParams] = useSearchParams();
  const [page, setPage] = useState(0);
  const [adding, setAdding] = useState(searchParams.has('userId'));
  const [notice, setNotice] = useState<string | null>(null);
  const drivers = useAsync(() => api.listDrivers(page, PAGE_SIZE), [page]);
  const day = useAsync(() => api.overview(), []);
  // Cada motorista depende de um usuário criado por um administrador, e a demonstração não tem um.
  const canAdd = demo === false && !adding;

  function add() {
    setAdding(true);
    setNotice(null);
  }

  return (
    <>
      <PageHeader title="Motoristas" action={canAdd && (
        <button type="button" className="primary" onClick={add}><Icon name="add" />Novo motorista</button>
      )} />
      {adding && (
        <DriverForm admin={role === 'ADMIN'} initialUserId={searchParams.get('userId') ?? ''} onClose={() => setAdding(false)}
                    onSaved={async (name) => { setAdding(false); setNotice(`${name} já pode receber rotas.`); await drivers.reload(); }} />
      )}
      {notice && <p className="notice" role="status">{notice}</p>}
      <LoadError loads={[drivers, day]} />
      <FleetGrid page={drivers.data} loading={drivers.loading} onPage={setPage}
                 empty={<EmptyList message="Nenhum motorista cadastrado." action={canAdd ? 'Cadastrar motorista' : undefined} onAction={add} />}>
        {drivers.data?.content.map((driver) => {
          const route = openRoute(day.data?.routes ?? [], (candidate) => candidate.driverId === driver.id);
          return (
            <li key={driver.id} className="card">
              <div className="block fleet-card">
                <span className="avatar" aria-hidden="true">{initials(driver.name)}</span>
                <h2>{driver.name}</h2>
                <p className="muted small">CNH {driver.licenseNumber}</p>
              </div>
              {day.data && <TodayRow route={route} detail={route && `${route.vehicleModel} ${route.plate}`} />}
            </li>
          );
        })}
      </FleetGrid>
    </>
  );
}

export function VehiclesPage() {
  const [page, setPage] = useState(0);
  const [adding, setAdding] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const vehicles = useAsync(() => api.listVehicles(page, PAGE_SIZE), [page]);
  const day = useAsync(() => api.overview(), []);

  function add() {
    setAdding(true);
    setNotice(null);
  }

  return (
    <>
      <PageHeader title="Veículos" action={!adding && (
        <button type="button" className="primary" onClick={add}><Icon name="add" />Novo veículo</button>
      )} />
      {adding && (
        <VehicleForm onClose={() => setAdding(false)}
                     onSaved={async (plate) => { setAdding(false); setNotice(`Veículo ${plate} cadastrado.`); await vehicles.reload(); }} />
      )}
      {notice && <p className="notice" role="status">{notice}</p>}
      <LoadError loads={[vehicles, day]} />
      <FleetGrid page={vehicles.data} loading={vehicles.loading} onPage={setPage}
                 empty={<EmptyList message="Nenhum veículo cadastrado." action={adding ? undefined : 'Cadastrar veículo'} onAction={add} />}>
        {vehicles.data?.content.map((vehicle) => {
          const route = openRoute(day.data?.routes ?? [], (candidate) => candidate.vehicleId === vehicle.id);
          return (
            <li key={vehicle.id} className="card">
              <div className="block fleet-card">
                <VehicleImage model={vehicle.model} />
                <h2>{vehicle.model}</h2>
                <p className="muted small">{vehicle.plate}, leva {formatKg(vehicle.capacityKg)}</p>
              </div>
              {day.data && <TodayRow route={route} detail={route?.driverName} />}
            </li>
          );
        })}
      </FleetGrid>
    </>
  );
}

function FleetGrid({ page, loading, empty, onPage, children }: {
  page: Page<unknown> | null; loading: boolean; empty: ReactNode; onPage: (page: number) => void; children: ReactNode;
}) {
  if (!page) return loading ? <div className="card skeleton" role="status" aria-label="Carregando o cadastro" /> : null;
  return (
    <>
      {page.content.length === 0 ? <div className="card">{empty}</div> : <ul className="fleet">{children}</ul>}
      <Pagination page={page} onChange={onPage} />
    </>
  );
}

/** O que o motorista ou o veículo tem para fazer hoje: é o que a operação procura ao abrir o cadastro. */
function TodayRow({ route, detail }: { route: RouteOverview | null; detail: string | null | undefined }) {
  if (!route) return <div className="row"><span className="row-text muted">Sem rota aberta hoje</span><span className="pill pill-on-time">Livre</span></div>;
  const pending = pendingCount(route);
  return (
    <Link className="row" to="/rotas">
      <span className="row-text">
        <strong>{detail}</strong>
        <span className="muted small">{pending === 0 ? 'Falta concluir a rota' : `${pending} ${pending === 1 ? 'parada restante' : 'paradas restantes'}`}</span>
      </span>
      <span className="pill">{route.status === 'IN_PROGRESS' ? 'Em rota' : 'Sai hoje'}</span>
    </Link>
  );
}

function FleetForm({ icon, title, error, busy, onSubmit, onClose, children }: {
  icon: IconName; title: string; error: string | null; busy: boolean; onSubmit: () => void; onClose: () => void; children: ReactNode;
}) {
  return (
    <form className="card fleet-form" aria-label={title} onSubmit={(event: FormEvent) => { event.preventDefault(); onSubmit(); }}>
      <header><span className="tile"><Icon name={icon} /></span><h2>{title}</h2></header>
      <div className="block form-grid">{children}<ErrorMessage message={error} /></div>
      <footer>
        <button type="button" disabled={busy} onClick={onClose}>Voltar</button>
        <button type="submit" className="primary" disabled={busy}>Cadastrar</button>
      </footer>
    </form>
  );
}

function DriverForm({ admin, initialUserId, onClose, onSaved }: {
  admin: boolean; initialUserId: string; onClose: () => void; onSaved: (name: string) => Promise<void>;
}) {
  const [userId, setUserId] = useState(initialUserId);
  const [name, setName] = useState('');
  const [licenseNumber, setLicenseNumber] = useState('');
  // Só administradores podem listar usuários: operadores informam o id, que recebem de um administrador.
  const driverUsers = useAsync(async () => (admin ? api.driverUsers() : null), [admin]);
  const { error, busy, run } = useAction();

  async function submit() {
    if (await run(() => api.createDriver({ userId, name, licenseNumber }))) await onSaved(name);
  }

  return (
    <FleetForm icon="drivers" title="Novo motorista" error={error} busy={busy} onSubmit={() => void submit()} onClose={onClose}>
      <Field label="Nome">
        <input required autoFocus value={name} onChange={(event) => setName(event.target.value)} />
      </Field>
      <Field label="CNH">
        <input required value={licenseNumber} onChange={(event) => setLicenseNumber(event.target.value)} />
      </Field>
      {admin ? (
        <Field label="Usuário com perfil Motorista">
          <select required value={userId} onChange={(event) => setUserId(event.target.value)}>
            <option value="">Selecione</option>
            {driverUsers.data?.content.filter((user) => user.active).map((user) => (
              <option key={user.id} value={user.id}>{user.email}</option>
            ))}
          </select>
        </Field>
      ) : (
        <Field label="ID do usuário, informado pelo administrador">
          <input required value={userId} onChange={(event) => setUserId(event.target.value)} />
        </Field>
      )}
      <LoadError loads={[driverUsers]} />
    </FleetForm>
  );
}

function VehicleForm({ onClose, onSaved }: { onClose: () => void; onSaved: (plate: string) => Promise<void> }) {
  const [plate, setPlate] = useState('');
  const [model, setModel] = useState('');
  const [capacityKg, setCapacityKg] = useState('');
  const { error, busy, run } = useAction();

  async function submit() {
    if (await run(() => api.createVehicle({ plate, model, capacityKg: Number(capacityKg) }))) await onSaved(plate);
  }

  return (
    <FleetForm icon="vehicles" title="Novo veículo" error={error} busy={busy} onSubmit={() => void submit()} onClose={onClose}>
      <Field label="Modelo">
        <input required autoFocus placeholder="Fiat Fiorino" value={model} onChange={(event) => setModel(event.target.value)} />
      </Field>
      <Field label="Placa">
        <input required maxLength={10} value={plate} onChange={(event) => setPlate(event.target.value)} />
      </Field>
      <Field label="Quanto leva (kg)">
        <input type="number" required min={1} max={50000} step={1} value={capacityKg}
               onChange={(event) => setCapacityKg(event.target.value)} />
      </Field>
    </FleetForm>
  );
}
