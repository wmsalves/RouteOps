import { admin, expect, fillLogin, signIn, spoilAccess, storedAccess, test } from './support';

test('a sessão se renova sozinha e termina ao sair', async ({ setup, open }) => {
  const page = await open();
  await signIn(page, await setup.account('OPERATOR'), 'Painel');

  const spoiled = await spoilAccess(page);
  await page.reload();
  await expect(page.getByRole('heading', { level: 1, name: 'Painel' })).toBeAttached();
  await expect.poll(() => storedAccess(page)).not.toBe(spoiled);

  // Uma aba nova não tem o acesso guardado e o recebe pelo cookie.
  const tab = await page.context().newPage();
  await tab.goto('/entregas');
  await expect(tab.getByRole('heading', { level: 1, name: 'Entregas' })).toBeVisible();

  const left = tab.waitForResponse((response) => response.url().endsWith('/auth/logout'));
  await tab.getByRole('button', { name: 'Sair' }).click();
  expect((await left).status()).toBe(204);
  await spoilAccess(page);
  await page.reload();
  await expect(page.getByLabel('Senha')).toBeVisible();
});

test('um usuário desativado perde o acesso', async ({ setup, open }) => {
  const operator = await setup.account('OPERATOR');
  const page = await open();
  await signIn(page, operator, 'Painel');

  const office = await open();
  await signIn(office, admin(), 'Painel');
  await office.getByRole('link', { name: 'Usuários' }).click();
  await office.getByRole('button', { name: 'Operador', exact: true }).click();
  await office.getByRole('button', { name: operator.email }).click();
  await office.getByRole('button', { name: 'Desativar' }).click();
  await office.getByRole('button', { name: 'Sim, desativar' }).click();
  await expect(office.getByText(`${operator.email} não pode mais entrar.`)).toBeVisible();

  await spoilAccess(page);
  await page.reload();
  await expect(page.getByLabel('Senha')).toBeVisible();
  await fillLogin(page, operator);
  await expect(page.getByRole('alert')).toBeVisible();
  await expect(page.getByLabel('Senha')).toBeVisible();
});
