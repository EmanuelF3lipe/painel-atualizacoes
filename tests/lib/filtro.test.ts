import { describe, expect, it } from 'vitest';
import { filtrar, montarLinhas, progressoPorTecnico, totais, type Linha } from '../../src/lib/filtro.ts';

const versoes = new Map([[1, ['6.0.0.27', '6.0.0.29']], [2, ['3.2.0.11']]]);

const base = (p: Partial<Linha>): Linha => ({
  instalacaoId: 1, clienteId: 'a', nome: 'Armazém Exemplo Ltda', fantasia: 'Armazém Exemplo', cnpj: '12345678000199',
  nuvem: false, nuvemManual: null, sistemaId: 1, sistema: 'SCG-WIN', versao: '6.0.0.29',
  marcadoPor: null, marcadoEm: null, ...p,
});

const linhas = montarLinhas(
  [
    base({ instalacaoId: 1 }),
    base({ instalacaoId: 2, nome: 'Comercial Teste Comércio', fantasia: 'Comercial Teste', cnpj: '98765432000111', versao: '6.0.0.27', nuvem: true }),
    base({ instalacaoId: 3, nome: 'Malharia São João', fantasia: null, cnpj: '11111111000100', versao: null }),
    base({ instalacaoId: 4, sistemaId: 2, sistema: 'SGNFE', versao: '3.2.0.11', nuvem: true }),
  ],
  versoes,
);

const ids = (ls: { instalacaoId: number }[]) => ls.map((l) => l.instalacaoId);

describe('montarLinhas', () => {
  it('calcula o status de cada linha', () => {
    expect(linhas.map((l) => l.resultado.status)).toEqual(['atualizado', 'desatualizado', 'sem_informacao', 'atualizado']);
  });
});

describe('filtrar', () => {
  it('sem critérios devolve tudo', () => {
    expect(ids(filtrar(linhas, {}))).toEqual([1, 2, 3, 4]);
  });
  it('por sistema', () => {
    expect(ids(filtrar(linhas, { sistemaId: 2 }))).toEqual([4]);
  });
  it('por status', () => {
    expect(ids(filtrar(linhas, { status: 'desatualizado' }))).toEqual([2]);
  });
  it('por local/nuvem', () => {
    expect(ids(filtrar(linhas, { hospedagem: 'nuvem' }))).toEqual([2, 4]);
    expect(ids(filtrar(linhas, { hospedagem: 'local' }))).toEqual([1, 3]);
  });
  it('por versão instalada exata', () => {
    expect(ids(filtrar(linhas, { sistemaId: 1, versao: '6.0.0.27' }))).toEqual([2]);
  });
  it('busca ignora acentos e maiúsculas, em nome e fantasia', () => {
    expect(ids(filtrar(linhas, { busca: 'sao joao' }))).toEqual([3]);
    expect(ids(filtrar(linhas, { busca: 'ARMAZEM' }))).toEqual([1, 4]);
  });
  it('busca por CNPJ com ou sem máscara', () => {
    expect(ids(filtrar(linhas, { busca: '98.765.432/0001-11' }))).toEqual([2]);
    expect(ids(filtrar(linhas, { busca: '98765' }))).toEqual([2]);
  });
});

describe('totais', () => {
  it('conta por status e por hospedagem', () => {
    expect(totais(linhas)).toEqual({
      atualizado: 2, desatualizado: 1, sem_informacao: 1, sem_referencia: 0, migrar_zenthor: 0, cancelado: 0, atrasado: 0, local: 2, nuvem: 2, indefinido: 0, total: 4,
    });
  });
});

describe('lista por técnico', () => {
  const daLista = montarLinhas(
    [
      base({ instalacaoId: 10, clienteId: 'x', tecnico: 'Beatriz', grupo: 'GRUPO FORTE', nuvem: true }),
      base({ instalacaoId: 11, clienteId: 'y', tecnico: 'Gustavo', grupo: null, nuvem: null }),
      base({ instalacaoId: 12, clienteId: 'z', tecnico: null, grupo: 'PADARIA ZETA', nuvem: false }),
    ],
    versoes,
  );

  it('filtra por técnico, e "sem técnico" pega quem não tem', () => {
    expect(ids(filtrar(daLista, { tecnico: 'Gustavo' }))).toEqual([11]);
    expect(ids(filtrar(daLista, { tecnico: null }))).toEqual([12]);
    expect(ids(filtrar(daLista, {}))).toEqual([10, 11, 12]);
  });

  it('separa hospedagem a definir', () => {
    expect(ids(filtrar(daLista, { hospedagem: 'indefinido' }))).toEqual([11]);
    expect(ids(filtrar(daLista, { hospedagem: 'local' }))).toEqual([12]);
    expect(totais(daLista)).toMatchObject({ local: 1, nuvem: 1, indefinido: 1 });
  });

  it('busca também pelo grupo', () => {
    expect(ids(filtrar(daLista, { busca: 'zeta' }))).toEqual([12]);
  });
});

describe('versão-alvo e progresso por técnico', () => {
  const alvo = new Map([[1, '6.0.0.27']]);
  const ls = montarLinhas(
    [
      base({ instalacaoId: 20, clienteId: 'p', tecnico: 'Beatriz', versao: '6.0.0.29' }),
      base({ instalacaoId: 21, clienteId: 'q', tecnico: 'Beatriz', versao: '6.0.0.27' }),
      base({ instalacaoId: 22, clienteId: 'r', tecnico: 'Beatriz', versao: '6.0.0.25' }),
      base({ instalacaoId: 23, clienteId: 's', tecnico: 'Gustavo', versao: null }),
      base({ instalacaoId: 24, clienteId: 't', tecnico: null, versao: '6.0.0.27' }),
      base({ instalacaoId: 25, clienteId: 't', tecnico: null, sistemaId: 2, sistema: 'SGNFE', versao: '3.2.0.11' }),
    ],
    versoes,
    alvo,
  );

  it('quem está no alvo fica "atrasado", abaixo dele "desatualizado"', () => {
    expect(ls.map((l) => l.resultado.status)).toEqual(['atualizado', 'atrasado', 'desatualizado', 'sem_informacao', 'atrasado', 'atualizado']);
    expect(totais(ls)).toMatchObject({ atualizado: 2, atrasado: 2, desatualizado: 1, sem_informacao: 1 });
  });

  it('conta o progresso de um sistema por técnico, com "no alvo" = atualizado + atrasado', () => {
    expect(progressoPorTecnico(ls, 1)).toEqual([
      { tecnico: 'Beatriz', total: 3, atualizado: 1, atrasado: 1, desatualizado: 1, sem_informacao: 0, noAlvo: 2 },
      { tecnico: 'Gustavo', total: 1, atualizado: 0, atrasado: 0, desatualizado: 0, sem_informacao: 1, noAlvo: 0 },
      { tecnico: null, total: 1, atualizado: 0, atrasado: 1, desatualizado: 0, sem_informacao: 0, noAlvo: 1 },
    ]);
  });
});

describe('Zenthor e marcas fiscais', () => {
  const ls = montarLinhas(
    [
      base({ instalacaoId: 30, migrarZenthor: true, versao: '6.0.0.25' }),
      base({ instalacaoId: 31, politicaFiscal: true }),
      base({ instalacaoId: 32, danfeNovo: true }),
    ],
    versoes,
  );

  it('migrar pra Zenthor vale mais que a versão e sai do progresso', () => {
    expect(ls[0].resultado.status).toBe('migrar_zenthor');
    expect(totais(ls)).toMatchObject({ migrar_zenthor: 1, desatualizado: 0, atualizado: 2 });
    expect(progressoPorTecnico(ls, 1)[0].total).toBe(2);
  });

  it('filtra por política fiscal e DANFE novo', () => {
    expect(ids(filtrar(ls, { marca: 'falta_fiscal' }))).toEqual([30, 32]);
    expect(ids(filtrar(ls, { marca: 'com_fiscal' }))).toEqual([31]);
    expect(ids(filtrar(ls, { marca: 'falta_danfe' }))).toEqual([30, 31]);
    expect(ids(filtrar(ls, { marca: 'com_danfe' }))).toEqual([32]);
  });
});

it('atualizado sem versão conhecida conta como atualizado e não como sem informação', () => {
  const ls = montarLinhas([base({ instalacaoId: 40, sistemaId: 9, versao: null, atualizado: true }), base({ instalacaoId: 41, sistemaId: 9, versao: null })], versoes);
  expect(ids(filtrar(ls, { status: 'atualizado' }))).toEqual([40]);
  expect(ids(filtrar(ls, { versao: null }))).toEqual([41]);
});

it('cliente cancelado fica fora de tudo e só aparece quando pedido', () => {
  const ls = montarLinhas([base({ instalacaoId: 50, cancelado: true }), base({ instalacaoId: 51 }), base({ instalacaoId: 52, cancelado: true, migrarZenthor: true })], versoes);
  expect(ids(filtrar(ls, {}))).toEqual([51]);
  expect(ids(filtrar(ls, { busca: 'armazem' }))).toEqual([51]);
  expect(ids(filtrar(ls, { status: 'migrar_zenthor' }))).toEqual([]);
  expect(ids(filtrar(ls, { status: 'cancelado' }))).toEqual([50, 52]);
  expect(progressoPorTecnico(ls, 1)[0].total).toBe(1);
});
