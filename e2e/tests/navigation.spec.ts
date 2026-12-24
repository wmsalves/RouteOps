import { admin, expect, phone, signIn, test, unique } from './support';

test('no celular, a barra tem cinco itens e "Mais" abre os cadastros', async ({ open }) => {
  const page = await open(phone);
  await signIn(page, admin(), 'Painel');
  const menu = page.getByRole('navigation', { name: 'Principal' });
  const more = menu.getByRole('button', { name: 'Mais' });
  await expect(menu.getByRole('link')).toHaveText(['Painel', 'Rotas', 'Planejar', 'Entregas']);
  await expect(more).toHaveAttribute('aria-expanded', 'false');

  await test.step('Esc fecha e devolve o foco ao botão', async () => {
    await more.click();
    await expect(menu.getByRole('link')).toHaveCount(7);
    await menu.getByRole('link', { name: 'Motoristas' }).focus();
    await page.keyboard.press('Escape');
    await expect(menu.getByRole('link')).toHaveCount(4);
    await expect(more).toBeFocused();
  });

  await test.step('tocar fora fecha', async () => {
    await more.click();
    await page.getByRole('heading', { level: 1, name: 'Painel' }).click();
    await expect(more).toHaveAttribute('aria-expanded', 'false');
  });

  await test.step('escolher um cadastro abre a tela e fecha a lista', async () => {
    await more.click();
    await menu.getByRole('link', { name: 'Veículos' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Veículos' })).toBeVisible();
    await expect(more).toHaveAttribute('aria-expanded', 'false');
  });
});

test('no computador, o menu mostra tudo, e só o administrador vê Usuários', async ({ setup, open }) => {
  const [office, desk] = await Promise.all([open(), open()]);
  await signIn(office, await setup.account('OPERATOR'), 'Painel');
  await signIn(desk, admin(), 'Painel');
  const items = ['Painel', 'Rotas', 'Planejar', 'Entregas', 'Motoristas', 'Veículos'];
  await expect(office.getByRole('navigation').getByRole('link')).toHaveText(items);
  await expect(desk.getByRole('navigation').getByRole('link')).toHaveText([...items, 'Usuários']);
});

test('a lista de entregas diz a situação e o horário limite', async ({ setup, open }) => {
  const description = `Vacinas ${unique()}`;
  const operator = await setup.account('OPERATOR');
  await setup.delivery(description, 'HIGH');
  const office = await open();
  await signIn(office, operator, 'Painel');
  await office.getByRole('link', { name: 'Entregas', exact: true }).click();
  const row = office.getByRole('button', { name: description });
  await expect(row).toContainText('Urgente');
  await expect(row).toContainText('Sem rota');
  await expect(row).toContainText('Até 18:00');
});
