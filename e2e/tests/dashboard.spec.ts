import type { Page } from '@playwright/test';
import { expect, phone, signIn, test, type Account } from './support';

interface Stop { address: string; plannedArrival: string | null; status?: string; late?: boolean }

/** Um dia inventado: o que se confere aqui é só o desenho da tela. */
async function openDay(page: Page, account: Account, now: string, routes: Record<string, Stop[]>) {
  await page.route('**/api/v1/dashboard', (route) => route.fulfill({
    json: {
      date: '2026-03-10', now, waitingDeliveries: 0, urgentWaitingDeliveries: 0,
      routes: Object.entries(routes).map(([driverName, stops], index) => ({
        planId: `p${index}`, driverId: `d${index}`, driverName, vehicleId: 'v', plate: 'ABC1D23', vehicleModel: 'Fiat Fiorino',
        status: 'IN_PROGRESS', distanceKm: 10,
        stops: stops.map((stop, position) => ({
          deliveryId: `${index}-${position}`, description: `Entrega ${position}`, status: 'IN_TRANSIT', late: false, failureReason: null,
          rescheduled: false, ...stop,
        })),
      })),
    },
  }));
  await signIn(page, account, 'Painel');
  await expect(page.locator('.time-row').first()).toBeVisible();
}

const clock = (minutes: number) => `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}:00`;
const crowd = (count: number, step: number): Stop[] =>
  Array.from({ length: count }, (_, index) => ({ address: `Bairro ${index + 1}, Contagem`, plannedArrival: clock(540 + index * step) }));

/** Pares de elementos que se cobrem, dentro de uma mesma rota. */
const overlaps = (page: Page, selector: string) => page.evaluate((wanted) => [...document.querySelectorAll('.time-row')].flatMap((row) => {
  const boxes = [...row.querySelectorAll(wanted)].map((element) => element.getBoundingClientRect());
  return boxes.flatMap((a, index) => boxes.slice(index + 1)
    .filter((b) => a.left < b.right - 0.5 && b.left < a.right - 0.5 && a.top < b.bottom - 0.5 && b.top < a.bottom - 0.5));
}).length, selector);

test('paradas próximas não se cobrem', async ({ setup, open }) => {
  const operator = await setup.account('OPERATOR');
  const day = { 'Dez em oito minutos': crowd(10, 1).map((stop, index) => ({ ...stop, plannedArrival: clock(540 + Math.min(index, 8)) })), Trinta: crowd(30, 15) };
  const [office, street] = await Promise.all([open({ viewport: { width: 1440, height: 900 } }), open(phone)]);
  await Promise.all([office, street].map((page) => openDay(page, operator, '08:50:00', day)));

  await expect(office.locator('.time-stop .time-label')).toHaveCount(40);
  for (const page of [office, street]) {
    await expect(page.locator('.time-stop .time-mark')).toHaveCount(40);
    expect(await overlaps(page, '.time-stop .time-mark, .time-stop .time-label')).toBe(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  }
});

test('a parada sem horário e a cancelada continuam à vista', async ({ setup, open }) => {
  const office = await open();
  await openDay(office, await setup.account('OPERATOR'), '09:30:00', {
    Ana: [
      { address: 'Lourdes, Belo Horizonte', plannedArrival: '09:00:00', status: 'DELIVERED' },
      { address: 'Savassi, Belo Horizonte', plannedArrival: null },
      { address: 'Sion, Belo Horizonte', plannedArrival: '11:00:00', status: 'CANCELLED' },
    ],
  });
  await expect(office.locator('.time-untimed')).toContainText('Savassi');
  await expect(office.getByRole('button', { name: /Lourdes, 09:00, Entregue.*Sion, 11:00, Cancelada.*Sem horário previsto: Savassi ?, Em trânsito/ })).toBeVisible();
  await expect(office.locator('.time-legend')).toContainText('Cancelada');
  await expect(office.getByText('1 de 3 entregues')).toBeVisible();
});

test('no alto contraste, a parada entregue é diferente da que falta', async ({ setup, open }) => {
  const office = await open({ forcedColors: 'active' });
  await openDay(office, await setup.account('OPERATOR'), '08:50:00', {
    Ana: [{ address: 'Lourdes', plannedArrival: '09:00:00', status: 'DELIVERED' }, { address: 'Sion', plannedArrival: '11:00:00' }],
  });
  const fill = (index: number) => office.locator('.time-row .time-mark').nth(index).evaluate((mark) => getComputedStyle(mark).backgroundColor);
  expect(await fill(0)).not.toBe(await fill(1));
});

test('no celular, a barra não cobre a linha em foco', async ({ setup, open }) => {
  const street = await open(phone);
  await openDay(street, await setup.account('OPERATOR'), '08:50:00', Object.fromEntries(
    Array.from({ length: 12 }, (_, index) => [`Motorista ${index + 1}`, crowd(3, 60)]),
  ));
  const bar = (await street.getByRole('navigation', { name: 'Principal' }).boundingBox())!;
  const rows = street.locator('.time-row');
  await rows.first().focus();
  for (let index = 1; index < 12; index++) {
    await street.keyboard.press('Tab');
    await expect(rows.nth(index)).toBeFocused();
    const box = (await rows.nth(index).boundingBox())!;
    expect(box.y + box.height, `linha ${index + 1}`).toBeLessThanOrEqual(bar.y);
  }
});

test('sem conexão, um aviso só tenta tudo de novo', async ({ setup, open }) => {
  const office = await open();
  await office.clock.install();
  await signIn(office, await setup.account('OPERATOR'), 'Painel');
  await expect(office.getByRole('heading', { name: 'Sem rota' })).toBeVisible();
  const reads = /\/api\/v1\/(dashboard|deliveries\?)/;
  let failed = 0;
  await office.route(reads, (route) => { failed += 1; return route.abort(); });
  await office.clock.fastForward(30_000);
  const retry = office.getByRole('button', { name: 'Tentar de novo' });
  await expect.poll(() => failed).toBeGreaterThanOrEqual(2);
  await expect(retry).toHaveCount(1);
  await office.unroute(reads);
  await retry.click();
  await expect(retry).toHaveCount(0);
});
