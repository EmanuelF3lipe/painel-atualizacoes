import { expect, it } from 'vitest';
import { criarBanco } from './banco.ts';

it('migrações + dados de exemplo carregam sem erro', async () => {
  const db = await criarBanco({ seed: true });
  const r = await db.query<{ n: number }>('select count(*)::int as n from instalacoes');
  expect(r.rows[0].n).toBeGreaterThan(2000);
});
