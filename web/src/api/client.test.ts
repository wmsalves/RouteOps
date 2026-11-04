import { describe, expect, it } from 'vitest';
import { queryString, toApiError } from './client';

describe('toApiError', () => {
  it('usa o detalhe e os erros por campo do Problem Details', async () => {
    const response = new Response(JSON.stringify({ title: 'Bad', detail: 'Inválido', errors: { email: 'obrigatório' } }), { status: 400 });

    const error = await toApiError(response);

    expect(error.status).toBe(400);
    expect(error.message).toBe('Inválido');
    expect(error.fieldErrors).toEqual({ email: 'obrigatório' });
  });

  it('não falha quando o corpo não é JSON', async () => {
    const error = await toApiError(new Response('<html>', { status: 502 }));

    expect(error.status).toBe(502);
    expect(error.message).toBe('Não foi possível falar com a API');
  });
});

describe('queryString', () => {
  it('omite filtros vazios', () => {
    expect(queryString({ page: 0, status: '', priority: undefined })).toBe('?page=0');
    expect(queryString({ status: '' })).toBe('');
  });
});
