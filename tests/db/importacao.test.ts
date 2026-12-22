import { beforeAll, describe, expect, it } from 'vitest';
import type { PGlite } from '@electric-sql/pglite';
import { criarBanco } from './banco.ts';
import { clientesDaLista, hospedagemDoTipo, sqlImportacao, type LinhaLista } from '../../src/lib/importacao.ts';

const lista: LinhaLista[] = [
  { tecnico: 'Beatriz', grupo: '', razao: "ALFA SERVIÇOS LTDA", fantasia: "ALFA D'ÁGUA", cnpj: '11.222.333/0001-44', tipo: 'LOCAL' },
  { tecnico: 'Gustavo', grupo: 'BETA PEÇAS', razao: 'BETA AUTO PEÇAS LTDA', fantasia: 'BETA PEÇAS - (DG)', cnpj: '22.333.444/0001-55', tipo: 'CLOUD' },
  { tecnico: 'Gustavo', grupo: 'BETA PEÇAS', razao: 'BETA AUTO PÇ LTDA', fantasia: 'BETA PEÇAS', cnpj: '22333444000155', tipo: 'CLOUD' },
  { tecnico: 'Tiago', grupo: 'GRUPO GAMA', razao: 'GAMA FRUTAS', fantasia: 'GAMA FRUTAS', cnpj: '', tipo: '', obs: 'Todas as empresas' },
  { tecnico: 'Beatriz', grupo: '', razao: 'JOSE DA SILVA', fantasia: 'DELTA CONSTRUÇÃO', cnpj: '123.456.789-09', tipo: 'LOCAL' },
];

describe('lista de clientes por técnico', () => {
  it('traduz o tipo da lista em hospedagem', () => {
    expect(hospedagemDoTipo('CLOUD')).toBe(true);
    expect(hospedagemDoTipo('LOCAL')).toBe(false);
    expect(hospedagemDoTipo('')).toBeNull();
  });

  it('mantém o mesmo CNPJ com fantasias diferentes e aceita CPF e documento vazio', () => {
    const c = clientesDaLista(lista);
    expect(c).toHaveLength(5);
    expect(c.map((x) => x.cnpj)).toEqual(['11222333000144', '22333444000155', '22333444000155', null, '12345678909']);
    expect(new Set(c.map((x) => x.chave)).size).toBe(5);
  });

  it('descarta linha repetida idêntica', () => {
    expect(clientesDaLista([lista[0], lista[0]])).toHaveLength(1);
  });
});

describe('importação no banco', () => {
  let db: PGlite;
  beforeAll(async () => {
    db = await criarBanco();
    await db.exec(sqlImportacao(clientesDaLista(lista)));
  });

  it('cria os clientes com técnico, grupo, observação e hospedagem', async () => {
    const r = await db.query<{ fantasia: string; tecnico: string; grupo: string | null; observacao: string | null; nuvem: boolean | null }>(
      'select fantasia, tecnico, grupo, observacao, nuvem from public.clientes order by fantasia',
    );
    expect(r.rows).toHaveLength(5);
    const forte = r.rows.find((x) => x.fantasia === 'GAMA FRUTAS')!;
    expect(forte).toMatchObject({ tecnico: 'Tiago', grupo: 'GRUPO GAMA', observacao: 'Todas as empresas', nuvem: null });
    expect(r.rows.find((x) => x.fantasia === "ALFA D'ÁGUA")!.nuvem).toBe(false);
  });

  it('cria uma instalação "sem informação" do SCG-WIN por cliente', async () => {
    const r = await db.query<{ n: number }>('select count(*)::int n from public.instalacoes where versao is null');
    expect(r.rows[0].n).toBe(5);
  });

  it('reimportar atualiza a lista e preserva o que foi marcado no painel', async () => {
    await db.exec(`update public.instalacoes set versao = '6.0.0.27'; update public.clientes set nuvem_manual = true, oculto = true where fantasia = 'DELTA CONSTRUÇÃO';`);
    const mudou = lista.map((l) => (l.fantasia === 'DELTA CONSTRUÇÃO' ? { ...l, tecnico: 'Emanuel' } : l));
    await db.exec(sqlImportacao(clientesDaLista(mudou)));
    const c = await db.query<{ tecnico: string; nuvem: boolean; oculto: boolean }>(
      `select tecnico, nuvem, oculto from public.clientes where fantasia = 'DELTA CONSTRUÇÃO'`,
    );
    expect(c.rows[0]).toEqual({ tecnico: 'Emanuel', nuvem: true, oculto: true });
    const i = await db.query<{ n: number }>(`select count(*)::int n from public.instalacoes where versao = '6.0.0.27'`);
    expect(i.rows[0].n).toBe(5);
    const total = await db.query<{ n: number }>('select count(*)::int n from public.clientes');
    expect(total.rows[0].n).toBe(5);
  });
});
