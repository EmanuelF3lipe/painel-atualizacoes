import type { PGlite } from '@electric-sql/pglite';
import { beforeEach, describe, expect, it } from 'vitest';
import { como, criarBanco } from './banco.ts';

const LIBERADO = 'suporte@aps.teste';
const CLIENTE = '00000000-0000-0000-0000-000000000001';
let db: PGlite;
let instalacao: number;

beforeEach(async () => {
  db = await criarBanco();
  await db.exec(`
    insert into autorizados (email, nome) values ('${LIBERADO}', 'Suporte Teste');
    insert into clientes (id, nome, cnpj, nuvem_auto) values ('${CLIENTE}', 'Cliente A', '1', false);
    insert into instalacoes (cliente_id, sistema_id) select '${CLIENTE}', id from sistemas where nome = 'SCG-WIN';
  `);
  instalacao = (await db.query<{ id: number }>('select id from instalacoes')).rows[0].id;
});

const marcar = (email: string | null, versao: string) =>
  como(db, 'authenticated', email, 'select * from marcar_versao($1, $2)', [instalacao, versao]);

describe('marcar_versao', () => {
  it('recusa quem não está liberado', async () => {
    await expect(marcar('intruso@x.com', '6.0.0.29')).rejects.toThrow(/nao_autorizado/);
  });

  it('recusa anônimo', async () => {
    await expect(como(db, 'anon', null, 'select * from marcar_versao($1, $2)', [instalacao, '6.0.0.29']))
      .rejects.toThrow(/permission denied/);
  });

  it('recusa versão fora do formato', async () => {
    await expect(marcar(LIBERADO, '6.0.29')).rejects.toThrow(/versao_invalida/);
  });

  it('grava versão, autor, data e histórico', async () => {
    const [r] = await marcar('Suporte@APS.teste', '6.0.0.29');
    expect(r).toMatchObject({ versao: '6.0.0.29', marcado_por: LIBERADO });
    expect(r.marcado_em).toBeTruthy();
    const h = await db.query('select versao_anterior, versao_nova, autor from marcacoes');
    expect(h.rows).toEqual([{ versao_anterior: null, versao_nova: '6.0.0.29', autor: LIBERADO }]);
  });

  it('guarda a versão anterior e não duplica a mesma versão', async () => {
    await marcar(LIBERADO, '6.0.0.27');
    await marcar(LIBERADO, '6.0.0.29');
    await marcar(LIBERADO, '6.0.0.29');
    const h = await db.query('select versao_anterior, versao_nova from marcacoes order by id');
    expect(h.rows).toEqual([
      { versao_anterior: null, versao_nova: '6.0.0.27' },
      { versao_anterior: '6.0.0.27', versao_nova: '6.0.0.29' },
    ]);
  });

  it('instalação inexistente dá erro claro', async () => {
    await expect(como(db, 'authenticated', LIBERADO, 'select * from marcar_versao(999999, $1)', ['6.0.0.29']))
      .rejects.toThrow(/instalacao_inexistente/);
  });
});

describe('definir_nuvem', () => {
  const definir = (email: string, valor: boolean | null) =>
    como(db, 'authenticated', email, 'select * from definir_nuvem($1, $2)', [CLIENTE, valor]);

  it('recusa quem não está liberado', async () => {
    await expect(definir('intruso@x.com', true)).rejects.toThrow(/nao_autorizado/);
  });

  it('define à mão e volta para automático com null', async () => {
    expect((await definir(LIBERADO, true))[0]).toMatchObject({ nuvem: true, nuvem_manual: true });
    expect((await definir(LIBERADO, null))[0]).toMatchObject({ nuvem: false, nuvem_manual: null });
  });
});

describe('definir_alvo', () => {
  const alvo = (email: string, versao: string | null) =>
    como<{ versao_alvo: string | null }>(db, 'authenticated', email,
      `select * from definir_alvo((select id from sistemas where nome = 'SCG-WIN'), $1)`, [versao]);

  it('o SCG-WIN já nasce com o alvo 6.0.0.27', async () => {
    const r = await db.query<{ versao_alvo: string }>(`select versao_alvo from sistemas where nome = 'SCG-WIN'`);
    expect(r.rows[0].versao_alvo).toBe('6.0.0.27');
  });

  it('recusa quem não está liberado', async () => {
    await expect(alvo('intruso@x.com', '6.0.0.29')).rejects.toThrow(/nao_autorizado/);
  });

  it('recusa versão fora do formato', async () => {
    await expect(alvo(LIBERADO, '6.0.29')).rejects.toThrow(/versao_invalida/);
  });

  it('muda o alvo e aceita null para tirar o alvo', async () => {
    expect((await alvo(LIBERADO, '6.0.0.29'))[0].versao_alvo).toBe('6.0.0.29');
    expect((await alvo(LIBERADO, null))[0].versao_alvo).toBeNull();
  });
});
