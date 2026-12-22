import { useState, type FormEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import { api } from '../api/resources';
import { useSession } from '../auth/AuthContext';
import { ErrorMessage, Field, PageHeader, Pagination, useAction } from '../components/common';
import { formatKg } from '../labels';
import { useAsync } from '../useAsync';

const PAGE_SIZE = 20;

export function DriversPage() {
  const { role } = useSession();
  const [searchParams] = useSearchParams();
  const [page, setPage] = useState(0);
  const [userId, setUserId] = useState(searchParams.get('userId') ?? '');
  const [name, setName] = useState('');
  const [licenseNumber, setLicenseNumber] = useState('');
  const drivers = useAsync(() => api.listDrivers(page, PAGE_SIZE), [page]);
  // Só administradores podem listar usuários: operadores informam o id, que recebem de um administrador.
  const driverUsers = useAsync(async () => (role === 'ADMIN' ? api.driverUsers() : null), [role]);
  const { error, busy, run } = useAction();

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (await run(() => api.createDriver({ userId, name, licenseNumber }))) {
      setUserId('');
      setName('');
      setLicenseNumber('');
      await drivers.reload();
    }
  }

  return (
    <>
      <PageHeader title="Motoristas" />
      <form className="panel form-grid" onSubmit={(event) => void submit(event)}>
        <h2>Novo motorista</h2>
        {driverUsers.data ? (
          <Field label="Usuário (perfil Motorista)">
            <select required value={userId} onChange={(event) => setUserId(event.target.value)}>
              <option value="">Selecione</option>
              {driverUsers.data.content.filter((user) => user.active).map((user) => (
                <option key={user.id} value={user.id}>{user.email}</option>
              ))}
            </select>
          </Field>
        ) : (
          <Field label="ID do usuário (perfil Motorista)">
            <input required value={userId} onChange={(event) => setUserId(event.target.value)} />
          </Field>
        )}
        <Field label="Nome">
          <input required value={name} onChange={(event) => setName(event.target.value)} />
        </Field>
        <Field label="CNH">
          <input required value={licenseNumber} onChange={(event) => setLicenseNumber(event.target.value)} />
        </Field>
        <ErrorMessage message={error} />
        <div className="form-actions"><button className="primary" type="submit" disabled={busy}>Cadastrar</button></div>
      </form>

      <ErrorMessage message={drivers.error} />
      {drivers.data && drivers.data.content.length === 0 && <p className="empty">Nenhum motorista cadastrado.</p>}
      {drivers.data && drivers.data.content.length > 0 && (
        <div className="table-wrapper">
          <table>
            <thead><tr><th>Nome</th><th>CNH</th></tr></thead>
            <tbody>
              {drivers.data.content.map((driver) => (
                <tr key={driver.id}><td>{driver.name}</td><td>{driver.licenseNumber}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {drivers.data && <Pagination page={drivers.data} onChange={setPage} />}
    </>
  );
}

export function VehiclesPage() {
  const [page, setPage] = useState(0);
  const [plate, setPlate] = useState('');
  const [model, setModel] = useState('');
  const [capacityKg, setCapacityKg] = useState('');
  const vehicles = useAsync(() => api.listVehicles(page, PAGE_SIZE), [page]);
  const { error, busy, run } = useAction();

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (await run(() => api.createVehicle({ plate, model, capacityKg: Number(capacityKg) }))) {
      setPlate('');
      setModel('');
      setCapacityKg('');
      await vehicles.reload();
    }
  }

  return (
    <>
      <PageHeader title="Veículos" />
      <form className="panel form-grid" onSubmit={(event) => void submit(event)}>
        <h2>Novo veículo</h2>
        <Field label="Placa">
          <input required maxLength={10} value={plate} onChange={(event) => setPlate(event.target.value)} />
        </Field>
        <Field label="Modelo">
          <input required value={model} onChange={(event) => setModel(event.target.value)} />
        </Field>
        <Field label="Capacidade (kg)">
          <input type="number" required min={1} max={50000} step={1} value={capacityKg}
                 onChange={(event) => setCapacityKg(event.target.value)} />
        </Field>
        <ErrorMessage message={error} />
        <div className="form-actions"><button className="primary" type="submit" disabled={busy}>Cadastrar</button></div>
      </form>

      <ErrorMessage message={vehicles.error} />
      {vehicles.data && vehicles.data.content.length === 0 && <p className="empty">Nenhum veículo cadastrado.</p>}
      {vehicles.data && vehicles.data.content.length > 0 && (
        <div className="table-wrapper">
          <table>
            <thead><tr><th>Placa</th><th>Modelo</th><th className="number">Capacidade</th></tr></thead>
            <tbody>
              {vehicles.data.content.map((vehicle) => (
                <tr key={vehicle.id}><td>{vehicle.plate}</td><td>{vehicle.model}</td><td className="number">{formatKg(vehicle.capacityKg)}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {vehicles.data && <Pagination page={vehicles.data} onChange={setPage} />}
    </>
  );
}
