import { expect, phone, signIn, test, unique } from './support';

test('a entrega vai do planejamento até o destinatário', async ({ setup, open }) => {
  const description = `Livros ${unique()}`;
  const [operator, crew] = await Promise.all([setup.account('OPERATOR'), setup.crew(), setup.delivery(description)]);
  const office = await open({ permissions: ['clipboard-read', 'clipboard-write'] });
  const street = await open(phone);
  const home = await open(phone);

  await test.step('o operador envia o link e planeja a rota', async () => {
    await signIn(office, operator, 'Painel');
    await office.getByRole('link', { name: 'Entregas', exact: true }).click();
    await office.getByRole('button', { name: description }).click();
    await office.getByRole('button', { name: 'Copiar link' }).click();
    await expect(office.getByText('Link copiado.')).toBeVisible();
    await home.goto(await office.evaluate(() => navigator.clipboard.readText()));
    await expect(home.getByRole('heading', { name: 'Recebemos o seu pedido' })).toBeVisible();

    await office.getByRole('link', { name: 'Planejar rota' }).click();
    await office.getByRole('checkbox', { name: description }).check();
    await office.getByRole('button', { name: 'Continuar com 1 entrega' }).click();
    await office.getByRole('button', { name: 'Continuar', exact: true }).click();
    await office.getByRole('radio', { name: crew.name }).check();
    await office.getByRole('radio', { name: crew.plate }).check();
    await office.getByRole('button', { name: 'Criar rota' }).click();
    await expect(office.getByRole('status').filter({ hasText: `Rota de ${crew.name} criada` })).toBeVisible();
  });

  await test.step('o motorista entrega com nome e assinatura', async () => {
    await signIn(street, crew.account, 'Minha rota');
    await street.getByRole('button', { name: 'Iniciar rota' }).click();
    await street.getByRole('button', { name: 'Entregue', exact: true }).click();
    await home.reload();
    await expect(home.getByText('A sua é a próxima parada.')).toBeVisible();

    await street.getByLabel('Quem recebeu').fill('Helena Prado');
    const pad = street.getByRole('img', { name: 'Quadro para assinar' });
    await pad.scrollIntoViewIfNeeded();
    const box = (await pad.boundingBox())!;
    await street.mouse.move(box.x + 30, box.y + 30);
    await street.mouse.down();
    await street.mouse.move(box.x + 120, box.y + 60, { steps: 5 });
    await street.mouse.up();
    await street.getByRole('button', { name: 'Confirmar' }).click();
    await expect(street.getByText('Recebida por Helena Prado')).toBeVisible();
    await street.getByRole('button', { name: 'Concluir rota' }).click();
    await expect(street.getByText('Nenhuma rota aberta.')).toBeVisible();
  });

  await test.step('o destinatário vê a entrega e o operador, o comprovante', async () => {
    await home.reload();
    await expect(home.getByRole('heading', { name: 'Entregue' })).toBeVisible();
    // Quem tem o link não precisa saber quem recebeu.
    await expect(home.getByText('Helena')).toHaveCount(0);

    await office.getByRole('link', { name: 'Entregas', exact: true }).click();
    await office.getByRole('button', { name: description }).click();
    await expect(office.getByRole('img', { name: 'Assinatura de Helena Prado' })).toBeVisible();
  });
});

test('uma entrega que falhou volta para a fila com o mesmo link', async ({ setup, open }) => {
  const description = `Vaso ${unique()}`;
  const [operator, crew, delivery] = await Promise.all([setup.account('OPERATOR'), setup.crew(), setup.delivery(description)]);
  const { code } = await setup.post<{ code: string }>(`/deliveries/${delivery}/tracking-link`);
  const plan = await setup.post('/route-plans', {
    driverId: crew.driverId, vehicleId: crew.vehicleId, plannedDate: '2030-01-10', deliveryIds: [delivery],
  });
  await setup.post(`/route-plans/${plan.id}/start`);

  const street = await open(phone);
  await signIn(street, crew.account, 'Minha rota');
  await street.getByRole('button', { name: 'Não entregue' }).click();
  await street.getByRole('button', { name: 'Destinatário ausente' }).click();
  await expect(street.getByRole('heading', { name: 'Todas as paradas encerradas' })).toBeVisible();

  const home = await open(phone);
  await home.goto(`/rastreio/${code}`);
  await expect(home.getByRole('heading', { name: 'Não foi possível entregar' })).toBeVisible();
  await expect(home.getByText('Não havia ninguém para receber.')).toBeVisible();

  const office = await open();
  await signIn(office, operator, 'Painel');
  await office.getByRole('link', { name: 'Entregas', exact: true }).click();
  await office.getByRole('button', { name: description }).click();
  await office.getByRole('button', { name: 'Reagendar' }).click();
  await expect(office.getByRole('status').filter({ hasText: 'voltou para a fila de planejamento' })).toBeVisible();
  await office.getByRole('link', { name: 'Planejar', exact: true }).click();
  await expect(office.getByRole('checkbox', { name: description })).toBeVisible();

  await home.reload();
  await expect(home.getByRole('heading', { name: 'Recebemos o seu pedido' })).toBeVisible();
  await expect(home.getByText('nova tentativa')).toBeVisible();
});
