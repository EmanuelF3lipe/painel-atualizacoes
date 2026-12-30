import { beforeEach, describe, expect, it } from 'vitest';
import type { PGlite } from '@electric-sql/pglite';
import { como, criarBanco } from './banco.ts';
import { clientesDaLista, sqlImportacao, type LinhaLista } from '../../src/lib/importacao.ts';

const LIBERADO = 'suporte@aps.teste';
const lista: LinhaLista[] = [{ tecnico: 'Beatriz', grupo: '', razao: 'ALFA LTDA', fantasia: 'ALFA', cnpj: '11222333000144', tipo: 'LOCAL' }];
interface Inst { atualizado: boolean; sistema_id: number; versao: string | null; migrar_zenthor: boolean; politica_fiscal: boolean; danfe_novo: boolean; marcado_por: string | null }

let db: PGlite;
let id: number;
const rpc = (sql: string, email = LIBERADO) => como<Inst>(db, 'authenticated', email, `select * from ${sql}`).then((r) => r[0]);
const sistema = async (nome: string) => (await db.query<{ id: number }>('select id from sistemas where nome = $1', [nome])).rows[0].id;
const historico = async () => (await db.query<{ t: string }>('select coalesce(evento, versao_nova) t from marcacoes order by id')).rows.map((r) => r.t);

beforeEach(async () => {
  db = await criarBanco();
  await db.exec(`insert into autorizados (email, nome) values ('${LIBERADO}', 'Suporte');`);
  await db.exec(sqlImportacao(clientesDaLista(lista)));
  id = (await db.query<{ id: number }>('select id from instalacoes')).rows[0].id;
});

describe('sistemas do cliente', () => {
  it('troca o sistema, zera a versão e guarda no histórico; reimportar não desfaz nem duplica', async () => {
    await rpc(`marcar_versao(${id}, '6.0.0.27')`);
    const corpore = await sistema('CORPORE');
    expect(await rpc(`definir_sistema(${id}, ${corpore}::smallint)`)).toMatchObject({ sistema_id: corpore, versao: null, marcado_por: null });
    expect(await historico()).toEqual(['6.0.0.27', 'Sistema: SCG-WIN para CORPORE']);
    await db.exec(sqlImportacao(clientesDaLista(lista)));
    expect((await db.query('select sistema_id from instalacoes')).rows).toEqual([{ sistema_id: corpore }]);
  });

  it('migrar pra Zenthor só nos três sistemas; marcar versão desfaz', async () => {
    await expect(rpc(`marcar_zenthor(${id})`)).rejects.toThrow(/sistema_sem_zenthor/);
    await rpc(`definir_sistema(${id}, ${await sistema('CUMMINS')}::smallint)`);
    await expect(rpc(`marcar_zenthor(${id})`)).rejects.toThrow(/sistema_sem_zenthor/);
    for (const [i, nome] of ['CORPORE', 'OPTIMUS', 'OFICINA-WIN'].entries()) {
      await rpc(`definir_sistema(${id}, ${await sistema(nome)}::smallint)`);
      expect(await rpc(`marcar_zenthor(${id})`)).toMatchObject({ migrar_zenthor: true, marcado_por: LIBERADO });
      expect(await rpc(`marcar_versao(${id}, '1.0.0.${i}')`)).toMatchObject({ migrar_zenthor: false });
    }
  });

  it('Packgestor e SISPED: botões próprios, com o texto certo no histórico', async () => {
    await rpc(`definir_sistema(${id}, ${await sistema('PACKGESTOR')}::smallint)`);
    expect(await rpc(`marcar_zenthor(${id})`)).toMatchObject({ migrar_zenthor: true, atualizado: false });
    expect(await rpc(`marcar_situacao(${id}, 'atualizado')`)).toMatchObject({ migrar_zenthor: false, atualizado: true });
    await rpc(`definir_sistema(${id}, ${await sistema('SISPED')}::smallint)`);
    expect(await rpc(`marcar_zenthor(${id})`)).toMatchObject({ migrar_zenthor: true, atualizado: false });
    expect(await historico()).toEqual(['Sistema: SCG-WIN para PACKGESTOR', 'Migrar pro Pack 2', 'Migrado pro Pack 2', 'Sistema: PACKGESTOR para SISPED', 'Migrar']);
  });

  it('marca política fiscal e DANFE novo sem mexer uma na outra', async () => {
    expect(await rpc(`definir_marca(${id}, 'politica_fiscal', true)`)).toMatchObject({ politica_fiscal: true, danfe_novo: false });
    expect(await rpc(`definir_marca(${id}, 'danfe_novo', true)`)).toMatchObject({ politica_fiscal: true, danfe_novo: true });
    expect(await rpc(`definir_marca(${id}, 'politica_fiscal', false)`)).toMatchObject({ politica_fiscal: false, danfe_novo: true });
    expect(await historico()).toEqual(['Política fiscal: feito', 'DANFE novo: feito', 'Política fiscal: desmarcado']);
    await expect(rpc(`definir_marca(${id}, 'oculto', true)`)).rejects.toThrow(/marca_invalida/);
  });

  it('"Atualizado" guarda a última versão, desfaz e só vale fora do SCG-WIN', async () => {
    await expect(rpc(`marcar_situacao(${id}, 'atualizado')`)).rejects.toThrow(/sistema_exige_versao/);
    const corpore = await sistema('CORPORE');
    await db.exec(`insert into versoes (sistema_id, versao, arquivo) values (${corpore}, '6.9.0.0', 'a'), (${corpore}, '6.22.4.0', 'b')`);
    await rpc(`definir_sistema(${id}, ${corpore}::smallint)`);
    await rpc(`marcar_zenthor(${id})`);
    expect(await rpc(`marcar_situacao(${id}, 'atualizado')`)).toMatchObject({ versao: '6.22.4.0', atualizado: false, migrar_zenthor: false, marcado_por: LIBERADO });
    expect(await rpc(`marcar_situacao(${id}, 'sem_informacao')`)).toMatchObject({ versao: null, atualizado: false, marcado_por: null });
    expect((await historico()).slice(-2)).toEqual(['Atualizado (6.22.4.0)', 'Marcação desfeita']);
  });

  it('CUMMINS, sem versão conhecida: marca, desfaz e perde a marca ao trocar de sistema', async () => {
    await rpc(`definir_sistema(${id}, ${await sistema('CUMMINS')}::smallint)`);
    expect(await rpc(`marcar_situacao(${id}, 'atualizado')`)).toMatchObject({ versao: null, atualizado: true });
    expect(await rpc(`marcar_situacao(${id}, 'sem_informacao')`)).toMatchObject({ atualizado: false });
    await rpc(`marcar_situacao(${id}, 'atualizado')`);
    expect(await rpc(`definir_sistema(${id}, ${await sistema('OPTIMUS')}::smallint)`)).toMatchObject({ atualizado: false });
  });

  it('define o técnico, reaproveita o nome existente e a reimportação respeita', async () => {
    const def = (t: string | null) => como<{ tecnico: string | null }>(db, 'authenticated', LIBERADO, `select * from definir_tecnico(${id}, ${t === null ? 'null' : `'${t}'`})`).then((r) => r[0].tecnico);
    expect(await def('  beatriz ')).toBe('Beatriz');
    expect(await historico()).toEqual([]);
    expect(await def('Gustavo  Silva')).toBe('Gustavo Silva');
    await db.exec(sqlImportacao(clientesDaLista(lista)));
    expect((await db.query('select tecnico from clientes')).rows).toEqual([{ tecnico: 'Gustavo Silva' }]);
    expect(await def(null)).toBeNull();
    expect(await historico()).toEqual(['Técnico: Beatriz para Gustavo Silva', 'Técnico: Gustavo Silva para sem técnico']);
  });

  it('cancela e desfaz sem perder a versão; reimportar não desfaz; GENIX só tem "Atualizado"', async () => {
    const cancelar = (v: boolean) => como<{ cancelado: boolean }>(db, 'authenticated', LIBERADO, `select * from definir_cancelado(${id}, ${v})`).then((r) => r[0].cancelado);
    await rpc(`marcar_versao(${id}, '6.0.0.27')`);
    expect(await cancelar(true)).toBe(true);
    expect(await cancelar(true)).toBe(true);
    await db.exec(sqlImportacao(clientesDaLista(lista)));
    expect((await db.query('select c.cancelado, i.versao from clientes c join instalacoes i on i.cliente_id = c.id')).rows).toEqual([{ cancelado: true, versao: '6.0.0.27' }]);
    expect(await cancelar(false)).toBe(false);
    expect(await historico()).toEqual(['6.0.0.27', 'Cliente cancelou', 'Cancelamento desfeito']);
    await rpc(`definir_sistema(${id}, ${await sistema('GENIX')}::smallint)`);
    expect(await rpc(`marcar_situacao(${id}, 'atualizado')`)).toMatchObject({ atualizado: true });
    await expect(rpc(`marcar_zenthor(${id})`)).rejects.toThrow(/sistema_sem_zenthor/);
  });

  it('recusa quem não está liberado', async () => {
    for (const f of [`marcar_zenthor(${id})`, `marcar_situacao(${id}, 'atualizado')`, `definir_tecnico(${id}, 'X')`, `definir_cancelado(${id}, true)`, `definir_sistema(${id}, 1::smallint)`, `definir_marca(${id}, 'danfe_novo', true)`]) {
      await expect(rpc(f, 'intruso@x.com')).rejects.toThrow(/nao_autorizado/);
    }
  });
});
