import { describe, expect, it } from 'vitest';
import { apiDropbox, tokenDeAcesso } from '../../src/lib/dropbox-api.ts';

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
    const r = await apiDropbox('t', '123', f.buscar).listar('/APS/Versões');
    expect(r.map((e) => e.name)).toEqual(['a.7z', 'b.7z']);
    expect(f.chamadas[1].init.body).toBe('{"cursor":"c1"}');
    expect((f.chamadas[0].init.headers as Record<string, string>)['Dropbox-API-Path-Root']).toBe('{".tag":"namespace_id","namespace_id":"123"}');
  });

  it('diz qual pasta falhou', async () => {
    const f = falso([{ status: 409, corpo: { error_summary: 'path/not_found/..' } }]);
    await expect(apiDropbox('t', '', f.buscar).listar('/X')).rejects.toThrow('não foi possível ler a pasta /X (409): path/not_found/..');
  });
});
