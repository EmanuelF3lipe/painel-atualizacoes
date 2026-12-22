import type { PGlite } from '@electric-sql/pglite';
import { beforeAll, describe, expect, it } from 'vitest';
import { como, criarBanco } from './banco.ts';

const TABELAS = ['autorizados', 'sistemas', 'versoes', 'clientes', 'instalacoes', 'marcacoes', 'sincronizacoes'];
const LIBERADO = 'suporte@aps.teste';

let db: PGlite;

beforeAll(async () => {
  db = await criarBanco();
  await db.exec(`
    insert into autorizados (email, nome) values ('${LIBERADO}', 'Suporte Teste');
    insert into clientes (id, nome, cnpj, nuvem_auto)
      values ('00000000-0000-0000-0000-000000000001', 'Cliente A', '12345678000199', false);
    insert into instalacoes (cliente_id, sistema_id) select '00000000-0000-0000-0000-000000000001', id from sistemas;
    insert into versoes (sistema_id, versao, arquivo) select id, '6.0.0.29', '6.0.0.29.7z' from sistemas;
    insert into sincronizacoes (fonte) values ('dropbox'), ('nexus');
  `);
});

describe('acesso sem login', () => {
  it.each(TABELAS)('anônimo não lê %s', async (t) => {
    await expect(como(db, 'anon', null, `select * from ${t}`)).rejects.toThrow(/permission denied/);
  });
});

describe('logado mas não liberado', () => {
  it.each(TABELAS)('não vê nada em %s', async (t) => {
    expect(await como(db, 'authenticated', 'intruso@x.com', `select * from ${t}`)).toHaveLength(0);
  });
});

describe('liberado', () => {
  it.each(TABELAS.filter((t) => t !== 'marcacoes'))('lê %s', async (t) => {
    expect((await como(db, 'authenticated', LIBERADO, `select * from ${t}`)).length).toBeGreaterThan(0);
  });

  it('e-mail com maiúsculas também é reconhecido', async () => {
    expect(await como(db, 'authenticated', 'Suporte@APS.teste', 'select * from clientes')).toHaveLength(1);
  });

  it.each([
    `update instalacoes set versao = '6.0.0.29'`,
    `update clientes set nuvem_manual = true`,
    `insert into versoes (sistema_id, versao, arquivo) select id, '9.9.9.9', 'x.7z' from sistemas`,
    `insert into autorizados (email, nome) values ('novo@x.com', 'Novo')`,
    `delete from marcacoes`,
  ])('não escreve direto: %s', async (sql) => {
    await expect(como(db, 'authenticated', LIBERADO, sql)).rejects.toThrow(/permission denied/);
  });
});

describe('regras das tabelas', () => {
  it('versão fora do formato é recusada', async () => {
    await expect(
      db.exec(`insert into versoes (sistema_id, versao, arquivo) select id, '6.0.29', 'x.7z' from sistemas`),
    ).rejects.toThrow();
  });

  it('partes são geradas da versão', async () => {
    const r = await db.query<{ partes: number[] }>(`select partes from versoes where versao = '6.0.0.29'`);
    expect(r.rows[0].partes).toEqual([6, 0, 0, 29]);
  });

  it('nuvem = manual quando definido, senão automático', async () => {
    const id = '00000000-0000-0000-0000-000000000001';
    const ler = async () => (await db.query<{ nuvem: boolean }>(`select nuvem from clientes where id = $1`, [id])).rows[0].nuvem;
    expect(await ler()).toBe(false);
    await db.query(`update clientes set nuvem_manual = true where id = $1`, [id]);
    expect(await ler()).toBe(true);
    await db.query(`update clientes set nuvem_manual = null where id = $1`, [id]);
    expect(await ler()).toBe(false);
  });

  it('não duplica instalação do mesmo cliente e sistema', async () => {
    await expect(
      db.exec(`insert into instalacoes (cliente_id, sistema_id) select '00000000-0000-0000-0000-000000000001', id from sistemas`),
    ).rejects.toThrow(/duplicate|unique/);
  });
});

describe('rotina do Dropbox', () => {
  it('ninguém do site chama a rotina nem confere o segredo', async () => {
    const banco = await criarBanco();
    for (const papel of ['anon', 'authenticated'] as const) {
      await expect(como(banco, papel, 'x@y.z', 'select chamar_sync_dropbox()')).rejects.toThrow(/permission denied/);
      await expect(como(banco, papel, 'x@y.z', `select conferir_segredo_cron('a')`)).rejects.toThrow(/permission denied/);
    }
  });
});
