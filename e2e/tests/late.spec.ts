import { expect, phone, signIn, test, unique } from './support';

const PAST = '2020-01-10';

test('o atraso aparece nas rotas, no mapa e na tela do motorista', async ({ setup, open }) => {
  const code = unique();
  const names = [`Livros ${code}`, `Flores ${code}`, `Louças ${code}`];
  const [operator, crew] = await Promise.all([setup.account('OPERATOR'), setup.crew()]);
  const deliveryIds: string[] = [];
  for (const name of names) deliveryIds.push(await setup.delivery(name, name === names[2] ? 'HIGH' : 'NORMAL'));
  const plan = await setup.post('/route-plans', { driverId: crew.driverId, vehicleId: crew.vehicleId, plannedDate: PAST, deliveryIds });
  await setup.post(`/route-plans/${plan.id}/start`);
  await setup.post(`/deliveries/${deliveryIds[0]}/deliver`, { receivedBy: 'Helena Prado' });

  const office = await open();
  await office.clock.install();
  await test.step('na tela Rotas, com cor, ícone e texto', async () => {
    await signIn(office, operator, 'Painel');
    await office.getByRole('link', { name: 'Rotas', exact: true }).click();
    const row = office.getByRole('button', { name: crew.name });
    await expect(row).toContainText('Atrasada');
    await row.click();
    const stops = office.locator('.route-details li');
    await expect(stops.nth(0)).not.toContainText('Atrasada');
    await expect(stops.nth(0).locator('.stop-done .stop-mark')).toBeVisible();
    await expect(stops.nth(1)).toContainText('PróximaAtrasada');
    await expect(stops.nth(1)).not.toContainText('Urgente');
    await expect(stops.nth(2)).toContainText('UrgenteAtrasada');
    await expect(stops.nth(2)).not.toContainText('Próxima');
    await expect(office.locator('.map-stop.stop-done .stop-mark')).toHaveCount(1);
    await expect(office.locator('.map-stop.stop-late .stop-mark:not(.stop-mark-next)')).toHaveCount(2);
    await expect(office.locator('.map-stop.stop-next .stop-mark-next')).toHaveCount(1);
    await office.locator('.map-stop.stop-late', { hasText: '3' }).dispatchEvent('mouseover');
    await expect(office.locator('.leaflet-tooltip')).toContainText('Atrasada, urgente');
  });

  await test.step('para o motorista, que pode trocar a próxima parada', async () => {
    const street = await open(phone);
    await signIn(street, crew.account, 'Minha rota');
    const next = street.getByRole('region', { name: 'Próxima parada' });
    await expect(next).toContainText(names[1]);
    await expect(next.getByText('Atrasada')).toBeVisible();
    const later = street.getByRole('region', { name: 'Depois' });
    await expect(later.getByRole('button', { name: names[2] })).toContainText('UrgenteAtrasada');
    await street.getByRole('button', { name: 'Ver mapa da rota' }).click();
    await expect(street.locator('.map-stop.stop-next')).toContainText('2');
    await later.getByRole('button', { name: names[2] }).click();
    await expect(street.locator('.map-stop.stop-next')).toContainText('3');
  });

  await test.step('e some sozinho das paradas encerradas', async () => {
    await setup.post(`/deliveries/${deliveryIds[1]}/deliver`, { receivedBy: 'Helena Prado' });
    await office.clock.fastForward(30_000);
    await expect(office.locator('.route-details .stop-late')).toHaveCount(2);
    await expect(office.getByRole('button', { name: crew.name })).toContainText('Atrasada');
  });

  await test.step('na hora, quando a operação encerra a última atrasada', async () => {
    // Com o relógio parado, a atualização periódica não acontece e não pode esconder uma falha.
    await office.clock.pauseAt(await office.evaluate(() => Date.now() + 1000));
    await office.getByRole('button', { name: `Registrar o resultado de ${names[2]}` }).click();
    await office.getByRole('button', { name: 'Entregue', exact: true }).click();
    await office.getByLabel('Quem recebeu').fill('Helena Prado');
    await office.getByRole('button', { name: 'Confirmar' }).click();
    await expect(office.getByRole('button', { name: crew.name })).not.toContainText('Atrasada');
    await expect(office.locator('.route-details .stop-done')).toHaveCount(6);
    await expect(office.locator('.route-details .tag-urgent')).toHaveCount(0);
  });
});

test('o painel diz quando tudo o que falta está atrasado', async ({ setup, open }) => {
  const operator = await setup.account('OPERATOR');
  const office = await open();
  const stop = {
    deliveryId: 'a', description: 'Livros', address: 'Rua A', plannedArrival: '09:00:00', status: 'IN_TRANSIT', late: true,
    failureReason: null, rescheduled: false,
  };
  let stops = [stop];
  await office.route('**/api/v1/dashboard', (route) => route.fulfill({
    json: {
      date: '2026-03-10', now: '11:00:00', waitingDeliveries: 0, urgentWaitingDeliveries: 0,
      routes: [{
        planId: 'p', driverId: 'd', driverName: 'Ana', vehicleId: 'v', plate: 'ABC1D23', vehicleModel: 'Fiat Fiorino',
        status: 'IN_PROGRESS', distanceKm: 10, stops,
      }],
    },
  }));
  await signIn(office, operator, 'Painel');
  await expect(office.getByText('Todas as paradas restantes estão atrasadas.')).toBeVisible();
  stops = [{ ...stop, status: 'DELIVERED', late: false }];
  await office.reload();
  await expect(office.getByText('Nenhuma chegada prevista para o resto do dia.')).toBeVisible();
});
