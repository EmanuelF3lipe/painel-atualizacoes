import { beforeAll, describe, expect, it } from 'vitest';
import type { PGlite } from '@electric-sql/pglite';
import { criarBanco } from './banco.ts';

let db: PGlite;

beforeAll(async () => {
  db = await criarBanco();
  await db.exec(`insert into autorizados (email, nome) values ('tiago@aps.teste', 'Tiago')`);
});

const gancho = async (email: string) => {
  await db.exec('set role supabase_auth_admin');
  try {
    const r = await db.query<{ r: Record<string, unknown> }>(
      'select public.antes_de_criar_usuario($1::jsonb) as r',
      [JSON.stringify({ user: { email } })],
    );
    return r.rows[0].r;
  } finally {
    await db.exec('reset role');
  }
};

describe('antes_de_criar_usuario (só a lista pode criar conta)', () => {
  it('aceita e-mail da lista, mesmo com maiúsculas', async () => {
    expect(await gancho('Tiago@APS.teste')).toEqual({});
  });

  it('recusa e-mail fora da lista com 403', async () => {
    expect(await gancho('intruso@x.com')).toMatchObject({ error: { http_code: 403 } });
  });

  it('não pode ser chamada pelo site', async () => {
    await db.exec('set role authenticated');
    await expect(db.query(`select public.antes_de_criar_usuario('{}'::jsonb)`)).rejects.toThrow(/permission denied/);
    await db.exec('reset role');
  });
});
