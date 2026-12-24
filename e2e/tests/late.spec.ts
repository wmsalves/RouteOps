import type { Page } from '@playwright/test';
import { expect, phone, signIn, test, unique, type Account, type Setup } from './support';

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

test('o painel mostra o atraso de cada motorista e quando a rota encerra', async ({ setup, open }) => {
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
  await expect(office.getByRole('button', { name: /Ana.*2 h de atraso.*Rua A, 09:00, Atrasada/ })).toBeVisible();
  stops = [{ ...stop, status: 'DELIVERED', late: false }];
  await office.reload();
  await expect(office.getByRole('button', { name: /Ana.*Encerrada.*Rua A, 09:00, Entregue/ })).toBeVisible();
});

test.describe('com o envio lento, a tela Rotas fica onde a pessoa está', () => {
  /** Duas rotas na rua, com a primeira parada da rota A esperando o envio terminar. */
  async function sendSlowly(setup: Setup, office: Page, operator: Account, pages: (plans: object[]) => object[][]) {
    const names = [`Livros ${unique()}`, `Flores ${unique()}`];
    const crews = await Promise.all([setup.crew(), setup.crew()]);
    const plans: { id: string }[] = [];
    for (const [index, crew] of crews.entries()) {
      const plan = await setup.post('/route-plans', {
        driverId: crew.driverId, vehicleId: crew.vehicleId, plannedDate: PAST,
        deliveryIds: [await setup.delivery(names[index]), await setup.delivery(`Outra ${names[index]}`)],
      });
      plans.push(await setup.post(`/route-plans/${plan.id}/start`));
    }
    const content = pages(plans);
    const asked: number[] = [];
    await office.route('**/api/v1/route-plans?**', (route) => {
      const page = Number(new URL(route.request().url()).searchParams.get('page'));
      asked.push(page);
      return route.fulfill({ json: {
        content: content[page], page, size: 20, totalElements: 2, totalPages: content.length, first: page === 0, last: page === content.length - 1,
      } });
    });
    let release = () => {};
    const slow = new Promise<void>((resolve) => { release = resolve; });
    await office.route('**/deliver', async (route) => { await slow; await route.continue(); });

    await signIn(office, operator, 'Painel');
    await office.getByRole('link', { name: 'Rotas', exact: true }).click();
    await office.getByRole('button', { name: crews[0].name }).click();
    await office.getByRole('button', { name: `Registrar o resultado de ${names[0]}` }).click();
    await office.getByRole('button', { name: 'Entregue', exact: true }).click();
    await office.getByLabel('Quem recebeu').fill('Helena Prado');
    await office.getByRole('button', { name: 'Confirmar' }).click();
    /** Solta o envio e espera a lista ser relida, que é quando a tela poderia sair do lugar. */
    const finish = async () => {
      const before = asked.length;
      release();
      await expect.poll(() => asked.length).toBeGreaterThan(before);
      return asked.slice(before);
    };
    return { names, crews, finish };
  }

  test('na outra rota, sem perder o que já foi digitado', async ({ setup, open }) => {
    const office = await open();
    const { names, crews, finish } = await sendSlowly(setup, office, await setup.account('OPERATOR'), (plans) => [plans]);

    await office.getByRole('button', { name: crews[1].name }).click();
    await office.getByRole('button', { name: `Registrar o resultado de ${names[1]}` }).click();
    await office.getByRole('button', { name: 'Entregue', exact: true }).click();
    await office.getByLabel('Quem recebeu').fill('Rui Teste');
    await finish();
    await office.waitForLoadState('networkidle');

    await expect(office.getByRole('heading', { level: 2, name: crews[1].name })).toBeVisible();
    await expect(office.getByLabel('Quem recebeu')).toHaveValue('Rui Teste');
  });

  test('na outra página da lista', async ({ setup, open }) => {
    const office = await open();
    const { crews, finish } = await sendSlowly(setup, office, await setup.account('OPERATOR'), ([a, b]) => [[a], [b]]);

    await office.getByRole('button', { name: 'Próxima', exact: true }).click();
    await expect(office.getByRole('heading', { level: 2, name: crews[1].name })).toBeVisible();
    expect(await finish()).toEqual([1]);
    await office.waitForLoadState('networkidle');

    await expect(office.getByText('Página 2 de 2')).toBeVisible();
    await expect(office.getByRole('heading', { level: 2, name: crews[1].name })).toBeVisible();
  });
});
