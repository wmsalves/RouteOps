import { admin, expect, phone, signIn, test, unique } from './support';

const EMPTY = { content: [], page: 0, size: 20, totalElements: 0, totalPages: 0, first: true, last: true };

test('o rastreio separa o link inválido da falta de conexão', async ({ setup, open }) => {
  const description = `Vaso ${unique()}`;
  const { code } = await setup.post<{ code: string }>(`/deliveries/${await setup.delivery(description)}/tracking-link`);
  const home = await open(phone);
  const retry = home.getByRole('button', { name: 'Tentar de novo' });

  await test.step('um link errado não oferece nova tentativa', async () => {
    await home.goto(`/rastreio/${unique()}`);
    await expect(home.getByRole('heading', { name: 'Link inválido' })).toBeVisible();
    await expect(home.getByRole('alert')).toHaveText('Este link não existe ou já expirou. Peça um novo a quem enviou a encomenda.');
    await expect(retry).toHaveCount(0);
  });

  await test.step('um endereço corrompido, que o servidor recusa, diz o mesmo', async () => {
    const answer = await home.goto(`/rastreio/${code}%25`);
    expect(answer?.status()).toBe(400);
    await expect(home.getByRole('heading', { name: 'Link inválido' })).toBeVisible();
    await expect(retry).toHaveCount(0);
  });

  await test.step('sem conexão, o botão abre a entrega quando a rede volta', async () => {
    await home.route('**/api/v1/tracking/**', (route) => route.abort());
    await home.goto(`/rastreio/${code}`);
    await expect(home.getByRole('heading', { name: 'Sem conexão' })).toBeVisible();
    await retry.click();
    await expect(retry).toBeFocused();
    await expect(home.getByRole('heading', { name: 'Sem conexão' })).toBeVisible();
    await home.unroute('**/api/v1/tracking/**');
    await retry.click();
    await expect(home.getByText(description)).toBeVisible();
    await expect(home.getByRole('alert')).toHaveCount(0);
  });
});

test('a lista de entregas ajuda a sair do erro e do filtro vazio', async ({ setup, open }) => {
  const operator = await setup.account('OPERATOR');
  await setup.delivery(`Mala ${unique()}`);
  const office = await open();
  const deliveries = '**/api/v1/deliveries?**';
  await signIn(office, operator, 'Painel');

  await office.route(deliveries, (route) => route.fulfill({ status: 503, json: { title: 'Service Unavailable' } }));
  await office.getByRole('link', { name: 'Entregas', exact: true }).click();
  await expect(office.getByRole('alert')).toHaveText('O sistema não respondeu. Tente de novo em instantes.');
  await office.unroute(deliveries);
  await office.getByRole('button', { name: 'Tentar de novo' }).click();
  await expect(office.locator('.split-list .row').first()).toBeVisible();
  await expect(office.getByRole('alert')).toHaveCount(0);

  await office.route(deliveries, (route) => (route.request().url().includes('priority=HIGH') ? route.fulfill({ json: EMPTY }) : route.continue()));
  await office.getByRole('button', { name: 'Só urgentes' }).click();
  await expect(office.getByText('Nenhuma entrega com este filtro.')).toBeVisible();
  await office.getByRole('button', { name: 'Limpar filtro' }).click();
  await expect(office.locator('.split-list .row').first()).toBeVisible();
  await expect(office.getByRole('button', { name: 'Só urgentes' })).toHaveAttribute('aria-pressed', 'false');
});

test('um cadastro vazio leva ao primeiro item', async ({ open }) => {
  const office = await open();
  for (const list of ['deliveries', 'vehicles', 'drivers']) await office.route(`**/api/v1/${list}?**`, (route) => route.fulfill({ json: EMPTY }));
  await signIn(office, admin(), 'Painel');
  for (const [screen, action, form] of [
    ['Entregas', 'Cadastrar entrega', 'Nova entrega'], ['Veículos', 'Cadastrar veículo', 'Novo veículo'],
    ['Motoristas', 'Cadastrar motorista', 'Novo motorista'],
  ]) {
    await office.getByRole('link', { name: screen, exact: true }).click();
    await office.getByRole('button', { name: action }).click();
    await expect(office.getByRole('form', { name: form })).toBeVisible();
  }
});

test('o login deixa conferir a senha digitada', async ({ open }) => {
  const page = await open(phone);
  await page.goto('/');
  const password = page.getByLabel('Senha');
  await password.fill('senha-de-teste');
  await expect(password).toHaveAttribute('type', 'password');
  await page.getByRole('button', { name: 'Mostrar senha' }).click();
  await expect(password).toHaveAttribute('type', 'text');
  await expect(password).toHaveValue('senha-de-teste');
  await page.getByLabel('E-mail').fill('ninguem@routeops.test');
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(password).toHaveAttribute('type', 'password');
  await expect(page.getByRole('alert')).toHaveText('E-mail ou senha incorretos.');
});
