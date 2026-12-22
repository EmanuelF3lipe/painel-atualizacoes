import { describe, expect, it } from 'vitest';
import { apiDropbox, tokenDeAcesso } from '../../src/lib/dropbox-api.ts';
import { apiDePastaUnica, lerVersoesDoDropbox, lerVersoesPorLink } from '../../src/lib/dropbox.ts';

function falso(respostas: { status?: number; corpo: unknown }[]) {
  const chamadas: { url: string; init: RequestInit }[] = [];
  const buscar = (async (url: string, init: RequestInit) => {
    chamadas.push({ url, init });
    const r = respostas.shift()!;
    return new Response(JSON.stringify(r.corpo), { status: r.status ?? 200 });
  }) as unknown as typeof fetch;
  return { chamadas, buscar };
}

describe('Dropbox: autorização', () => {
  it('renova o acesso sem segredo do app', async () => {
    const f = falso([{ corpo: { access_token: 'curto' } }]);
    expect(await tokenDeAcesso({ appKey: 'k', refreshToken: 'r' }, f.buscar)).toBe('curto');
    expect(String(f.chamadas[0].init.body)).toBe('grant_type=refresh_token&refresh_token=r&client_id=k');
  });

  it('explica quando a autorização foi revogada', async () => {
    const f = falso([{ status: 400, corpo: { error: 'invalid_grant', error_description: 'refresh token is invalid or revoked' } }]);
    await expect(tokenDeAcesso({ appKey: 'k', refreshToken: 'r' }, f.buscar)).rejects.toThrow(/recusada \(400\): refresh token is invalid/);
  });
});

describe('Dropbox: leitura de pasta', () => {
  it('segue a paginação e manda o namespace da equipe', async () => {
    const f = falso([
      { corpo: { entries: [{ '.tag': 'file', name: 'a.7z' }], cursor: 'c1', has_more: true } },
      { corpo: { entries: [{ '.tag': 'file', name: 'b.7z' }], cursor: 'c2', has_more: false } },
    ]);
    const r = await apiDropbox('t', { namespace: '123' }, f.buscar).listar('/APS/Versões');
    expect(r.map((e) => e.name)).toEqual(['a.7z', 'b.7z']);
    expect(f.chamadas[1].init.body).toBe('{"cursor":"c1"}');
    expect((f.chamadas[0].init.headers as Record<string, string>)['Dropbox-API-Path-Root']).toBe('{".tag":"namespace_id","namespace_id":"123"}');
  });

  it('diz qual pasta falhou', async () => {
    const f = falso([{ status: 409, corpo: { error_summary: 'path/not_found/..' } }]);
    await expect(apiDropbox('t', {}, f.buscar).listar('/X')).rejects.toThrow('não foi possível ler a pasta /X (409): path/not_found/..');
  });
});

describe('Dropbox: link compartilhado', () => {
  const link = 'https://www.dropbox.com/scl/fo/exemplo?rlkey=x&dl=0';
  const sistemas = [{ id: 1, pasta_dropbox: 'SCG-WIN', ativo: true }];
  const arquivos = { corpo: { entries: [{ '.tag': 'file', name: 'ScgWin_6.0.0.30.7z' }], cursor: 'c', has_more: false } };

  it('lê as subpastas a partir do link', async () => {
    const f = falso([{ corpo: { entries: [{ '.tag': 'folder', name: 'SCG-WIN' }], cursor: 'c', has_more: false } }, arquivos]);
    const r = await lerVersoesDoDropbox(apiDropbox('t', { link }, f.buscar), '', sistemas);
    expect(r.versoes).toEqual([{ sistema_id: 1, versao: '6.0.0.30', arquivo: 'ScgWin_6.0.0.30.7z' }]);
    expect(JSON.parse(String(f.chamadas[1].init.body))).toEqual({ path: '/SCG-WIN', shared_link: { url: link } });
  });

  it('aceita link que abre direto na pasta do sistema', async () => {
    const f = falso([arquivos]);
    const r = await lerVersoesDoDropbox(apiDePastaUnica(apiDropbox('t', { link }, f.buscar), 'SCG-WIN'), '', sistemas);
    expect(r.versoes.map((v) => v.versao)).toEqual(['6.0.0.30']);
    expect(r.sistemasSemPasta).toEqual([]);
    expect(JSON.parse(String(f.chamadas[0].init.body)).path).toBe('');
  });
});

describe('Dropbox: um link por sistema', () => {
  it('lê .rar, ignora sistema sem pasta e segue quando um link falha', async () => {
    const api = (link: string) => ({
      listar: async () => {
        if (link === 'ruim') throw new Error('link desativado');
        return [{ '.tag': 'file' as const, name: 'Oficina_7.7.0.25.rar' }, { '.tag': 'file' as const, name: 'OficinaWinUploadFiles.zip' }, { '.tag': 'file' as const, name: 'Atom5.0.apk' }];
      },
    });
    const r = await lerVersoesPorLink(api, { Corpore: 'ruim', OficinaWin: 'bom' }, [
      { id: 2, pasta_dropbox: null, ativo: true }, { id: 3, pasta_dropbox: 'Corpore', ativo: true }, { id: 5, pasta_dropbox: 'OficinaWin', ativo: true },
    ]);
    expect(r.versoes).toEqual([{ sistema_id: 5, versao: '7.7.0.25', arquivo: 'Oficina_7.7.0.25.rar' }]);
    expect(r.erros).toEqual(['Corpore: link desativado']);
  });
});
