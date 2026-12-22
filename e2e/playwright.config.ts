import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: 'tests',
  // Cada teste cria os próprios usuários e entregas, então nenhum depende do outro.
  fullyParallel: true,
  workers: 2,
  forbidOnly: !!process.env.CI,
  // Sem repetição: um teste que só passa na segunda vez esconde um defeito.
  retries: 0,
  reporter: process.env.CI ? [['github'], ['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: process.env.E2E_BASE_URL ?? 'http://localhost:8080',
    // Vazio usa o Chromium do Playwright; "msedge" ou "chrome" usa o navegador já instalado.
    channel: process.env.E2E_CHANNEL,
    locale: 'pt-BR',
    timezoneId: 'America/Sao_Paulo',
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
  },
});
