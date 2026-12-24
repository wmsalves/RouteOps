import { randomUUID } from 'node:crypto';
import { test as base, expect, type APIRequestContext, type Browser, type BrowserContextOptions, type Page } from '@playwright/test';

export { expect };

type Role = 'OPERATOR' | 'DRIVER';

export interface Account { id: string; email: string; password: string }
interface Crew { account: Account; driverId: string; name: string; vehicleId: string; plate: string }

function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Defina ${name} com o administrador da aplicação testada`);
  return value;
}

/** O administrador que a aplicação criou ao iniciar. Os demais usuários nascem em cada teste. */
export const admin = () => ({ email: required('E2E_ADMIN_EMAIL'), password: required('E2E_ADMIN_PASSWORD') });

export const unique = () => randomUUID().slice(0, 8);

/** Prepara pela API o que não é o assunto do teste. */
export class Setup {
  private constructor(private readonly request: APIRequestContext, private readonly token: string) {}

  static async signIn(request: APIRequestContext): Promise<Setup> {
    const response = await request.post('/api/v1/auth/login', { data: admin() });
    expect(response.status(), 'login do administrador').toBe(200);
    return new Setup(request, (await response.json()).accessToken);
  }

  async post<T = { id: string }>(path: string, data?: object): Promise<T> {
    const response = await this.request.post(`/api/v1${path}`, { data, headers: { Authorization: `Bearer ${this.token}` } });
    expect(response.ok(), `POST ${path}: ${response.status()} ${await response.text()}`).toBe(true);
    return response.json();
  }

  async account(role: Role): Promise<Account> {
    const credentials = { email: `${role.toLowerCase()}-${unique()}@routeops.test`, password: randomUUID() };
    return { ...credentials, id: (await this.post('/users', { ...credentials, role })).id };
  }

  /** Um motorista com o seu veículo, livres para uma rota. */
  async crew(): Promise<Crew> {
    const account = await this.account('DRIVER');
    const [code, plate] = [unique(), unique()];
    const name = `Motorista ${code}`;
    const driver = await this.post('/drivers', { userId: account.id, name, licenseNumber: code });
    const vehicle = await this.post('/vehicles', { plate, model: 'Fiat Fiorino', capacityKg: 600 });
    return { account, driverId: driver.id, name, vehicleId: vehicle.id, plate: plate.toUpperCase() };
  }

  async delivery(description: string, priority: 'NORMAL' | 'HIGH' = 'NORMAL'): Promise<string> {
    return (await this.post('/deliveries', {
      description, deliveryAddress: 'Praça Sete de Setembro, Belo Horizonte', deliveryLatitude: -19.9191, deliveryLongitude: -43.9386,
      priority, weightKg: 12, windowStart: '08:00', windowEnd: '18:00',
    })).id;
  }
}

/** Abre um navegador separado para cada pessoa, como se fosse outro aparelho. */
export type OpenDevice = (options?: BrowserContextOptions) => Promise<Page>;

async function openDevice(browser: Browser, baseURL: string, options?: BrowserContextOptions): Promise<Page> {
  const context = await browser.newContext(options);
  // O teste não depende de servidores de fora nem gasta o serviço público de mapas a cada execução.
  await context.route((url) => url.origin !== new URL(baseURL).origin, (route) => route.abort());
  return context.newPage();
}

export const test = base.extend<{ setup: Setup; open: OpenDevice }>({
  setup: async ({ request }, use) => use(await Setup.signIn(request)),
  open: async ({ browser, baseURL }, use) => {
    const pages: Page[] = [];
    await use(async (options) => {
      const page = await openDevice(browser, baseURL!, options);
      pages.push(page);
      return page;
    });
    await Promise.all(pages.map((page) => page.context().close()));
  },
});

export const phone: BrowserContextOptions = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true };

export async function fillLogin(page: Page, { email, password }: Pick<Account, 'email' | 'password'>): Promise<void> {
  await page.getByLabel('E-mail').fill(email);
  await page.getByLabel('Senha').fill(password);
  await page.getByRole('button', { name: 'Entrar' }).click();
}

export async function signIn(page: Page, account: Pick<Account, 'email' | 'password'>, screen: string): Promise<void> {
  await page.goto('/');
  await fillLogin(page, account);
  await expect(page.getByRole('heading', { level: 1, name: screen })).toBeAttached();
}

/** Estraga a assinatura do acesso guardado: a API o recusa, como faz com um vencido, sem esperar os 10 minutos. */
export async function spoilAccess(page: Page): Promise<string> {
  return page.evaluate(() => {
    const [header, payload] = sessionStorage.getItem('routeops.token')!.split('.');
    const spoiled = `${header}.${payload}.${'A'.repeat(43)}`;
    sessionStorage.setItem('routeops.token', spoiled);
    return spoiled;
  });
}

export const storedAccess = (page: Page) => page.evaluate(() => sessionStorage.getItem('routeops.token'));
