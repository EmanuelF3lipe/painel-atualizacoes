import { calcularStatus, type ResultadoStatus, type Status } from './status.ts';

export interface Linha {
  instalacaoId: number;
  clienteId: string;
  nome: string;
  fantasia: string | null;
  cnpj: string | null;
  /** null = a definir (a lista não diz se é Local ou Nuvem). */
  nuvem: boolean | null;
  nuvemManual: boolean | null;
  tecnico?: string | null;
  grupo?: string | null;
  observacao?: string | null;
  cancelado?: boolean;
  migrarZenthor?: boolean;
  /** Marcado como atualizado num sistema sem versão conhecida (CUMMINS). */
  atualizado?: boolean;
  politicaFiscal?: boolean;
  danfeNovo?: boolean;
  sistemaId: number;
  sistema: string;
  versao: string | null;
  marcadoPor: string | null;
  marcadoEm: string | null;
}

export interface LinhaComStatus extends Linha {
  resultado: ResultadoStatus;
  /** Texto normalizado para busca (sem acento, minúsculo). */
  chave: string;
}

export interface Criterios {
  sistemaId?: number;
  status?: Status;
  hospedagem?: Hospedagem;
  /** Nome do técnico; null = clientes sem técnico. */
  tecnico?: string | null;
  marca?: MarcaFiltro;
  versao?: string | null;
  busca?: string;
}

export type MarcaFiltro = 'falta_fiscal' | 'com_fiscal' | 'falta_danfe' | 'com_danfe';

const TEM_MARCA: Record<MarcaFiltro, (l: Linha) => boolean> = {
  falta_fiscal: (l) => !l.politicaFiscal,
  com_fiscal: (l) => !!l.politicaFiscal,
  falta_danfe: (l) => !l.danfeNovo,
  com_danfe: (l) => !!l.danfeNovo,
};

export type Hospedagem = 'local' | 'nuvem' | 'indefinido';

export const hospedagemDe = (nuvem: boolean | null): Hospedagem =>
  nuvem == null ? 'indefinido' : nuvem ? 'nuvem' : 'local';

export const normalizar = (s: string) =>
  s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

export function montarLinhas(
  linhas: Linha[],
  versoesPorSistema: Map<number, string[]>,
  alvoPorSistema: Map<number, string | null> = new Map(),
): LinhaComStatus[] {
  return linhas.map((l) => ({
    ...l,
    resultado: l.cancelado
      ? { status: 'cancelado' as const }
      : l.migrarZenthor
      ? { status: 'migrar_zenthor' as const }
      : l.atualizado
      ? { status: 'atualizado' as const }
      : calcularStatus(l.versao, versoesPorSistema.get(l.sistemaId) ?? [], alvoPorSistema.get(l.sistemaId)),
    chave: normalizar(`${l.nome} ${l.fantasia ?? ''} ${l.grupo ?? ''}`),
  }));
}

export function filtrar(linhas: LinhaComStatus[], c: Criterios): LinhaComStatus[] {
  const texto = c.busca ? normalizar(c.busca.trim()) : '';
  const digitos = texto.replace(/\D/g, '');
  const pareceCnpj = digitos.length >= 3 && /^[\d.\/\-\s]+$/.test(texto);
  return linhas.filter((l) => {
    if (c.sistemaId != null && l.sistemaId !== c.sistemaId) return false;
    // Cancelado só aparece quando é pedido.
    if (c.status ? l.resultado.status !== c.status : l.cancelado) return false;
    if (c.hospedagem && c.hospedagem !== hospedagemDe(l.nuvem)) return false;
    if (c.marca && !TEM_MARCA[c.marca](l)) return false;
    if (c.tecnico !== undefined && (l.tecnico ?? null) !== c.tecnico) return false;
    if (c.versao !== undefined && (l.migrarZenthor || l.atualizado || l.versao !== c.versao)) return false;
    if (texto) {
      if (pareceCnpj) return (l.cnpj ?? '').includes(digitos);
      return l.chave.includes(texto);
    }
    return true;
  });
}

export function totais(linhas: LinhaComStatus[]) {
  const t = { atualizado: 0, atrasado: 0, desatualizado: 0, sem_informacao: 0, sem_referencia: 0, migrar_zenthor: 0, cancelado: 0, local: 0, nuvem: 0, indefinido: 0, total: 0 };
  for (const l of linhas) {
    t[l.resultado.status]++;
    t[hospedagemDe(l.nuvem)]++;
    t.total++;
  }
  return t;
}

export interface ProgressoTecnico {
  tecnico: string | null;
  total: number;
  atualizado: number;
  atrasado: number;
  desatualizado: number;
  sem_informacao: number;
  /** Já na versão-alvo ou acima: atualizado + atrasado. */
  noAlvo: number;
}

/** Progresso de um sistema por técnico, do maior para o menor percentual no alvo; "sem técnico" por último. */
export function progressoPorTecnico(linhas: LinhaComStatus[], sistemaId: number): ProgressoTecnico[] {
  const por = new Map<string | null, ProgressoTecnico>();
  for (const l of linhas) {
    const st = l.resultado.status;
    // Quem vai migrar pra Zenthor não entra na conta: não precisa chegar à versão-alvo.
    if (l.sistemaId !== sistemaId || st === 'migrar_zenthor' || st === 'cancelado') continue;
    const k = l.tecnico ?? null;
    let p = por.get(k);
    if (!p) por.set(k, (p = { tecnico: k, total: 0, atualizado: 0, atrasado: 0, desatualizado: 0, sem_informacao: 0, noAlvo: 0 }));
    p.total++;
    if (st === 'sem_referencia') p.sem_informacao++;
    else p[st]++;
    if (st === 'atualizado' || st === 'atrasado') p.noAlvo++;
  }
  return [...por.values()].sort((a, b) =>
    a.tecnico == null ? 1 : b.tecnico == null ? -1
      : b.noAlvo / b.total - a.noAlvo / a.total || a.tecnico.localeCompare(b.tecnico, 'pt-BR'));
}
