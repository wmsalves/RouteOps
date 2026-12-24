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
    await expect(street.getByRole('status').filter({ hasText: `Entrega registrada: ${description}.` })).toBeInViewport();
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
  // Escolher o motivo não basta: dá para voltar, e só a confirmação encerra a parada.
  await expect(street.getByRole('button', { name: 'Confirmar' })).toBeDisabled();
  await street.getByRole('radio', { name: 'Entrega recusada' }).check();
  await street.getByRole('button', { name: 'Voltar' }).click();
  await street.getByRole('button', { name: 'Não entregue' }).click();
  await expect(street.getByRole('radio', { name: 'Entrega recusada' })).not.toBeChecked();
  await street.getByRole('radio', { name: 'Destinatário ausente' }).check();
  await street.getByRole('button', { name: 'Confirmar' }).click();
  await expect(street.getByRole('status').filter({ hasText: `Não entregue: ${description} (destinatário ausente).` })).toBeInViewport();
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

test('o motorista tenta de novo sem conexão e não registra duas vezes', async ({ setup, open }) => {
  const [lost, unanswered] = [`Quadro ${unique()}`, `Tapete ${unique()}`];
  const crew = await setup.crew();
  const deliveryIds = [await setup.delivery(lost), await setup.delivery(unanswered)];
  await setup.post('/route-plans', { driverId: crew.driverId, vehicleId: crew.vehicleId, plannedDate: '2030-01-10', deliveryIds });
  const street = await open(phone);
  await signIn(street, crew.account, 'Minha rota');
  const confirm = street.getByRole('button', { name: 'Confirmar' });

  await test.step('a rota não inicia sem conexão', async () => {
    await expect(street.getByText(unanswered)).toBeVisible();
    await street.context().setOffline(true);
    await street.getByRole('button', { name: 'Iniciar rota' }).click();
    await expect(street.getByRole('alert')).toHaveText('Sem conexão. Tente de novo.');
    await street.context().setOffline(false);
    await street.getByRole('button', { name: 'Iniciar rota' }).click();
    await expect(street.getByRole('alert')).toHaveCount(0);
  });

  await test.step('o pedido não chega: o erro aparece junto do botão e o nome continua escrito', async () => {
    await street.getByRole('button', { name: 'Entregue', exact: true }).click();
    await street.getByLabel('Quem recebeu').fill('Helena Prado');
    await street.context().setOffline(true);
    await confirm.click();
    await expect(street.getByRole('alert')).toHaveText('Sem conexão. Tente de novo.');
    await expect(street.getByRole('alert')).toBeInViewport();
    await expect(street.getByLabel('Quem recebeu')).toHaveValue('Helena Prado');

    await street.context().setOffline(false);
    await confirm.click();
    await expect(street.getByRole('status').filter({ hasText: `Entrega registrada: ${lost}.` })).toBeInViewport();
    await expect(street.getByRole('alert')).toHaveCount(0);
  });

  await test.step('a API registra, mas a resposta se perde: a nova tentativa mostra o que foi registrado', async () => {
    await street.getByRole('button', { name: 'Não entregue' }).click();
    await street.getByRole('radio', { name: 'Entrega recusada' }).check();
    await street.route('**/api/v1/deliveries/*/fail', async (route) => {
      expect((await route.fetch()).status()).toBe(200);
      await route.abort();
    }, { times: 1 });
    // Sem esta leitura, a tela descobriria sozinha que a parada foi encerrada.
    await street.route('**/api/v1/route-plans/*/deliveries', (route) => route.abort(), { times: 1 });
    await confirm.click();
    await expect(street.getByRole('alert')).toHaveText('Sem conexão. Tente de novo.');

    const repeated = street.waitForResponse((response) => response.url().endsWith('/fail'));
    await confirm.click();
    expect((await repeated).status()).toBe(409);
    await expect(street.getByRole('status').filter({ hasText: `Não entregue: ${unanswered} (entrega recusada).` })).toBeInViewport();
    await expect(street.getByRole('alert')).toHaveCount(0);
    await expect(street.getByRole('heading', { name: '2 de 2 paradas encerradas' })).toBeVisible();
    await street.getByRole('button', { name: 'Concluir rota' }).click();
    await expect(street.getByText('Nenhuma rota aberta.')).toBeVisible();
  });
});

test('com a rede lenta, o motorista não perde o resultado do envio', async ({ setup, open }) => {
  const [first, second] = [`Espelho ${unique()}`, `Cadeira ${unique()}`];
  const crew = await setup.crew();
  const deliveryIds = [await setup.delivery(first), await setup.delivery(second)];
  const plan = await setup.post('/route-plans', {
    driverId: crew.driverId, vehicleId: crew.vehicleId, plannedDate: '2030-01-10', deliveryIds,
  });
  await setup.post(`/route-plans/${plan.id}/start`);
  const street = await open(phone);
  await signIn(street, crew.account, 'Minha rota');

  let fail = () => {};
  const slow = new Promise<void>((resolve) => { fail = resolve; });
  await street.route('**/api/v1/deliveries/*/deliver', async (route) => { await slow; await route.abort(); }, { times: 1 });
  await street.getByRole('button', { name: 'Entregue', exact: true }).click();
  await street.getByLabel('Quem recebeu').fill('Helena Prado');
  await street.getByRole('button', { name: 'Confirmar' }).click();
  await expect(street.getByRole('button', { name: 'Enviando…' })).toBeDisabled();
  await expect(street.getByRole('button', { name: second })).toBeDisabled();

  fail();
  await expect(street.getByRole('alert')).toHaveText('Sem conexão. Tente de novo.');
  await expect(street.getByRole('button', { name: 'Confirmar' })).toBeEnabled();
  await expect(street.getByRole('button', { name: second })).toBeEnabled();
});

test('iniciar e concluir a rota não dependem da leitura seguinte', async ({ setup, open }) => {
  const description = `Luminária ${unique()}`;
  const crew = await setup.crew();
  await setup.post('/route-plans', {
    driverId: crew.driverId, vehicleId: crew.vehicleId, plannedDate: '2030-01-10', deliveryIds: [await setup.delivery(description)],
  });
  const street = await open(phone);
  await signIn(street, crew.account, 'Minha rota');
  await expect(street.getByText(description)).toBeVisible();
  const plans = /\/api\/v1\/route-plans\?/;
  const start = street.getByRole('button', { name: 'Iniciar rota' });

  await test.step('o botão espera a leitura, e o segundo toque não mostra erro em inglês', async () => {
    let answer = () => {};
    const slow = new Promise<void>((resolve) => { answer = resolve; });
    await street.route('**/api/v1/route-plans/*/start', async (route) => {
      expect((await route.fetch()).status()).toBe(200);
      await route.abort();
    }, { times: 1 });
    await street.route(plans, async (route) => { await slow; await route.abort(); }, { times: 1 });
    const reading = street.waitForRequest(plans);
    await start.click();
    await reading;
    await expect(street.getByRole('button', { name: 'Enviando…' })).toBeDisabled();
    answer();
    await expect(street.getByRole('alert')).toHaveText('Sem conexão. Tente de novo.');

    await street.route(plans, (route) => route.abort(), { times: 1 });
    await start.click();
    await expect(street.getByRole('alert')).toHaveText('A situação desta rota mudou. Atualize a página e tente de novo.');
    await start.click();
    await expect(street.getByRole('button', { name: 'Entregue', exact: true })).toBeVisible();
    await expect(street.getByRole('alert')).toHaveCount(0);
  });

  await test.step('a repetição de uma parada também fica toda em português', async () => {
    const stops = '**/api/v1/route-plans/*/deliveries';
    await street.route('**/api/v1/deliveries/*/fail', async (route) => {
      expect((await route.fetch()).status()).toBe(200);
      await route.abort();
    }, { times: 1 });
    await street.route(stops, (route) => route.abort(), { times: 2 });
    await street.getByRole('button', { name: 'Não entregue' }).click();
    await street.getByRole('radio', { name: 'Entrega recusada' }).check();
    await street.getByRole('button', { name: 'Confirmar' }).click();
    await expect(street.getByRole('alert')).toHaveText('Sem conexão. Tente de novo.');
    await street.getByRole('button', { name: 'Confirmar' }).click();
    await expect(street.getByRole('alert')).toHaveText('A situação desta entrega mudou. Atualize a página e tente de novo.');
    await street.getByRole('button', { name: 'Confirmar' }).click();
    await expect(street.getByRole('status').filter({ hasText: `Não entregue: ${description} (entrega recusada).` })).toBeInViewport();
  });

  await test.step('a API conclui e a leitura falha: a tela não diz que não há outra rota', async () => {
    const another = `Abajur ${unique()}`;
    await setup.post('/route-plans', {
      driverId: crew.driverId, vehicleId: crew.vehicleId, plannedDate: '2030-01-11', deliveryIds: [await setup.delivery(another)],
    });
    let fail = () => {};
    const slow = new Promise<void>((resolve) => { fail = resolve; });
    await street.route(plans, async (route) => { await slow; await route.abort(); }, { times: 1 });
    await street.getByRole('button', { name: 'Concluir rota' }).click();
    await expect(street.getByRole('status', { name: 'Carregando a rota' })).toBeVisible();
    await expect(street.getByText('Nenhuma rota aberta.')).toHaveCount(0);
    fail();
    await expect(street.getByRole('alert')).toHaveText('Não deu para atualizar a rota.');
    await expect(street.getByRole('button', { name: 'Concluir rota' })).toHaveCount(0);
    await expect(street.getByText('Nenhuma rota aberta.')).toHaveCount(0);

    await street.getByRole('button', { name: 'Tentar de novo' }).click();
    await expect(street.getByText(another)).toBeVisible();
    await expect(street.getByRole('alert')).toHaveCount(0);
  });
});

test('a rota iniciada aparece mesmo quando a leitura seguinte falha', async ({ setup, open }) => {
  const description = `Vitrola ${unique()}`;
  const crew = await setup.crew();
  await setup.post('/route-plans', {
    driverId: crew.driverId, vehicleId: crew.vehicleId, plannedDate: '2030-01-10', deliveryIds: [await setup.delivery(description)],
  });
  const street = await open(phone);
  await signIn(street, crew.account, 'Minha rota');
  await expect(street.getByText(description)).toBeVisible();

  await street.route(/\/api\/v1\/route-plans(\?|\/[^/]+\/deliveries)/, (route) => route.abort());
  await street.getByRole('button', { name: 'Iniciar rota' }).click();
  await expect(street.getByRole('button', { name: 'Entregue', exact: true })).toBeVisible();
  await expect(street.getByRole('button', { name: 'Iniciar rota' })).toHaveCount(0);
  await expect(street.getByRole('alert')).toHaveText('Não deu para atualizar a rota.');
});

test('uma leitura atrasada não tira o aviso de que a rota está desatualizada', async ({ setup, open }) => {
  const crew = await setup.crew();
  await setup.post('/route-plans', {
    driverId: crew.driverId, vehicleId: crew.vehicleId, plannedDate: '2030-01-10', deliveryIds: [await setup.delivery(`Violão ${unique()}`)],
  });
  const street = await open(phone);
  await signIn(street, crew.account, 'Minha rota');
  const alert = street.getByRole('alert');
  const retry = street.getByRole('button', { name: 'Tentar de novo' });
  const plans = /\/api\/v1\/route-plans\?/;

  await street.route(plans, (route) => route.abort());
  await street.getByRole('button', { name: 'Iniciar rota' }).click();
  await expect(alert).toHaveText('Não deu para atualizar a rota.');
  await street.getByRole('button', { name: 'Entregue', exact: true }).click();
  await street.getByLabel('Quem recebeu').fill('Helena Prado');
  await street.getByRole('button', { name: 'Confirmar' }).click();
  await expect(street.getByRole('button', { name: 'Concluir rota' })).toBeVisible();

  // A leitura do botão demora, e a rota é concluída antes de ela responder. A leitura seguinte falha.
  let release = () => {};
  const slow = new Promise<void>((resolve) => { release = resolve; });
  await street.unroute(plans);
  await street.route(plans, async (route) => {
    const response = await route.fetch();
    await slow;
    await route.fulfill({ response });
  }, { times: 1 });
  await retry.click();
  await expect(street.getByRole('button', { name: 'Tentando…' })).toBeVisible();
  await street.route(plans, (route) => route.abort());
  await street.getByRole('button', { name: 'Concluir rota' }).click();
  await expect(retry).toBeVisible();
  const late = street.waitForResponse(plans);
  release();
  await late;
  await street.waitForLoadState('networkidle');
  await expect(alert).toHaveText('Não deu para atualizar a rota.');

  await street.unroute(plans);
  await retry.click();
  await expect(street.getByText('Nenhuma rota aberta.')).toBeVisible();
  await expect(alert).toHaveCount(0);
});

test('sem resposta no prazo, o motorista tenta de novo e vê o que ficou registrado', async ({ setup, open }) => {
  const [first, second] = [`Piano ${unique()}`, `Banco ${unique()}`];
  const crew = await setup.crew();
  const deliveryIds = [await setup.delivery(first), await setup.delivery(second)];
  await setup.post('/route-plans', { driverId: crew.driverId, vehicleId: crew.vehicleId, plannedDate: '2030-01-10', deliveryIds });
  const street = await open(phone);
  await street.clock.install();
  await signIn(street, crew.account, 'Minha rota');
  await expect(street.getByText(first)).toBeVisible();
  const late = 'A resposta demorou demais. Tente de novo: nada fica registrado duas vezes.';
  const stops = '**/api/v1/route-plans/*/deliveries';
  const confirm = street.getByRole('button', { name: 'Confirmar' });
  const hint = street.getByText('Atualizando as paradas. Aguarde para confirmar esta.');

  await test.step('o início que não chega à API pode ser repetido', async () => {
    await street.route('**/api/v1/route-plans/*/start', () => {}, { times: 1 });
    const sent = street.waitForRequest('**/start');
    await street.getByRole('button', { name: 'Iniciar rota' }).click();
    await sent;
    await street.clock.fastForward(15_000);
    await expect(street.getByRole('alert')).toHaveText(late);
    await street.getByRole('button', { name: 'Iniciar rota' }).click();
    await expect(street.getByRole('button', { name: 'Entregue', exact: true })).toBeVisible();
    await expect(street.getByRole('alert')).toHaveCount(0);
  });

  await test.step('a API registra a entrega, mas a resposta e a leitura não chegam', async () => {
    let recorded = () => {};
    const answer = new Promise<void>((resolve) => { recorded = resolve; });
    await street.route('**/api/v1/deliveries/*/deliver', async (route) => {
      expect((await route.fetch()).status()).toBe(200);
      recorded();
    }, { times: 1 });
    await street.route(stops, () => {}, { times: 1 });
    await street.getByRole('button', { name: 'Entregue', exact: true }).click();
    await street.getByLabel('Quem recebeu').fill('Helena Prado');
    await confirm.click();
    await answer;
    const reading = street.waitForRequest(stops);
    await street.clock.fastForward(15_000);
    await reading;
    await street.clock.fastForward(15_000);
    await expect(street.getByRole('alert')).toHaveText(late);
    await expect(street.getByLabel('Quem recebeu')).toHaveValue('Helena Prado');
  });

  await test.step('o reenvio não duplica, e a próxima parada explica a espera da leitura', async () => {
    const repeated = street.waitForResponse((response) => response.url().endsWith('/deliver'));
    await confirm.click();
    expect((await repeated).status()).toBe(409);
    await expect(street.getByRole('status').filter({ hasText: `Entrega registrada: ${first}.` })).toBeInViewport();
    await expect(street.getByText('Recebida por Helena Prado')).toHaveCount(1);

    await street.route(stops, () => {}, { times: 1 });
    await street.getByRole('button', { name: 'Não entregue' }).click();
    await street.getByRole('radio', { name: 'Entrega recusada' }).check();
    await confirm.click();
    await expect(street.getByRole('status').filter({ hasText: `Não entregue: ${second} (entrega recusada).` })).toBeInViewport();
    await expect(hint).toHaveCount(0);
  });
});

test('enquanto as paradas são relidas, a próxima explica por que está travada', async ({ setup, open }) => {
  const [first, second] = [`Relógio ${unique()}`, `Cômoda ${unique()}`];
  const crew = await setup.crew();
  const deliveryIds = [await setup.delivery(first), await setup.delivery(second)];
  const plan = await setup.post('/route-plans', {
    driverId: crew.driverId, vehicleId: crew.vehicleId, plannedDate: '2030-01-10', deliveryIds,
  });
  await setup.post(`/route-plans/${plan.id}/start`);
  const street = await open(phone);
  await street.clock.install();
  await signIn(street, crew.account, 'Minha rota');
  const confirm = street.getByRole('button', { name: 'Confirmar' });
  const hint = street.getByText('Atualizando as paradas. Aguarde para confirmar esta.');

  await street.getByRole('button', { name: 'Entregue', exact: true }).click();
  await street.getByLabel('Quem recebeu').fill('Helena Prado');
  await street.route('**/api/v1/route-plans/*/deliveries', () => {}, { times: 1 });
  await confirm.click();
  await expect(street.getByRole('status').filter({ hasText: `Entrega registrada: ${first}.` })).toBeVisible();
  await street.clock.fastForward(1_000);
  await expect(hint).toBeVisible();
  await street.getByRole('button', { name: 'Entregue', exact: true }).click();
  await street.getByLabel('Quem recebeu').fill('Rui Prado');
  await street.clock.fastForward(1_000);
  await expect(hint).toBeVisible();
  await expect(confirm).toBeDisabled();

  await street.clock.fastForward(15_000);
  await expect(hint).toHaveCount(0);
  await confirm.click();
  await expect(street.getByRole('status').filter({ hasText: `Entrega registrada: ${second}.` })).toBeVisible();
});

test('o motorista sabe quando a operação já registrou outro motivo', async ({ setup, open }) => {
  const description = `Estante ${unique()}`;
  const crew = await setup.crew();
  const deliveryId = await setup.delivery(description);
  const plan = await setup.post('/route-plans', {
    driverId: crew.driverId, vehicleId: crew.vehicleId, plannedDate: '2030-01-10', deliveryIds: [deliveryId],
  });
  await setup.post(`/route-plans/${plan.id}/start`);
  const street = await open(phone);
  await signIn(street, crew.account, 'Minha rota');

  await street.getByRole('button', { name: 'Não entregue' }).click();
  await street.getByRole('radio', { name: 'Entrega recusada' }).check();
  await setup.post(`/deliveries/${deliveryId}/fail`, { reason: 'RECIPIENT_ABSENT' });
  await street.getByRole('button', { name: 'Confirmar' }).click();
  await expect(street.getByRole('status').filter({
    hasText: `Esta parada já estava encerrada como não entregue (destinatário ausente): ${description}. O motivo que você escolheu não foi usado.`,
  })).toBeInViewport();
  await expect(street.getByRole('alert')).toHaveCount(0);
});
