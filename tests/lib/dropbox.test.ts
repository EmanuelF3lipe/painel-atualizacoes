import { describe, expect, it } from 'vitest';
import raiz from '../fixtures/dropbox-raiz.json';
import scg1 from '../fixtures/dropbox-scg-win.json';
import scg2 from '../fixtures/dropbox-scg-win-2.json';
import { lerVersoesDoDropbox, listarComPaginas, versoesDaPasta, type PaginaDropbox } from '../../src/lib/dropbox.ts';

describe('versoesDaPasta', () => {
  it('ignora pastas e arquivos que não são .7z, e não repete versão', () => {
    const entradas = [...scg1.entries, ...scg2.entries] as PaginaDropbox['entries'];
    expect(versoesDaPasta(entradas)).toEqual([
      { versao: '6.0.0.29', arquivo: '6.0.0.29.7z' },
      { versao: '6.0.0.27', arquivo: 'AtualizadorScgWin_6.0.0.27.7z' },
    ]);
  });
});

describe('listarComPaginas', () => {
  it('segue o cursor até has_more = false', async () => {
    const pedidos: string[] = [];
    const entradas = await listarComPaginas(
      async () => { pedidos.push('inicio'); return scg1 as PaginaDropbox; },
      async (cursor) => { pedidos.push(cursor); return scg2 as PaginaDropbox; },
    );
    expect(pedidos).toEqual(['inicio', 'c-scg-1']);
    expect(entradas).toHaveLength(6);
  });
});

describe('lerVersoesDoDropbox', () => {
  const api = {
    listar: async (caminho: string) => {
      if (caminho === '/APS/Versões') return raiz.entries as PaginaDropbox['entries'];
      if (caminho === '/APS/Versões/SCG-WIN') return [...scg1.entries, ...scg2.entries] as PaginaDropbox['entries'];
      if (caminho === '/APS/Versões/SGNFE') return [];
      throw new Error(`pasta inesperada: ${caminho}`);
    },
  };
  const sistemas = [
    { id: 1, pasta_dropbox: 'scg-win', ativo: true },   // nome da pasta não diferencia maiúsculas
    { id: 2, pasta_dropbox: 'SGNFE', ativo: true },
    { id: 3, pasta_dropbox: 'OPTIMUS', ativo: true },   // cadastrado mas sem pasta no Dropbox
    { id: 4, pasta_dropbox: 'Pasta Sem Sistema', ativo: false }, // inativo não é lido
  ];

  it('lê só pastas de sistemas ativos e devolve as versões por sistema', async () => {
    const r = await lerVersoesDoDropbox(api, '/APS/Versões', sistemas);
    expect(r.versoes).toEqual([
      { sistema_id: 1, versao: '6.0.0.29', arquivo: '6.0.0.29.7z' },
      { sistema_id: 1, versao: '6.0.0.27', arquivo: 'AtualizadorScgWin_6.0.0.27.7z' },
    ]);
    expect(r.pastasSemSistema).toEqual(['Pasta Sem Sistema']);
    expect(r.sistemasSemPasta).toEqual(['OPTIMUS']);
  });
});
