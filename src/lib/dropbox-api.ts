// Cliente mínimo da API do Dropbox (só leitura de nomes de arquivos). Sem dependências: usado pela
// Edge Function sync-dropbox e por scripts/conectar-dropbox.ts.
import { listarComPaginas, type ApiDropbox, type PaginaDropbox } from './dropbox.ts';

export interface CredenciaisDropbox {
  appKey: string;
  refreshToken: string;
}

type Buscar = typeof fetch;

async function falha(r: Response, oQue: string): Promise<Error> {
  const texto = await r.text();
  let motivo = texto.slice(0, 200);
  try {
    const j = JSON.parse(texto) as { error_summary?: string; error_description?: string };
    motivo = j.error_summary ?? j.error_description ?? motivo;
  } catch { /* resposta sem JSON */ }
  return new Error(`Dropbox: ${oQue} (${r.status}): ${motivo}`);
}

/** Troca o refresh token (PKCE, sem segredo do app) por um token de acesso de curta duração. */
export async function tokenDeAcesso(c: CredenciaisDropbox, buscar: Buscar = fetch): Promise<string> {
  const r = await buscar('https://api.dropboxapi.com/oauth2/token', {
    method: 'POST',
    body: new URLSearchParams({ grant_type: 'refresh_token', refresh_token: c.refreshToken, client_id: c.appKey }),
  });
  if (!r.ok) throw await falha(r, 'a autorização foi recusada');
  return ((await r.json()) as { access_token: string }).access_token;
}

/** De onde ler: namespace (pasta de equipe) ou link compartilhado (caminhos relativos a ele); nada = pasta pessoal. */
export interface OrigemDropbox { namespace?: string; link?: string }

export function apiDropbox(token: string, { namespace, link }: OrigemDropbox = {}, buscar: Buscar = fetch): ApiDropbox {
  const chamar = async (rota: string, corpo: unknown, oQue: string): Promise<PaginaDropbox> => {
    const r = await buscar(`https://api.dropboxapi.com/2/files/${rota}`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
        ...(namespace ? { 'Dropbox-API-Path-Root': JSON.stringify({ '.tag': 'namespace_id', namespace_id: namespace }) } : {}),
      },
      body: JSON.stringify(corpo),
    });
    if (!r.ok) throw await falha(r, oQue);
    return (await r.json()) as PaginaDropbox;
  };
  return {
    listar: (caminho) => listarComPaginas(
      () => chamar('list_folder', { path: caminho, ...(link ? { shared_link: { url: link } } : {}) }, `não foi possível ler a pasta ${caminho || 'principal'}`),
      (cursor) => chamar('list_folder/continue', { cursor }, `não foi possível ler a pasta ${caminho || 'principal'}`),
    ),
  };
}
