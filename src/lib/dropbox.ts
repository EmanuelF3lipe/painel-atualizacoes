// Leitura das versões publicadas no Dropbox. Sem dependências: usado pelo site (testes) e pela
// rotina do servidor (Edge Function sync-dropbox), que injeta a chamada real à API.
import { compararVersoes, extrairVersao } from './versao.ts';

export interface EntradaDropbox { '.tag': 'file' | 'folder' | 'deleted'; name: string; path_display?: string }
export interface PaginaDropbox { entries: EntradaDropbox[]; cursor: string; has_more: boolean }
export interface ApiDropbox { listar(caminho: string): Promise<EntradaDropbox[]> }
export interface SistemaDropbox { id: number; pasta_dropbox: string; ativo: boolean }
export interface VersaoEncontrada { sistema_id: number; versao: string; arquivo: string }

/** Junta todas as páginas de um list_folder (o Dropbox pagina pastas grandes). */
export async function listarComPaginas(
  primeira: () => Promise<PaginaDropbox>,
  continuar: (cursor: string) => Promise<PaginaDropbox>,
): Promise<EntradaDropbox[]> {
  let pagina = await primeira();
  const todas = [...pagina.entries];
  while (pagina.has_more) {
    pagina = await continuar(pagina.cursor);
    todas.push(...pagina.entries);
  }
  return todas;
}

/** Versões dos arquivos .7z direto na pasta (sem subpastas), da maior para a menor, sem repetir. */
export function versoesDaPasta(entradas: EntradaDropbox[]): { versao: string; arquivo: string }[] {
  const vistas = new Map<string, string>();
  for (const e of entradas) {
    if (e['.tag'] !== 'file') continue;
    const v = extrairVersao(e.name);
    if (v && !vistas.has(v)) vistas.set(v, e.name);
  }
  return [...vistas]
    .sort(([a], [b]) => compararVersoes(b, a))
    .map(([versao, arquivo]) => ({ versao, arquivo }));
}

/** Quando o link abre direto na pasta de um sistema, faz ela aparecer como subpasta com o nome do sistema. */
export function apiDePastaUnica(api: ApiDropbox, nome: string): ApiDropbox {
  return { listar: async (caminho) => (caminho === '' ? [{ '.tag': 'folder', name: nome }] : api.listar('')) };
}

const chave = (s: string) => s.trim().toLowerCase();

export async function lerVersoesDoDropbox(api: ApiDropbox, raiz: string, sistemas: SistemaDropbox[]) {
  const pastas = (await api.listar(raiz)).filter((e) => e['.tag'] === 'folder');
  const ativos = sistemas.filter((s) => s.ativo);
  const porPasta = new Map(ativos.map((s) => [chave(s.pasta_dropbox), s]));

  const versoes: VersaoEncontrada[] = [];
  for (const pasta of pastas) {
    const sistema = porPasta.get(chave(pasta.name));
    if (!sistema) continue;
    for (const v of versoesDaPasta(await api.listar(`${raiz}/${pasta.name}`))) {
      versoes.push({ sistema_id: sistema.id, ...v });
    }
  }

  const nomesPastas = new Set(pastas.map((p) => chave(p.name)));
  return {
    versoes,
    /** Pastas no Dropbox que não são de nenhum sistema ativo (para avisar no log). */
    pastasSemSistema: pastas.map((p) => p.name).filter((n) => !porPasta.has(chave(n))),
    /** Sistemas ativos sem pasta no Dropbox. */
    sistemasSemPasta: ativos.filter((s) => !nomesPastas.has(chave(s.pasta_dropbox))).map((s) => s.pasta_dropbox),
  };
}
